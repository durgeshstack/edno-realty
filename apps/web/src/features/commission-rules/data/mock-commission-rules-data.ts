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
  switch (rule.commission_base_type) {
    case 'unit_price':
      return booking.listed_unit_price;
    case 'agreement_value':
      return booking.agreement_value;
    case 'agreement_plus_gst':
      return booking.agreement_value + booking.gst_amount;
    case 'agreement_minus_gst':
      return booking.agreement_value - booking.gst_amount;
    case 'agreement_minus_discount':
      return booking.agreement_value - booking.discount_amount;
    case 'custom_flat_amount':
      return rule.custom_commission_base ?? booking.agreement_value;
    default:
      return booking.agreement_value;
  }
}

export function validateSlabs(slabs: CommissionSlab[]): SlabValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (slabs.length === 0) {
    return { errors: ['Add at least one slab.'], warnings };
  }

  const sorted = [...slabs].sort((a, b) => a.min_units - b.min_units);
  const first = sorted[0]!;
  if (first.min_units !== 1) {
    warnings.push(`First slab starts at ${first.min_units} units instead of 1.`);
  }

  sorted.forEach((slab, idx) => {
    const label = `Slab #${idx + 1}`;
    if (!Number.isFinite(slab.min_units) || slab.min_units < 1) {
      errors.push(`${label}: Min units must be at least 1.`);
    }
    if (slab.max_units !== null && slab.max_units < slab.min_units) {
      errors.push(`${label}: Max units (${slab.max_units}) cannot be less than min units (${slab.min_units}).`);
    }
    if (slab.rate_percent < 0.1 || slab.rate_percent > 10) {
      errors.push(`${label}: Rate percent must be between 0.1% and 10%.`);
    }
    if (slab.flat_bonus_amount < 0) {
      errors.push(`${label}: Flat bonus cannot be negative.`);
    }
    if (slab.extra_rate_percent < 0) {
      errors.push(`${label}: Extra rate percent cannot be negative.`);
    }

    if (idx > 0) {
      const prev = sorted[idx - 1]!;
      if (prev.max_units === null) {
        errors.push(`${label}: Previous slab is unlimited (∞); cannot add another slab after it.`);
      } else if (slab.min_units <= prev.max_units) {
        errors.push(
          `${label}: Overlaps with previous slab (${prev.min_units}–${prev.max_units}). Next min must be ${prev.max_units + 1}.`,
        );
      } else if (slab.min_units > prev.max_units + 1) {
        warnings.push(
          `${label}: Gap detected between ${prev.max_units} and ${slab.min_units} units (expected ${prev.max_units + 1}).`,
        );
      }
    }
  });

  const last = sorted[sorted.length - 1]!;
  if (last.max_units !== null) {
    warnings.push('Last slab has a max unit cap; consider leaving it blank (∞) for unlimited units.');
  }

  return { errors, warnings };
}

export function dateRangesOverlap(
  aFrom: string,
  aTo: string | null,
  bFrom: string,
  bTo: string | null,
): boolean {
  const endA = aTo ?? '9999-12-31';
  const endB = bTo ?? '9999-12-31';
  return aFrom <= endB && bFrom <= endA;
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
  return (
    rules.find((r) => {
      if (excludeRuleId !== undefined && r.id === excludeRuleId) return false;
      if (!r.is_active) return false;
      if (r.project.id !== candidate.project_id) return false;
      if (r.partner_category !== candidate.partner_category) return false;
      return dateRangesOverlap(
        r.effective_from,
        r.effective_to,
        candidate.effective_from,
        candidate.effective_to,
      );
    }) ?? null
  );
}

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
): SimulationResult {
  const sortedSlabs = [...rule.slabs].sort((a, b) => a.min_units - b.min_units);
  const safeUnits = Math.max(0, Math.floor(unitsCount));
  const resolvedUnitBase =
    rule.commission_base_type === 'custom_flat_amount' && rule.custom_commission_base
      ? rule.custom_commission_base
      : Math.max(0, basePerUnit);
  const totalBase = safeUnits * resolvedUnitBase;
  const lowestRate = sortedSlabs[0]?.rate_percent ?? 0;

  let slabUnlocked: CommissionSlab | null = null;
  let baseCommission = 0;
  let flatBonus = 0;
  let extraRateBonus = 0;
  const incrementalBreakdown: SimulationResult['incremental_breakdown'] = [];

  if (safeUnits > 0 && sortedSlabs.length > 0) {
    slabUnlocked =
      sortedSlabs.find(
        (s) => safeUnits >= s.min_units && (s.max_units === null || safeUnits <= s.max_units),
      ) ?? sortedSlabs[sortedSlabs.length - 1]!;

    if (rule.slab_calculation_type === 'all_units') {
      baseCommission = (totalBase * slabUnlocked.rate_percent) / 100;
      flatBonus = slabUnlocked.flat_bonus_amount;
      extraRateBonus = (totalBase * slabUnlocked.extra_rate_percent) / 100;
    } else {
      for (const slab of sortedSlabs) {
        if (safeUnits < slab.min_units) break;
        const upper = slab.max_units === null ? safeUnits : Math.min(safeUnits, slab.max_units);
        const unitsInSlab = Math.max(0, upper - slab.min_units + 1);
        if (unitsInSlab <= 0) continue;

        const sliceBase = unitsInSlab * resolvedUnitBase;
        const sliceComm = (sliceBase * slab.rate_percent) / 100;
        const sliceExtra = (sliceBase * slab.extra_rate_percent) / 100;

        baseCommission += sliceComm;
        flatBonus += slab.flat_bonus_amount;
        extraRateBonus += sliceExtra;

        incrementalBreakdown.push({
          slab_label: slab.max_units === null ? `${slab.min_units}+` : `${slab.min_units}–${slab.max_units}`,
          units_in_slab: unitsInSlab,
          rate_percent: slab.rate_percent,
          base_amount: sliceBase,
          commission: sliceComm,
          flat_bonus: slab.flat_bonus_amount,
          extra_rate_bonus: sliceExtra,
        });
      }
    }
  }

  const totalCommission = baseCommission + flatBonus + extraRateBonus;
  const advancePerUnit = (resolvedUnitBase * lowestRate) / 100;
  const totalAdvance = advancePerUnit * safeUnits;
  const delta = totalCommission - totalAdvance;

  return {
    input: {
      units_count: safeUnits,
      base_per_unit: resolvedUnitBase,
      total_base_amount: totalBase,
    },
    applied_config: {
      commission_base_type: rule.commission_base_type,
      evaluation_period: rule.evaluation_period,
      slab_calculation_type: rule.slab_calculation_type,
    },
    calculation: {
      slab_unlocked: slabUnlocked,
      base_commission: baseCommission,
      flat_bonus: flatBonus,
      extra_rate_bonus: extraRateBonus,
      total_commission: totalCommission,
    },
    monthly_advance_simulation: {
      lowest_rate: lowestRate,
      advance_per_unit: advancePerUnit,
      total_advance: totalAdvance,
    },
    true_up_simulation: {
      due_total: totalCommission,
      already_advanced: totalAdvance,
      delta,
    },
    incremental_breakdown: incrementalBreakdown,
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
