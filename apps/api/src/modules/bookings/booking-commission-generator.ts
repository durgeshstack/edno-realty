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
      'p.builder_commission_percent',
      'u.builder_commission_percent as unit_commission_percent',
      'u.builder_commission_flat_amount as unit_commission_flat_amount',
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
  // 3. Project override in `settings` (`project_comm_override_<projectId>`)
  // 4. `projects.builder_commission_percent` column
  // 5. Builder default in `settings` (`builder_comm_<builderId>`)
  const parseNonNeg = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const unitFlat = parseNonNeg(booking.unit_commission_flat_amount);
  const unitPct = parseNonNeg(booking.unit_commission_percent);

  let commissionSource: 'unit_flat_override' | 'unit_percent_override' | 'project_default' =
    'project_default';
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
    const settingKeys = [`project_comm_override_${projectId}`, `builder_comm_${builderId}`];
    const settingRows = await trx('settings')
      .whereIn('key', settingKeys)
      .select('key', 'value');
    const settingMap = new Map<string, unknown>(settingRows.map((s) => [String(s.key), s.value]));

    rawPct =
      parseNonNeg(settingMap.get(`project_comm_override_${projectId}`)) ??
      parseNonNeg(booking.builder_commission_percent) ??
      parseNonNeg(settingMap.get(`builder_comm_${builderId}`));
    builderPct = rawPct !== null ? rawPct : 0;
    expectedAmount = round2((builderBaseAmount * builderPct) / 100);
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
    const note =
      commissionSource === 'unit_flat_override'
        ? `Auto-generated on confirmation of ${String(booking.booking_code)} (unit flat override: ₹${expectedAmount})`
        : commissionSource === 'unit_percent_override'
          ? `Auto-generated on confirmation of ${String(booking.booking_code)} at ${builderPct}% (unit override)`
          : rawPct === null
            ? `Auto-generated on confirmation of ${String(booking.booking_code)} (project builder commission % not configured)`
            : `Auto-generated on confirmation of ${String(booking.booking_code)} at ${builderPct}% (project default)`;

    const [insertedBc] = await trx('builder_commissions')
      .insert({
        builder_id: builderId,
        project_id: projectId,
        booking_id: bookingId,
        type: 'receivable',
        expected_amount: expectedAmount,
        received_amount: 0,
        status: 'pending',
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

  // 2) Partner commission (only when lead was referred by a partner)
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
      const partner = await trx('partners')
        .where({ id: partnerId })
        .select('id', 'category')
        .first();
      const partnerCategory = String(partner?.category ?? 'any').toLowerCase();
      const bookingDate = booking.booking_date
        ? new Date(String(booking.booking_date)).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);

      const rule = await trx('commission_rules')
        .where({ project_id: projectId, is_active: true })
        .where('effective_from', '<=', bookingDate)
        .where((qb) => {
          qb.whereNull('effective_to').orWhere('effective_to', '>=', bookingDate);
        })
        .where((qb) => {
          qb.whereRaw('LOWER(partner_category) = ?', [partnerCategory])
            .orWhereRaw("LOWER(partner_category) = 'any'")
            .orWhereNull('partner_category');
        })
        .orderByRaw('CASE WHEN LOWER(partner_category) = ? THEN 0 ELSE 1 END ASC', [partnerCategory])
        .orderBy('effective_from', 'desc')
        .orderBy('id', 'desc')
        .first();

      if (!rule) {
        logger.info(
          { bookingId, projectId, partnerId },
          'No active commission rule found for partner-referred booking; skipped partner_commissions insert',
        );
      } else {
        const slab = await trx('commission_slabs')
          .where({ commission_rule_id: rule.id })
          .orderBy('min_units', 'asc')
          .first();

        if (!slab) {
          logger.info(
            { bookingId, ruleId: rule.id },
            'Active commission rule has no slabs; skipped partner_commissions insert',
          );
        } else {
          const baseType = String(rule.commission_base_type ?? rule.commission_base ?? 'agreement_value');
          const partnerBaseAmount =
            baseType === 'total_value'
              ? totalValue
              : baseType === 'custom'
                ? toNum(rule.custom_commission_base, builderBaseAmount)
                : agreementValue > 0
                  ? agreementValue
                  : totalValue;

          const ratePercent = toNum(slab.rate_percent);
          const extraRatePct = toNum(slab.extra_rate_percent);
          const flatBonus = toNum(slab.flat_bonus_amount) || toNum(slab.bonus_amount);
          const baseCommAmount = round2((partnerBaseAmount * ratePercent) / 100);
          const extraRateBonusAmount = round2((partnerBaseAmount * extraRatePct) / 100);
          const bonusTotal = round2(flatBonus + extraRateBonusAmount);
          const totalAmount = round2(baseCommAmount + bonusTotal);

          const [insertedPc] = await trx('partner_commissions')
            .insert({
              partner_id: partnerId,
              booking_id: bookingId,
              commission_rule_id: rule.id,
              builder_commission_id: builderCommissionId,
              base_amount: partnerBaseAmount,
              applicable_rate: ratePercent,
              calculated_amount: baseCommAmount,
              bonus_amount: bonusTotal,
              total_amount: totalAmount,
              base_commission_amount: baseCommAmount,
              flat_bonus_amount: flatBonus,
              extra_rate_bonus_amount: extraRateBonusAmount,
              campaign_bonus_amount: 0,
              commission_base_type_snapshot: baseType,
              commission_base_amount_snapshot: partnerBaseAmount,
              rate_percent_snapshot: ratePercent,
              flat_bonus_snapshot: flatBonus,
              extra_rate_bonus_snapshot: extraRatePct,
              evaluation_period_snapshot: String(rule.evaluation_period ?? rule.slab_period ?? 'monthly'),
              slab_calculation_type_snapshot: String(rule.slab_calculation_type ?? 'all_units'),
              calculation_snapshot: JSON.stringify({
                booking_code: String(booking.booking_code),
                rule_code: String(rule.rule_code),
                slab_id: toNum(slab.id),
                base_type: baseType,
                base_amount: partnerBaseAmount,
                rate_percent: ratePercent,
                flat_bonus_amount: flatBonus,
                extra_rate_percent: extraRatePct,
                total_amount: totalAmount,
              }),
              status: 'calculated',
              calculated_at: new Date(),
            })
            .returning<{ id: number | string }[]>('id');

          partnerCommissionId = insertedPc?.id ? toNum(insertedPc.id) : null;
          partnerCommissionCreated = partnerCommissionId !== null;
        }
      }
    }
  }

  return {
    builder_commission_id: builderCommissionId,
    builder_commission_created: builderCommissionCreated,
    partner_commission_id: partnerCommissionId,
    partner_commission_created: partnerCommissionCreated,
  };
}
