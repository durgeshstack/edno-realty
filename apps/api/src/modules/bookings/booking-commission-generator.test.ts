import type { Knex } from 'knex';
import { describe, expect, it, vi } from 'vitest';
import { generateCommissionsForConfirmedBooking } from './booking-commission-generator.js';

interface MockState {
  bookingRow?: Record<string, unknown>;
  existingBc?: Record<string, unknown>;
  existingPc?: Record<string, unknown>;
  partnerRow?: Record<string, unknown>;
  ruleRow?: Record<string, unknown>;
  slabRow?: Record<string, unknown>;
  settingsRows?: Array<{ key: string; value: unknown }>;
  insertedBc: Array<Record<string, unknown>>;
  insertedPc: Array<Record<string, unknown>>;
}

function makeTrx(state: MockState): Knex.Transaction {
  const fn = vi.fn((rawTable: string) => {
    const table = rawTable.split(/\s+/)[0];
    if (table === 'bookings') {
      const chain = {
        join: () => chain,
        leftJoin: () => chain,
        where: () => chain,
        select: () => chain,
        first: vi.fn(async () => state.bookingRow),
      };
      return chain;
    }
    if (table === 'settings') {
      return {
        whereIn: () => ({
          select: vi.fn(async () => state.settingsRows ?? []),
        }),
      };
    }
    if (table === 'builder_commissions') {
      return {
        where: () => ({ select: () => ({ first: vi.fn(async () => state.existingBc) }) }),
        insert: (row: Record<string, unknown>) => {
          state.insertedBc.push(row);
          return { returning: vi.fn(async () => [{ id: 101 }]) };
        },
      };
    }
    if (table === 'partner_commissions') {
      return {
        where: () => ({ select: () => ({ first: vi.fn(async () => state.existingPc) }) }),
        insert: (row: Record<string, unknown>) => {
          state.insertedPc.push(row);
          return { returning: vi.fn(async () => [{ id: 202 }]) };
        },
      };
    }
    if (table === 'partners') {
      return { where: () => ({ select: () => ({ first: vi.fn(async () => state.partnerRow) }) }) };
    }
    if (table === 'commission_rules') {
      const chain = {
        where: () => chain,
        orderByRaw: () => chain,
        orderBy: () => chain,
        first: vi.fn(async () => state.ruleRow),
      };
      return chain;
    }
    if (table === 'commission_slabs') {
      return { where: () => ({ orderBy: () => ({ first: vi.fn(async () => state.slabRow) }) }) };
    }
    throw new Error(`Unexpected table ${table}`);
  });
  return fn as unknown as Knex.Transaction;
}

describe('generateCommissionsForConfirmedBooking', () => {
  it('returns empty result when booking is missing', async () => {
    const state: MockState = { insertedBc: [], insertedPc: [] };
    const res = await generateCommissionsForConfirmedBooking(makeTrx(state), { bookingId: 999, entryBy: 1 });
    expect(res).toEqual({
      builder_commission_id: null,
      builder_commission_created: false,
      partner_commission_id: null,
      partner_commission_created: false,
    });
  });

  it('creates builder commission only for direct lead (no partner_commissions)', async () => {
    const state: MockState = {
      bookingRow: {
        id: 1,
        booking_code: 'BOOK-2026-0001',
        project_id: 2,
        lead_id: 1,
        booking_date: '2026-12-27',
        total_value: 4500000,
        agreement_value: 4000000,
        builder_id: 1,
        builder_commission_percent: 3,
        source_partner_id: null,
      },
      insertedBc: [],
      insertedPc: [],
    };
    const res = await generateCommissionsForConfirmedBooking(makeTrx(state), { bookingId: 1, entryBy: 6 });
    expect(res.builder_commission_created).toBe(true);
    expect(res.partner_commission_created).toBe(false);
    expect(state.insertedBc[0]?.expected_amount).toBe(120000);
    expect(state.insertedBc[0]?.base_amount_snapshot).toBe(4000000);
    expect(state.insertedPc).toHaveLength(0);
  });

  it('falls back to total_value and 0% when agreement_value is 0 and project % is null', async () => {
    const state: MockState = {
      bookingRow: {
        id: 2,
        booking_code: 'BOOK-2026-0002',
        project_id: 2,
        lead_id: 1,
        booking_date: '2026-12-27',
        total_value: 5000000,
        agreement_value: 0,
        builder_id: 1,
        builder_commission_percent: null,
        source_partner_id: null,
      },
      insertedBc: [],
      insertedPc: [],
    };
    await generateCommissionsForConfirmedBooking(makeTrx(state), { bookingId: 2, entryBy: 6 });
    expect(state.insertedBc[0]?.base_amount_snapshot).toBe(5000000);
    expect(state.insertedBc[0]?.expected_amount).toBe(0);
    expect(String(state.insertedBc[0]?.notes)).toContain('not configured');
  });

  it('is idempotent when builder_commissions already exists', async () => {
    const state: MockState = {
      bookingRow: {
        id: 1,
        booking_code: 'BOOK-2026-0001',
        project_id: 2,
        lead_id: 1,
        booking_date: '2026-12-27',
        total_value: 4500000,
        agreement_value: 4000000,
        builder_id: 1,
        builder_commission_percent: 3,
        source_partner_id: null,
      },
      existingBc: { id: 55 },
      insertedBc: [],
      insertedPc: [],
    };
    const res = await generateCommissionsForConfirmedBooking(makeTrx(state), { bookingId: 1, entryBy: 6 });
    expect(res.builder_commission_id).toBe(55);
    expect(res.builder_commission_created).toBe(false);
    expect(state.insertedBc).toHaveLength(0);
  });

  it('creates both builder and partner commissions with bonuses for partner-referred booking', async () => {
    const state: MockState = {
      bookingRow: {
        id: 3,
        booking_code: 'BOOK-2026-0003',
        project_id: 2,
        lead_id: 10,
        booking_date: '2026-12-27',
        total_value: 4500000,
        agreement_value: 4000000,
        builder_id: 1,
        builder_commission_percent: 3,
        source_partner_id: 9,
      },
      partnerRow: { id: 9, category: 'gold' },
      ruleRow: {
        id: 7,
        rule_code: 'RULE-01',
        commission_base_type: 'agreement_value',
        evaluation_period: 'monthly',
        slab_calculation_type: 'all_units',
      },
      slabRow: {
        id: 12,
        rate_percent: 1.5,
        flat_bonus_amount: 10000,
        extra_rate_percent: 0.25,
      },
      insertedBc: [],
      insertedPc: [],
    };
    const res = await generateCommissionsForConfirmedBooking(makeTrx(state), { bookingId: 3, entryBy: 6 });
    expect(res.builder_commission_created).toBe(true);
    expect(res.partner_commission_created).toBe(true);
    expect(state.insertedPc[0]?.base_commission_amount).toBe(60000);
    expect(state.insertedPc[0]?.extra_rate_bonus_amount).toBe(10000);
    expect(state.insertedPc[0]?.flat_bonus_amount).toBe(10000);
    expect(state.insertedPc[0]?.total_amount).toBe(80000);
    expect(state.insertedPc[0]?.builder_commission_id).toBe(101);
  });

  it('skips partner_commissions safely when no active rule exists', async () => {
    const state: MockState = {
      bookingRow: {
        id: 4,
        booking_code: 'BOOK-2026-0004',
        project_id: 2,
        lead_id: 11,
        booking_date: '2026-12-27',
        total_value: 4500000,
        agreement_value: 4000000,
        builder_id: 1,
        builder_commission_percent: 3,
        source_partner_id: 9,
      },
      partnerRow: { id: 9, category: 'silver' },
      ruleRow: undefined,
      insertedBc: [],
      insertedPc: [],
    };
    const res = await generateCommissionsForConfirmedBooking(makeTrx(state), { bookingId: 4, entryBy: 6 });
    expect(res.builder_commission_created).toBe(true);
    expect(res.partner_commission_created).toBe(false);
    expect(state.insertedPc).toHaveLength(0);
  });

  it('uses unit_commission_percent override over project default', async () => {
    const state: MockState = {
      bookingRow: {
        id: 10,
        booking_code: 'BOOK-UNIT-PCT',
        project_id: 2,
        builder_id: 1,
        booking_date: '2026-12-27',
        total_value: 5000000,
        agreement_value: 4000000,
        builder_commission_percent: 2,
        unit_commission_percent: 3.5,
        unit_commission_flat_amount: null,
        source_partner_id: null,
      },
      insertedBc: [],
      insertedPc: [],
    };
    await generateCommissionsForConfirmedBooking(makeTrx(state), { bookingId: 10, entryBy: 1 });
    expect(state.insertedBc[0]?.expected_amount).toBe(140000);
    expect(state.insertedBc[0]?.builder_commission_percent).toBe(3.5);
    expect(state.insertedBc[0]?.commission_source).toBe('unit_percent_override');
  });

  it('uses unit_commission_flat_amount override with highest priority', async () => {
    const state: MockState = {
      bookingRow: {
        id: 11,
        booking_code: 'BOOK-UNIT-FLAT',
        project_id: 2,
        builder_id: 1,
        booking_date: '2026-12-27',
        total_value: 5000000,
        agreement_value: 4000000,
        builder_commission_percent: 2,
        unit_commission_percent: 3.5,
        unit_commission_flat_amount: 150000,
        source_partner_id: null,
      },
      insertedBc: [],
      insertedPc: [],
    };
    await generateCommissionsForConfirmedBooking(makeTrx(state), { bookingId: 11, entryBy: 1 });
    expect(state.insertedBc[0]?.expected_amount).toBe(150000);
    expect(state.insertedBc[0]?.commission_source).toBe('unit_flat_override');
  });
});
