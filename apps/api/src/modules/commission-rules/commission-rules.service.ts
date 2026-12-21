import type { Knex } from 'knex';
import {
  calculateCommissionForPeriod,
  calculateQuarterlyTrueUp,
  findOverlappingCommissionRule,
  validateCommissionSlabs,
  type CampaignBonusRuleInput,
  type CommissionPeriodCalculation,
  type CommissionRuleCore,
  type EligibleBookingSnapshot,
  type PartnerCategoryScope,
  type QuarterlyTrueUpResult,
  type RuleOverlapRecord,
} from '@real-estate/shared';
import {
  cloneCommissionRuleSchema,
  createCommissionRuleSchema,
  updateCommissionRuleSchema,
  type CloneCommissionRuleInput,
  type CreateCommissionRuleInput,
  type UpdateCommissionRuleInput,
} from '@real-estate/validation';
import { withTransaction } from '../../core/database/index.js';
import { ConflictError, NotFoundError, ValidationError } from '../../core/errors/index.js';

interface DbCommissionRuleRow extends RuleOverlapRecord {
  rule_code: string;
  rule_name: string;
  commission_base_type: CommissionRuleCore['commission_base_type'];
  custom_commission_base: number | null;
  evaluation_period: CommissionRuleCore['evaluation_period'];
  slab_calculation_type: CommissionRuleCore['slab_calculation_type'];
  notes: string | null;
}

/**
 * Concurrency-safe validation helper:
 * Acquires a PostgreSQL transaction-scoped advisory lock per project_id so
 * concurrent create/activate/clone/update requests are serialized and
 * conflicting overlapping rules always return HTTP 409 Conflict.
 */
async function assertNoOverlappingActiveRule(
  trx: Knex.Transaction,
  candidate: {
    project_id: number;
    partner_category: PartnerCategoryScope;
    effective_from: string;
    effective_to: string | null;
  },
  excludeRuleId?: number,
): Promise<void> {
  await trx.raw('SELECT pg_advisory_xact_lock(712000, ?)', [candidate.project_id]);

  const existingRows = await trx<DbCommissionRuleRow>('commission_rules')
    .select(
      'id',
      'rule_code',
      'rule_name',
      'project_id',
      'partner_category',
      'effective_from',
      'effective_to',
      'is_active',
    )
    .where({ project_id: candidate.project_id, is_active: true });

  const conflict = findOverlappingCommissionRule(existingRows, candidate, excludeRuleId);
  if (conflict) {
    throw new ConflictError(
      `Commission rule overlaps with active rule ${conflict.rule_code} (${conflict.rule_name}) for category '${conflict.partner_category}'.`,
      'COMMISSION_RULE_OVERLAP',
    );
  }
}

function mapPgExclusionError(error: unknown, fallbackMessage: string): never {
  const pgCode = (error as { code?: string })?.code;
  if (pgCode === '23P01') {
    throw new ConflictError(fallbackMessage, 'COMMISSION_RULE_OVERLAP');
  }
  throw error;
}

/**
 * Creates a commission rule and its slabs inside a single DB transaction
 * with strict slab validation and concurrency-safe overlap protection.
 */
export async function createCommissionRuleTransactional(
  rawInput: CreateCommissionRuleInput,
  actorUserId: number,
  existingTrx?: Knex.Transaction,
): Promise<{ id: number; rule_code: string }> {
  const parsed = createCommissionRuleSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid commission rule payload.',
      parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    );
  }
  const input = parsed.data;

  try {
    return await withTransaction(async (trx) => {
      await assertNoOverlappingActiveRule(trx, {
        project_id: input.project_id,
        partner_category: input.partner_category,
        effective_from: input.effective_from,
        effective_to: input.effective_to ?? null,
      });

      const maxRow = await trx('commission_rules')
        .max<{ max_id: string | null }>('id as max_id')
        .first();
      const nextNum = (maxRow?.max_id ? Number(maxRow.max_id) : 0) + 1;
      const year = new Date().getUTCFullYear();
      const ruleCode = `CR-${year}-${String(nextNum).padStart(3, '0')}`;

      const [created] = await trx('commission_rules')
        .insert({
          rule_code: ruleCode,
          rule_name: input.rule_name,
          project_id: input.project_id,
          partner_category: input.partner_category,
          commission_base_type: input.commission_base_type,
          commission_base: input.commission_base_type,
          custom_commission_base:
            input.commission_base_type === 'custom_flat_amount'
              ? input.custom_commission_base
              : null,
          evaluation_period: input.evaluation_period,
          slab_period: input.evaluation_period,
          slab_calculation_type: input.slab_calculation_type,
          effective_from: input.effective_from,
          effective_to: input.effective_to ?? null,
          is_active: true,
          notes: input.notes || null,
          created_by: actorUserId,
          updated_by: actorUserId,
        })
        .returning(['id', 'rule_code']);

      await trx('commission_slabs').insert(
        input.slabs.map((slab) => ({
          commission_rule_id: created.id,
          min_units: slab.min_units,
          max_units: slab.max_units,
          rate_percent: slab.rate_percent,
          flat_bonus_amount: slab.flat_bonus_amount,
          extra_rate_percent: slab.extra_rate_percent,
        })),
      );

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorUserId,
        entity_type: 'commission_rule',
        entity_id: created.id,
        action: 'create',
        old_value: null,
        new_value: JSON.stringify({ rule_code: ruleCode, ...input }),
      });

      return { id: Number(created.id), rule_code: String(created.rule_code) };
    }, existingTrx);
  } catch (error) {
    mapPgExclusionError(error, 'A conflicting active commission rule already exists for these dates.');
  }
}

/**
 * Updates editable fields of a commission rule inside a transaction.
 * Rejects locked structural fields via strict Zod validation, enforces
 * overlap checks when `effective_to` changes, and blocks slab edits
 * once bookings have been calculated against the rule.
 */
export async function updateCommissionRuleTransactional(
  ruleId: number,
  rawInput: UpdateCommissionRuleInput,
  actorUserId: number,
  existingTrx?: Knex.Transaction,
): Promise<void> {
  const parsed = updateCommissionRuleSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid commission rule update payload.',
      parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    );
  }
  const input = parsed.data;

  try {
    await withTransaction(async (trx) => {
      const existing = await trx<DbCommissionRuleRow>('commission_rules').where({ id: ruleId }).first();
      if (!existing) {
        throw new NotFoundError('Commission rule not found.');
      }

      const nextEffectiveTo =
        input.effective_to !== undefined ? input.effective_to : existing.effective_to;
      if (nextEffectiveTo && nextEffectiveTo < existing.effective_from) {
        throw new ValidationError('effective_to cannot be earlier than effective_from.');
      }

      if (existing.is_active && input.effective_to !== undefined) {
        await assertNoOverlappingActiveRule(
          trx,
          {
            project_id: existing.project_id,
            partner_category: existing.partner_category,
            effective_from: existing.effective_from,
            effective_to: nextEffectiveTo,
          },
          ruleId,
        );
      }

      if (input.slabs) {
        const countRow = await trx('partner_commissions')
          .where({ commission_rule_id: ruleId })
          .count<{ count: string }>('* as count')
          .first();
        const today = new Date().toISOString().slice(0, 10);
        if (Number(countRow?.count ?? 0) > 0 && existing.effective_from <= today) {
          throw new ConflictError(
            'Cannot edit slabs after bookings have been calculated. Clone the rule instead.',
            'COMMISSION_SLABS_LOCKED',
          );
        }
        const check = validateCommissionSlabs(input.slabs);
        if (check.errors.length > 0) {
          throw new ValidationError(check.errors[0]!);
        }
        await trx('commission_slabs').where({ commission_rule_id: ruleId }).delete();
        await trx('commission_slabs').insert(
          input.slabs.map((slab) => ({
            commission_rule_id: ruleId,
            min_units: slab.min_units,
            max_units: slab.max_units,
            rate_percent: slab.rate_percent,
            flat_bonus_amount: slab.flat_bonus_amount,
            extra_rate_percent: slab.extra_rate_percent,
          })),
        );
      }

      await trx('commission_rules')
        .where({ id: ruleId })
        .update({
          ...(input.rule_name !== undefined ? { rule_name: input.rule_name } : {}),
          ...(input.effective_to !== undefined ? { effective_to: input.effective_to } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          updated_by: actorUserId,
          updated_at: trx.fn.now(),
        });

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorUserId,
        entity_type: 'commission_rule',
        entity_id: ruleId,
        action: 'update',
        old_value: JSON.stringify({ rule_name: existing.rule_name, effective_to: existing.effective_to }),
        new_value: JSON.stringify(input),
      });
    }, existingTrx);
  } catch (error) {
    mapPgExclusionError(error, 'Updated effective dates overlap with another active rule.');
  }
}

/**
 * Clones an existing rule to non-overlapping effective dates inside a transaction.
 */
export async function cloneCommissionRuleTransactional(
  sourceRuleId: number,
  rawInput: CloneCommissionRuleInput,
  actorUserId: number,
  existingTrx?: Knex.Transaction,
): Promise<{ id: number; rule_code: string }> {
  const parsed = cloneCommissionRuleSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid clone payload.');
  }
  const input = parsed.data;

  return withTransaction(async (trx) => {
    const source = await trx<DbCommissionRuleRow>('commission_rules').where({ id: sourceRuleId }).first();
    if (!source) {
      throw new NotFoundError('Source commission rule not found.');
    }
    const sourceSlabs = await trx('commission_slabs')
      .where({ commission_rule_id: sourceRuleId })
      .orderBy('min_units', 'asc');

    return createCommissionRuleTransactional(
      {
        rule_name: input.rule_name,
        project_id: source.project_id,
        partner_category: source.partner_category,
        commission_base_type: source.commission_base_type,
        custom_commission_base: source.custom_commission_base,
        evaluation_period: source.evaluation_period,
        slab_calculation_type: source.slab_calculation_type,
        effective_from: input.effective_from,
        effective_to: input.effective_to ?? null,
        notes: source.notes ?? '',
        slabs: sourceSlabs.map((s) => ({
          min_units: Number(s.min_units),
          max_units: s.max_units === null ? null : Number(s.max_units),
          rate_percent: Number(s.rate_percent),
          flat_bonus_amount: Number(s.flat_bonus_amount ?? 0),
          extra_rate_percent: Number(s.extra_rate_percent ?? 0),
        })),
      },
      actorUserId,
      trx,
    );
  }, existingTrx);
}

/**
 * Shared simulator & production calculation entrypoint (zero duplicate logic).
 */
export function simulateCommissionCalculation(params: {
  rule: CommissionRuleCore;
  bookings: readonly EligibleBookingSnapshot[];
  campaigns?: readonly CampaignBonusRuleInput[];
  project_id?: number;
  partner_category?: PartnerCategoryScope;
}): CommissionPeriodCalculation {
  return calculateCommissionForPeriod(params);
}

/**
 * Idempotent quarterly true-up processor executed inside a PostgreSQL transaction.
 * Writes immutable ledger entries using deterministic `idempotency_key`s with
 * `ON CONFLICT (idempotency_key) DO NOTHING` so the same partner/project/quarter
 * can NEVER be paid twice.
 */
export async function processQuarterlyTrueUpTransactional(
  params: {
    partner_id: number;
    project_id: number;
    period_year: number;
    period_quarter: 1 | 2 | 3 | 4;
    rule: CommissionRuleCore;
    bookings: readonly EligibleBookingSnapshot[];
    campaigns?: readonly CampaignBonusRuleInput[];
    partner_category?: PartnerCategoryScope;
    advances_already_paid: number;
    entry_date: string;
  },
  existingTrx?: Knex.Transaction,
): Promise<{ result: QuarterlyTrueUpResult; inserted_count: number }> {
  return withTransaction(async (trx) => {
    const calc = calculateCommissionForPeriod({
      rule: params.rule,
      bookings: params.bookings,
      campaigns: params.campaigns,
      project_id: params.project_id,
      partner_category: params.partner_category,
    });

    const trueUp = calculateQuarterlyTrueUp({
      partner_id: params.partner_id,
      project_id: params.project_id,
      period_year: params.period_year,
      period_quarter: params.period_quarter,
      total_commission_base: calc.total_commission_base,
      base_commission: calc.base_commission,
      slab_flat_bonus: calc.slab_flat_bonus,
      slab_extra_bonus: calc.slab_extra_bonus,
      campaign_flat_bonus: calc.campaign_flat_bonus,
      campaign_extra_bonus: calc.campaign_extra_bonus,
      advances_already_paid: params.advances_already_paid,
      applied_campaigns: calc.applied_campaigns,
    });

    let insertedCount = 0;
    for (const entry of trueUp.ledger_entries) {
      const inserted = await trx('partner_commission_ledger')
        .insert({
          idempotency_key: entry.idempotency_key,
          partner_id: params.partner_id,
          project_id: params.project_id,
          booking_id: null,
          entry_type: entry.entry_type,
          entry_date: params.entry_date,
          period_type: 'quarterly',
          period_year: params.period_year,
          period_quarter: params.period_quarter,
          period_month: null,
          base_amount: entry.base_amount,
          rate_applied: entry.rate_applied,
          amount: entry.amount,
          campaign_id: entry.campaign_id,
          cumulative_units: calc.total_units,
          notes: entry.notes,
          is_immutable: true,
        })
        .onConflict('idempotency_key')
        .ignore()
        .returning('id');
      insertedCount += inserted.length;
    }

    return { result: trueUp, inserted_count: insertedCount };
  }, existingTrx);
}
