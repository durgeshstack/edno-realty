import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  ENCRYPTED_PLACEHOLDER,
  NOTIFICATION_TEMPLATE_SEEDS,
  SETTINGS_DEFINITIONS,
  type SettingPrimitive,
} from '@real-estate/shared';
import { db } from '../../core/database/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  resetNotificationTemplateTransactional,
  resetSettingTransactional,
  updateCategorySettingsTransactional,
  updateNotificationTemplateTransactional,
} from './settings.service.js';

const saveCategorySchema = z.object({
  category: z.string().trim().min(1),
  updates: z.record(z.union([z.string(), z.number(), z.boolean(), z.array(z.string()), z.null()])),
  confirmed: z.boolean().optional().default(false),
});

const resetSettingSchema = z.object({
  key: z.string().trim().min(1),
});

const templateParamSchema = z.object({ id: z.coerce.number().int().positive() });

const updateTemplateSchema = z.object({
  subject: z.string().nullable().optional().default(null),
  body: z.string().min(1),
  is_active: z.boolean(),
});

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value ? String(value) : new Date().toISOString();
}

function parseJsonValue(raw: unknown, valueType: string, isEncrypted: boolean): SettingPrimitive {
  if (isEncrypted && raw !== null && raw !== undefined && raw !== '') {
    return ENCRYPTED_PLACEHOLDER;
  }
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'boolean' || typeof raw === 'number') return raw;
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string') {
    if (valueType === 'boolean') return raw === 'true';
    if (valueType === 'number') {
      const n = Number(raw);
      return Number.isFinite(n) ? n : 0;
    }
    return raw;
  }
  return JSON.stringify(raw);
}

async function listSettingsPayload() {
  // Ensure default templates exist in DB once so edits/resets persist seamlessly
  const existingCountRow = await db('notification_templates').count('* as c').first();
  if (Number(existingCountRow?.c ?? 0) === 0 && NOTIFICATION_TEMPLATE_SEEDS.length > 0) {
    for (const seed of NOTIFICATION_TEMPLATE_SEEDS) {
      await db('notification_templates')
        .insert({
          code: seed.code,
          channel: seed.channel,
          subject: seed.subject,
          body: seed.body,
          variables: JSON.stringify(seed.variables),
          is_active: seed.is_active,
          is_system: seed.is_system,
        })
        .onConflict('code')
        .ignore();
    }
  }

  const [settingRows, templateRows, historyRows] = await Promise.all([
    db('settings').select('*'),
    db('notification_templates').orderBy('id', 'asc'),
    db('settings_history as sh')
      .leftJoin('users as u', 'u.id', 'sh.changed_by')
      .select(
        'sh.*',
        db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS changed_by_name"),
      )
      .orderBy('sh.created_at', 'desc')
      .limit(100),
  ]);

  const values: Record<string, SettingPrimitive> = {};
  for (const def of SETTINGS_DEFINITIONS) {
    values[def.key] = def.default_value;
  }

  let lastUpdatedAt = new Date().toISOString();
  const lastUpdatedBy = 'Super Admin';
  for (const r of settingRows) {
    const key = String(r.key ?? '');
    if (!key) continue;
    const def = SETTINGS_DEFINITIONS.find((d) => d.key === key);
    const val = parseJsonValue(
      r.value,
      String(r.value_type ?? def?.value_type ?? 'string'),
      Boolean(r.is_encrypted ?? def?.is_encrypted),
    );
    values[key] = val;
    if (r.updated_at) {
      const iso = toIso(r.updated_at);
      if (iso > lastUpdatedAt || lastUpdatedBy === 'Super Admin') lastUpdatedAt = iso;
    }
  }

  const seedByCode = new Map(NOTIFICATION_TEMPLATE_SEEDS.map((s) => [s.code, s]));
  const templates = templateRows.map((t) => {
    const code = String(t.code);
    const seed = seedByCode.get(code);
    const rawVars = typeof t.variables === 'string' ? JSON.parse(t.variables) : t.variables;
    return {
      id: Number(t.id),
      code,
      name: seed?.name ?? code.replace(/_/g, ' '),
      category: seed?.category ?? 'system',
      channel: String(t.channel ?? 'email') as 'email' | 'sms' | 'whatsapp',
      subject: t.subject ? String(t.subject) : null,
      body: String(t.body ?? ''),
      variables: Array.isArray(rawVars) ? rawVars.map(String) : (seed?.variables ?? []),
      is_active: t.is_active !== false,
      is_system: Boolean(t.is_system),
    };
  });

  const defByKey = new Map(SETTINGS_DEFINITIONS.map((d) => [d.key, d]));
  const history = historyRows.map((h) => {
    const key = String(h.setting_key ?? '');
    const def = defByKey.get(key);
    return {
      id: Number(h.id),
      setting_key: key,
      category: def?.category ?? 'system',
      old_value: parseJsonValue(h.old_value, def?.value_type ?? 'string', Boolean(def?.is_encrypted)),
      new_value: parseJsonValue(h.new_value, def?.value_type ?? 'string', Boolean(def?.is_encrypted)),
      changed_by: String(h.changed_by_name ?? 'Super Admin'),
      ip_address: String(h.ip_address ?? '—'),
      created_at: toIso(h.created_at),
    };
  });

  return {
    values,
    templates,
    history,
    last_updated_at: lastUpdatedAt,
    last_updated_by: lastUpdatedBy,
  };
}

export async function settingsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];

  app.get('/', { preHandler }, async (_req, reply) => {
    return sendSuccess(reply, await listSettingsPayload(), 'Settings retrieved');
  });

  app.patch('/category', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(saveCategorySchema, request.body);
    const actorId = request.authUser ? Number(request.authUser.sub) || 1 : 1;
    await updateCategorySettingsTransactional({
      category: input.category as
        | 'company'
        | 'system'
        | 'tax'
        | 'business'
        | 'numbering'
        | 'integrations'
        | 'features',
      user: { id: actorId, role: request.authUser?.role ?? 'super_admin', ip_address: request.ip },
      input: {
        settings: input.updates,
        confirmed: input.confirmed,
      },
    });
    return sendSuccess(reply, await listSettingsPayload(), 'Settings updated');
  });

  app.post('/reset', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { key } = parseOrThrow(resetSettingSchema, request.body);
    const actorId = request.authUser ? Number(request.authUser.sub) || 1 : 1;
    await resetSettingTransactional({
      key,
      user: { id: actorId, role: request.authUser?.role ?? 'super_admin', ip_address: request.ip },
    });
    return sendSuccess(reply, await listSettingsPayload(), 'Setting reset');
  });

  app.patch('/templates/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(templateParamSchema, request.params);
    const input = parseOrThrow(updateTemplateSchema, request.body);
    const actorId = request.authUser ? Number(request.authUser.sub) || 1 : 1;
    await updateNotificationTemplateTransactional({
      template_id: id,
      user: { id: actorId, role: request.authUser?.role ?? 'super_admin', ip_address: request.ip },
      input: { subject: input.subject ?? null, body: input.body, is_active: input.is_active },
    });
    return sendSuccess(reply, await listSettingsPayload(), 'Template updated');
  });

  app.post('/templates/:id/reset', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(templateParamSchema, request.params);
    const actorId = request.authUser ? Number(request.authUser.sub) || 1 : 1;
    await resetNotificationTemplateTransactional({
      template_id: id,
      user: { id: actorId, role: request.authUser?.role ?? 'super_admin', ip_address: request.ip },
    });
    return sendSuccess(reply, await listSettingsPayload(), 'Template reset');
  });
}
