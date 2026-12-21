import {
  calculateCommissionForPeriod,
  calculateMonthlyAdvance,
  calculateQuarterlyTrueUp,
  dateRangesOverlap as sharedDateRangesOverlap,
  findOverlappingCommissionRule,
  resolveCommissionBase as sharedResolveCommissionBase,
  validateCommissionSlabs,
  type CampaignBonusRuleInput,
  type EligibleBookingSnapshot,
} from '@real-estate/shared';
import type {
  BuilderCommissionConfig,
  CampaignBonus,
  CommissionAuditLog,
  CommissionBaseType,
  CommissionProjectRef,
  CommissionRule,
  CommissionRuleStatus,
  CommissionSettings,
  CommissionSlab,
  PartnerCategoryScope,
  ProjectCommissionOverride,
  SimulationResult,
  SlabValidationResult,
} from '../../types';

export const COMMISSION_BASE_TYPE_OPTIONS: Array<{
  value: CommissionBaseType;
  label: string;
  description: string;
}> = [
  {
    value: 'agreement_value',
    label: 'Agreement Value',
    description: 'Default signed agreement value',
  },
  {
    value: 'unit_price',
    label: 'Unit Price (Listed)',
    description: 'Listed unit base price',
  },
  {
    value: 'agreement_plus_gst',
    label: 'Agreement + GST',
    description: 'Agreement value inclusive of GST',
  },
  {
    value: 'agreement_minus_gst',
    label: 'Agreement − GST',
    description: 'Agreement value excluding GST',
  },
  {
    value: 'agreement_minus_discount',
    label: 'Agreement − Discount',
    description: 'Net agreement value after discounts',
  },
  {
    value: 'custom_flat_amount',
    label: 'Custom Flat Amount',
    description: 'Fixed ₹ base configured per rule',
  },
];

export const COMMISSION_PROJECTS_CATALOG: CommissionProjectRef[] = [
  {
    id: 25,
    project_code: 'PRJ0025',
    name: 'Green Valley Residency',
    city_name: 'Jaipur',
    builder_id: 1,
    builder_name: 'ABC Developers',
  },
  {
    id: 26,
    project_code: 'PRJ0026',
    name: 'Skyline Towers',
    city_name: 'Delhi',
    builder_id: 2,
    builder_name: 'XYZ Builders',
  },
  {
    id: 28,
    project_code: 'PRJ0028',
    name: 'Sunrise Villas',
    city_name: 'Jaipur',
    builder_id: 1,
    builder_name: 'ABC Developers',
  },
];

export const PROPERTY_TYPE_OPTIONS = [
  { value: 'all', label: 'All Property Types' },
  { value: '2 BHK', label: '2 BHK' },
  { value: '3 BHK', label: '3 BHK' },
  { value: '4 BHK Villa', label: '4 BHK Villa' },
  { value: 'Office Suite', label: 'Office Suite' },
];

export function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function formatISTDate(isoDate: string | null): string {
  if (!isoDate) return 'Ongoing';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

export function formatISTDateTime(iso: string): string {
  try {
    return `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso))} IST`;
  } catch {
    return iso;
  }
}

export function getBaseTypeLabel(type: CommissionBaseType): string {
  return COMMISSION_BASE_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type;
}

export function getRuleDisplayStatus(
  rule: Pick<CommissionRule, 'is_active' | 'effective_to'>,
  referenceDate = new Date().toISOString().slice(0, 10),
): CommissionRuleStatus {
  if (!rule.is_active) return 'inactive';
  if (rule.effective_to && rule.effective_to < referenceDate) return 'expired';
  return 'active';
}

export function resolveCommissionBase(
  booking: {
    listed_unit_price: number;
    agreement_value: number;
    gst_amount: number;
    discount_amount: number;
  },
  rule: Pick<CommissionRule, 'commission_base_type' | 'custom_commission_base'>,
): number {
  return sharedResolveCommissionBase(booking, rule);
}

export function validateSlabs(slabs: CommissionSlab[]): SlabValidationResult {
  return validateCommissionSlabs(slabs);
}

export function dateRangesOverlap(
  aFrom: string,
  aTo: string | null,
  bFrom: string,
  bTo: string | null,
): boolean {
  return sharedDateRangesOverlap(aFrom, aTo, bFrom, bTo);
}

export function findOverlappingRule(
  rules: CommissionRule[],
  candidate: {
    project_id: number;
    partner_category: PartnerCategoryScope;
    effective_from: string;
    effective_to: string | null;
  },
  excludeRuleId?: number,
): CommissionRule | null {
  const mapped = rules.map((r) => ({
    ...r,
    project_id: r.project.id,
  }));
  const conflict = findOverlappingCommissionRule(mapped, candidate, excludeRuleId);
  if (!conflict) return null;
  return rules.find((r) => r.id === conflict.id) ?? null;
}

/**
 * Simulator delegates 100% of calculation logic to `@real-estate/shared`
 * (`calculateCommissionForPeriod`, `calculateMonthlyAdvance`, `calculateQuarterlyTrueUp`).
 * Zero duplicate calculation logic between simulator and production.
 */
export function simulateCommissionRule(
  rule: Pick<
    CommissionRule,
    | 'commission_base_type'
    | 'custom_commission_base'
    | 'evaluation_period'
    | 'slab_calculation_type'
    | 'slabs'
  >,
  unitsCount: number,
  basePerUnit: number,
  options?: {
    campaigns?: CampaignBonusRuleInput[];
    project_id?: number;
    partner_category?: PartnerCategoryScope;
  },
): SimulationResult {
  const safeUnits = Math.max(0, Math.floor(unitsCount));
  const resolvedUnitBase =
    rule.commission_base_type === 'custom_flat_amount' && rule.custom_commission_base
      ? rule.custom_commission_base
      : Math.max(0, basePerUnit);

  const syntheticBookings: EligibleBookingSnapshot[] = Array.from(
    { length: safeUnits },
    (_, i) => ({
      booking_id: i + 1,
      status: 'confirmed',
      confirmed_at: `2026-12-${String(Math.min(28, i + 1)).padStart(2, '0')}T10:00:00Z`,
      commission_base_amount_snapshot: resolvedUnitBase,
    }),
  );

  const periodCalc = calculateCommissionForPeriod({
    rule,
    bookings: syntheticBookings,
    campaigns: options?.campaigns ?? [],
    project_id: options?.project_id,
    partner_category: options?.partner_category,
  });

  const advancePerUnitInfo = calculateMonthlyAdvance(resolvedUnitBase, rule.slabs);
  const totalAdvance = Math.round(advancePerUnitInfo.advance_amount * safeUnits * 100) / 100;

  const trueUp = calculateQuarterlyTrueUp({
    partner_id: 0,
    project_id: options?.project_id ?? 0,
    period_year: 2026,
    period_quarter: 4,
    total_commission_base: periodCalc.total_commission_base,
    base_commission: periodCalc.base_commission,
    slab_flat_bonus: periodCalc.slab_flat_bonus,
    slab_extra_bonus: periodCalc.slab_extra_bonus,
    campaign_flat_bonus: periodCalc.campaign_flat_bonus,
    campaign_extra_bonus: periodCalc.campaign_extra_bonus,
    advances_already_paid: totalAdvance,
    applied_campaigns: periodCalc.applied_campaigns,
  });

  const matchedSlabRecord = periodCalc.selected_slab
    ? rule.slabs.find(
        (s) =>
          s.min_units === periodCalc.selected_slab!.min_units &&
          s.max_units === periodCalc.selected_slab!.max_units,
      ) ?? null
    : null;

  return {
    input: {
      units_count: safeUnits,
      base_per_unit: resolvedUnitBase,
      total_base_amount: periodCalc.total_commission_base,
    },
    applied_config: {
      commission_base_type: rule.commission_base_type,
      evaluation_period: rule.evaluation_period,
      slab_calculation_type: rule.slab_calculation_type,
    },
    calculation: {
      slab_unlocked: matchedSlabRecord,
      base_commission: periodCalc.base_commission,
      flat_bonus: periodCalc.slab_flat_bonus,
      extra_rate_bonus: periodCalc.slab_extra_bonus,
      campaign_bonus_total: periodCalc.campaign_bonus_total,
      total_commission: periodCalc.total_commission_due,
    },
    monthly_advance_simulation: {
      lowest_rate: advancePerUnitInfo.lowest_rate,
      advance_per_unit: advancePerUnitInfo.advance_amount,
      total_advance: totalAdvance,
    },
    true_up_simulation: {
      due_total: trueUp.total_commission_due,
      already_advanced: trueUp.advances_already_paid,
      base_delta: trueUp.base_true_up_delta,
      delta: trueUp.true_up_delta,
      action: trueUp.true_up_action,
      ledger_entries: trueUp.ledger_entries,
    },
    incremental_breakdown: periodCalc.incremental_breakdown,
    applied_campaigns: periodCalc.applied_campaigns,
  };
}

export const INITIAL_COMMISSION_RULES: CommissionRule[] = [
  {
    id: 1,
    rule_code: 'CR-2026-001',
    rule_name: 'Green Valley — Professional (Q4 2026)',
    project: COMMISSION_PROJECTS_CATALOG[0]!,
    partner_category: 'professional',
    commission_base_type: 'agreement_value',
    custom_commission_base: null,
    evaluation_period: 'quarterly',
    slab_calculation_type: 'all_units',
    effective_from: '2026-10-01',
    effective_to: '2026-12-31',
    is_active: true,
    notes: 'Q4 2026 quarterly rule with monthly advance + quarterly true-up.',
    slabs: [
      { id: 1, min_units: 1, max_units: 2, rate_percent: 1.0, flat_bonus_amount: 0, extra_rate_percent: 0 },
      { id: 2, min_units: 3, max_units: 5, rate_percent: 1.25, flat_bonus_amount: 10000, extra_rate_percent: 0 },
      { id: 3, min_units: 6, max_units: 10, rate_percent: 1.5, flat_bonus_amount: 25000, extra_rate_percent: 0 },
      { id: 4, min_units: 11, max_units: 20, rate_percent: 1.75, flat_bonus_amount: 0, extra_rate_percent: 0.25 },
      { id: 5, min_units: 21, max_units: null, rate_percent: 2.0, flat_bonus_amount: 50000, extra_rate_percent: 0.5 },
    ],
    active_bookings_count: 9,
    calculated_commissions: 9,
    total_commission_amount: 135000,
    deactivated_by: null,
    deactivated_at: null,
    deactivation_reason: null,
    created_by: 'Super Admin',
    created_at: '2026-10-01T10:00:00Z',
    updated_at: '2026-12-20T09:00:00Z',
  },
  {
    id: 2,
    rule_code: 'CR-2026-002',
    rule_name: 'Skyline Towers — Professional Incremental',
    project: COMMISSION_PROJECTS_CATALOG[1]!,
    partner_category: 'professional',
    commission_base_type: 'agreement_minus_gst',
    custom_commission_base: null,
    evaluation_period: 'monthly',
    slab_calculation_type: 'incremental',
    effective_from: '2026-12-01',
    effective_to: null,
    is_active: true,
    notes: 'No bookings calculated yet — slabs editable.',
    slabs: [
      { id: 6, min_units: 1, max_units: 3, rate_percent: 1.25, flat_bonus_amount: 0, extra_rate_percent: 0 },
      { id: 7, min_units: 4, max_units: null, rate_percent: 1.75, flat_bonus_amount: 15000, extra_rate_percent: 0.25 },
    ],
    active_bookings_count: 0,
    calculated_commissions: 0,
    total_commission_amount: 0,
    deactivated_by: null,
    deactivated_at: null,
    deactivation_reason: null,
    created_by: 'Super Admin',
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
  },
  {
    id: 3,
    rule_code: 'CR-2026-003',
    rule_name: 'Green Valley — Individual Referral',
    project: COMMISSION_PROJECTS_CATALOG[0]!,
    partner_category: 'individual',
    commission_base_type: 'unit_price',
    custom_commission_base: null,
    evaluation_period: 'monthly',
    slab_calculation_type: 'all_units',
    effective_from: '2026-07-01',
    effective_to: '2026-09-30',
    is_active: true,
    notes: 'Q3 2026 rule — automatically expired after Sep 30.',
    slabs: [
      { id: 8, min_units: 1, max_units: null, rate_percent: 0.75, flat_bonus_amount: 5000, extra_rate_percent: 0 },
    ],
    active_bookings_count: 4,
    calculated_commissions: 4,
    total_commission_amount: 55000,
    deactivated_by: null,
    deactivated_at: null,
    deactivation_reason: null,
    created_by: 'Super Admin',
    created_at: '2026-07-01T10:00:00Z',
    updated_at: '2026-09-30T23:59:00Z',
  },
];

export const INITIAL_CAMPAIGN_BONUSES: CampaignBonus[] = [
  {
    id: 5,
    campaign_code: 'CMP-2026-001',
    name: 'December Festive Push',
    description: 'Flat ₹50,000 bonus if partner sells 5+ units in December.',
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
    deactivation_reason: null,
    created_by: 'Super Admin',
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
  },
  {
    id: 6,
    campaign_code: 'CMP-2026-002',
    name: '3BHK Special Accelerator',
    description: 'Extra 0.25% on every confirmed 3 BHK booking across Q4.',
    start_date: '2026-10-01',
    end_date: '2026-12-31',
    project_id: null,
    partner_category: null,
    property_type: '3 BHK',
    min_units: 0,
    bonus_type: 'extra_percent',
    bonus_value: 0.25,
    applicability: 'per_booking',
    is_active: true,
    deactivation_reason: null,
    created_by: 'Super Admin',
    created_at: '2026-10-01T10:00:00Z',
    updated_at: '2026-10-01T10:00:00Z',
  },
];

export const INITIAL_BUILDER_COMMISSIONS: BuilderCommissionConfig[] = [
  { builder_id: 1, builder_code: 'BLD0001', builder_name: 'ABC Developers', default_commission_percent: 3.5 },
  { builder_id: 2, builder_code: 'BLD0002', builder_name: 'XYZ Builders', default_commission_percent: 3.0 },
  { builder_id: 3, builder_code: 'BLD0003', builder_name: 'Surya Estates', default_commission_percent: 4.0 },
];

export const INITIAL_PROJECT_COMMISSION_OVERRIDES: ProjectCommissionOverride[] = [
  { project_id: 25, project_code: 'PRJ0025', project_name: 'Green Valley Residency', builder_id: 1, builder_commission_percent: 4.0 },
  { project_id: 26, project_code: 'PRJ0026', project_name: 'Skyline Towers', builder_id: 2, builder_commission_percent: null },
  { project_id: 28, project_code: 'PRJ0028', project_name: 'Sunrise Villas', builder_id: 1, builder_commission_percent: null },
];

export const INITIAL_COMMISSION_SETTINGS: CommissionSettings = {
  default_evaluation_period: 'monthly',
  default_base_type: 'agreement_value',
  default_slab_calc_type: 'all_units',
  auto_calculate_on_confirm: true,
  clawback_window_days: 30,
};

export const INITIAL_COMMISSION_AUDIT_LOGS: CommissionAuditLog[] = [
  {
    id: 'cal-1',
    entity_type: 'commission_rule',
    entity_id: 1,
    action: 'create',
    summary: 'Created CR-2026-001 (Green Valley — Professional Q4 2026, 5 slabs)',
    actor: 'Super Admin',
    timestamp: '2026-10-01T10:00:00Z',
  },
  {
    id: 'cal-2',
    entity_type: 'campaign_bonus',
    entity_id: 5,
    action: 'create',
    summary: 'Created campaign CMP-2026-001 (December Festive Push, flat ₹50,000)',
    actor: 'Super Admin',
    timestamp: '2026-12-01T10:00:00Z',
  },
];
