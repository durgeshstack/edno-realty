import type { Knex } from 'knex';
import {
  ENCRYPTED_PLACEHOLDER,
  NOTIFICATION_TEMPLATE_SEEDS,
  canEditSettings,
  canViewSettingsCategory,
  formatSequenceCode,
  getSettingDefinition,
  isPasswordPolicyWeakened,
  renderNotificationTemplate,
  sanitizeSettingsForExport,
  type SettingCategory,
  type SettingPrimitive,
} from '@real-estate/shared';
import {
  previewNotificationTemplateSchema,
  updateCategorySettingsSchema,
  updateNotificationTemplateSchema,
  updateSingleSettingSchema,
  type UpdateCategorySettingsInput,
  type UpdateNotificationTemplateInput,
  type UpdateSingleSettingInput,
} from '@real-estate/validation';
import { withTransaction } from '../../core/database/index.js';
import { BadRequestError, ForbiddenError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import { encryptSecret } from '../../core/security/index.js';
import { logAudit } from '../audit/audit.service.js';

export interface ScopedSettingsUser {
  id: number;
  role: string;
  permissions?: readonly string[];
  ip_address?: string | null;
}

interface DbSettingRow {
  id: number;
  category: string;
  key: string;
  value: SettingPrimitive | string;
  value_type: string;
  is_encrypted: boolean;
  is_critical: boolean;
  default_value: SettingPrimitive | string | null;
  description: string | null;
  updated_by: number | null;
  updated_at: string;
}

interface DbTemplateRow {
  id: number;
  code: string;
  channel: 'email' | 'sms';
  subject: string | null;
  body: string;
  variables: string[] | string | null;
  is_active: boolean;
  is_system: boolean;
}

function parseSettingJson(raw: unknown): SettingPrimitive {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as SettingPrimitive;
    } catch {
      return raw;
    }
  }
  return raw as SettingPrimitive;
}

/**
 * BR-18: .env overrides DB for infrastructure secrets when present.
 */
export function resolveSettingWithEnvOverride(
  key: string,
  dbValue: SettingPrimitive,
  envMap: Record<string, string | undefined> = process.env,
): { value: SettingPrimitive; overridden_by_env: boolean } {
  const keyToEnv: Record<string, string> = {
    'integrations.smtp_host': 'SMTP_HOST',
    'integrations.smtp_port': 'SMTP_PORT',
    'integrations.smtp_username': 'SMTP_USER',
    'integrations.smtp_password': 'SMTP_PASSWORD',
    'integrations.ses_region': 'AWS_REGION',
    'integrations.ses_access_key': 'AWS_ACCESS_KEY_ID',
    'integrations.ses_secret_key': 'AWS_SECRET_ACCESS_KEY',
  };
  const envName = keyToEnv[key];
  const envVal = envName ? envMap[envName] : undefined;
  if (envVal !== undefined && envVal !== '') {
    return {
      value: key === 'integrations.smtp_port' ? Number(envVal) : envVal,
      overridden_by_env: true,
    };
  }
  return { value: dbValue, overridden_by_env: false };
}

/**
 * Updates one or more settings in a category transactionally:
 * - Enforces Super Admin / settings.update RBAC
 * - Requires confirmed: true if any changed setting is critical or weakens password policy
 * - Encrypts credential fields using AES-256-GCM before storage
 * - Logs settings_history + audit_logs
 * - Calls optional cache invalidation callback
 */
export async function updateCategorySettingsTransactional(
  params: {
    category: Exclude<SettingCategory, 'notifications'>;
    user: ScopedSettingsUser;
    input: UpdateCategorySettingsInput;
    onInvalidateCache?: (category: string) => Promise<void> | void;
  },
  existingTrx?: Knex.Transaction,
): Promise<{ updated: string[]; updated_at: string }> {
  if (!canEditSettings(params.user)) {
    throw new ForbiddenError('Only Super Admin can modify platform settings.');
  }
  const parsed = updateCategorySettingsSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid settings payload.');
  }
  const { settings: incoming, confirmed } = parsed.data;
  const keys = Object.keys(incoming);
  if (keys.length === 0) {
    throw new ValidationError('No settings supplied.');
  }

  for (const key of keys) {
    const def = getSettingDefinition(key);
    if (!def || def.category !== params.category) {
      throw new ValidationError(`Setting '${key}' is not valid for category '${params.category}'.`);
    }
    const val = incoming[key];
    if (typeof val === 'number' && def.min !== undefined && val < def.min) {
      throw new ValidationError(`${def.label} must be >= ${def.min}.`);
    }
    if (typeof val === 'number' && def.max !== undefined && val > def.max) {
      throw new ValidationError(`${def.label} must be <= ${def.max}.`);
    }
  }

  const criticalKeys = keys.filter((k) => getSettingDefinition(k)?.is_critical);
  if (criticalKeys.length > 0 && !confirmed) {
    throw new BadRequestError(
      'This category has critical settings. Set confirmed: true to proceed.',
      criticalKeys.map((field) => ({ field, message: 'Confirmation required' })),
      'CONFIRMATION_REQUIRED',
    );
  }

  const result = await withTransaction(async (trx) => {
    const existingRows = await trx<DbSettingRow>('settings').whereIn('key', keys);
    const byKey = new Map(existingRows.map((r) => [r.key, r]));

    // BR-10: Password policy weakening guard
    if (params.category === 'system') {
      const currentMap: Record<string, SettingPrimitive> = {};
      for (const row of existingRows) {
        currentMap[row.key] = parseSettingJson(row.value);
      }
      if (isPasswordPolicyWeakened(currentMap, incoming) && !confirmed) {
        throw new BadRequestError(
          'Weakening password policy requires explicit confirmation.',
          [],
          'CONFIRMATION_REQUIRED',
        );
      }
    }

    const updatedKeys: string[] = [];
    for (const key of keys) {
      const def = getSettingDefinition(key)!;
      const existing = byKey.get(key);
      if (!existing) continue;

      const rawVal = incoming[key]!;
      // Preserve encrypted secret when UI sends placeholder
      if (def.is_encrypted && rawVal === ENCRYPTED_PLACEHOLDER) continue;

      const oldVal = parseSettingJson(existing.value);
      const valueToStore =
        def.is_encrypted && typeof rawVal === 'string' && rawVal.length > 0
          ? encryptSecret(rawVal)
          : rawVal;

      await trx('settings')
        .where({ id: existing.id })
        .update({
          value: JSON.stringify(valueToStore),
          updated_by: params.user.id,
          updated_at: trx.fn.now(),
        });

      await trx('settings_history').insert({
        setting_id: existing.id,
        setting_key: key,
        old_value: JSON.stringify(def.is_encrypted && oldVal ? ENCRYPTED_PLACEHOLDER : oldVal),
        new_value: JSON.stringify(def.is_encrypted && rawVal ? ENCRYPTED_PLACEHOLDER : rawVal),
        changed_by: params.user.id,
        ip_address: params.user.ip_address ?? null,
      });

      updatedKeys.push(key);
    }

    await logAudit(
      {
        user_type: 'user',
        user_id: params.user.id,
        entity_type: 'setting',
        entity_id: 0,
        entity_label: params.category,
        action: 'bulk_update',
        new_value: { category: params.category, updated_keys: updatedKeys },
        ip_address: params.user.ip_address ?? null,
      },
      trx,
    );

    return { updated: updatedKeys, updated_at: new Date().toISOString() };
  }, existingTrx);

  await params.onInvalidateCache?.(params.category);
  return result;
}

export async function updateSingleSettingTransactional(
  params: {
    key: string;
    user: ScopedSettingsUser;
    input: UpdateSingleSettingInput;
    onInvalidateCache?: (category: string) => Promise<void> | void;
  },
  existingTrx?: Knex.Transaction,
) {
  const def = getSettingDefinition(params.key);
  if (!def) throw new NotFoundError(`Setting '${params.key}' not found.`);
  const parsed = updateSingleSettingSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid setting value.');
  }
  return updateCategorySettingsTransactional(
    {
      category: def.category,
      user: params.user,
      input: { settings: { [def.key]: parsed.data.value }, confirmed: parsed.data.confirmed },
      onInvalidateCache: params.onInvalidateCache,
    },
    existingTrx,
  );
}

export async function resetSettingTransactional(
  params: {
    key: string;
    user: ScopedSettingsUser;
    onInvalidateCache?: (category: string) => Promise<void> | void;
  },
  existingTrx?: Knex.Transaction,
): Promise<{ key: string; value: SettingPrimitive }> {
  if (!canEditSettings(params.user)) {
    throw new ForbiddenError('Only Super Admin can reset settings.');
  }
  const def = getSettingDefinition(params.key);
  if (!def) throw new NotFoundError(`Setting '${params.key}' not found.`);

  const out = await withTransaction(async (trx) => {
    const existing = await trx<DbSettingRow>('settings').where({ key: params.key }).first();
    if (!existing) throw new NotFoundError(`Setting '${params.key}' not found in DB.`);
    const oldVal = parseSettingJson(existing.value);

    await trx('settings')
      .where({ id: existing.id })
      .update({
        value: JSON.stringify(def.default_value),
        updated_by: params.user.id,
        updated_at: trx.fn.now(),
      });

    await trx('settings_history').insert({
      setting_id: existing.id,
      setting_key: params.key,
      old_value: JSON.stringify(def.is_encrypted && oldVal ? ENCRYPTED_PLACEHOLDER : oldVal),
      new_value: JSON.stringify(def.default_value),
      changed_by: params.user.id,
      ip_address: params.user.ip_address ?? null,
    });

    await logAudit(
      {
        user_type: 'user',
        user_id: params.user.id,
        entity_type: 'setting',
        entity_id: Number(existing.id),
        entity_label: params.key,
        action: 'reset',
        old_value: { value: def.is_encrypted && oldVal ? ENCRYPTED_PLACEHOLDER : oldVal },
        new_value: { value: def.default_value },
        ip_address: params.user.ip_address ?? null,
      },
      trx,
    );

    return { key: params.key, value: def.default_value };
  }, existingTrx);

  await params.onInvalidateCache?.(def.category);
  return out;
}

export function exportSettingsPayload(
  values: Record<string, SettingPrimitive>,
  exportedBy: string,
) {
  return {
    exported_at: new Date().toISOString(),
    exported_by: exportedBy,
    settings: sanitizeSettingsForExport(values),
  };
}

export function assertCanReadCategory(
  category: SettingCategory,
  user: ScopedSettingsUser,
): void {
  if (!canViewSettingsCategory(category, user)) {
    throw new ForbiddenError(`You do not have access to ${category} settings.`);
  }
}

/**
 * Notification Templates (BR-14 variable check, BR-15 system OTP template lock).
 */
export async function updateNotificationTemplateTransactional(
  params: {
    template_id: number;
    user: ScopedSettingsUser;
    input: UpdateNotificationTemplateInput;
  },
  existingTrx?: Knex.Transaction,
): Promise<void> {
  if (!canEditSettings(params.user)) {
    throw new ForbiddenError('Only Super Admin can update notification templates.');
  }
  const parsed = updateNotificationTemplateSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid template payload.');
  }

  await withTransaction(async (trx) => {
    const existing = await trx<DbTemplateRow>('notification_templates')
      .where({ id: params.template_id })
      .first();
    if (!existing) throw new NotFoundError('Notification template not found.');
    if (existing.is_system) {
      throw new ForbiddenError('System OTP templates are locked and cannot be edited.');
    }

    const allowedVars = Array.isArray(existing.variables)
      ? existing.variables
      : typeof existing.variables === 'string'
        ? (JSON.parse(existing.variables) as string[])
        : [];
    const check = renderNotificationTemplate({
      subject: parsed.data.subject ?? existing.subject,
      body: parsed.data.body,
      allowed_variables: allowedVars,
      sample_data: {},
    });
    if (check.invalid_variables.length > 0) {
      throw new ValidationError(
        `Invalid template variable(s): ${check.invalid_variables.join(', ')}`,
      );
    }

    await trx('notification_templates')
      .where({ id: params.template_id })
      .update({
        ...(parsed.data.subject !== undefined ? { subject: parsed.data.subject } : {}),
        body: parsed.data.body,
        ...(parsed.data.is_active !== undefined ? { is_active: parsed.data.is_active } : {}),
        updated_by: params.user.id,
        updated_at: trx.fn.now(),
      });

    await logAudit(
      {
        user_type: 'user',
        user_id: params.user.id,
        entity_type: 'notification_template',
        entity_id: params.template_id,
        entity_label: existing.code,
        action: 'update',
        old_value: { subject: existing.subject, body: existing.body },
        new_value: { subject: parsed.data.subject ?? existing.subject, body: parsed.data.body },
      },
      trx,
    );
  }, existingTrx);
}

export async function resetNotificationTemplateTransactional(
  params: { template_id: number; user: ScopedSettingsUser },
  existingTrx?: Knex.Transaction,
): Promise<void> {
  if (!canEditSettings(params.user)) {
    throw new ForbiddenError('Only Super Admin can reset notification templates.');
  }
  await withTransaction(async (trx) => {
    const existing = await trx<DbTemplateRow>('notification_templates')
      .where({ id: params.template_id })
      .first();
    if (!existing) throw new NotFoundError('Notification template not found.');
    if (existing.is_system) {
      throw new ForbiddenError('System OTP templates cannot be reset or modified.');
    }
    const seed = NOTIFICATION_TEMPLATE_SEEDS.find((s) => s.code === existing.code);
    if (!seed) throw new NotFoundError('Default template seed not found.');

    await trx('notification_templates')
      .where({ id: params.template_id })
      .update({
        subject: seed.subject,
        body: seed.body,
        is_active: true,
        updated_by: params.user.id,
        updated_at: trx.fn.now(),
      });

    await logAudit(
      {
        user_type: 'user',
        user_id: params.user.id,
        entity_type: 'notification_template',
        entity_id: params.template_id,
        entity_label: existing.code,
        action: 'reset',
      },
      trx,
    );
  }, existingTrx);
}

export function previewNotificationTemplate(
  template: { subject: string | null; body: string; variables: string[] },
  rawSampleData: Record<string, string>,
) {
  const parsed = previewNotificationTemplateSchema.safeParse({ sample_data: rawSampleData });
  if (!parsed.success) {
    throw new ValidationError('Invalid sample data payload.');
  }
  return renderNotificationTemplate({
    subject: template.subject,
    body: template.body,
    allowed_variables: template.variables,
    sample_data: parsed.data.sample_data,
  });
}

/**
 * Atomic sequence generator (BR-12 / BR-13: yearly reset for YYYY formats, GLOBAL otherwise).
 */
export async function nextSequenceCodeTransactional(
  params: {
    entity_type: string;
    prefix: string;
    yearly_reset: boolean;
    year?: number;
    pad_length: number;
  },
  existingTrx?: Knex.Transaction,
): Promise<{ code: string; sequence: number; period: string }> {
  const year = params.year ?? new Date().getUTCFullYear();
  const period = params.yearly_reset ? String(year) : 'GLOBAL';

  return withTransaction(async (trx) => {
    const result = await trx.raw<{ rows: Array<{ current_value: string | number }> }>(
      `INSERT INTO sequences (entity_type, period, current_value, updated_at)
       VALUES (?, ?, 1, NOW())
       ON CONFLICT (entity_type, period)
       DO UPDATE SET current_value = sequences.current_value + 1, updated_at = NOW()
       RETURNING current_value`,
      [params.entity_type, period],
    );
    const seq = Number(result.rows[0]?.current_value ?? 1);
    return {
      code: formatSequenceCode({
        prefix: params.prefix,
        sequence: seq,
        year,
        yearly_reset: params.yearly_reset,
        pad_length: params.pad_length,
      }),
      sequence: seq,
      period,
    };
  }, existingTrx);
}
