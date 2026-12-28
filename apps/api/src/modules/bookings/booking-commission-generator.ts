import type { Knex } from 'knex';
import { logger } from '../../core/logger/index.js';

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function toNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export interface GenerateBookingCommissionsResult {
  builder_commission_id: number | null;
  builder_commission_created: boolean;
  partner_commission_id: number | null;
  partner_commission_created: boolean;
}

/**
 * Idempotently generates `builder_commissions` (and `partner_commissions` when
 * the booking's lead has a `source_partner_id` and an active commission rule
 * exists for the project) inside the caller's transaction.
 */
export async function generateCommissionsForConfirmedBooking(
  trx: Knex.Transaction,
  params: { bookingId: number; entryBy: number | null },
): Promise<GenerateBookingCommissionsResult> {
  const booking = await trx('bookings as b')
    .join('projects as p', 'p.id', 'b.project_id')
    .leftJoin('units as u', 'u.id', 'b.unit_id')
    .leftJoin('leads as l', 'l.id', 'b.lead_id')
    .where('b.id', params.bookingId)
    .select(
      'b.id',
      'b.booking_code',
      'b.project_id',
      'b.unit_id',
      'b.lead_id',
      'b.booking_date',
      'b.total_value',
      'b.agreement_value',
      'b.partner_id as booking_partner_id',
      'p.builder_id',
      'p.billing_model',
      'p.builder_commission_percent',
      'p.partner_commission_percent',
      'u.builder_commission_percent as unit_commission_percent',
      'u.builder_commission_flat_amount as unit_commission_flat_amount',
      'u.partner_commission_percent as unit_partner_commission_percent',
      'u.partner_commission_flat_amount as unit_partner_commission_flat_amount',
      'l.source_partner_id',
    )
    .first();

  if (!booking) {
    return {
      builder_commission_id: null,
      builder_commission_created: false,
      partner_commission_id: null,
      partner_commission_created: false,
    };
  }

  // Lead-sale projects are billed per qualified lead transferred to the builder.
  // Skip both builder_commissions and partner_commissions on booking confirmation (Option B).
  if (booking.billing_model === 'lead_sale') {
    logger.info(
      { bookingId: toNum(booking.id), projectId: toNum(booking.project_id) },
      'Skipping booking commissions for lead_sale project',
    );
    return {
      builder_commission_id: null,
      builder_commission_created: false,
      partner_commission_id: null,
      partner_commission_created: false,
    };
  }

  const bookingId = toNum(booking.id);
  const projectId = toNum(booking.project_id);
  const builderId = toNum(booking.builder_id);
  const partnerId = booking.source_partner_id
    ? toNum(booking.source_partner_id)
    : booking.booking_partner_id
      ? toNum(booking.booking_partner_id)
      : null;
  const totalValue = toNum(booking.total_value);
  const agreementValue = toNum(booking.agreement_value);
  const builderBaseAmount = agreementValue > 0 ? agreementValue : totalValue;

  // Resolve effective builder commission in priority order:
  // 1. Unit flat amount override (`units.builder_commission_flat_amount`)
  // 2. Unit percent override (`units.builder_commission_percent`)
  // 3. Project default (`projects.builder_commission_percent`)
  const parseNonNeg = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const unitFlat = parseNonNeg(booking.unit_commission_flat_amount);
  const unitPct = parseNonNeg(booking.unit_commission_percent);

  let commissionSource:
    | 'unit_flat_override'
    | 'unit_percent_override'
    | 'project_default'
    | 'missing_rate' = 'project_default';
  let builderPct = 0;
  let expectedAmount = 0;
  let rawPct: number | null = null;

  if (unitFlat !== null) {
    commissionSource = 'unit_flat_override';
    expectedAmount = round2(unitFlat);
    builderPct = 0;
    rawPct = null;
  } else if (unitPct !== null) {
    commissionSource = 'unit_percent_override';
    rawPct = unitPct;
    builderPct = unitPct;
    expectedAmount = round2((builderBaseAmount * builderPct) / 100);
  } else {
    rawPct = parseNonNeg(booking.builder_commission_percent);
    if (rawPct === null) {
      commissionSource = 'missing_rate';
      builderPct = 0;
      expectedAmount = 0;
    } else {
      commissionSource = 'project_default';
      builderPct = rawPct;
      expectedAmount = round2((builderBaseAmount * builderPct) / 100);
    }
  }

  // 1) Builder commission (always created for confirmed bookings)
  let builderCommissionId: number | null = null;
  let builderCommissionCreated = false;

  const existingBc = await trx('builder_commissions')
    .where({ booking_id: bookingId })
    .select('id')
    .first();

  if (existingBc?.id) {
    builderCommissionId = toNum(existingBc.id);
  } else {
    const bcStatus = commissionSource === 'missing_rate' ? 'pending_rate' : 'pending';
    const note =
      commissionSource === 'unit_flat_override'
        ? `Auto-generated on confirmation of ${String(booking.booking_code)} (unit flat override: ₹${expectedAmount})`
        : commissionSource === 'unit_percent_override'
          ? `Auto-generated on confirmation of ${String(booking.booking_code)} at ${builderPct}% (unit override)`
          : commissionSource === 'missing_rate'
            ? `Auto-generated on confirmation of ${String(booking.booking_code)} — pending rate (no unit or project default % configured; recalculate once rule is set)`
            : `Auto-generated on confirmation of ${String(booking.booking_code)} at ${builderPct}% (project default)`;

    const [insertedBc] = await trx('builder_commissions')
      .insert({
        builder_id: builderId,
        project_id: projectId,
        booking_id: bookingId,
        type: 'receivable',
        expected_amount: expectedAmount,
        received_amount: 0,
        status: bcStatus,
        entry_by: params.entryBy,
        builder_commission_percent: builderPct,
        base_amount_snapshot: builderBaseAmount,
        commission_source: commissionSource,
        notes: note,
      })
      .returning<{ id: number | string }[]>('id');

    builderCommissionId = insertedBc?.id ? toNum(insertedBc.id) : null;
    builderCommissionCreated = builderCommissionId !== null;
  }

  // 2) Partner commission (simplified Project/Unit rule — ONLY when lead/booking is partner-referred)
  let partnerCommissionId: number | null = null;
  let partnerCommissionCreated = false;

  if (partnerId) {
    const existingPc = await trx('partner_commissions')
      .where({ booking_id: bookingId })
      .select('id')
      .first();

    if (existingPc?.id) {
      partnerCommissionId = toNum(existingPc.id);
    } else {
      const unitPartnerFlat = parseNonNeg(booking.unit_partner_commission_flat_amount);
      const unitPartnerPct = parseNonNeg(booking.unit_partner_commission_percent);
      const projectPartnerPct = parseNonNeg(booking.partner_commission_percent);

      let pSource:
        | 'unit_flat_override'
        | 'unit_percent_override'
        | 'project_default'
        | 'missing_rate'
        | 'exceeds_builder_rate' = 'missing_rate';
      let ratePercent = 0;
      let flatBonus = 0;
      let baseCommAmount = 0;
      let totalAmount = 0;
      let pcStatus: 'calculated' | 'pending_rate' = 'calculated';
      let attemptedPartnerAmount: number | null = null;
      let pcReason: string | null = null;

      if (unitPartnerFlat !== null) {
        pSource = 'unit_flat_override';
        flatBonus = round2(unitPartnerFlat);
        totalAmount = flatBonus;
      } else if (unitPartnerPct !== null) {
        pSource = 'unit_percent_override';
        ratePercent = unitPartnerPct;
        baseCommAmount = round2((builderBaseAmount * ratePercent) / 100);
        totalAmount = baseCommAmount;
      } else if (projectPartnerPct !== null) {
        pSource = 'project_default';
        ratePercent = projectPartnerPct;
        baseCommAmount = round2((builderBaseAmount * ratePercent) / 100);
        totalAmount = baseCommAmount;
      } else {
        // Scenario 1: Partner referred booking with no configured rate -> mark pending_rate
        pSource = 'missing_rate';
        pcStatus = 'pending_rate';
        pcReason = 'Partner commission rule not configured for this project/unit';
      }

      // Scenario 2: Booking-time margin guard -> hold as pending_rate if partner > builder
      if (pcStatus === 'calculated' && totalAmount > expectedAmount) {
        attemptedPartnerAmount = totalAmount;
        pcReason = `Partner commission (₹${totalAmount}) exceeds Builder commission (₹${expectedAmount})`;
        logger.warn(
          { bookingId, projectId, partnerId, totalAmount, expectedAmount },
          'Partner commission exceeds builder commission; held as pending_rate',
        );
        pSource = 'exceeds_builder_rate';
        pcStatus = 'pending_rate';
        baseCommAmount = 0;
        flatBonus = 0;
        totalAmount = 0;
      }

      const [insertedPc] = await trx('partner_commissions')
        .insert({
          partner_id: partnerId,
          booking_id: bookingId,
          commission_rule_id: null,
          builder_commission_id: builderCommissionId,
          commission_source: pSource,
          base_amount: builderBaseAmount,
          applicable_rate: ratePercent,
          calculated_amount: baseCommAmount,
          bonus_amount: flatBonus,
          total_amount: totalAmount,
          base_commission_amount: baseCommAmount,
          flat_bonus_amount: flatBonus,
          extra_rate_bonus_amount: 0,
          campaign_bonus_amount: 0,
          commission_base_type_snapshot: agreementValue > 0 ? 'agreement_value' : 'total_value',
          commission_base_amount_snapshot: builderBaseAmount,
          rate_percent_snapshot: ratePercent,
          flat_bonus_snapshot: flatBonus,
          extra_rate_bonus_snapshot: 0,
          evaluation_period_snapshot: 'per_booking',
          slab_calculation_type_snapshot: 'flat_project_unit',
          calculation_snapshot: JSON.stringify({
            booking_code: String(booking.booking_code),
            commission_source: pSource,
            base_amount: builderBaseAmount,
            rate_percent: ratePercent,
            flat_amount: flatBonus,
            total_amount: totalAmount,
            builder_expected_amount: expectedAmount,
            ...(attemptedPartnerAmount !== null
              ? { attempted_partner_amount: attemptedPartnerAmount }
              : {}),
            ...(pcReason ? { reason: pcReason } : {}),
          }),
          status: pcStatus,
          calculated_at: pcStatus === 'calculated' ? new Date() : null,
        })
        .returning<{ id: number | string }[]>('id');

      partnerCommissionId = insertedPc?.id ? toNum(insertedPc.id) : null;
      partnerCommissionCreated = partnerCommissionId !== null;
    }
  }

  return {
    builder_commission_id: builderCommissionId,
    builder_commission_created: builderCommissionCreated,
    partner_commission_id: partnerCommissionId,
    partner_commission_created: partnerCommissionCreated,
  };
}
