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
} from '../types';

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

export const COMMISSION_PROJECTS_CATALOG: CommissionProjectRef[] = [];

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

export const INITIAL_COMMISSION_RULES: CommissionRule[] = [];

export const INITIAL_CAMPAIGN_BONUSES: CampaignBonus[] = [];

export const INITIAL_BUILDER_COMMISSIONS: BuilderCommissionConfig[] = [];

export const INITIAL_PROJECT_COMMISSION_OVERRIDES: ProjectCommissionOverride[] = [];

export const INITIAL_COMMISSION_SETTINGS: CommissionSettings = {
  default_evaluation_period: 'monthly',
  default_base_type: 'agreement_value',
  default_slab_calc_type: 'all_units',
  auto_calculate_on_confirm: true,
  clawback_window_days: 30,
};

export const INITIAL_COMMISSION_AUDIT_LOGS: CommissionAuditLog[] = [];
