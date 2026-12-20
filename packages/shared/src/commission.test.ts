import { describe, expect, it } from 'vitest';
import {
  calculateCommissionForPeriod,
  calculateMonthlyAdvance,
  calculateQuarterlyTrueUp,
  findOverlappingCommissionRule,
  findSlabForUnits,
  resolveActiveRuleForBooking,
  resolveCommissionBase,
  validateCommissionSlabs,
  type CampaignBonusRuleInput,
  type CommissionRuleCore,
  type CommissionSlabInput,
  type EligibleBookingSnapshot,
  type RuleOverlapRecord,
} from './commission.js';

const CANONICAL_SLABS: CommissionSlabInput[] = [
  { min_units: 1, max_units: 2, rate_percent: 1.0, flat_bonus_amount: 0, extra_rate_percent: 0 },
  { min_units: 3, max_units: 5, rate_percent: 1.25, flat_bonus_amount: 10000, extra_rate_percent: 0 },
  { min_units: 6, max_units: 10, rate_percent: 1.5, flat_bonus_amount: 25000, extra_rate_percent: 0 },
  { min_units: 11, max_units: 20, rate_percent: 1.75, flat_bonus_amount: 0, extra_rate_percent: 0.25 },
  { min_units: 21, max_units: null, rate_percent: 2.0, flat_bonus_amount: 50000, extra_rate_percent: 0.5 },
];

describe('Bug 1: Mutually exclusive, contiguous commission slabs', () => {
  it('accepts canonical ranges 1–2, 3–5, 6–10, 11–20, 21+ with zero errors or warnings', () => {
    const res = validateCommissionSlabs(CANONICAL_SLABS);
    expect(res.errors).toEqual([]);
    expect(res.warnings).toEqual([]);
  });

  it.each([
    [1, 1.0],
    [2, 1.0],
    [3, 1.25],
    [5, 1.25],
    [6, 1.5],
    [10, 1.5],
    [11, 1.75],
    [20, 1.75],
    [21, 2.0],
    [100, 2.0],
  ])('maps unit %i uniquely to rate %s%%', (units, expectedRate) => {
    const matched = findSlabForUnits(CANONICAL_SLABS, units);
    expect(matched).not.toBeNull();
    expect(matched?.rate_percent).toBe(expectedRate);
  });

  it('rejects old buggy 11–20 and 20+ overlap with a clear validation error', () => {
    const buggySlabs: CommissionSlabInput[] = [
      ...CANONICAL_SLABS.slice(0, 4),
      { min_units: 20, max_units: null, rate_percent: 2.0, flat_bonus_amount: 50000, extra_rate_percent: 0.5 },
    ];
    const validation = validateCommissionSlabs(buggySlabs);
    expect(validation.errors.some((e) => /Overlaps/i.test(e) && /21/.test(e))).toBe(true);
    expect(() => findSlabForUnits(buggySlabs, 20)).toThrow(/Ambiguous slab configuration/i);
  });

  it('rejects gaps, non-1 start, and intermediate unlimited slabs as hard errors', () => {
    const gapsAndBadStart = validateCommissionSlabs([
      { min_units: 2, max_units: 5, rate_percent: 1.0, flat_bonus_amount: 0, extra_rate_percent: 0 },
      { min_units: 7, max_units: null, rate_percent: 1.5, flat_bonus_amount: 0, extra_rate_percent: 0 },
    ]);
    expect(gapsAndBadStart.errors.some((e) => /start at unit 1/i.test(e))).toBe(true);
    expect(gapsAndBadStart.errors.some((e) => /Gap detected/i.test(e))).toBe(true);

    const midUnlimited = validateCommissionSlabs([
      { min_units: 1, max_units: null, rate_percent: 1.0, flat_bonus_amount: 0, extra_rate_percent: 0 },
      { min_units: 5, max_units: 10, rate_percent: 1.5, flat_bonus_amount: 0, extra_rate_percent: 0 },
    ]);
    expect(midUnlimited.errors.some((e) => /Only the final slab can have an unlimited maximum/i.test(e))).toBe(true);
  });

  it('warns when final slab is capped instead of unlimited', () => {
    const capped = validateCommissionSlabs([
      { min_units: 1, max_units: 10, rate_percent: 1.0, flat_bonus_amount: 0, extra_rate_percent: 0 },
    ]);
    expect(capped.errors).toEqual([]);
    expect(capped.warnings.some((w) => /caps at 10 units/i.test(w))).toBe(true);
  });
});

describe('Bug 2: Quarterly true-up formula & zero bonus double counting', () => {
  it('computes ₹1,35,000 + ₹75,000 bonuses - ₹90,000 advances = ₹1,20,000 payable true-up', () => {
    const result = calculateQuarterlyTrueUp({
      partner_id: 10,
      project_id: 25,
      period_year: 2026,
      period_quarter: 4,
      total_commission_base: 9000000,
      base_commission: 135000,
      slab_flat_bonus: 25000,
      slab_extra_bonus: 0,
      campaign_flat_bonus: 50000,
      campaign_extra_bonus: 0,
      advances_already_paid: 90000,
    });

    expect(result.total_commission_due).toBe(210000);
    expect(result.true_up_delta).toBe(120000);
    expect(result.true_up_action).toBe('payable');
    expect(result.idempotency_key).toBe('true_up:10:25:2026:Q4');

    const ledgerSum = result.ledger_entries.reduce((sum, e) => sum + e.amount, 0);
    expect(ledgerSum).toBe(120000);
    expect(result.ledger_entries.map((e) => e.entry_type)).toEqual([
      'quarterly_true_up',
      'slab_flat_bonus',
      'campaign_flat_bonus',
    ]);
  });

  it('produces zero true-up and NO ledger entries when due === advances', () => {
    const result = calculateQuarterlyTrueUp({
      partner_id: 10,
      project_id: 25,
      period_year: 2026,
      period_quarter: 4,
      total_commission_base: 10000000,
      base_commission: 100000,
      advances_already_paid: 100000,
    });
    expect(result.true_up_delta).toBe(0);
    expect(result.true_up_action).toBe('none');
    expect(result.ledger_entries).toHaveLength(0);
  });

  it('creates an explicit negative clawback adjustment when due < advances', () => {
    const result = calculateQuarterlyTrueUp({
      partner_id: 10,
      project_id: 25,
      period_year: 2026,
      period_quarter: 4,
      total_commission_base: 8000000,
      base_commission: 80000,
      advances_already_paid: 100000,
    });
    expect(result.true_up_delta).toBe(-20000);
    expect(result.true_up_action).toBe('recovery_adjustment');
    expect(result.ledger_entries).toHaveLength(1);
    expect(result.ledger_entries[0]?.entry_type).toBe('clawback');
    expect(result.ledger_entries[0]?.amount).toBe(-20000);
  });
});

describe('Bug 3: Consistent zero-overlap rule policy (incl. any category)', () => {
  const existingRules: RuleOverlapRecord[] = [
    {
      id: 1,
      rule_code: 'CR-2026-001',
      rule_name: 'GV Prof Q4',
      project_id: 25,
      partner_category: 'professional',
      effective_from: '2026-10-01',
      effective_to: '2026-12-31',
      is_active: true,
    },
  ];

  it('blocks same project + same category with overlapping dates', () => {
    const conflict = findOverlappingCommissionRule(existingRules, {
      project_id: 25,
      partner_category: 'professional',
      effective_from: '2026-12-31',
      effective_to: '2027-03-31',
    });
    expect(conflict?.rule_code).toBe('CR-2026-001');
  });

  it('allows adjacent non-overlapping dates starting the next day', () => {
    const conflict = findOverlappingCommissionRule(existingRules, {
      project_id: 25,
      partner_category: 'professional',
      effective_from: '2027-01-01',
      effective_to: '2027-03-31',
    });
    expect(conflict).toBeNull();
  });

  it('allows same project + different non-any category on same dates', () => {
    const conflict = findOverlappingCommissionRule(existingRules, {
      project_id: 25,
      partner_category: 'individual',
      effective_from: '2026-10-01',
      effective_to: '2026-12-31',
    });
    expect(conflict).toBeNull();
  });

  it('blocks partner_category="any" overlapping with "professional" or "individual"', () => {
    const conflictWithAny = findOverlappingCommissionRule(existingRules, {
      project_id: 25,
      partner_category: 'any',
      effective_from: '2026-11-01',
      effective_to: '2026-11-30',
    });
    expect(conflictWithAny?.rule_code).toBe('CR-2026-001');

    const anyExisting: RuleOverlapRecord[] = [
      { ...existingRules[0]!, partner_category: 'any' },
    ];
    expect(
      findOverlappingCommissionRule(anyExisting, {
        project_id: 25,
        partner_category: 'individual',
        effective_from: '2026-11-01',
        effective_to: '2026-11-30',
      }),
    ).not.toBeNull();
  });

  it('throws on ambiguous active matches rather than silently picking most recent effective_from', () => {
    const corrupted: RuleOverlapRecord[] = [
      existingRules[0]!,
      {
        id: 2,
        rule_code: 'CR-2026-002',
        rule_name: 'Corrupted Overlap',
        project_id: 25,
        partner_category: 'professional',
        effective_from: '2026-12-01',
        effective_to: '2026-12-31',
        is_active: true,
      },
    ];
    expect(() =>
      resolveActiveRuleForBooking(corrupted, {
        project_id: 25,
        partner_category: 'professional',
        booking_date: '2026-12-15',
      }),
    ).toThrow(/Rule overlap conflict/i);
  });
});

describe('Bug 4: Aggregate quarterly base vs single-booking advance & incremental', () => {
  const quarterlyAllUnitsRule: CommissionRuleCore = {
    commission_base_type: 'agreement_value',
    custom_commission_base: null,
    evaluation_period: 'quarterly',
    slab_calculation_type: 'all_units',
    slabs: CANONICAL_SLABS,
  };

  const festiveCampaign: CampaignBonusRuleInput = {
    id: 5,
    campaign_code: 'CMP-2026-001',
    name: 'December Festive Push',
    start_date: '2026-12-01',
    end_date: '2026-12-31',
    project_id: 25,
    partner_category: 'professional',
    property_type: null,
    min_units: 5,
    bonus_type: 'flat',
    bonus_value: 50000,
    applicability: 'once_per_partner',
    is_active: true,
  };

  it('matches the end-to-end 9-booking quarterly scenario (expected true-up ₹1,20,000)', () => {
    const bookings: EligibleBookingSnapshot[] = [
      ...Array.from({ length: 9 }, (_, i) => ({
        booking_id: i + 1,
        status: 'confirmed' as const,
        confirmed_at: `2026-12-${String(i + 1).padStart(2, '0')}T10:00:00Z`,
        commission_base_amount_snapshot: 1000000,
      })),
      // Cancelled booking MUST be excluded
      {
        booking_id: 99,
        status: 'cancelled',
        confirmed_at: '2026-12-15T10:00:00Z',
        commission_base_amount_snapshot: 1000000,
      },
    ];

    const period = calculateCommissionForPeriod({
      rule: quarterlyAllUnitsRule,
      bookings,
      campaigns: [festiveCampaign],
      project_id: 25,
      partner_category: 'professional',
    });

    expect(period.total_units).toBe(9);
    expect(period.ineligible_bookings_excluded).toBe(1);
    expect(period.total_commission_base).toBe(9000000);
    expect(period.selected_slab?.rate_percent).toBe(1.5);
    expect(period.base_commission).toBe(135000);
    expect(period.slab_flat_bonus).toBe(25000);
    expect(period.campaign_flat_bonus).toBe(50000);
    expect(period.total_commission_due).toBe(210000);

    const advancesPaid = bookings
      .filter((b) => b.status === 'confirmed')
      .reduce(
        (sum, b) => sum + calculateMonthlyAdvance(b.commission_base_amount_snapshot, CANONICAL_SLABS).advance_amount,
        0,
      );
    expect(advancesPaid).toBe(90000);

    const trueUp = calculateQuarterlyTrueUp({
      partner_id: 10,
      project_id: 25,
      period_year: 2026,
      period_quarter: 4,
      total_commission_base: period.total_commission_base,
      base_commission: period.base_commission,
      slab_flat_bonus: period.slab_flat_bonus,
      slab_extra_bonus: period.slab_extra_bonus,
      campaign_flat_bonus: period.campaign_flat_bonus,
      campaign_extra_bonus: period.campaign_extra_bonus,
      advances_already_paid: advancesPaid,
      applied_campaigns: period.applied_campaigns,
    });
    expect(trueUp.true_up_delta).toBe(120000);
    expect(trueUp.ledger_entries.reduce((s, e) => s + e.amount, 0)).toBe(120000);
  });

  it('allocates heterogeneous booking snapshots unit-by-unit in incremental mode', () => {
    const incrementalRule: CommissionRuleCore = {
      commission_base_type: 'agreement_value',
      custom_commission_base: null,
      evaluation_period: 'quarterly',
      slab_calculation_type: 'incremental',
      slabs: CANONICAL_SLABS,
    };

    const bookings: EligibleBookingSnapshot[] = [
      { booking_id: 1, status: 'confirmed', confirmed_at: '2026-10-01T10:00:00Z', commission_base_amount_snapshot: 1000000 }, // 1.00% = 10,000
      { booking_id: 2, status: 'confirmed', confirmed_at: '2026-10-02T10:00:00Z', commission_base_amount_snapshot: 2000000 }, // 1.00% = 20,000
      { booking_id: 3, status: 'confirmed', confirmed_at: '2026-10-03T10:00:00Z', commission_base_amount_snapshot: 4000000 }, // 1.25% = 50,000 + flat 10,000
    ];

    const res = calculateCommissionForPeriod({ rule: incrementalRule, bookings });
    expect(res.total_commission_base).toBe(7000000);
    expect(res.base_commission).toBe(80000);
    expect(res.slab_flat_bonus).toBe(10000);
    expect(res.total_commission_due).toBe(90000);
    expect(res.incremental_breakdown).toHaveLength(2);
  });

  it('enforces per-booking custom_flat_amount strictly', () => {
    const base = resolveCommissionBase(
      { listed_unit_price: 5000000, agreement_value: 4500000, gst_amount: 200000, discount_amount: 100000 },
      { commission_base_type: 'custom_flat_amount', custom_commission_base: 4000000 },
    );
    expect(base).toBe(4000000);
    expect(() =>
      resolveCommissionBase(
        { listed_unit_price: 5000000, agreement_value: 4500000, gst_amount: 200000, discount_amount: 100000 },
        { commission_base_type: 'custom_flat_amount', custom_commission_base: null },
      ),
    ).toThrow(/custom_commission_base/i);
  });
});
