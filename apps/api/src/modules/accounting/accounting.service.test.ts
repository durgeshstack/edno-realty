import { describe, expect, it } from 'vitest';
import type { Knex } from 'knex';
import {
  SEED_CHART_OF_ACCOUNTS,
  roundCurrency,
  type CommissionRuleCore,
} from '@real-estate/shared';
import { ConflictError } from '../../core/errors/index.js';
import {
  approvePartnerPayoutTransactional,
  cancelPartnerPayoutTransactional,
  markPartnerPayoutPaidTransactional,
  postBalancedTransaction,
  requestPartnerPayoutTransactional,
  reversePostedTransactionTransactional,
  runQuarterlyTrueUpTransactional,
  triggerClawbackTransactional,
} from './accounting.service.js';

type Row = Record<string, unknown>;

/**
 * In-memory PostgreSQL-semantics transactional simulator enforcing the exact
 * invariants of migrations 27 & 28:
 *  - transactions must start as 'draft'
 *  - posting gate verifies >= 2 lines, Dr = Cr > 0
 *  - posted/voided transactions & ledger_entries are strictly immutable
 *  - draft ledger line UPDATE/DELETE/MOVE validates balance at commit
 *  - partial unique constraints for active allocations & booking_cancelled clawbacks
 *  - snapshot rollback on any thrown error inside a transaction
 */
class PgAccountingSimulator {
  tables: Record<string, Row[]> = {
    chart_of_accounts: SEED_CHART_OF_ACCOUNTS.map((c) => ({ ...c })),
    transactions: [],
    ledger_entries: [],
    partner_commissions: [],
    quarterly_true_ups: [],
    partner_payouts: [],
    partner_payout_allocations: [],
    partner_payout_clawback_allocations: [],
    commission_clawbacks: [],
    audit_logs: [],
  };
  seq: Record<string, number> = {};
  advisoryLocks: unknown[][] = [];

  nextId(table: string): number {
    this.seq[table] = (this.seq[table] ?? 0) + 1;
    return this.seq[table]!;
  }

  snapshot(): string {
    return JSON.stringify({ tables: this.tables, seq: this.seq });
  }

  restore(snap: string): void {
    const parsed = JSON.parse(snap) as { tables: Record<string, Row[]>; seq: Record<string, number> };
    this.tables = parsed.tables;
    this.seq = parsed.seq;
  }

  assertDeferredBalances(touchedTxnIds: Set<number>): void {
    for (const txnId of touchedTxnIds) {
      const txn = this.tables.transactions!.find((t) => Number(t.id) === txnId);
      if (!txn) continue;
      const lines = this.tables.ledger_entries!.filter((l) => Number(l.transaction_id) === txnId);
      const dr = roundCurrency(lines.reduce((s, l) => s + Number(l.debit_amount), 0));
      const cr = roundCurrency(lines.reduce((s, l) => s + Number(l.credit_amount), 0));
      if (txn.status === 'posted') {
        if (lines.length < 2) {
          throw new Error(`Posted transaction ${txnId} must have at least 2 ledger lines (found ${lines.length}).`);
        }
        if (dr <= 0 || dr !== cr) {
          throw new Error(`Posted transaction ${txnId} is unbalanced: debit=${dr} credit=${cr}.`);
        }
      } else if (txn.status === 'draft' && lines.length > 0 && dr !== cr) {
        throw new Error(`Draft transaction ${txnId} is unbalanced at commit: debit=${dr} credit=${cr}.`);
      }
    }
  }

  runInTrx<T>(fn: (trx: Knex.Transaction) => Promise<T>): Promise<T> {
    const snap = this.snapshot();
    const touchedTxnIds = new Set<number>();
    const trx = this.makeTrx(touchedTxnIds);
    return fn(trx)
      .then((res) => {
        this.assertDeferredBalances(touchedTxnIds);
        return res;
      })
      .catch((err) => {
        this.restore(snap);
        throw err;
      });
  }

  private enforceConstraintsOnInsert(table: string, row: Row, touchedTxnIds: Set<number>): void {
    if (table === 'transactions') {
      if (row.status !== 'draft') {
        throw new Error("Transactions must be inserted with status='draft'.");
      }
    }
    if (table === 'ledger_entries') {
      const txn = this.tables.transactions!.find((t) => Number(t.id) === Number(row.transaction_id));
      if (!txn) throw new Error('Parent transaction does not exist.');
      if (txn.status !== 'draft') {
        throw new Error(`Cannot insert ledger line into ${String(txn.status)} transaction.`);
      }
      touchedTxnIds.add(Number(txn.id));
    }
    if (table === 'partner_payout_allocations' && (row.status === 'reserved' || row.status === 'paid')) {
      const dup = this.tables.partner_payout_allocations!.some(
        (a) =>
          (a.status === 'reserved' || a.status === 'paid') &&
          ((row.partner_commission_id && Number(a.partner_commission_id) === Number(row.partner_commission_id)) ||
            (row.quarterly_true_up_id && Number(a.quarterly_true_up_id) === Number(row.quarterly_true_up_id))),
      );
      if (dup) throw Object.assign(new Error('Duplicate active payout allocation'), { code: '23505' });
    }
    if (table === 'commission_clawbacks' && row.reason === 'booking_cancelled') {
      const dup = this.tables.commission_clawbacks!.some(
        (c) => Number(c.booking_id) === Number(row.booking_id) && c.reason === 'booking_cancelled',
      );
      if (dup) throw Object.assign(new Error('Duplicate booking_cancelled clawback'), { code: '23505' });
    }
  }

  private enforceConstraintsOnUpdate(
    table: string,
    row: Row,
    patch: Row,
    touchedTxnIds: Set<number>,
  ): Row {
    if (table === 'transactions') {
      if (row.status === 'posted') {
        throw new Error(`Posted transaction ${String(row.transaction_code)} is immutable.`);
      }
      if (row.status === 'voided') {
        throw new Error(`Voided transaction ${String(row.transaction_code)} cannot be modified.`);
      }
      if (row.status === 'draft' && patch.status === 'posted') {
        const lines = this.tables.ledger_entries!.filter((l) => Number(l.transaction_id) === Number(row.id));
        const dr = roundCurrency(lines.reduce((s, l) => s + Number(l.debit_amount), 0));
        const cr = roundCurrency(lines.reduce((s, l) => s + Number(l.credit_amount), 0));
        if (lines.length < 2) {
          throw new Error(`Cannot post transaction ${String(row.transaction_code)}: requires at least 2 ledger lines.`);
        }
        if (dr <= 0 || dr !== cr) {
          throw new Error(`Cannot post unbalanced transaction ${String(row.transaction_code)}: debit=${dr} credit=${cr}.`);
        }
      }
      return { ...row, ...patch };
    }
    if (table === 'ledger_entries') {
      const oldTxn = this.tables.transactions!.find((t) => Number(t.id) === Number(row.transaction_id));
      if (!oldTxn || oldTxn.status !== 'draft') {
        throw new Error(`Cannot update ledger line on ${String(oldTxn?.status)} transaction.`);
      }
      const nextTxnId = Number(patch.transaction_id ?? row.transaction_id);
      if (nextTxnId !== Number(row.transaction_id)) {
        const newTxn = this.tables.transactions!.find((t) => Number(t.id) === nextTxnId);
        if (!newTxn || newTxn.status !== 'draft') {
          throw new Error(`Cannot move ledger line into ${String(newTxn?.status)} transaction.`);
        }
        touchedTxnIds.add(nextTxnId);
      }
      touchedTxnIds.add(Number(row.transaction_id));
      return { ...row, ...patch };
    }
    return { ...row, ...patch };
  }

  private enforceConstraintsOnDelete(table: string, row: Row, touchedTxnIds: Set<number>): void {
    if (table === 'transactions' && (row.status === 'posted' || row.status === 'voided')) {
      throw new Error(`Cannot delete ${String(row.status)} transaction.`);
    }
    if (table === 'ledger_entries') {
      const oldTxn = this.tables.transactions!.find((t) => Number(t.id) === Number(row.transaction_id));
      if (!oldTxn || oldTxn.status !== 'draft') {
        throw new Error(`Cannot delete ledger line from ${String(oldTxn?.status)} transaction.`);
      }
      touchedTxnIds.add(Number(row.transaction_id));
    }
  }

  makeTrx(touchedTxnIds: Set<number> = new Set()): Knex.Transaction {
    const trxFn = ((table: string) => {
      const filters: Array<(r: Row) => boolean> = [];
      let maxCol: string | null = null;

      const getMatched = () => (this.tables[table] ?? []).filter((r) => filters.every((f) => f(r)));

      const chain: Record<string, unknown> = {
        where: (arg1: Record<string, unknown> | string, arg2?: unknown, arg3?: unknown) => {
          if (typeof arg1 === 'object') {
            filters.push((r) => Object.entries(arg1).every(([k, v]) => r[k] === v || Number(r[k]) === Number(v)));
          } else if (arg3 !== undefined) {
            filters.push((r) => (arg2 === '>' ? Number(r[arg1]) > Number(arg3) : r[arg1] === arg3));
          } else {
            filters.push((r) => r[arg1] === arg2 || Number(r[arg1]) === Number(arg2));
          }
          return chain;
        },
        andWhere: (col: string, op: string, val: unknown) => {
          filters.push((r) => (op === '>' ? Number(r[col]) > Number(val) : r[col] === val));
          return chain;
        },
        whereIn: (col: string, vals: readonly unknown[]) => {
          const set = new Set(vals.map((v) => String(v)));
          filters.push((r) => set.has(String(r[col])));
          return chain;
        },
        whereRaw: (sql: string) => {
          if (sql.includes('1 = 0')) filters.push(() => false);
          return chain;
        },
        forUpdate: () => chain,
        max: (expr: string) => {
          maxCol = expr.split(' ')[0]!;
          return chain;
        },
        first: () => {
          if (maxCol) {
            const rows = getMatched();
            const m = rows.reduce((acc, r) => Math.max(acc, Number(r[maxCol!] ?? 0)), 0);
            return Promise.resolve({ max_id: m === 0 ? null : String(m) });
          }
          return Promise.resolve(getMatched()[0] ?? undefined);
        },
        insert: (payload: Row | Row[]) => {
          const items = Array.isArray(payload) ? payload : [payload];
          const inserted: Row[] = [];
          for (const raw of items) {
            const row: Row = { id: this.nextId(table), created_at: '2026-12-20T00:00:00Z', ...raw };
            this.enforceConstraintsOnInsert(table, row, touchedTxnIds);
            this.tables[table]!.push(row);
            inserted.push(row);
          }
          const resultObj = {
            returning: () => Promise.resolve(inserted),
            then: (res: (v: unknown) => void) => res(inserted),
          };
          return resultObj;
        },
        update: (patch: Row) => {
          const matched = getMatched();
          for (const row of matched) {
            const idx = this.tables[table]!.indexOf(row);
            this.tables[table]![idx] = this.enforceConstraintsOnUpdate(table, row, patch, touchedTxnIds);
          }
          return Promise.resolve(matched.length);
        },
        delete: () => {
          const matched = getMatched();
          for (const row of matched) {
            this.enforceConstraintsOnDelete(table, row, touchedTxnIds);
            const idx = this.tables[table]!.indexOf(row);
            if (idx >= 0) this.tables[table]!.splice(idx, 1);
          }
          return Promise.resolve(matched.length);
        },
        then: (resolve: (val: unknown) => void, reject?: (err: unknown) => void) => {
          try {
            return resolve(getMatched());
          } catch (err) {
            return reject ? reject(err) : undefined;
          }
        },
      };
      return chain;
    }) as unknown as Knex.Transaction & { fn: { now: () => string } };

    trxFn.raw = (async (sql: string, bindings?: unknown[]) => {
      if (sql.includes('pg_advisory_xact_lock') && bindings) {
        this.advisoryLocks.push(bindings);
      }
      return { rows: [] };
    }) as unknown as Knex.Raw;
    trxFn.fn = { now: () => new Date().toISOString() };
    return trxFn;
  }
}

describe('Responsibility #13 backend accounting service (Bugs 1–4)', () => {
  it('Bug 1: settles ONLY allocated commissions/true-ups, blocks double allocation, releases on cancel, and is idempotent', async () => {
    const sim = new PgAccountingSimulator();
    sim.tables.partner_commissions!.push(
      { id: 1, partner_id: 10, booking_id: 1, total_amount: 10000, allocated_amount: 0, paid_amount: 0, reversed_amount: 0, status: 'payable' },
      { id: 2, partner_id: 10, booking_id: 2, total_amount: 20000, allocated_amount: 0, paid_amount: 0, reversed_amount: 0, status: 'payable' },
      { id: 3, partner_id: 10, booking_id: 3, total_amount: 30000, allocated_amount: 0, paid_amount: 0, reversed_amount: 0, status: 'payable' },
    );
    sim.tables.quarterly_true_ups!.push({
      id: 20, partner_id: 10, commission_rule_id: 1, period_year: 2026, period_quarter: 3,
      delta_amount: 120000, allocated_amount: 0, paid_amount: 0, status: 'calculated',
      transaction_id: null, run_idempotency_key: 'qtu:2026:Q3:partner:10:rule:1',
    });

    // Select 2 of 3 commissions (#1 and #2) + true-up #20
    const req1 = await sim.runInTrx((trx) =>
      requestPartnerPayoutTransactional(
        {
          partner_id: 10, actor_user_id: 99, min_payout_threshold: 1000, partner_tds_percent: 2,
          input: { notes: 'Select 2 of 3 + Q3 true-up', selected_commission_ids: [1, 2], selected_true_up_ids: [20] },
        },
        trx,
      ),
    );
    expect(req1.total_payable).toBe(150000);

    // Concurrent request trying to allocate commission #1 MUST fail with ConflictError
    await expect(
      sim.runInTrx((trx) =>
        requestPartnerPayoutTransactional(
          {
            partner_id: 10, actor_user_id: 99, min_payout_threshold: 1000, partner_tds_percent: 2,
            input: { notes: 'Conflict attempt', selected_commission_ids: [1] },
          },
          trx,
        ),
      ),
    ).rejects.toBeInstanceOf(ConflictError);

    // Cancel payout #1 releases allocations cleanly
    await sim.runInTrx((trx) => cancelPartnerPayoutTransactional(req1.id, 'Changed selection', 99, trx));
    expect(sim.tables.partner_commissions!.find((c) => Number(c.id) === 1)?.status).toBe('payable');
    expect(sim.tables.quarterly_true_ups!.find((t) => Number(t.id) === 20)?.status).toBe('calculated');

    // Re-request same 2 + true-up, approve, mark paid TWICE with same idempotency_key
    const req2 = await sim.runInTrx((trx) =>
      requestPartnerPayoutTransactional(
        {
          partner_id: 10, actor_user_id: 99, min_payout_threshold: 1000, partner_tds_percent: 2,
          input: { notes: 'Final payout', selected_commission_ids: [1, 2], selected_true_up_ids: [20] },
        },
        trx,
      ),
    );
    await sim.runInTrx((trx) => approvePartnerPayoutTransactional(req2.id, 1, trx));
    const paid1 = await sim.runInTrx((trx) =>
      markPartnerPayoutPaidTransactional(
        {
          payout_id: req2.id, partner_name: 'Sharma Properties', actor_user_id: 1,
          input: { payment_mode: 'NEFT', payment_reference: 'UTR-100', payout_date: '2026-12-21', notes: '', idempotency_key: 'pay-key-1' },
        },
        trx,
      ),
    );
    const paid2 = await sim.runInTrx((trx) =>
      markPartnerPayoutPaidTransactional(
        {
          payout_id: req2.id, partner_name: 'Sharma Properties', actor_user_id: 1,
          input: { payment_mode: 'NEFT', payment_reference: 'UTR-100', payout_date: '2026-12-21', notes: '', idempotency_key: 'pay-key-1' },
        },
        trx,
      ),
    );
    expect(paid1.reused).toBe(false);
    expect(paid2.reused).toBe(true);
    expect(paid2.transaction_id).toBe(paid1.transaction_id);
    expect(sim.tables.transactions).toHaveLength(1);

    // Only #1, #2, and true-up #20 are paid; commission #3 stays payable!
    expect(sim.tables.partner_commissions!.find((c) => Number(c.id) === 1)?.status).toBe('paid');
    expect(sim.tables.partner_commissions!.find((c) => Number(c.id) === 2)?.status).toBe('paid');
    expect(sim.tables.partner_commissions!.find((c) => Number(c.id) === 3)?.status).toBe('payable');
    expect(sim.tables.quarterly_true_ups!.find((t) => Number(t.id) === 20)?.status).toBe('paid');

    // True-up #20 can never be requested again
    await expect(
      sim.runInTrx((trx) =>
        requestPartnerPayoutTransactional(
          {
            partner_id: 10, actor_user_id: 99, min_payout_threshold: 1000, partner_tds_percent: 2,
            input: { notes: 'Dup true-up', selected_commission_ids: [], selected_true_up_ids: [20] },
          },
          trx,
        ),
      ),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('Bug 2: handles unpaid reversal, paid receivable, payout recovery, duplicate cancel, and proportional refund', async () => {
    const sim = new PgAccountingSimulator();
    sim.tables.partner_commissions!.push(
      { id: 1, partner_id: 10, booking_id: 101, total_amount: 10000, allocated_amount: 0, paid_amount: 0, reversed_amount: 0, status: 'payable' },
      { id: 2, partner_id: 10, booking_id: 102, total_amount: 55625, allocated_amount: 0, paid_amount: 55625, reversed_amount: 0, status: 'paid' },
      { id: 3, partner_id: 10, booking_id: 103, total_amount: 80000, allocated_amount: 0, paid_amount: 0, reversed_amount: 0, status: 'payable' },
    );

    // Case A: Unpaid ₹10,000 cancelled -> reversed
    const cbA = await sim.runInTrx((trx) =>
      triggerClawbackTransactional(
        {
          partner_name: 'Sharma Properties', booking_code: 'BOOK-101', actor_user_id: 1, entry_date: '2026-12-21',
          input: { partner_id: 10, booking_id: 101, partner_commission_id: 1, reason: 'booking_cancelled', original_commission_amount: 10000, already_paid: false, days_since_confirm: 10 },
        },
        trx,
      ),
    );
    expect(cbA.reused).toBe(false);
    expect(sim.tables.partner_commissions!.find((c) => Number(c.id) === 1)?.status).toBe('reversed');

    // Case B: Paid ₹55,625 cancelled -> partner receivable 1020 created
    const cbB = await sim.runInTrx((trx) =>
      triggerClawbackTransactional(
        {
          partner_name: 'Sharma Properties', booking_code: 'BOOK-102', actor_user_id: 1, entry_date: '2026-12-21',
          input: { partner_id: 10, booking_id: 102, partner_commission_id: 2, reason: 'booking_cancelled', original_commission_amount: 55625, already_paid: true, days_since_confirm: 12 },
        },
        trx,
      ),
    );
    // Repeat cancellation event -> idempotent, NO duplicate clawback
    const cbBDup = await sim.runInTrx((trx) =>
      triggerClawbackTransactional(
        {
          partner_name: 'Sharma Properties', booking_code: 'BOOK-102', actor_user_id: 1, entry_date: '2026-12-21',
          input: { partner_id: 10, booking_id: 102, partner_commission_id: 2, reason: 'booking_cancelled', original_commission_amount: 55625, already_paid: true, days_since_confirm: 12 },
        },
        trx,
      ),
    );
    expect(cbBDup.reused).toBe(true);
    expect(cbBDup.clawback_id).toBe(cbB.clawback_id);
    expect(sim.tables.commission_clawbacks).toHaveLength(2);

    // Case C: Next payout ₹80,000 recovers ₹55,625 -> TDS 2% of ₹24,375 = ₹487.50, Bank = ₹23,887.50
    const req = await sim.runInTrx((trx) =>
      requestPartnerPayoutTransactional(
        {
          partner_id: 10, actor_user_id: 10, min_payout_threshold: 1000, partner_tds_percent: 2,
          input: { notes: 'Recover clawback', selected_commission_ids: [3] },
        },
        trx,
      ),
    );
    expect(req.clawback_deduction).toBe(55625);
    expect(req.tds_deduction).toBe(487.5);
    expect(req.net_amount).toBe(23887.5);

    await sim.runInTrx((trx) => approvePartnerPayoutTransactional(req.id, 1, trx));
    await sim.runInTrx((trx) =>
      markPartnerPayoutPaidTransactional(
        {
          payout_id: req.id, partner_name: 'Sharma Properties', actor_user_id: 1,
          input: { payment_mode: 'NEFT', payment_reference: 'UTR-CB', payout_date: '2026-12-22', notes: '' },
        },
        trx,
      ),
    );
    const updatedCb = sim.tables.commission_clawbacks!.find((c) => Number(c.id) === cbB.clawback_id)!;
    expect(updatedCb.status).toBe('applied_to_payout');
    expect(Number(updatedCb.outstanding_amount)).toBe(0);

    // Partial refund proportional calculation
    sim.tables.partner_commissions!.push({
      id: 4, partner_id: 10, booking_id: 104, total_amount: 10000, allocated_amount: 0, paid_amount: 0, reversed_amount: 0, status: 'payable',
    });
    const partial = await sim.runInTrx((trx) =>
      triggerClawbackTransactional(
        {
          partner_name: 'Sharma Properties', booking_code: 'BOOK-104', actor_user_id: 1, entry_date: '2026-12-22',
          input: {
            partner_id: 10, booking_id: 104, partner_commission_id: 4, reason: 'partial_refund',
            original_commission_amount: 10000, original_booking_amount: 1000000, refund_amount: 400000,
            already_paid: false, days_since_confirm: 5,
          },
        },
        trx,
      ),
    );
    expect(partial.clawback_amount).toBe(4000);
    expect(Number(sim.tables.partner_commissions!.find((c) => Number(c.id) === 4)?.reversed_amount)).toBe(4000);
    expect(sim.tables.partner_commissions!.find((c) => Number(c.id) === 4)?.status).toBe('payable');
  });

  it('Bug 3: enforces grace window, assigns by booking_date, quarantines late bookings, and is retry-safe', async () => {
    const sim = new PgAccountingSimulator();
    const rule: CommissionRuleCore = {
      commission_base_type: 'agreement_value',
      custom_commission_base: null,
      evaluation_period: 'quarterly',
      slab_calculation_type: 'all_units',
      slabs: [
        { min_units: 1, max_units: 2, rate_percent: 1.0, flat_bonus_amount: 0, extra_rate_percent: 0 },
        { min_units: 3, max_units: null, rate_percent: 1.5, flat_bonus_amount: 25000, extra_rate_percent: 0 },
      ],
    };
    const bookings = [
      { booking_id: 1, booking_date: '2026-12-28', status: 'confirmed' as const, confirmed_at: '2027-01-03T10:00:00+05:30', commission_base_amount_snapshot: 1000000 },
      { booking_id: 2, booking_date: '2026-12-29', status: 'confirmed' as const, confirmed_at: '2027-01-07T10:00:00+05:30', commission_base_amount_snapshot: 1000000 },
      { booking_id: 3, booking_date: '2026-12-10', status: 'confirmed' as const, confirmed_at: '2026-12-11T10:00:00+05:30', commission_base_amount_snapshot: 1000000 },
      { booking_id: 4, booking_date: '2026-12-15', status: 'confirmed' as const, confirmed_at: '2026-12-16T10:00:00+05:30', commission_base_amount_snapshot: 1000000 },
    ];

    // Attempt on Jan 1 MUST fail
    await expect(
      sim.runInTrx((trx) =>
        runQuarterlyTrueUpTransactional(
          {
            partner_id: 10, partner_name: 'Sharma', project_id: 1, commission_rule_id: 1,
            period_year: 2026, period_quarter: 4, grace_window_days: 5, timezone: 'Asia/Kolkata',
            now_iso: '2027-01-01T00:01:00+05:30', rule, bookings, advances_already_paid: 30000, actor_user_id: 1,
          },
          trx,
        ),
      ),
    ).rejects.toBeInstanceOf(ConflictError);

    // Run on Jan 6 00:01 IST includes #1, #3, #4 and quarantines #2 in late_booking_ids
    const run1 = await sim.runInTrx((trx) =>
      runQuarterlyTrueUpTransactional(
        {
          partner_id: 10, partner_name: 'Sharma', project_id: 1, commission_rule_id: 1,
          period_year: 2026, period_quarter: 4, grace_window_days: 5, timezone: 'Asia/Kolkata',
          now_iso: '2027-01-06T00:01:00+05:30', rule, bookings, advances_already_paid: 30000, actor_user_id: 1,
        },
        trx,
      ),
    );
    expect(run1.included_booking_ids).toEqual([1, 3, 4]);
    expect(run1.late_booking_ids).toEqual([2]);
    expect(run1.delta_amount).toBe(40000); // 30L * 1.5% (45k) + 25k slab - 30k advances = 40k

    // Retry / duplicate run returns reused=true with original booking snapshot
    const run2 = await sim.runInTrx((trx) =>
      runQuarterlyTrueUpTransactional(
        {
          partner_id: 10, partner_name: 'Sharma', project_id: 1, commission_rule_id: 1,
          period_year: 2026, period_quarter: 4, grace_window_days: 5, timezone: 'Asia/Kolkata',
          now_iso: '2027-01-07T00:01:00+05:30', rule, bookings, advances_already_paid: 30000, actor_user_id: 1,
        },
        trx,
      ),
    );
    expect(run2.reused).toBe(true);
    expect(run2.included_booking_ids).toEqual([1, 3, 4]);
    expect(sim.tables.quarterly_true_ups).toHaveLength(1);
    expect(sim.tables.transactions).toHaveLength(1);
  });

  it('Bug 4: enforces draft->posted gate, ledger immutability, DELETE/MOVE balance validation, rollback, and reversal', async () => {
    const sim = new PgAccountingSimulator();

    // Direct insert as 'posted' rejected
    await expect(
      sim.runInTrx(async (trx) => {
        await trx('transactions').insert({
          transaction_code: 'BAD-1', transaction_date: '2026-12-21', description: 'Direct posted',
          reference_type: 'adjustment', reference_id: null, status: 'posted',
        });
      }),
    ).rejects.toThrow(/draft/i);

    // Balanced transaction posts cleanly via postBalancedTransaction
    const posted = await sim.runInTrx((trx) =>
      postBalancedTransaction(trx, {
        transaction_date: '2026-12-21',
        description: 'Partner advance',
        reference_type: 'partner_commission',
        reference_id: 1,
        actor_user_id: 1,
        lines: [
          { account_code: '5001', party_type: 'company', party_id: null, debit_amount: 10000, credit_amount: 0, narration: 'Dr' },
          { account_code: '2001', party_type: 'partner', party_id: 10, debit_amount: 0, credit_amount: 10000, narration: 'Cr' },
        ],
      }),
    );

    // Posted UPDATE and DELETE rejected
    await expect(
      sim.runInTrx(async (trx) => {
        await trx('ledger_entries').where({ transaction_id: posted.id }).update({ debit_amount: 999 });
      }),
    ).rejects.toThrow(/posted transaction/i);
    await expect(
      sim.runInTrx(async (trx) => {
        await trx('ledger_entries').where({ transaction_id: posted.id }).delete();
      }),
    ).rejects.toThrow(/posted transaction/i);

    // Deleting a single line from a balanced draft fails balance check at commit & rolls back
    const draft = await sim.runInTrx(async (trx) => {
      const [h] = await trx('transactions').insert({
        transaction_code: 'DRF-1', transaction_date: '2026-12-21', description: 'Draft',
        reference_type: 'adjustment', reference_id: null, status: 'draft',
      }).returning('id');
      const [l1] = await trx('ledger_entries').insert({
        transaction_id: h.id, account_id: 1, party_type: 'company', party_id: null, debit_amount: 500, credit_amount: 0,
      }).returning('id');
      await trx('ledger_entries').insert({
        transaction_id: h.id, account_id: 12, party_type: 'company', party_id: null, debit_amount: 0, credit_amount: 500,
      });
      return { txnId: Number(h.id), lineId: Number(l1.id) };
    });

    await expect(
      sim.runInTrx(async (trx) => {
        await trx('ledger_entries').where({ id: draft.lineId }).delete();
      }),
    ).rejects.toThrow(/unbalanced/i);
    // Rollback preserved both lines of draft
    expect(sim.tables.ledger_entries!.filter((l) => Number(l.transaction_id) === draft.txnId)).toHaveLength(2);

    // Moving a line between two draft txns validates BOTH old and new txn
    const draft2 = await sim.runInTrx(async (trx) => {
      const [h] = await trx('transactions').insert({
        transaction_code: 'DRF-2', transaction_date: '2026-12-21', description: 'Draft 2',
        reference_type: 'adjustment', reference_id: null, status: 'draft',
      }).returning('id');
      await trx('ledger_entries').insert({
        transaction_id: h.id, account_id: 1, party_type: 'company', party_id: null, debit_amount: 200, credit_amount: 0,
      });
      await trx('ledger_entries').insert({
        transaction_id: h.id, account_id: 12, party_type: 'company', party_id: null, debit_amount: 0, credit_amount: 200,
      });
      return Number(h.id);
    });
    await expect(
      sim.runInTrx(async (trx) => {
        await trx('ledger_entries').where({ id: draft.lineId }).update({ transaction_id: draft2 });
      }),
    ).rejects.toThrow(/unbalanced/i);

    // Reversal creates a new balanced transaction while keeping original intact
    const rev = await sim.runInTrx((trx) =>
      reversePostedTransactionTransactional(
        { transaction_id: posted.id, reason: 'Duplicate posting test', entry_date: '2026-12-21', actor_user_id: 1 },
        trx,
      ),
    );
    expect(rev.id).not.toBe(posted.id);
    expect(sim.tables.transactions!.find((t) => Number(t.id) === rev.id)?.is_reversal).toBe(true);
  });
});
