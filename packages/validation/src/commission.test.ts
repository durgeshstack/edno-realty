import { describe, expect, it } from 'vitest';
import {
  createCommissionRuleSchema,
  updateCommissionRuleSchema,
} from './commission.js';

describe('Commission Zod validation schemas', () => {
  it('accepts valid canonical mutually exclusive slabs', () => {
    const parsed = createCommissionRuleSchema.safeParse({
      rule_name: 'Valid Q4 Rule',
      project_id: 25,
      partner_category: 'professional',
      commission_base_type: 'agreement_value',
      evaluation_period: 'quarterly',
      slab_calculation_type: 'all_units',
      effective_from: '2026-10-01',
      effective_to: '2026-12-31',
      slabs: [
        { min_units: 1, max_units: 2, rate_percent: 1.0, flat_bonus_amount: 0, extra_rate_percent: 0 },
        { min_units: 3, max_units: 5, rate_percent: 1.25, flat_bonus_amount: 10000, extra_rate_percent: 0 },
        { min_units: 6, max_units: 10, rate_percent: 1.5, flat_bonus_amount: 25000, extra_rate_percent: 0 },
        { min_units: 11, max_units: 20, rate_percent: 1.75, flat_bonus_amount: 0, extra_rate_percent: 0.25 },
        { min_units: 21, max_units: null, rate_percent: 2.0, flat_bonus_amount: 50000, extra_rate_percent: 0.5 },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects overlapping 11–20 and 20+ slabs and gaps', () => {
    const overlap = createCommissionRuleSchema.safeParse({
      rule_name: 'Overlap Slabs',
      project_id: 25,
      partner_category: 'professional',
      commission_base_type: 'agreement_value',
      evaluation_period: 'quarterly',
      slab_calculation_type: 'all_units',
      effective_from: '2026-10-01',
      slabs: [
        { min_units: 1, max_units: 20, rate_percent: 1.5, flat_bonus_amount: 0, extra_rate_percent: 0 },
        { min_units: 20, max_units: null, rate_percent: 2.0, flat_bonus_amount: 0, extra_rate_percent: 0 },
      ],
    });
    expect(overlap.success).toBe(false);

    const gap = createCommissionRuleSchema.safeParse({
      rule_name: 'Gap Slabs',
      project_id: 25,
      partner_category: 'professional',
      commission_base_type: 'agreement_value',
      evaluation_period: 'quarterly',
      slab_calculation_type: 'all_units',
      effective_from: '2026-10-01',
      slabs: [
        { min_units: 1, max_units: 5, rate_percent: 1.0, flat_bonus_amount: 0, extra_rate_percent: 0 },
        { min_units: 7, max_units: null, rate_percent: 1.5, flat_bonus_amount: 0, extra_rate_percent: 0 },
      ],
    });
    expect(gap.success).toBe(false);
  });

  it('rejects locked structural fields in updateCommissionRuleSchema', () => {
    const res = updateCommissionRuleSchema.safeParse({
      rule_name: 'Attempt Edit Locked',
      commission_base_type: 'unit_price',
    });
    expect(res.success).toBe(false);
  });
});
