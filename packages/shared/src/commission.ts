/**
 * Shared Commission Rule Calculation & Validation Engine (Responsibility #12)
 *
 * Single source of truth used identically by:
 * - Frontend simulator & rule editor (`@real-estate/web`)
 * - Shared Zod validation schemas (`@real-estate/validation`)
 * - Backend API, cron jobs, and ledger true-up processor (`@real-estate/api`)
 *
 * Design guarantees:
 * 1. Bug 1 Fix: Slabs are strictly mutually exclusive, integer-bounded,
 *    contiguous (no overlaps and no gaps), start at unit 1, and only the
 *    final slab may have `max_units = null` (unlimited).
 * 2. Bug 2 Fix: Single unambiguous quarterly true-up formula with zero
 *    bonus double counting:
 *      total_commission_due = base_commission + slab_flat_bonus + slab_extra_bonus + campaign_flat_bonus + campaign_extra_bonus
 *      true_up_delta        = total_commission_due - advances_already_paid
 *    Zero delta produces no ledger entry; negative delta produces an explicit
 *    recovery/adjustment entry (never silently discarded).
 * 3. Bug 3 Fix: Zero-overlap active rule policy. Adjacent ranges are allowed;
 *    overlapping dates for conflicting categories (including `'any'` vs
 *    `'professional'` / `'individual'`) are strictly forbidden.
 *    Contradictory "most recent effective_from wins" rule is eliminated.
 * 4. Bug 4 Fix: Quarterly `all_units` base commission uses the AGGREGATE
 *    `SUM(commission_base_amount_snapshot)` across eligible confirmed bookings.
 *    Monthly advances use the SINGLE booking's commission base snapshot ×
 *    lowest slab rate. Incremental calculation walks bookings unit-by-unit.
 *    `custom_flat_amount` is defined as **per booking** (1 booking = 1 unique unit).
 */

export type PartnerCategoryScope = 'professional' | 'individual' | 'any';

export type CommissionBaseType =
  | 'agreement_value'
  | 'unit_price'
  | 'agreement_plus_gst'
  | 'agreement_minus_gst'
  | 'agreement_minus_discount'
  | 'custom_flat_amount';

export type EvaluationPeriod = 'monthly' | 'quarterly';

export type SlabCalculationType = 'all_units' | 'incremental';

export type CampaignBonusType = 'flat' | 'extra_percent';

export type CampaignApplicability = 'per_booking' | 'once_per_partner';

export type CommissionLedgerEntryType =
  | 'monthly_advance'
  | 'quarterly_true_up'
  | 'base_commission'
  | 'slab_flat_bonus'
  | 'extra_rate_bonus'
  | 'campaign_flat_bonus'
  | 'campaign_extra_rate'
  | 'reversal'
  | 'clawback';

export interface CommissionSlabInput {
  min_units: number;
  max_units: number | null;
  rate_percent: number;
  flat_bonus_amount: number;
  extra_rate_percent: number;
}

export interface CommissionRuleCore {
  commission_base_type: CommissionBaseType;
  custom_commission_base: number | null;
  evaluation_period: EvaluationPeriod;
  slab_calculation_type: SlabCalculationType;
  slabs: readonly CommissionSlabInput[];
}

export interface CommissionBookingAmounts {
  listed_unit_price: number;
  agreement_value: number;
  gst_amount: number;
  discount_amount: number;
}

export interface EligibleBookingSnapshot {
  booking_id: number;
  status: 'pending' | 'builder_confirmed' | 'crm_verified' | 'confirmed' | 'rejected' | 'cancelled' | 'auto_cancelled';
  confirmed_at: string;
  property_type?: string | null;
  /**
   * Frozen commission base amount captured at booking confirmation.
   * When present, historical recalculation uses this snapshot rather than live booking fields.
   */
  commission_base_amount_snapshot: number;
}

export interface CampaignBonusRuleInput {
  id: number;
  campaign_code: string;
  name: string;
  start_date: string;
  end_date: string;
  project_id: number | null;
  partner_category: PartnerCategoryScope | null;
  property_type: string | null;
  min_units: number;
  bonus_type: CampaignBonusType;
  bonus_value: number;
  applicability: CampaignApplicability;
  is_active: boolean;
}

export interface SlabValidationResult {
  errors: string[];
  warnings: string[];
}

export interface RuleOverlapCandidate {
  project_id: number;
  partner_category: PartnerCategoryScope;
  effective_from: string;
  effective_to: string | null;
}

export interface RuleOverlapRecord {
  id: number;
  rule_code: string;
  rule_name: string;
  project_id: number;
  partner_category: PartnerCategoryScope;
  effective_from: string;
  effective_to: string | null;
  is_active: boolean;
}

export interface IncrementalSlabBreakdownItem {
  slab_label: string;
  min_units: number;
  max_units: number | null;
  units_in_slab: number;
  rate_percent: number;
  extra_rate_percent: number;
  base_amount: number;
  commission: number;
  flat_bonus: number;
  extra_rate_bonus: number;
}

export interface CampaignBonusAppliedItem {
  campaign_id: number;
  campaign_code: string;
  name: string;
  bonus_type: CampaignBonusType;
  applicability: CampaignApplicability;
  amount: number;
  bookings_matched: number;
}

export interface CommissionPeriodCalculation {
  total_units: number;
  ineligible_bookings_excluded: number;
  total_commission_base: number;
  selected_slab: CommissionSlabInput | null;
  lowest_slab_rate: number;
  base_commission: number;
  slab_flat_bonus: number;
  slab_extra_bonus: number;
  campaign_flat_bonus: number;
  campaign_extra_bonus: number;
  campaign_bonus_total: number;
  total_commission_due: number;
  incremental_breakdown: IncrementalSlabBreakdownItem[];
  applied_campaigns: CampaignBonusAppliedItem[];
}

export interface QuarterlyTrueUpLedgerEntry {
  idempotency_key: string;
  entry_type: CommissionLedgerEntryType;
  amount: number;
  base_amount: number;
  rate_applied: number | null;
  campaign_id: number | null;
  notes: string;
}

export type TrueUpAction = 'payable' | 'none' | 'recovery_adjustment';

export interface QuarterlyTrueUpResult {
  idempotency_key: string;
  base_commission: number;
  slab_flat_bonus: number;
  slab_extra_bonus: number;
  campaign_flat_bonus: number;
  campaign_extra_bonus: number;
  campaign_bonus_total: number;
  total_commission_due: number;
  advances_already_paid: number;
  base_true_up_delta: number;
  true_up_delta: number;
  true_up_action: TrueUpAction;
  ledger_entries: QuarterlyTrueUpLedgerEntry[];
}

/**
 * Rounds INR currency amounts deterministically to 2 decimal places.
 */
export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Resolves the commission base for a **single booking** (per booking = per unit,
 * because each booking references a unique unit).
 *
 * NOTE: `custom_flat_amount` is explicitly **per booking** (not per quarter total).
 */
export function resolveCommissionBase(
  booking: CommissionBookingAmounts,
  rule: Pick<CommissionRuleCore, 'commission_base_type' | 'custom_commission_base'>,
): number {
  switch (rule.commission_base_type) {
    case 'unit_price':
      return roundCurrency(booking.listed_unit_price);
    case 'agreement_value':
      return roundCurrency(booking.agreement_value);
    case 'agreement_plus_gst':
      return roundCurrency(booking.agreement_value + booking.gst_amount);
    case 'agreement_minus_gst':
      return roundCurrency(booking.agreement_value - booking.gst_amount);
    case 'agreement_minus_discount':
      return roundCurrency(booking.agreement_value - booking.discount_amount);
    case 'custom_flat_amount': {
      if (rule.custom_commission_base === null || rule.custom_commission_base <= 0) {
        throw new Error('custom_commission_base must be a positive amount when commission_base_type is custom_flat_amount.');
      }
      return roundCurrency(rule.custom_commission_base);
    }
    default:
      return roundCurrency(booking.agreement_value);
  }
}

/**
 * Formats a slab unit range cleanly for error messages and UI display.
 */
export function formatSlabRange(slab: Pick<CommissionSlabInput, 'min_units' | 'max_units'>): string {
  return slab.max_units === null ? `${slab.min_units}+` : `${slab.min_units}–${slab.max_units}`;
}

/**
 * Bug 1 Fix: Strict slab validation enforcing:
 * - At least 1 slab
 * - Integer unit bounds (`min_units >= 1`, `max_units >= min_units`)
 * - First slab MUST start at unit 1
 * - Only the final slab may have `max_units = null` (unlimited)
 * - Strictly mutually exclusive & contiguous (`next.min_units === prev.max_units + 1`):
 *   BOTH overlaps AND gaps are hard errors.
 * - Rates in [0.1, 10], bonuses >= 0
 */
export function validateCommissionSlabs(slabs: readonly CommissionSlabInput[]): SlabValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (slabs.length === 0) {
    return { errors: ['Add at least one commission slab.'], warnings };
  }

  // Sort by min_units (tie-break: finite before null so anomalies surface cleanly)
  const sorted = [...slabs].sort((a, b) => {
    if (a.min_units !== b.min_units) return a.min_units - b.min_units;
    const maxA = a.max_units ?? Number.POSITIVE_INFINITY;
    const maxB = b.max_units ?? Number.POSITIVE_INFINITY;
    return maxA - maxB;
  });

  const first = sorted[0]!;
  if (first.min_units !== 1) {
    errors.push(`First slab must start at unit 1 (found ${first.min_units}).`);
  }

  sorted.forEach((slab, idx) => {
    const label = `Slab #${idx + 1} (${formatSlabRange(slab)})`;
    const isLast = idx === sorted.length - 1;

    if (!Number.isInteger(slab.min_units) || slab.min_units < 1) {
      errors.push(`${label}: min_units must be an integer >= 1.`);
    }
    if (slab.max_units !== null) {
      if (!Number.isInteger(slab.max_units)) {
        errors.push(`${label}: max_units must be an integer or null (unlimited).`);
      } else if (slab.max_units < slab.min_units) {
        errors.push(`${label}: max_units (${slab.max_units}) cannot be less than min_units (${slab.min_units}).`);
      }
    } else if (!isLast) {
      errors.push(`${label}: Only the final slab can have an unlimited maximum (max_units = null).`);
    }

    if (!Number.isFinite(slab.rate_percent) || slab.rate_percent < 0.1 || slab.rate_percent > 10) {
      errors.push(`${label}: rate_percent must be between 0.1% and 10%.`);
    }
    if (!Number.isFinite(slab.flat_bonus_amount) || slab.flat_bonus_amount < 0) {
      errors.push(`${label}: flat_bonus_amount cannot be negative.`);
    }
    if (!Number.isFinite(slab.extra_rate_percent) || slab.extra_rate_percent < 0) {
      errors.push(`${label}: extra_rate_percent cannot be negative.`);
    }

    if (idx > 0) {
      const prev = sorted[idx - 1]!;
      if (prev.max_units === null) {
        errors.push(`${label}: Overlaps with previous unlimited slab (${formatSlabRange(prev)}).`);
      } else if (slab.min_units <= prev.max_units) {
        errors.push(
          `${label}: Overlaps with previous slab (${formatSlabRange(prev)}). Next slab must start at unit ${prev.max_units + 1}.`,
        );
      } else if (slab.min_units > prev.max_units + 1) {
        errors.push(
          `${label}: Gap detected after previous slab (${formatSlabRange(prev)}). Expected min_units = ${prev.max_units + 1}, got ${slab.min_units}.`,
        );
      }
    }
  });

  const last = sorted[sorted.length - 1]!;
  if (last.max_units !== null) {
    warnings.push(
      `Final slab caps at ${last.max_units} units. Leave max_units blank (∞) to cover bookings beyond ${last.max_units} units.`,
    );
  }

  return { errors, warnings };
}

/**
 * Finds the unique slab matching `unitsCount`.
 * Never falls back silently to another slab if there is a gap or overlap.
 */
export function findSlabForUnits(
  slabs: readonly CommissionSlabInput[],
  unitsCount: number,
): CommissionSlabInput | null {
  if (!Number.isInteger(unitsCount) || unitsCount < 1) return null;

  const matches = slabs.filter(
    (s) => unitsCount >= s.min_units && (s.max_units === null || unitsCount <= s.max_units),
  );

  if (matches.length > 1) {
    throw new Error(
      `Ambiguous slab configuration: unit ${unitsCount} matches ${matches.length} overlapping slabs.`,
    );
  }
  return matches[0] ?? null;
}

/**
 * Bug 3 Fix: Determines whether two partner category scopes can conflict.
 * `'any'` conflicts with `'professional'`, `'individual'`, and `'any'`.
 * `'professional'` and `'individual'` do NOT conflict with each other.
 */
export function categoriesConflict(
  a: PartnerCategoryScope,
  b: PartnerCategoryScope,
): boolean {
  if (a === 'any' || b === 'any') return true;
  return a === b;
}

/**
 * Checks whether two closed effective date intervals `[from, to ?? ∞]` overlap.
 * Adjacent ranges (e.g., ending `2026-12-31` and starting `2027-01-01`) return `false`.
 */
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

/**
 * Finds an active conflicting commission rule for the same project,
 * conflicting partner category (including `'any'` interaction), and overlapping dates.
 */
export function findOverlappingCommissionRule<TRule extends RuleOverlapRecord>(
  rules: readonly TRule[],
  candidate: RuleOverlapCandidate,
  excludeRuleId?: number,
): TRule | null {
  return (
    rules.find((r) => {
      if (excludeRuleId !== undefined && r.id === excludeRuleId) return false;
      if (!r.is_active) return false;
      if (r.project_id !== candidate.project_id) return false;
      if (!categoriesConflict(r.partner_category, candidate.partner_category)) return false;
      return dateRangesOverlap(
        r.effective_from,
        r.effective_to,
        candidate.effective_from,
        candidate.effective_to,
      );
    }) ?? null
  );
}

/**
 * Resolves the UNIQUE active commission rule for a booking's project,
 * partner category, and booking date. Throws if ambiguous (>1 match) rather
 * than silently picking the latest `effective_from`.
 */
export function resolveActiveRuleForBooking<TRule extends RuleOverlapRecord>(
  rules: readonly TRule[],
  query: {
    project_id: number;
    partner_category: Exclude<PartnerCategoryScope, 'any'>;
    booking_date: string;
  },
): TRule | null {
  const matches = rules.filter((r) => {
    if (!r.is_active) return false;
    if (r.project_id !== query.project_id) return false;
    if (r.partner_category !== 'any' && r.partner_category !== query.partner_category) {
      return false;
    }
    return dateRangesOverlap(r.effective_from, r.effective_to, query.booking_date, query.booking_date);
  });

  if (matches.length > 1) {
    throw new Error(
      `Rule overlap conflict: ${matches.length} active rules match project ${query.project_id} (${query.partner_category}) on ${query.booking_date}.`,
    );
  }
  return matches[0] ?? null;
}

/**
 * Bug 4 Fix: Calculates monthly advance for a **single booking** using its
 * frozen booking commission base snapshot × lowest slab rate.
 * No slab bonuses or `once_per_partner` campaign bonuses are included in advances.
 */
export function calculateMonthlyAdvance(
  bookingBaseSnapshot: number,
  slabs: readonly CommissionSlabInput[],
): { lowest_rate: number; advance_amount: number } {
  const validation = validateCommissionSlabs(slabs);
  if (validation.errors.length > 0) {
    throw new Error(`Invalid commission slabs: ${validation.errors[0]}`);
  }
  const sorted = [...slabs].sort((a, b) => a.min_units - b.min_units);
  const lowestRate = sorted[0]!.rate_percent;
  return {
    lowest_rate: lowestRate,
    advance_amount: roundCurrency((Math.max(0, bookingBaseSnapshot) * lowestRate) / 100),
  };
}

/**
 * Bug 2 & Bug 4 Fix: Single unified period calculation engine used identically by
 * BOTH the simulator UI AND the backend commission/true-up service.
 *
 * - Filters strictly to `status === 'confirmed'` bookings.
 * - Uses frozen `commission_base_amount_snapshot` for every booking.
 * - `all_units`: `total_commission_base = SUM(snapshots)`, selected slab from `total_units`.
 * - `incremental`: allocates each unit ordinal (1..N) to its exact slab with its own base snapshot.
 * - Evaluates campaign bonuses once without double counting.
 */
export function calculateCommissionForPeriod(params: {
  rule: CommissionRuleCore;
  bookings: readonly EligibleBookingSnapshot[];
  campaigns?: readonly CampaignBonusRuleInput[];
  project_id?: number;
  partner_category?: PartnerCategoryScope;
}): CommissionPeriodCalculation {
  const { rule, bookings, campaigns = [], project_id, partner_category } = params;

  const validation = validateCommissionSlabs(rule.slabs);
  if (validation.errors.length > 0) {
    throw new Error(`Invalid commission slabs: ${validation.errors[0]}`);
  }

  const sortedSlabs = [...rule.slabs].sort((a, b) => a.min_units - b.min_units);
  const lowestRate = sortedSlabs[0]!.rate_percent;

  const eligibleBookings = [...bookings]
    .filter((b) => b.status === 'confirmed')
    .sort((a, b) => {
      const timeDiff = new Date(a.confirmed_at).getTime() - new Date(b.confirmed_at).getTime();
      return timeDiff !== 0 ? timeDiff : a.booking_id - b.booking_id;
    });

  const ineligibleExcluded = bookings.length - eligibleBookings.length;
  const totalUnits = eligibleBookings.length;
  const totalBase = roundCurrency(
    eligibleBookings.reduce((sum, b) => sum + Math.max(0, b.commission_base_amount_snapshot), 0),
  );

  let selectedSlab: CommissionSlabInput | null = null;
  let baseCommission = 0;
  let slabFlatBonus = 0;
  let slabExtraBonus = 0;
  const incrementalBreakdown: IncrementalSlabBreakdownItem[] = [];

  if (totalUnits > 0) {
    selectedSlab = findSlabForUnits(sortedSlabs, totalUnits);
    if (!selectedSlab) {
      throw new Error(`No commission slab covers ${totalUnits} units.`);
    }

    if (rule.slab_calculation_type === 'all_units') {
      baseCommission = roundCurrency((totalBase * selectedSlab.rate_percent) / 100);
      slabFlatBonus = roundCurrency(selectedSlab.flat_bonus_amount);
      slabExtraBonus = roundCurrency((totalBase * selectedSlab.extra_rate_percent) / 100);
    } else {
      const bucketMap = new Map<number, IncrementalSlabBreakdownItem>();

      eligibleBookings.forEach((booking, idx) => {
        const ordinal = idx + 1;
        const unitSlab = findSlabForUnits(sortedSlabs, ordinal);
        if (!unitSlab) {
          throw new Error(`No commission slab covers unit ordinal ${ordinal}.`);
        }

        const unitBase = Math.max(0, booking.commission_base_amount_snapshot);
        const unitComm = roundCurrency((unitBase * unitSlab.rate_percent) / 100);
        const unitExtra = roundCurrency((unitBase * unitSlab.extra_rate_percent) / 100);

        const existing = bucketMap.get(unitSlab.min_units);
        if (existing) {
          existing.units_in_slab += 1;
          existing.base_amount = roundCurrency(existing.base_amount + unitBase);
          existing.commission = roundCurrency(existing.commission + unitComm);
          existing.extra_rate_bonus = roundCurrency(existing.extra_rate_bonus + unitExtra);
        } else {
          bucketMap.set(unitSlab.min_units, {
            slab_label: formatSlabRange(unitSlab),
            min_units: unitSlab.min_units,
            max_units: unitSlab.max_units,
            units_in_slab: 1,
            rate_percent: unitSlab.rate_percent,
            extra_rate_percent: unitSlab.extra_rate_percent,
            base_amount: roundCurrency(unitBase),
            commission: unitComm,
            flat_bonus: roundCurrency(unitSlab.flat_bonus_amount), // Once per slab reached
            extra_rate_bonus: unitExtra,
          });
        }
      });

      const buckets = [...bucketMap.values()].sort((a, b) => a.min_units - b.min_units);
      for (const bucket of buckets) {
        baseCommission = roundCurrency(baseCommission + bucket.commission);
        slabFlatBonus = roundCurrency(slabFlatBonus + bucket.flat_bonus);
        slabExtraBonus = roundCurrency(slabExtraBonus + bucket.extra_rate_bonus);
        incrementalBreakdown.push(bucket);
      }
    }
  }

  // Evaluate applicable campaigns (all matching stack; each counted strictly once)
  let campaignFlatBonus = 0;
  let campaignExtraBonus = 0;
  const appliedCampaigns: CampaignBonusAppliedItem[] = [];

  for (const campaign of campaigns) {
    if (!campaign.is_active) continue;
    if (campaign.project_id !== null && project_id !== undefined && campaign.project_id !== project_id) {
      continue;
    }
    if (
      campaign.partner_category !== null &&
      partner_category !== undefined &&
      partner_category !== 'any' &&
      campaign.partner_category !== 'any' &&
      campaign.partner_category !== partner_category
    ) {
      continue;
    }

    const matchingBookings = eligibleBookings.filter((b) => {
      const bookingDate = b.confirmed_at.slice(0, 10);
      if (bookingDate < campaign.start_date || bookingDate > campaign.end_date) return false;
      if (campaign.property_type && b.property_type !== campaign.property_type) return false;
      return true;
    });

    if (matchingBookings.length === 0) continue;

    if (campaign.applicability === 'per_booking') {
      const matchedBase = roundCurrency(
        matchingBookings.reduce((s, b) => s + Math.max(0, b.commission_base_amount_snapshot), 0),
      );
      const amt =
        campaign.bonus_type === 'flat'
          ? roundCurrency(campaign.bonus_value * matchingBookings.length)
          : roundCurrency((matchedBase * campaign.bonus_value) / 100);

      if (amt > 0) {
        if (campaign.bonus_type === 'flat') {
          campaignFlatBonus = roundCurrency(campaignFlatBonus + amt);
        } else {
          campaignExtraBonus = roundCurrency(campaignExtraBonus + amt);
        }
        appliedCampaigns.push({
          campaign_id: campaign.id,
          campaign_code: campaign.campaign_code,
          name: campaign.name,
          bonus_type: campaign.bonus_type,
          applicability: campaign.applicability,
          amount: amt,
          bookings_matched: matchingBookings.length,
        });
      }
    } else if (matchingBookings.length >= campaign.min_units) {
      const matchedBase = roundCurrency(
        matchingBookings.reduce((s, b) => s + Math.max(0, b.commission_base_amount_snapshot), 0),
      );
      const amt =
        campaign.bonus_type === 'flat'
          ? roundCurrency(campaign.bonus_value)
          : roundCurrency((matchedBase * campaign.bonus_value) / 100);

      if (amt > 0) {
        if (campaign.bonus_type === 'flat') {
          campaignFlatBonus = roundCurrency(campaignFlatBonus + amt);
        } else {
          campaignExtraBonus = roundCurrency(campaignExtraBonus + amt);
        }
        appliedCampaigns.push({
          campaign_id: campaign.id,
          campaign_code: campaign.campaign_code,
          name: campaign.name,
          bonus_type: campaign.bonus_type,
          applicability: campaign.applicability,
          amount: amt,
          bookings_matched: matchingBookings.length,
        });
      }
    }
  }

  const campaignBonusTotal = roundCurrency(campaignFlatBonus + campaignExtraBonus);
  const totalCommissionDue = roundCurrency(
    baseCommission + slabFlatBonus + slabExtraBonus + campaignBonusTotal,
  );

  return {
    total_units: totalUnits,
    ineligible_bookings_excluded: ineligibleExcluded,
    total_commission_base: totalBase,
    selected_slab: selectedSlab,
    lowest_slab_rate: lowestRate,
    base_commission: baseCommission,
    slab_flat_bonus: slabFlatBonus,
    slab_extra_bonus: slabExtraBonus,
    campaign_flat_bonus: campaignFlatBonus,
    campaign_extra_bonus: campaignExtraBonus,
    campaign_bonus_total: campaignBonusTotal,
    total_commission_due: totalCommissionDue,
    incremental_breakdown: incrementalBreakdown,
    applied_campaigns: appliedCampaigns,
  };
}

/**
 * Generates the deterministic idempotency key for quarterly true-up processing
 * so the same partner / project / quarter can never be settled twice.
 */
export function buildQuarterlyTrueUpIdempotencyKey(params: {
  partner_id: number;
  project_id: number;
  period_year: number;
  period_quarter: 1 | 2 | 3 | 4;
}): string {
  return `true_up:${params.partner_id}:${params.project_id}:${params.period_year}:Q${params.period_quarter}`;
}

/**
 * Bug 2 Fix: Computes quarterly true-up with ZERO bonus double counting.
 *
 * Formula:
 *   total_commission_due = base_commission + slab_flat_bonus + slab_extra_bonus + campaign_flat_bonus + campaign_extra_bonus
 *   true_up_delta        = total_commission_due - advances_already_paid
 *
 * Note: Separate ledger entries are decomposed so their sum ALWAYS equals `true_up_delta`:
 *   - Positive delta (`> 0`): payable component entries (base delta + slab bonuses + campaign bonuses).
 *   - Zero delta (`=== 0`): NO ledger entries created.
 *   - Negative delta (`< 0`): explicit immutable recovery/adjustment (`clawback`) entry — never silently discarded.
 */
export function calculateQuarterlyTrueUp(params: {
  partner_id: number;
  project_id: number;
  period_year: number;
  period_quarter: 1 | 2 | 3 | 4;
  total_commission_base: number;
  base_commission: number;
  slab_flat_bonus?: number;
  slab_extra_bonus?: number;
  campaign_flat_bonus?: number;
  campaign_extra_bonus?: number;
  advances_already_paid: number;
  applied_campaigns?: readonly CampaignBonusAppliedItem[];
}): QuarterlyTrueUpResult {
  const baseCommission = roundCurrency(params.base_commission);
  const slabFlatBonus = roundCurrency(params.slab_flat_bonus ?? 0);
  const slabExtraBonus = roundCurrency(params.slab_extra_bonus ?? 0);
  const campaignFlatBonus = roundCurrency(params.campaign_flat_bonus ?? 0);
  const campaignExtraBonus = roundCurrency(params.campaign_extra_bonus ?? 0);
  const campaignBonusTotal = roundCurrency(campaignFlatBonus + campaignExtraBonus);
  const advancesAlreadyPaid = roundCurrency(params.advances_already_paid);

  const totalCommissionDue = roundCurrency(
    baseCommission + slabFlatBonus + slabExtraBonus + campaignBonusTotal,
  );
  const baseTrueUpDelta = roundCurrency(baseCommission - advancesAlreadyPaid);
  const trueUpDelta = roundCurrency(totalCommissionDue - advancesAlreadyPaid);

  const rootKey = buildQuarterlyTrueUpIdempotencyKey({
    partner_id: params.partner_id,
    project_id: params.project_id,
    period_year: params.period_year,
    period_quarter: params.period_quarter,
  });

  const ledgerEntries: QuarterlyTrueUpLedgerEntry[] = [];
  let trueUpAction: TrueUpAction = 'none';

  if (trueUpDelta > 0) {
    trueUpAction = 'payable';

    if (baseTrueUpDelta !== 0) {
      ledgerEntries.push({
        idempotency_key: `${rootKey}:quarterly_true_up`,
        entry_type: 'quarterly_true_up',
        amount: baseTrueUpDelta,
        base_amount: roundCurrency(params.total_commission_base),
        rate_applied: null,
        campaign_id: null,
        notes: `Q${params.period_quarter} ${params.period_year} base slab true-up (base ${baseCommission} - advances ${advancesAlreadyPaid})`,
      });
    }
    if (slabFlatBonus > 0) {
      ledgerEntries.push({
        idempotency_key: `${rootKey}:slab_flat_bonus`,
        entry_type: 'slab_flat_bonus',
        amount: slabFlatBonus,
        base_amount: roundCurrency(params.total_commission_base),
        rate_applied: null,
        campaign_id: null,
        notes: `Q${params.period_quarter} ${params.period_year} slab flat bonus`,
      });
    }
    if (slabExtraBonus > 0) {
      ledgerEntries.push({
        idempotency_key: `${rootKey}:extra_rate_bonus`,
        entry_type: 'extra_rate_bonus',
        amount: slabExtraBonus,
        base_amount: roundCurrency(params.total_commission_base),
        rate_applied: null,
        campaign_id: null,
        notes: `Q${params.period_quarter} ${params.period_year} slab extra rate bonus`,
      });
    }

    if (params.applied_campaigns && params.applied_campaigns.length > 0) {
      for (const cmp of params.applied_campaigns) {
        if (cmp.amount <= 0) continue;
        ledgerEntries.push({
          idempotency_key: `${rootKey}:campaign:${cmp.campaign_id}`,
          entry_type: cmp.bonus_type === 'flat' ? 'campaign_flat_bonus' : 'campaign_extra_rate',
          amount: roundCurrency(cmp.amount),
          base_amount: roundCurrency(params.total_commission_base),
          rate_applied: null,
          campaign_id: cmp.campaign_id,
          notes: `Q${params.period_quarter} ${params.period_year} campaign bonus: ${cmp.name}`,
        });
      }
    } else {
      if (campaignFlatBonus > 0) {
        ledgerEntries.push({
          idempotency_key: `${rootKey}:campaign_flat_bonus`,
          entry_type: 'campaign_flat_bonus',
          amount: campaignFlatBonus,
          base_amount: roundCurrency(params.total_commission_base),
          rate_applied: null,
          campaign_id: null,
          notes: `Q${params.period_quarter} ${params.period_year} campaign flat bonus`,
        });
      }
      if (campaignExtraBonus > 0) {
        ledgerEntries.push({
          idempotency_key: `${rootKey}:campaign_extra_rate`,
          entry_type: 'campaign_extra_rate',
          amount: campaignExtraBonus,
          base_amount: roundCurrency(params.total_commission_base),
          rate_applied: null,
          campaign_id: null,
          notes: `Q${params.period_quarter} ${params.period_year} campaign extra rate bonus`,
        });
      }
    }
  } else if (trueUpDelta < 0) {
    trueUpAction = 'recovery_adjustment';
    ledgerEntries.push({
      idempotency_key: `${rootKey}:clawback`,
      entry_type: 'clawback',
      amount: trueUpDelta, // negative adjustment per approved clawback policy
      base_amount: roundCurrency(params.total_commission_base),
      rate_applied: null,
      campaign_id: null,
      notes: `Q${params.period_quarter} ${params.period_year} negative true-up recovery adjustment (due ${totalCommissionDue} - advances ${advancesAlreadyPaid})`,
    });
  }

  return {
    idempotency_key: rootKey,
    base_commission: baseCommission,
    slab_flat_bonus: slabFlatBonus,
    slab_extra_bonus: slabExtraBonus,
    campaign_flat_bonus: campaignFlatBonus,
    campaign_extra_bonus: campaignExtraBonus,
    campaign_bonus_total: campaignBonusTotal,
    total_commission_due: totalCommissionDue,
    advances_already_paid: advancesAlreadyPaid,
    base_true_up_delta: baseTrueUpDelta,
    true_up_delta: trueUpDelta,
    true_up_action: trueUpAction,
    ledger_entries: ledgerEntries,
  };
}
