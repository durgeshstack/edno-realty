import crypto from 'node:crypto';
import type { Knex } from 'knex';
import {
  NOTIFICATION_TEMPLATE_SEEDS,
  SETTINGS_DEFINITIONS,
  type SettingPrimitive,
} from '@real-estate/shared';
import { db, withTransaction } from '../../core/database/index.js';
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';
import { hashPassword, verifyPassword } from '../../core/security/index.js';
import { logAudit } from '../audit/audit.service.js';

export interface CitySettingsScope {
  userId: number;
  city: {
    id: number;
    name: string;
    state_id: number;
    state_name: string;
    state_code: string;
    is_active: boolean;
    created_at: string;
  };
}

const CITY_VISIBLE_CATEGORIES = new Set([
  'company',
  'tax',
  'lead',
  'booking',
  'commission',
  'numbering',
]);

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value ? String(value) : new Date().toISOString();
}

function maskBankAccount(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '—';
  if (s.length <= 4) return 'XXXX';
  return `${'X'.repeat(Math.min(8, s.length - 4))}${s.slice(-4)}`;
}

function parseSettingRaw(raw: unknown, valueType: string): SettingPrimitive {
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

export async function resolveCitySettingsScope(
  actorId: number,
  trx: Knex = db,
): Promise<CitySettingsScope> {
  const row = await trx('users as u')
    .join('cities as c', 'c.id', 'u.city_id')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .select(
      'u.id',
      'u.city_id',
      'c.name as city_name',
      'c.state_id',
      'c.status as city_status',
      'c.created_at as city_created_at',
      's.name as state_name',
      's.code as state_code',
    )
    .where('u.id', actorId)
    .where('u.role_slug', 'city_admin')
    .where('u.status', 'active')
    .whereNull('u.deleted_at')
    .where('c.status', 'active')
    .whereNull('c.deleted_at')
    .first();

  if (!row || !row.city_id) {
    throw new ForbiddenError('City Admin must be assigned to an active city to access city settings.');
  }

  return {
    userId: Number(row.id),
    city: {
      id: Number(row.city_id),
      name: String(row.city_name),
      state_id: Number(row.state_id ?? 0),
      state_name: String(row.state_name ?? ''),
      state_code: String(row.state_code ?? ''),
      is_active: String(row.city_status) === 'active',
      created_at: toIso(row.city_created_at),
    },
  };
}

async function loadAllSettingValues() {
  const rows = await db('settings').select('*');
  const values: Record<string, SettingPrimitive> = {};
  for (const def of SETTINGS_DEFINITIONS) {
    values[def.key] = def.default_value;
  }

  let lastUpdatedAt = new Date().toISOString();
  for (const r of rows) {
    const key = String(r.key);
    const def = SETTINGS_DEFINITIONS.find((d) => d.key === key);
    if (!def || def.is_encrypted) continue;
    values[key] = parseSettingRaw(r.value, def.value_type);
    const ts = toIso(r.updated_at);
    if (ts > lastUpdatedAt) lastUpdatedAt = ts;
  }

  return { values, lastUpdatedAt };
}

function pickCategorySettings(
  values: Record<string, SettingPrimitive>,
  category: string,
): Record<string, SettingPrimitive> {
  const out: Record<string, SettingPrimitive> = {};
  for (const def of SETTINGS_DEFINITIONS) {
    if (def.category !== category || def.is_encrypted) continue;
    if (def.key === 'company.bank_account_number') {
      out[def.key] = maskBankAccount(values[def.key]);
    } else {
      out[def.key] = values[def.key] ?? def.default_value;
    }
  }
  return out;
}

export async function getCityAllSettings(scope: CitySettingsScope) {
  const { values, lastUpdatedAt } = await loadAllSettingValues();
  return {
    city: { id: scope.city.id, name: scope.city.name, state_code: scope.city.state_code },
    read_only: true,
    categories: {
      company: pickCategorySettings(values, 'company'),
      tax: pickCategorySettings(values, 'tax'),
      lead: pickCategorySettings(values, 'lead'),
      booking: pickCategorySettings(values, 'booking'),
      commission: pickCategorySettings(values, 'commission'),
      numbering: pickCategorySettings(values, 'numbering'),
    },
    warnings: ['Tax configuration — CA review required for changes. Contact Super Admin.'],
    metadata: {
      last_updated_at: lastUpdatedAt,
      managed_by: 'Super Admin',
    },
  };
}

export async function getCityCategorySettings(category: string, scope: CitySettingsScope) {
  if (!CITY_VISIBLE_CATEGORIES.has(category)) {
    throw new ForbiddenError('This settings category is managed by Super Admin only.');
  }
  const { values, lastUpdatedAt } = await loadAllSettingValues();
  return {
    city: { id: scope.city.id, name: scope.city.name },
    read_only: true,
    category,
    data: pickCategorySettings(values, category),
    ...(category === 'tax'
      ? {
          warnings: [
            'Tax configuration changes require CA review.',
            'Contact Super Admin for any tax-related updates.',
          ],
        }
      : {}),
    metadata: {
      last_updated_at: lastUpdatedAt,
      managed_by: 'Super Admin',
    },
  };
}

export async function getCityBusinessRules() {
  const { values, lastUpdatedAt } = await loadAllSettingValues();
  return {
    read_only: true,
    data: {
      lead: pickCategorySettings(values, 'lead'),
      booking: pickCategorySettings(values, 'booking'),
      commission: pickCategorySettings(values, 'commission'),
    },
    metadata: {
      last_updated_at: lastUpdatedAt,
      managed_by: 'Super Admin',
    },
  };
}

export async function getCityIntegrationsStatus() {
  const { values } = await loadAllSettingValues();
  const smtpHost = String(values['integrations.smtp_host'] ?? '').trim();
  const smsSender = String(values['integrations.sms_sender_id'] ?? '').trim();
  const smsEnabled = Boolean(values['integrations.sms_enabled']);

  return {
    read_only: true,
    integrations: {
      email: {
        provider: String(values['integrations.email_provider'] ?? 'smtp'),
        status: smtpHost ? 'connected' : 'not_configured',
        from_email: String(values['integrations.smtp_from_email'] ?? ''),
      },
      sms: {
        provider: String(values['integrations.sms_provider'] ?? 'msg91'),
        status: smsEnabled && smsSender ? 'connected' : 'not_configured',
        sender_id: smsSender || null,
      },
      whatsapp: {
        enabled: false,
        status: 'not_configured',
      },
      cloud_calling: {
        enabled: false,
        status: 'not_configured',
      },
    },
    metadata: {
      managed_by: 'Super Admin',
    },
  };
}

export async function getCityFeatureFlags() {
  const { values, lastUpdatedAt } = await loadAllSettingValues();
  const features = SETTINGS_DEFINITIONS.filter((d) => d.category === 'features').map((d) => ({
    key: d.key,
    label: d.label,
    description: d.description,
    enabled: Boolean(values[d.key] ?? d.default_value),
  }));
  return {
    read_only: true,
    features,
    metadata: {
      last_updated_at: lastUpdatedAt,
      managed_by: 'Super Admin',
    },
  };
}

async function ensureTemplateSeeds() {
  const countRow = await db('notification_templates').count('* as c').first();
  if (Number(countRow?.c ?? 0) === 0 && NOTIFICATION_TEMPLATE_SEEDS.length > 0) {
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
}

export async function listCityNotificationTemplates(query: {
  search?: string;
  channel?: string;
  page?: number;
  limit?: number;
}) {
  await ensureTemplateSeeds();
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(100, Math.max(1, query.limit ?? 20));
  const offset = (page - 1) * limit;

  let q = db('notification_templates');
  if (query.channel && query.channel !== 'all') q = q.where('channel', query.channel);
  if (query.search?.trim()) {
    const s = `%${query.search.trim()}%`;
    q = q.where((qb) => qb.whereILike('code', s).orWhereILike('subject', s));
  }

  const countRow = await q.clone().count('* as cnt').first();
  const total = Number(countRow?.cnt ?? 0);
  const rows = await q.clone().orderBy('id', 'asc').limit(limit).offset(offset);

  return {
    read_only: true,
    data: rows.map((r) => ({
      id: Number(r.id),
      code: String(r.code),
      channel: String(r.channel),
      subject: r.subject ? String(r.subject) : null,
      is_active: Boolean(r.is_active),
      is_system: Boolean(r.is_system),
      updated_at: toIso(r.updated_at),
    })),
    pagination: {
      current_page: page,
      per_page: limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    },
    metadata: { managed_by: 'Super Admin' },
  };
}

export async function getCityNotificationTemplate(id: number) {
  await ensureTemplateSeeds();
  const r = await db('notification_templates').where({ id }).first();
  if (!r) throw new NotFoundError('Notification template not found.');
  const vars = Array.isArray(r.variables)
    ? r.variables.map(String)
    : typeof r.variables === 'string'
      ? (JSON.parse(r.variables) as string[])
      : [];
  return {
    read_only: true,
    id: Number(r.id),
    code: String(r.code),
    channel: String(r.channel),
    subject: r.subject ? String(r.subject) : null,
    body: String(r.body),
    variables: vars,
    is_active: Boolean(r.is_active),
    is_system: Boolean(r.is_system),
    updated_at: toIso(r.updated_at),
    actions_available: {
      can_edit: false,
      can_reset: false,
      can_preview: true,
    },
  };
}

export async function previewCityNotificationTemplate(
  id: number,
  sampleData: Record<string, string>,
) {
  const tpl = await getCityNotificationTemplate(id);
  const { values } = await loadAllSettingValues();
  const companyName = String(values['company.name'] ?? 'ABC Realty');
  const merged: Record<string, string> = {
    company_name: companyName,
    ...sampleData,
  };
  const interpolate = (text: string) =>
    text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => merged[key] ?? `{{${key}}}`);

  return {
    subject: tpl.subject ? interpolate(tpl.subject) : null,
    body: interpolate(tpl.body),
    variables_used: tpl.variables,
  };
}

export async function getCityInfo(scope: CitySettingsScope) {
  const admin = await db('users')
    .select('id', 'first_name', 'last_name', 'email', 'mobile')
    .where({ id: scope.userId })
    .first();

  return {
    id: scope.city.id,
    name: scope.city.name,
    state: {
      id: scope.city.state_id,
      name: scope.city.state_name,
      code: scope.city.state_code,
    },
    status: scope.city.is_active ? 'active' : 'inactive',
    city_admin: admin
      ? {
          id: Number(admin.id),
          name: `${admin.first_name ?? ''} ${admin.last_name ?? ''}`.trim(),
          email: String(admin.email),
          mobile: admin.mobile ? String(admin.mobile) : null,
        }
      : null,
    created_at: scope.city.created_at,
  };
}

export async function getCityAdminProfile(scope: CitySettingsScope) {
  const user = await db('users')
    .select(
      'id',
      'first_name',
      'last_name',
      'email',
      'mobile',
      'role_slug',
      'twofa_enabled',
      'last_login_at',
      'created_at',
    )
    .where({ id: scope.userId })
    .first();
  if (!user) throw new NotFoundError('User profile not found.');

  return {
    id: Number(user.id),
    employee_code: `EMP${String(user.id).padStart(4, '0')}`,
    first_name: String(user.first_name ?? ''),
    last_name: String(user.last_name ?? ''),
    email: String(user.email),
    mobile: user.mobile ? String(user.mobile) : null,
    role: { slug: String(user.role_slug), name: 'City Admin' },
    city: { id: scope.city.id, name: scope.city.name },
    twofa_enabled: Boolean(user.twofa_enabled),
    last_login_at: user.last_login_at ? toIso(user.last_login_at) : null,
    created_at: toIso(user.created_at),
    actions_available: {
      can_edit_name: true,
      can_change_password: true,
      can_toggle_2fa: true,
      can_manage_sessions: true,
      can_edit_role: false,
      can_edit_city: false,
    },
  };
}

export async function updateCityAdminProfile(
  scope: CitySettingsScope,
  input: { first_name: string; last_name?: string | null },
) {
  return withTransaction(async (trx) => {
    const existing = await trx('users')
      .select('id', 'first_name', 'last_name')
      .where({ id: scope.userId })
      .first();
    if (!existing) throw new NotFoundError('User profile not found.');

    const [updated] = await trx('users')
      .where({ id: scope.userId })
      .update({
        first_name: input.first_name.trim(),
        last_name: input.last_name?.trim() || null,
        updated_at: trx.fn.now(),
      })
      .returning(['id', 'first_name', 'last_name', 'updated_at']);

    await logAudit(
      {
        user_type: 'user',
        user_id: scope.userId,
        entity_type: 'user',
        entity_id: scope.userId,
        city_id: scope.city.id,
        action: 'update',
        old_value: { first_name: existing.first_name, last_name: existing.last_name },
        new_value: { first_name: updated!.first_name, last_name: updated!.last_name },
      },
      trx,
    );

    return {
      id: Number(updated!.id),
      first_name: String(updated!.first_name),
      last_name: updated!.last_name ? String(updated!.last_name) : null,
      updated_at: toIso(updated!.updated_at),
      message: 'Profile updated.',
    };
  });
}

export async function changeCityAdminPassword(
  scope: CitySettingsScope,
  input: { current_password: string; new_password: string; confirm_password: string },
  currentTokenHash?: string | null,
) {
  if (input.new_password !== input.confirm_password) {
    throw new ValidationError('New password and confirmation do not match.');
  }
  if (input.new_password === input.current_password) {
    throw new ValidationError('New password must be different from current password.');
  }

  const { values } = await loadAllSettingValues();
  const minLen = Number(values['system.password_min_length'] ?? 8);
  if (input.new_password.length < minLen) {
    throw new ValidationError(`Password must be at least ${minLen} characters long.`);
  }

  return withTransaction(async (trx) => {
    const user = await trx('users')
      .select('id', 'password_hash')
      .where({ id: scope.userId })
      .first();
    if (!user) throw new NotFoundError('User not found.');

    const valid = await verifyPassword(input.current_password, String(user.password_hash));
    if (!valid) {
      throw new ValidationError('Current password is incorrect.');
    }

    const newHash = await hashPassword(input.new_password);
    await trx('users').where({ id: scope.userId }).update({
      password_hash: newHash,
      password_changed_at: trx.fn.now(),
      updated_at: trx.fn.now(),
    });

    let revokeQuery = trx('user_sessions')
      .where({ user_id: scope.userId })
      .whereNull('revoked_at');
    if (currentTokenHash) {
      revokeQuery = revokeQuery.whereNot({ token_hash: currentTokenHash });
    }
    const revoked = await revokeQuery.update({ revoked_at: trx.fn.now() });

    await logAudit(
      {
        user_type: 'user',
        user_id: scope.userId,
        entity_type: 'user',
        entity_id: scope.userId,
        city_id: scope.city.id,
        action: 'password_change',
        old_value: null,
        new_value: { sessions_revoked: Number(revoked) },
      },
      trx,
    );

    return {
      message: 'Password changed. Other sessions logged out.',
      sessions_revoked: Number(revoked),
    };
  });
}

export function generateBase32Secret(bytes = 20): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const buf = crypto.randomBytes(bytes);
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += alphabet[(value << (5 - bits)) & 31];
  return out;
}

function decodeBase32(secret: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of secret.toUpperCase().replace(/=+$/, '')) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function verifyTotpCode(secret: string, code: string): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const key = decodeBase32(secret);
  const counter = Math.floor(Date.now() / 1000 / 30);
  for (const offset of [-1, 0, 1]) {
    const buf = Buffer.alloc(8);
    buf.writeBigUInt64BE(BigInt(counter + offset));
    const hmac = crypto.createHmac('sha1', key).update(buf).digest();
    const pos = hmac[hmac.length - 1]! & 0x0f;
    const bin =
      ((hmac[pos]! & 0x7f) << 24) |
      ((hmac[pos + 1]! & 0xff) << 16) |
      ((hmac[pos + 2]! & 0xff) << 8) |
      (hmac[pos + 3]! & 0xff);
    const totp = String(bin % 1_000_000).padStart(6, '0');
    if (totp === code) return true;
  }
  return false;
}

export async function setupCityAdmin2FA(scope: CitySettingsScope) {
  const secret = generateBase32Secret();
  const user = await db('users').select('email').where({ id: scope.userId }).first();
  if (!user) throw new NotFoundError('User not found.');
  await db('users').where({ id: scope.userId }).update({ twofa_secret: secret, updated_at: db.fn.now() });
  const label = encodeURIComponent(`RealEstateCRM:${String(user.email)}`);
  return {
    secret,
    otpauth_url: `otpauth://totp/${label}?secret=${secret}&issuer=RealEstateCRM`,
  };
}

export async function confirmCityAdmin2FA(scope: CitySettingsScope, totpCode: string) {
  return withTransaction(async (trx) => {
    const user = await trx('users')
      .select('id', 'twofa_secret')
      .where({ id: scope.userId })
      .first();
    if (!user?.twofa_secret || !verifyTotpCode(String(user.twofa_secret), totpCode)) {
      throw new ValidationError('Invalid 2FA verification code.');
    }

    await trx('users')
      .where({ id: scope.userId })
      .update({ twofa_enabled: true, updated_at: trx.fn.now() });

    const backupCodes = Array.from({ length: 6 }, () =>
      crypto.randomBytes(4).toString('hex').toUpperCase(),
    );

    await logAudit(
      {
        user_type: 'user',
        user_id: scope.userId,
        entity_type: 'user',
        entity_id: scope.userId,
        city_id: scope.city.id,
        action: '2fa_enabled',
        old_value: { twofa_enabled: false },
        new_value: { twofa_enabled: true },
      },
      trx,
    );

    return {
      status: 'enabled',
      backup_codes: backupCodes,
      message: '2FA enabled. Save backup codes securely.',
    };
  });
}

export async function disableCityAdmin2FA(
  scope: CitySettingsScope,
  input: { password: string; totp_code: string },
) {
  return withTransaction(async (trx) => {
    const user = await trx('users')
      .select('id', 'password_hash', 'twofa_secret', 'twofa_enabled')
      .where({ id: scope.userId })
      .first();
    if (!user) throw new NotFoundError('User not found.');
    const validPassword = await verifyPassword(input.password, String(user.password_hash));
    if (!validPassword) throw new ValidationError('Invalid password.');
    if (user.twofa_enabled && user.twofa_secret && !verifyTotpCode(String(user.twofa_secret), input.totp_code)) {
      throw new ValidationError('Invalid 2FA code.');
    }

    await trx('users')
      .where({ id: scope.userId })
      .update({ twofa_enabled: false, twofa_secret: null, updated_at: trx.fn.now() });

    await logAudit(
      {
        user_type: 'user',
        user_id: scope.userId,
        entity_type: 'user',
        entity_id: scope.userId,
        city_id: scope.city.id,
        action: '2fa_disabled',
        old_value: { twofa_enabled: true },
        new_value: { twofa_enabled: false },
      },
      trx,
    );

    return { status: 'disabled', message: '2FA disabled.' };
  });
}

export async function listCityAdminSessions(
  scope: CitySettingsScope,
  currentTokenHash?: string | null,
) {
  const rows = await db('user_sessions')
    .where({ user_id: scope.userId })
    .whereNull('revoked_at')
    .orderBy('last_active_at', 'desc');

  const sessions = rows.map((s) => {
    const isCurrent = Boolean(currentTokenHash && s.token_hash === currentTokenHash);
    return {
      id: Number(s.id),
      ip_address: s.ip_address ? String(s.ip_address) : null,
      user_agent: s.user_agent ? String(s.user_agent) : null,
      device_type: s.device_type ? String(s.device_type) : 'web',
      created_at: toIso(s.created_at),
      last_active_at: toIso(s.last_active_at ?? s.created_at),
      is_current: isCurrent,
      actions_available: { can_logout: !isCurrent },
    };
  });

  return { sessions, total: sessions.length };
}

export async function revokeCityAdminSession(
  scope: CitySettingsScope,
  sessionId: number,
  currentTokenHash?: string | null,
) {
  return withTransaction(async (trx) => {
    const session = await trx('user_sessions')
      .where({ id: sessionId, user_id: scope.userId })
      .whereNull('revoked_at')
      .first();
    if (!session) throw new NotFoundError('Session not found.');
    if (currentTokenHash && session.token_hash === currentTokenHash) {
      throw new ForbiddenError('Cannot logout current session via this endpoint.');
    }

    await trx('user_sessions').where({ id: sessionId }).update({ revoked_at: trx.fn.now() });

    await logAudit(
      {
        user_type: 'user',
        user_id: scope.userId,
        entity_type: 'user_session',
        entity_id: sessionId,
        city_id: scope.city.id,
        action: 'logout',
        old_value: null,
        new_value: { session_id: sessionId },
      },
      trx,
    );

    return { message: 'Session logged out.' };
  });
}

export async function revokeAllOtherCityAdminSessions(
  scope: CitySettingsScope,
  currentTokenHash?: string | null,
) {
  return withTransaction(async (trx) => {
    let q = trx('user_sessions')
      .where({ user_id: scope.userId })
      .whereNull('revoked_at');
    if (currentTokenHash) q = q.whereNot({ token_hash: currentTokenHash });
    const count = await q.update({ revoked_at: trx.fn.now() });

    await logAudit(
      {
        user_type: 'user',
        user_id: scope.userId,
        entity_type: 'user_session',
        entity_id: scope.userId,
        city_id: scope.city.id,
        action: 'logout_all',
        old_value: null,
        new_value: { sessions_revoked: Number(count) },
      },
      trx,
    );

    return {
      sessions_revoked: Number(count),
      message: 'All other sessions logged out.',
    };
  });
}
