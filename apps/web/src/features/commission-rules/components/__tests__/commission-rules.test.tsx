import { render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getRuleDisplayStatus,
  resolveCommissionBase,
  simulateCommissionRule,
  validateSlabs,
} from '../../data/mock-commission-rules-data';
import { useCommissionRulesStore } from '../../stores/commission-rules-store';

vi.mock('../../data/mock-commission-rules-data', () => import('./fixtures'));
import { CampaignBonusesPage } from '../campaign-bonuses-page';
import { CommissionRuleDetailPage } from '../commission-rule-detail-page';
import { CommissionRuleEditorPage } from '../commission-rule-editor-page';
import { CommissionRulesListPage } from '../commission-rules-list-page';
import { CommissionSettingsPage } from '../commission-settings-page';

const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
  }
});

beforeEach(() => {
  useCommissionRulesStore.getState().resetDemoData();
  mockPush.mockClear();
});

describe('Commission base resolver & validators (Gaps #2, #3, #4)', () => {
  const sampleBooking = {
    listed_unit_price: 5000000,
    agreement_value: 4500000,
    gst_amount: 225000,
    discount_amount: 100000,
  };

  it('resolves all 6 commission base types accurately', () => {
    expect(resolveCommissionBase(sampleBooking, { commission_base_type: 'unit_price', custom_commission_base: null })).toBe(5000000);
    expect(resolveCommissionBase(sampleBooking, { commission_base_type: 'agreement_value', custom_commission_base: null })).toBe(4500000);
    expect(resolveCommissionBase(sampleBooking, { commission_base_type: 'agreement_plus_gst', custom_commission_base: null })).toBe(4725000);
    expect(resolveCommissionBase(sampleBooking, { commission_base_type: 'agreement_minus_gst', custom_commission_base: null })).toBe(4275000);
    expect(resolveCommissionBase(sampleBooking, { commission_base_type: 'agreement_minus_discount', custom_commission_base: null })).toBe(4400000);
    expect(resolveCommissionBase(sampleBooking, { commission_base_type: 'custom_flat_amount', custom_commission_base: 4000000 })).toBe(4000000);
  });

  it('validates slab overlaps, rate range, and soft warnings', () => {
    const overlap = validateSlabs([
      { id: 1, min_units: 1, max_units: 5, rate_percent: 1.0, flat_bonus_amount: 0, extra_rate_percent: 0 },
      { id: 2, min_units: 5, max_units: null, rate_percent: 1.5, flat_bonus_amount: 0, extra_rate_percent: 0 },
    ]);
    expect(overlap.errors.length).toBeGreaterThan(0);

    const invalid = validateSlabs([
      { id: 1, min_units: 2, max_units: 5, rate_percent: 1.0, flat_bonus_amount: 0, extra_rate_percent: 0 },
      { id: 2, min_units: 7, max_units: 10, rate_percent: 1.5, flat_bonus_amount: 0, extra_rate_percent: 0 },
    ]);
    expect(invalid.errors.length).toBe(2); // starts != 1 and gap are hard errors
    expect(invalid.warnings.length).toBe(1); // capped last slab is warning
  });

  it('simulates all_units quarterly advance + true-up delta accurately (§8.8)', () => {
    const rule = useCommissionRulesStore.getState().rules.find((r) => r.id === 1)!;
    const sim = simulateCommissionRule(rule, 5, 1000000);
    expect(sim.calculation.base_commission).toBe(62500);
    expect(sim.calculation.flat_bonus).toBe(10000);
    expect(sim.calculation.total_commission).toBe(72500);
    expect(sim.monthly_advance_simulation.total_advance).toBe(50000);
    expect(sim.true_up_simulation.delta).toBe(22500);
  });

  it('simulates incremental slab calculation accurately', () => {
    const rule = useCommissionRulesStore.getState().rules.find((r) => r.id === 2)!;
    const sim = simulateCommissionRule(rule, 5, 1000000);
    // 3 units @ 1.25% = 37,500; 2 units @ 1.75% = 35,000 + flat 15,000 + extra 0.25% (5,000) = 55,000
    expect(sim.calculation.base_commission).toBe(72500);
    expect(sim.calculation.flat_bonus).toBe(15000);
    expect(sim.calculation.extra_rate_bonus).toBe(5000);
    expect(sim.calculation.total_commission).toBe(92500);
    expect(sim.incremental_breakdown).toHaveLength(2);
  });

  it('detects expired rules based on effective_to', () => {
    const expiredRule = useCommissionRulesStore.getState().rules.find((r) => r.id === 3)!;
    expect(getRuleDisplayStatus(expiredRule, '2026-12-20')).toBe('expired');
  });
});

describe('Commission rules store mutations', () => {
  it('blocks overlapping active rules for same project + category AND any category', () => {
    const res = useCommissionRulesStore.getState().createRule({
      rule_name: 'Overlap Attempt',
      project_id: 25,
      partner_category: 'professional',
      commission_base_type: 'agreement_value',
      custom_commission_base: null,
      evaluation_period: 'quarterly',
      slab_calculation_type: 'all_units',
      effective_from: '2026-11-01',
      effective_to: '2026-12-31',
      notes: '',
      slabs: [{ min_units: 1, max_units: null, rate_percent: 1.5, flat_bonus_amount: 0, extra_rate_percent: 0 }],
    });
    expect(res.ok).toBe(false);
    expect(res.overlappingRule?.rule_code).toBe('CR-2026-001');

    const anyConflict = useCommissionRulesStore.getState().createRule({
      rule_name: 'Any Overlap Attempt',
      project_id: 25,
      partner_category: 'any',
      commission_base_type: 'agreement_value',
      custom_commission_base: null,
      evaluation_period: 'quarterly',
      slab_calculation_type: 'all_units',
      effective_from: '2026-12-15',
      effective_to: '2027-01-15',
      notes: '',
      slabs: [{ min_units: 1, max_units: null, rate_percent: 1.5, flat_bonus_amount: 0, extra_rate_percent: 0 }],
    });
    expect(anyConflict.ok).toBe(false);
    expect(anyConflict.overlappingRule?.rule_code).toBe('CR-2026-001');
  });

  it('validates effective_to overlap when updating an existing rule', () => {
    const cloned = useCommissionRulesStore.getState().cloneRule(1, {
      rule_name: 'Q1 2027',
      effective_from: '2027-01-01',
      effective_to: '2027-03-31',
    });
    expect(cloned.ok).toBe(true);

    // Extending CR-2026-001 into 2027-01-10 MUST fail overlap validation
    const badExtend = useCommissionRulesStore.getState().updateRule(1, {
      rule_name: 'Green Valley — Professional (Extended)',
      effective_to: '2027-01-10',
      notes: '',
    });
    expect(badExtend.ok).toBe(false);
  });

  it('blocks slab edits on applied rules and allows cloning with non-overlapping dates', () => {
    const blocked = useCommissionRulesStore.getState().updateRule(1, {
      rule_name: 'Updated Name',
      effective_to: '2026-12-31',
      notes: '',
      slabs: [{ min_units: 1, max_units: null, rate_percent: 2.0, flat_bonus_amount: 0, extra_rate_percent: 0 }],
    });
    expect(blocked.ok).toBe(false);

    const cloned = useCommissionRulesStore.getState().cloneRule(1, {
      rule_name: 'Green Valley — Professional (Q1 2027)',
      effective_from: '2027-01-01',
      effective_to: '2027-03-31',
    });
    expect(cloned.ok).toBe(true);
    expect(cloned.createdId).toBeDefined();
  });

  it('validates builder commission % range (0.1–10)', () => {
    expect(useCommissionRulesStore.getState().updateProjectBuilderCommission(25, 12).ok).toBe(false);
    expect(useCommissionRulesStore.getState().updateProjectBuilderCommission(25, 4.5).ok).toBe(true);
  });

  it('warns when once_per_partner campaign has min_units = 0', () => {
    const res = useCommissionRulesStore.getState().createCampaign({
      name: 'No Min Campaign',
      description: '',
      start_date: '2027-01-01',
      end_date: '2027-01-31',
      project_id: null,
      partner_category: null,
      property_type: null,
      min_units: 0,
      bonus_type: 'flat',
      bonus_value: 25000,
      applicability: 'once_per_partner',
    });
    expect(res.ok).toBe(true);
    expect(res.warnings?.length).toBeGreaterThan(0);
  });
});

describe('Commission rules UI screens', () => {
  it('renders CommissionRulesListPage with CR-2026-001', () => {
    render(<CommissionRulesListPage />);
    expect(screen.getByText('Commission Rules')).toBeInTheDocument();
    expect(screen.getByText(/CR-2026-001/)).toBeInTheDocument();
  });

  it('renders CommissionRuleEditorPage in create mode', () => {
    render(<CommissionRuleEditorPage />);
    expect(screen.getByText('Create Commission Rule')).toBeInTheDocument();
    expect(screen.getByText('Commission Slabs & Bonuses')).toBeInTheDocument();
  });

  it('renders CommissionRuleDetailPage with applicable campaign', () => {
    render(<CommissionRuleDetailPage ruleId={1} />);
    expect(screen.getByText(/December Festive Push/)).toBeInTheDocument();
    expect(screen.getByText(/4\.00%/)).toBeInTheDocument();
  });

  it('renders CampaignBonusesPage and CommissionSettingsPage', () => {
    const { rerender } = render(<CampaignBonusesPage />);
    expect(screen.getByText('Campaign Bonuses')).toBeInTheDocument();
    expect(screen.getByText('December Festive Push')).toBeInTheDocument();

    rerender(<CommissionSettingsPage />);
    expect(screen.getByText('Commission Settings & Builder Rates')).toBeInTheDocument();
    expect(screen.getByText('Global Defaults')).toBeInTheDocument();
  });
});
