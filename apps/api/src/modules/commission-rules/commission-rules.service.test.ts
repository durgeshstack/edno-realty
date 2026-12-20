import { describe, expect, it, vi } from 'vitest';
import type { Knex } from 'knex';
import type { CommissionRuleCore, EligibleBookingSnapshot } from '@real-estate/shared';
import { ConflictError, ValidationError } from '../../core/errors/index.js';
import {
  createCommissionRuleTransactional,
  processQuarterlyTrueUpTransactional,
  simulateCommissionCalculation,
  updateCommissionRuleTransactional,
} from './commission-rules.service.js';

function createMockTrx(options: {
  existingRules?: Array<Record<string, unknown>>;
  partnerCommissionCount?: number;
}) {
  const advisoryLockCalls: unknown[] = [];
  const ledgerInserts: Array<{ row: Record<string, unknown>; onConflictCol?: string; ignored?: boolean }> = [];
  const auditInserts: unknown[] = [];
  const ruleUpdates: unknown[] = [];

  const trxFn = ((tableName: string) => {
    const chain = {
      select: () => chain,
      where: () => chain,
      max: () => chain,
      count: () => chain,
      orderBy: () => Promise.resolve([]),
      first: () => {
        if (tableName === 'commission_rules') {
          return Promise.resolve(options.existingRules?.[0] ?? null);
        }
        if (tableName === 'partner_commissions') {
          return Promise.resolve({ count: String(options.partnerCommissionCount ?? 0) });
        }
        return Promise.resolve(null);
      },
      insert: (payload: Record<string, unknown> | Array<Record<string, unknown>>) => {
        if (tableName === 'partner_commission_ledger') {
          const entry = { row: payload as Record<string, unknown>, onConflictCol: undefined as string | undefined, ignored: false };
          ledgerInserts.push(entry);
          return {
            onConflict: (col: string) => {
              entry.onConflictCol = col;
              return {
                ignore: () => {
                  entry.ignored = true;
                  return {
                    returning: () => Promise.resolve([{ id: ledgerInserts.length }]),
                  };
                },
              };
            },
          };
        }
        if (tableName === 'audit_logs') {
          auditInserts.push(payload);
          return Promise.resolve([]);
        }
        if (tableName === 'commission_rules') {
          return { returning: () => Promise.resolve([{ id: 10, rule_code: 'CR-2026-010' }]) };
        }
        return Promise.resolve([]);
      },
      update: (payload: unknown) => {
        ruleUpdates.push(payload);
        return Promise.resolve(1);
      },
      delete: () => Promise.resolve(1),
      then: (resolve: (val: unknown) => void) => {
        if (tableName === 'commission_rules') {
          return resolve(options.existingRules ?? []);
        }
        return resolve([]);
      },
    };
    return chain;
  }) as unknown as Knex.Transaction & { fn: { now: () => string } };

  trxFn.raw = vi.fn(async (sql: string, bindings?: unknown[]) => {
    if (sql.includes('pg_advisory_xact_lock')) {
      advisoryLockCalls.push(bindings);
    }
    return { rows: [] };
  }) as unknown as Knex.Raw;
  trxFn.fn = { now: () => 'NOW()' };

  return { trx: trxFn, advisoryLockCalls, ledgerInserts, auditInserts, ruleUpdates };
}

describe('commission-rules.service transactional guarantees', () => {
  it('acquires advisory lock and throws HTTP 409 ConflictError on overlapping rule (incl. any)', async () => {
    const { trx, advisoryLockCalls } = createMockTrx({
      existingRules: [
        {
          id: 1,
          rule_code: 'CR-2026-001',
          rule_name: 'Existing Prof Rule',
          project_id: 25,
          partner_category: 'professional',
          effective_from: '2026-10-01',
          effective_to: '2026-12-31',
          is_active: true,
        },
      ],
    });

    await expect(
      createCommissionRuleTransactional(
        {
          rule_name: 'Conflicting Any Rule',
          project_id: 25,
          partner_category: 'any',
          commission_base_type: 'agreement_value',
          evaluation_period: 'quarterly',
          slab_calculation_type: 'all_units',
          effective_from: '2026-12-01',
          effective_to: '2027-01-31',
          notes: '',
          slabs: [
            { min_units: 1, max_units: null, rate_percent: 1.5, flat_bonus_amount: 0, extra_rate_percent: 0 },
          ],
        },
        1,
        trx,
      ),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(advisoryLockCalls).toEqual([[25]]);
  });

  it('rejects locked structural fields during update via strict Zod validation', async () => {
    const { trx } = createMockTrx({});
    await expect(
      updateCommissionRuleTransactional(
        1,
        { rule_name: 'Hack', evaluation_period: 'monthly' } as never,
        1,
        trx,
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('writes idempotent immutable ledger entries and uses identical calculation engine as simulator', async () => {
    const rule: CommissionRuleCore = {
      commission_base_type: 'agreement_value',
      custom_commission_base: null,
      evaluation_period: 'quarterly',
      slab_calculation_type: 'all_units',
      slabs: [
        { min_units: 1, max_units: 2, rate_percent: 1.0, flat_bonus_amount: 0, extra_rate_percent: 0 },
        { min_units: 3, max_units: 5, rate_percent: 1.25, flat_bonus_amount: 10000, extra_rate_percent: 0 },
        { min_units: 6, max_units: 10, rate_percent: 1.5, flat_bonus_amount: 25000, extra_rate_percent: 0 },
        { min_units: 11, max_units: 20, rate_percent: 1.75, flat_bonus_amount: 0, extra_rate_percent: 0.25 },
        { min_units: 21, max_units: null, rate_percent: 2.0, flat_bonus_amount: 50000, extra_rate_percent: 0.5 },
      ],
    };

    const bookings: EligibleBookingSnapshot[] = Array.from({ length: 9 }, (_, i) => ({
      booking_id: i + 1,
      status: 'confirmed',
      confirmed_at: `2026-12-${String(i + 1).padStart(2, '0')}T10:00:00Z`,
      commission_base_amount_snapshot: 1000000,
    }));

    const sim = simulateCommissionCalculation({ rule, bookings });
    const { trx, ledgerInserts } = createMockTrx({});

    const { result, inserted_count } = await processQuarterlyTrueUpTransactional(
      {
        partner_id: 10,
        project_id: 25,
        period_year: 2026,
        period_quarter: 4,
        rule,
        bookings,
        advances_already_paid: 90000,
        entry_date: '2026-12-31',
      },
      trx,
    );

    expect(result.base_commission).toBe(sim.base_commission);
    expect(result.true_up_delta).toBe(70000); // 135k base + 25k flat - 90k advances
    expect(inserted_count).toBe(2);
    expect(ledgerInserts.every((e) => e.onConflictCol === 'idempotency_key' && e.ignored)).toBe(true);
  });
});
