import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { db, withTransaction } from '../../core/database/index.js';
import { NotFoundError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  cloneCommissionRuleTransactional,
  createCommissionRuleTransactional,
  updateCommissionRuleTransactional,
} from './commission-rules.service.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

const slabSchema = z.object({
  min_units: z.coerce.number().int().positive(),
  max_units: z.coerce.number().int().positive().nullable(),
  rate_percent: z.coerce.number().nonnegative().max(100),
  flat_bonus_amount: z.coerce.number().nonnegative().optional().default(0),
  extra_rate_percent: z.coerce.number().nonnegative().max(100).optional().default(0),
});

const createRuleSchema = z.object({
  rule_name: z.string().trim().min(2).max(150),
  project_id: z.coerce.number().int().positive(),
  partner_category: z.enum(['professional', 'individual', 'any']),
  commission_base_type: z.enum([
    'agreement_value',
    'unit_price',
    'agreement_plus_gst',
    'agreement_minus_gst',
    'agreement_minus_discount',
    'custom_flat_amount',
  ]),
  custom_commission_base: z.coerce.number().nonnegative().nullable().optional().default(null),
  evaluation_period: z.enum(['monthly', 'quarterly']),
  slab_calculation_type: z.enum(['all_units', 'incremental']),
  effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  effective_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().default(null),
  notes: z.string().trim().max(2000).optional().default(''),
  slabs: z.array(slabSchema).min(1),
});

const updateRuleSchema = z.object({
  rule_name: z.string().trim().min(2).max(150).optional(),
  effective_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  notes: z.string().trim().max(2000).optional(),
});

const deactivateSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
});

const cloneRuleSchema = z.object({
  rule_name: z.string().trim().min(2).max(150),
  effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  effective_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().default(null),
});

const createCampaignSchema = z.object({
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(1000).optional().default(''),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  project_id: z.coerce.number().int().positive().nullable().optional().default(null),
  partner_category: z.enum(['professional', 'individual', 'any']).nullable().optional().default(null),
  property_type: z.string().trim().max(60).nullable().optional().default(null),
  min_units: z.coerce.number().int().positive().default(1),
  bonus_type: z.enum(['flat', 'extra_percent']),
  bonus_value: z.coerce.number().positive(),
  applicability: z.enum(['per_booking', 'once_per_partner']),
});

const updateCampaignSchema = createCampaignSchema.partial();

const commissionSettingsSchema = z.object({
  default_evaluation_period: z.enum(['monthly', 'quarterly']),
  default_base_type: z.enum([
    'agreement_value',
    'unit_price',
    'agreement_plus_gst',
    'agreement_minus_gst',
    'agreement_minus_discount',
    'custom_flat_amount',
  ]),
  default_slab_calc_type: z.enum(['all_units', 'incremental']),
  auto_calculate_on_confirm: z.boolean(),
  clawback_window_days: z.coerce.number().int().min(0).max(365),
});

const builderCommissionSchema = z.object({
  default_commission_percent: z.coerce.number().min(0).max(100),
});

const projectOverrideSchema = z.object({
  builder_commission_percent: z.coerce.number().min(0).max(100).nullable(),
});

function getActorId(request: FastifyRequest): number {
  return request.authUser ? Number(request.authUser.sub) || 1 : 1;
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value ? String(value) : new Date().toISOString();
}

function toDateStr(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? '').slice(0, 10);
}

async function upsertSetting(key: string, value: unknown, valueType: string, actorId: number) {
  await db('settings')
    .insert({
      category: 'business',
      key,
      value: JSON.stringify(value),
      value_type: valueType,
      is_encrypted: false,
      is_critical: false,
      updated_by: actorId,
    })
    .onConflict('key')
    .merge({
      value: JSON.stringify(value),
      updated_by: actorId,
      updated_at: db.fn.now(),
    });
}

async function listCommissionRulesPayload() {
  const [ruleRows, slabRows, campaignRows, buildersRows, projectsRows, settingRows, commCounts, auditRows] =
    await Promise.all([
      db('commission_rules as cr')
        .join('projects as p', 'p.id', 'cr.project_id')
        .join('builders as b', 'b.id', 'p.builder_id')
        .join('cities as c', 'c.id', 'p.city_id')
        .leftJoin('users as u', 'u.id', 'cr.created_by')
        .leftJoin('users as du', 'du.id', 'cr.deactivated_by')
        .select(
          'cr.*',
          'p.project_code',
          'p.name as project_name',
          'p.builder_id',
          'b.name as builder_name',
          'c.name as city_name',
          db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS created_by_name"),
          db.raw("NULLIF(TRIM(COALESCE(du.first_name, '') || ' ' || COALESCE(du.last_name, '')), '') AS deactivated_by_name"),
        )
        .orderBy('cr.created_at', 'desc'),
      db('commission_slabs').orderBy(['commission_rule_id', 'min_units']),
      db('campaign_bonuses as cb')
        .leftJoin('users as u', 'u.id', 'cb.created_by')
        .select(
          'cb.*',
          db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS created_by_name"),
        )
        .orderBy('cb.created_at', 'desc'),
      db('builders').whereNull('deleted_at').select('id', 'builder_code', 'name').orderBy('name'),
      db('projects as p')
        .whereNull('p.deleted_at')
        .select('p.id', 'p.project_code', 'p.name', 'p.builder_id')
        .orderBy('p.name'),
      db('settings')
        .where('key', 'like', 'commission_%')
        .orWhere('key', 'like', 'builder_comm_%')
        .orWhere('key', 'like', 'project_comm_override_%')
        .select('key', 'value'),
      db('partner_commissions')
        .groupBy('commission_rule_id')
        .select(
          'commission_rule_id',
          db.raw('COUNT(*)::int AS cnt'),
          db.raw('COALESCE(SUM(total_amount), 0)::numeric AS total_amt'),
        ),
      db('audit_logs as al')
        .leftJoin('users as u', 'u.id', 'al.user_id')
        .whereIn('al.entity_type', ['commission_rule', 'campaign_bonus', 'setting'])
        .select(
          'al.*',
          db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS actor_name"),
        )
        .orderBy('al.created_at', 'desc')
        .limit(100),
    ]);

  const slabsByRule = new Map<number, Array<Record<string, unknown>>>();
  for (const s of slabRows) {
    const rid = Number(s.commission_rule_id);
    const list = slabsByRule.get(rid) ?? [];
    list.push({
      id: Number(s.id),
      min_units: Number(s.min_units),
      max_units: s.max_units === null ? null : Number(s.max_units),
      rate_percent: Number(s.rate_percent ?? 0),
      flat_bonus_amount: Number(s.flat_bonus_amount ?? 0),
      extra_rate_percent: Number(s.extra_rate_percent ?? 0),
    });
    slabsByRule.set(rid, list);
  }

  const commByRule = new Map<number, { cnt: number; total_amt: number }>(
    commCounts.map((c) => [Number(c.commission_rule_id), { cnt: Number(c.cnt ?? 0), total_amt: Number(c.total_amt ?? 0) }]),
  );

  const rules = ruleRows.map((r) => {
    const id = Number(r.id);
    const stats = commByRule.get(id) ?? { cnt: 0, total_amt: 0 };
    return {
      id,
      rule_code: String(r.rule_code),
      rule_name: String(r.rule_name),
      project: {
        id: Number(r.project_id),
        project_code: String(r.project_code),
        name: String(r.project_name),
        city_name: String(r.city_name),
        builder_id: Number(r.builder_id),
        builder_name: String(r.builder_name),
      },
      partner_category: String(r.partner_category),
      commission_base_type: String(r.commission_base_type),
      custom_commission_base: r.custom_commission_base === null ? null : Number(r.custom_commission_base),
      evaluation_period: String(r.evaluation_period),
      slab_calculation_type: String(r.slab_calculation_type),
      effective_from: toDateStr(r.effective_from),
      effective_to: r.effective_to ? toDateStr(r.effective_to) : null,
      is_active: Boolean(r.is_active),
      notes: String(r.notes ?? ''),
      slabs: slabsByRule.get(id) ?? [],
      active_bookings_count: stats.cnt,
      calculated_commissions: stats.cnt,
      total_commission_amount: stats.total_amt,
      deactivated_by: r.deactivated_by_name ? String(r.deactivated_by_name) : null,
      deactivated_at: r.deactivated_at ? toIso(r.deactivated_at) : null,
      deactivation_reason: r.deactivation_reason ? String(r.deactivation_reason) : null,
      created_by: String(r.created_by_name ?? 'Super Admin'),
      created_at: toIso(r.created_at),
      updated_at: toIso(r.updated_at),
    };
  });

  const campaigns = campaignRows.map((c) => ({
    id: Number(c.id),
    campaign_code: String(c.campaign_code),
    name: String(c.name),
    description: String(c.description ?? ''),
    start_date: toDateStr(c.start_date),
    end_date: toDateStr(c.end_date),
    project_id: c.project_id ? Number(c.project_id) : null,
    partner_category: c.partner_category ? String(c.partner_category) : null,
    property_type: c.property_type ? String(c.property_type) : null,
    min_units: Number(c.min_units ?? 1),
    bonus_type: String(c.bonus_type),
    bonus_value: Number(c.bonus_value ?? 0),
    applicability: String(c.applicability),
    is_active: Boolean(c.is_active),
    deactivation_reason: c.deactivation_reason ? String(c.deactivation_reason) : null,
    created_by: String(c.created_by_name ?? 'Super Admin'),
    created_at: toIso(c.created_at),
    updated_at: toIso(c.updated_at),
  }));

  const kv = new Map<string, unknown>(settingRows.map((s) => [String(s.key), s.value]));
  const storedCfg = kv.get('commission_module_settings');
  const settings =
    storedCfg && typeof storedCfg === 'object'
      ? storedCfg
      : {
          default_evaluation_period: 'quarterly',
          default_base_type: 'agreement_value',
          default_slab_calc_type: 'all_units',
          auto_calculate_on_confirm: true,
          clawback_window_days: 30,
        };

  const builder_commissions = buildersRows.map((b) => {
    const pct = kv.get(`builder_comm_${b.id}`);
    return {
      builder_id: Number(b.id),
      builder_code: String(b.builder_code),
      builder_name: String(b.name),
      default_commission_percent: typeof pct === 'number' ? pct : Number(pct ?? 2.5),
    };
  });

  const project_overrides = projectsRows.map((p) => {
    const ov = kv.get(`project_comm_override_${p.id}`);
    return {
      project_id: Number(p.id),
      project_code: String(p.project_code),
      project_name: String(p.name),
      builder_id: Number(p.builder_id),
      builder_commission_percent: ov === null || ov === undefined ? null : Number(ov),
    };
  });

  const audit_logs = auditRows.map((a) => ({
    id: String(a.id),
    entity_type: String(a.entity_type),
    entity_id: Number(a.entity_id ?? 0),
    action: String(a.action),
    actor: String(a.actor_name ?? 'Super Admin'),
    summary: `${String(a.entity_type).replace(/_/g, ' ')} ${String(a.action)}`,
    timestamp: toIso(a.created_at),
  }));

  return { rules, campaigns, settings, builder_commissions, project_overrides, audit_logs };
}

export async function commissionRulesRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];

  app.get('/', { preHandler }, async (_req, reply) => {
    return sendSuccess(reply, await listCommissionRulesPayload(), 'Commission rules retrieved');
  });

  app.post('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(createRuleSchema, request.body);
    const created = await createCommissionRuleTransactional(input, getActorId(request));
    const state = await listCommissionRulesPayload();
    return sendCreated(reply, { created, ...state }, 'Commission rule created');
  });

  app.patch('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(updateRuleSchema, request.body);
    await updateCommissionRuleTransactional(id, input, getActorId(request));
    return sendSuccess(reply, await listCommissionRulesPayload(), 'Commission rule updated');
  });

  app.post('/:id/clone', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(cloneRuleSchema, request.body);
    const cloned = await cloneCommissionRuleTransactional(id, input, getActorId(request));
    const state = await listCommissionRulesPayload();
    return sendCreated(reply, { created: cloned, ...state }, 'Commission rule cloned');
  });

  app.patch('/:id/toggle', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const actorId = getActorId(request);
    await withTransaction(async (trx) => {
      const existing = await trx('commission_rules').where({ id }).first();
      if (!existing) throw new NotFoundError('Commission rule not found');
      await trx('commission_rules').where({ id }).update({
        is_active: !existing.is_active,
        updated_by: actorId,
        updated_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'commission_rule',
        entity_id: id,
        action: existing.is_active ? 'deactivate' : 'activate',
        old_value: JSON.stringify({ is_active: existing.is_active }),
        new_value: JSON.stringify({ is_active: !existing.is_active }),
      });
    });
    return sendSuccess(reply, await listCommissionRulesPayload(), 'Commission rule toggled');
  });

  app.post('/:id/deactivate', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(deactivateSchema, request.body);
    const actorId = getActorId(request);
    await withTransaction(async (trx) => {
      const existing = await trx('commission_rules').where({ id }).first();
      if (!existing) throw new NotFoundError('Commission rule not found');
      await trx('commission_rules').where({ id }).update({
        is_active: false,
        deactivated_by: actorId,
        deactivated_at: trx.fn.now(),
        deactivation_reason: reason,
        updated_by: actorId,
        updated_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'commission_rule',
        entity_id: id,
        action: 'deactivate',
        old_value: JSON.stringify({ is_active: existing.is_active }),
        new_value: JSON.stringify({ is_active: false, reason }),
      });
    });
    return sendSuccess(reply, await listCommissionRulesPayload(), 'Commission rule deactivated');
  });

  app.post('/campaigns', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(createCampaignSchema, request.body);
    const actorId = getActorId(request);
    const createdId = await withTransaction(async (trx) => {
      const maxRow = await trx('campaign_bonuses').max('id as max_id').first();
      const campaign_code = `CAMP-${String(Number(maxRow?.max_id ?? 0) + 1).padStart(4, '0')}`;
      const [inserted] = await trx('campaign_bonuses')
        .insert({
          campaign_code,
          name: input.name,
          description: input.description,
          start_date: input.start_date,
          end_date: input.end_date,
          project_id: input.project_id,
          partner_category: input.partner_category,
          property_type: input.property_type,
          min_units: input.min_units,
          bonus_type: input.bonus_type,
          bonus_value: input.bonus_value,
          applicability: input.applicability,
          is_active: true,
          created_by: actorId,
        })
        .returning<{ id: number }[]>('id');
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'campaign_bonus',
        entity_id: Number(inserted?.id),
        action: 'create',
        old_value: null,
        new_value: JSON.stringify({ campaign_code, name: input.name }),
      });
      return Number(inserted?.id);
    });
    const state = await listCommissionRulesPayload();
    return sendCreated(reply, { createdId, ...state }, 'Campaign created');
  });

  app.patch('/campaigns/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(updateCampaignSchema, request.body);
    const actorId = getActorId(request);
    await withTransaction(async (trx) => {
      const existing = await trx('campaign_bonuses').where({ id }).first();
      if (!existing) throw new NotFoundError('Campaign bonus not found');
      await trx('campaign_bonuses').where({ id }).update({ ...input, updated_at: trx.fn.now() });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'campaign_bonus',
        entity_id: id,
        action: 'update',
        old_value: null,
        new_value: JSON.stringify(input),
      });
    });
    return sendSuccess(reply, await listCommissionRulesPayload(), 'Campaign updated');
  });

  app.post('/campaigns/:id/deactivate', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(deactivateSchema, request.body);
    const actorId = getActorId(request);
    await withTransaction(async (trx) => {
      const existing = await trx('campaign_bonuses').where({ id }).first();
      if (!existing) throw new NotFoundError('Campaign bonus not found');
      await trx('campaign_bonuses').where({ id }).update({
        is_active: false,
        deactivation_reason: reason,
        updated_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'campaign_bonus',
        entity_id: id,
        action: 'deactivate',
        old_value: null,
        new_value: JSON.stringify({ reason }),
      });
    });
    return sendSuccess(reply, await listCommissionRulesPayload(), 'Campaign deactivated');
  });

  app.put('/settings', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(commissionSettingsSchema, request.body);
    await upsertSetting('commission_module_settings', input, 'string', getActorId(request));
    return sendSuccess(reply, await listCommissionRulesPayload(), 'Commission settings saved');
  });

  app.put('/builders/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { default_commission_percent } = parseOrThrow(builderCommissionSchema, request.body);
    await upsertSetting(`builder_comm_${id}`, default_commission_percent, 'number', getActorId(request));
    return sendSuccess(reply, await listCommissionRulesPayload(), 'Builder default commission saved');
  });

  app.put('/projects/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { builder_commission_percent } = parseOrThrow(projectOverrideSchema, request.body);
    await upsertSetting(`project_comm_override_${id}`, builder_commission_percent, 'number', getActorId(request));
    await db('projects')
      .where({ id })
      .update({ builder_commission_percent, updated_at: db.fn.now() });
    return sendSuccess(reply, await listCommissionRulesPayload(), 'Project override saved');
  });
}
