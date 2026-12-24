import crypto from 'node:crypto';
import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../core/errors/index.js';
import { hashPassword, hashToken, verifyPassword } from '../../core/security/index.js';
import { generateBase32Secret, verifyTotpCode } from '../city-settings/city-settings.service.js';
import type { PartnerScope } from '../partner-dashboard/partner-dashboard.service.js';

export interface PasswordPolicy {
  min_length: number;
  require_upper: boolean;
  require_lower: boolean;
  require_number: boolean;
  require_special: boolean;
}

function toIso(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function parseDeviceType(userAgent: string | null | undefined): string {
  const ua = (userAgent ?? '').toLowerCase();
  if (/iphone|android|mobile|ipad/.test(ua)) return 'mobile';
  return 'web';
}

function generateBackupCodeList(count = 10): string[] {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const part = (len: number) =>
      Array.from({ length: len }, () => chars[crypto.randomInt(0, chars.length)]).join('');
    codes.push(`${part(4)}-${part(4)}-${part(4)}`);
  }
  return codes;
}

export async function getPasswordPolicy(): Promise<PasswordPolicy> {
  const rows = await db('settings')
    .whereIn('key', [
      'system.password_min_length',
      'system.password_require_upper',
      'system.password_require_lower',
      'system.password_require_number',
      'system.password_require_special',
    ])
    .select('key', 'value');

  const policy: PasswordPolicy = {
    min_length: 8,
    require_upper: true,
    require_lower: true,
    require_number: true,
    require_special: true,
  };

  for (const r of rows) {
    const key = String(r.key);
    const val = String(r.value);
    if (key === 'system.password_min_length') {
      const n = Number(val);
      if (Number.isFinite(n) && n >= 6) policy.min_length = n;
    } else if (key === 'system.password_require_upper') {
      policy.require_upper = val !== 'false';
    } else if (key === 'system.password_require_lower') {
      policy.require_lower = val !== 'false';
    } else if (key === 'system.password_require_number') {
      policy.require_number = val !== 'false';
    } else if (key === 'system.password_require_special') {
      policy.require_special = val !== 'false';
    }
  }
  return policy;
}

export function validatePasswordAgainstPolicy(password: string, policy: PasswordPolicy): string[] {
  const violations: string[] = [];
  if (password.length < policy.min_length) violations.push(`minimum_${policy.min_length}_characters`);
  if (policy.require_upper && !/[A-Z]/.test(password)) violations.push('must_contain_uppercase');
  if (policy.require_lower && !/[a-z]/.test(password)) violations.push('must_contain_lowercase');
  if (policy.require_number && !/\d/.test(password)) violations.push('must_contain_number');
  if (policy.require_special && !/[^A-Za-z0-9]/.test(password)) violations.push('must_contain_special_character');
  return violations;
}

export async function getPartnerSecurityOverview(scope: PartnerScope) {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [partner, backupRow, sessionsRow, failedRow, enabledLog, policy] = await Promise.all([
    db('partners')
      .where({ id: scope.id })
      .select('twofa_enabled', 'password_changed_at', 'last_login_at', 'last_login_ip', 'updated_at')
      .first(),
    db('partner_backup_codes')
      .where({ partner_id: scope.id })
      .whereNull('used_at')
      .count('* as cnt')
      .first(),
    db('partner_sessions')
      .where({ partner_id: scope.id })
      .whereNull('revoked_at')
      .where('expires_at', '>', db.fn.now())
      .count('* as cnt')
      .first(),
    db('login_history')
      .where({ user_type: 'partner', user_id: scope.id, status: 'failed' })
      .where('created_at', '>=', sevenDaysAgo)
      .count('* as cnt')
      .first(),
    db('audit_logs')
      .where({ entity_type: 'partner', entity_id: scope.id, action: '2fa_enabled' })
      .orderBy('created_at', 'desc')
      .select('created_at')
      .first(),
    getPasswordPolicy(),
  ]);

  const lastChanged = partner?.password_changed_at
    ? new Date(String(partner.password_changed_at))
    : null;
  const daysSinceChange = lastChanged
    ? Math.max(0, Math.floor((Date.now() - lastChanged.getTime()) / (24 * 60 * 60 * 1000)))
    : null;

  return {
    partner_id: scope.id,
    twofa: {
      enabled: Boolean(partner?.twofa_enabled),
      enabled_at: enabledLog?.created_at ? toIso(enabledLog.created_at) : null,
      backup_codes_remaining: Number(backupRow?.cnt ?? 0),
    },
    password: {
      last_changed_at: lastChanged ? lastChanged.toISOString() : null,
      days_since_change: daysSinceChange,
    },
    sessions: {
      active_count: Number(sessionsRow?.cnt ?? 0),
      max_allowed: 5,
    },
    login_summary: {
      last_login_at: toIso(partner?.last_login_at),
      last_login_ip: partner?.last_login_ip ? String(partner.last_login_ip) : null,
      failed_attempts_last_7_days: Number(failedRow?.cnt ?? 0),
    },
    password_policy: policy,
  };
}

export async function changePartnerPassword(
  scope: PartnerScope,
  actorUserId: number,
  currentTokenHash: string | null,
  input: { current_password: string; new_password: string; confirm_password: string },
) {
  if (input.new_password !== input.confirm_password) {
    throw new BadRequestError('New password and confirm password do not match.');
  }
  if (input.new_password === input.current_password) {
    throw new BadRequestError('New password must be different from your current password.');
  }

  const partner = await db('partners')
    .where({ id: scope.id })
    .select('id', 'password_hash')
    .first();

  if (!partner?.password_hash) {
    throw new UnauthorizedError('Password is not configured for this account.');
  }

  const matches = await verifyPassword(input.current_password, String(partner.password_hash));
  if (!matches) {
    throw new UnauthorizedError('Current password is incorrect.', 'invalid_current_password');
  }

  const policy = await getPasswordPolicy();
  const violations = validatePasswordAgainstPolicy(input.new_password, policy);
  if (violations.length > 0) {
    throw new AppError('Password must meet all requirements.', {
      statusCode: 400,
      code: 'password_policy_violation',
      errors: violations.map((v) => ({ field: 'new_password', message: v })),
    });
  }

  const newHash = await hashPassword(input.new_password);
  const now = new Date();

  await db('partners').where({ id: scope.id }).update({
    password_hash: newHash,
    password_changed_at: now,
    updated_at: now,
  });

  let revokeQuery = db('partner_sessions')
    .where({ partner_id: scope.id })
    .whereNull('revoked_at');
  if (currentTokenHash) {
    revokeQuery = revokeQuery.whereNot({ token_hash: currentTokenHash });
  }
  const sessionsRevoked = await revokeQuery.update({ revoked_at: now });

  await db('audit_logs').insert({
    user_type: 'user',
    user_id: actorUserId,
    entity_type: 'partner',
    entity_id: scope.id,
    action: 'password_change',
    old_value: null,
    new_value: JSON.stringify({ sessions_revoked: sessionsRevoked }),
  });

  return {
    message: 'Password changed successfully. Other sessions logged out.',
    sessions_revoked: sessionsRevoked,
    password_changed_at: now.toISOString(),
  };
}

export async function setupPartner2FA(scope: PartnerScope) {
  const partner = await db('partners')
    .where({ id: scope.id })
    .select('email', 'twofa_enabled')
    .first();

  if (!partner) throw new NotFoundError('Partner not found.');
  if (partner.twofa_enabled) {
    throw new ConflictError('2FA is already enabled. Disable it first to re-configure.');
  }

  const secret = generateBase32Secret();
  await db('partners').where({ id: scope.id }).update({
    twofa_secret: secret,
    updated_at: db.fn.now(),
  });

  const label = encodeURIComponent(`EdnoRealty:${String(partner.email ?? scope.partner_code)}`);
  return {
    twofa_secret: secret,
    qr_code_url: `otpauth://totp/${label}?secret=${secret}&issuer=EdnoRealty`,
    manual_entry_key: secret,
    instructions: 'Scan the QR code with Google Authenticator or Authy. Then enter the 6-digit code below.',
  };
}

export async function confirmPartner2FA(scope: PartnerScope, actorUserId: number, code: string) {
  const partner = await db('partners')
    .where({ id: scope.id })
    .select('id', 'twofa_enabled', 'twofa_secret')
    .first();

  if (!partner) throw new NotFoundError('Partner not found.');
  if (partner.twofa_enabled) {
    throw new ConflictError('2FA is already enabled.');
  }
  if (!partner.twofa_secret) {
    throw new NotFoundError('No pending 2FA setup found. Please start setup again.');
  }
  if (!verifyTotpCode(String(partner.twofa_secret), code)) {
    throw new BadRequestError('Invalid 2FA verification code.');
  }

  const backupCodes = generateBackupCodeList(10);

  await db.transaction(async (trx) => {
    await trx('partners').where({ id: scope.id }).update({
      twofa_enabled: true,
      updated_at: trx.fn.now(),
    });
    await trx('partner_backup_codes').where({ partner_id: scope.id }).del();
    await trx('partner_backup_codes').insert(
      backupCodes.map((c) => ({
        partner_id: scope.id,
        code_hash: hashToken(c.toUpperCase()),
      })),
    );
    await trx('audit_logs').insert({
      user_type: 'user',
      user_id: actorUserId,
      entity_type: 'partner',
      entity_id: scope.id,
      action: '2fa_enabled',
      old_value: JSON.stringify({ twofa_enabled: false }),
      new_value: JSON.stringify({ twofa_enabled: true }),
    });
  });

  return {
    status: 'enabled',
    backup_codes: backupCodes,
    message: '2FA enabled. Save these backup codes in a safe place. They will not be shown again.',
  };
}

export async function disablePartner2FA(
  scope: PartnerScope,
  actorUserId: number,
  input: { password: string; code: string },
) {
  const partner = await db('partners')
    .where({ id: scope.id })
    .select('id', 'password_hash', 'twofa_enabled', 'twofa_secret')
    .first();

  if (!partner) throw new NotFoundError('Partner not found.');
  if (!partner.twofa_enabled) {
    throw new ConflictError('2FA is not currently enabled.');
  }
  if (!partner.password_hash || !(await verifyPassword(input.password, String(partner.password_hash)))) {
    throw new UnauthorizedError('Invalid password.');
  }

  const trimmedCode = input.code.trim().toUpperCase();
  const validTotp = partner.twofa_secret
    ? verifyTotpCode(String(partner.twofa_secret), trimmedCode)
    : false;

  let validBackup = false;
  if (!validTotp) {
    const codeHash = hashToken(trimmedCode);
    const match = await db('partner_backup_codes')
      .where({ partner_id: scope.id, code_hash: codeHash })
      .whereNull('used_at')
      .first();
    validBackup = Boolean(match);
  }

  if (!validTotp && !validBackup) {
    throw new BadRequestError('Invalid 2FA or backup code.');
  }

  await db.transaction(async (trx) => {
    await trx('partners').where({ id: scope.id }).update({
      twofa_enabled: false,
      twofa_secret: null,
      updated_at: trx.fn.now(),
    });
    await trx('partner_backup_codes').where({ partner_id: scope.id }).del();
    await trx('audit_logs').insert({
      user_type: 'user',
      user_id: actorUserId,
      entity_type: 'partner',
      entity_id: scope.id,
      action: '2fa_disabled',
      old_value: JSON.stringify({ twofa_enabled: true }),
      new_value: JSON.stringify({ twofa_enabled: false }),
    });
  });

  return {
    status: 'disabled',
    message: '2FA has been disabled.',
  };
}

export async function regeneratePartnerBackupCodes(
  scope: PartnerScope,
  actorUserId: number,
  password: string,
) {
  const partner = await db('partners')
    .where({ id: scope.id })
    .select('id', 'password_hash', 'twofa_enabled')
    .first();

  if (!partner) throw new NotFoundError('Partner not found.');
  if (!partner.twofa_enabled) {
    throw new ConflictError('2FA must be enabled to regenerate backup codes.');
  }
  if (!partner.password_hash || !(await verifyPassword(password, String(partner.password_hash)))) {
    throw new UnauthorizedError('Invalid password.');
  }

  const backupCodes = generateBackupCodeList(10);

  await db.transaction(async (trx) => {
    await trx('partner_backup_codes').where({ partner_id: scope.id }).del();
    await trx('partner_backup_codes').insert(
      backupCodes.map((c) => ({
        partner_id: scope.id,
        code_hash: hashToken(c.toUpperCase()),
      })),
    );
    await trx('audit_logs').insert({
      user_type: 'user',
      user_id: actorUserId,
      entity_type: 'partner',
      entity_id: scope.id,
      action: 'backup_codes_regenerated',
      old_value: null,
      new_value: JSON.stringify({ count: backupCodes.length }),
    });
  });

  return {
    backup_codes: backupCodes,
    message: 'Backup codes regenerated. Save them securely.',
  };
}

export async function getPartnerBackupCodesCount(scope: PartnerScope) {
  const rows = await db('partner_backup_codes')
    .where({ partner_id: scope.id })
    .select('used_at');

  const totalGenerated = rows.length;
  const used = rows.filter((r: Record<string, unknown>) => r.used_at !== null).length;
  return {
    remaining: totalGenerated - used,
    total_generated: totalGenerated,
    used,
  };
}

export async function listPartnerSessions(scope: PartnerScope, currentTokenHash: string | null) {
  const rows = await db('partner_sessions')
    .where({ partner_id: scope.id })
    .whereNull('revoked_at')
    .where('expires_at', '>', db.fn.now())
    .orderBy('created_at', 'desc');

  const sessions = rows.map((r: Record<string, unknown>) => {
    const isCurrent = Boolean(currentTokenHash && String(r.token_hash) === currentTokenHash);
    const ua = r.user_agent ? String(r.user_agent) : 'Unknown Browser';
    return {
      id: Number(r.id),
      ip_address: r.ip_address ? String(r.ip_address) : '—',
      user_agent: ua,
      device_type: r.device_type ? String(r.device_type) : parseDeviceType(ua),
      created_at: toIso(r.created_at) ?? new Date().toISOString(),
      last_active_at: toIso(r.last_active_at ?? r.created_at) ?? new Date().toISOString(),
      expires_at: toIso(r.expires_at) ?? new Date().toISOString(),
      is_current: isCurrent,
      actions_available: {
        can_logout: !isCurrent,
      },
    };
  });

  return {
    sessions,
    total: sessions.length,
    max_allowed: 5,
  };
}

export async function logoutPartnerSession(
  scope: PartnerScope,
  actorUserId: number,
  sessionId: number,
  currentTokenHash: string | null,
) {
  const session = await db('partner_sessions').where({ id: sessionId }).first();
  if (!session) throw new NotFoundError('Session not found.');
  if (Number(session.partner_id) !== scope.id) {
    throw new ForbiddenError("You don't have access to this session.");
  }
  if (currentTokenHash && String(session.token_hash) === currentTokenHash) {
    throw new ForbiddenError('Cannot logout current session via this endpoint.');
  }

  await db('partner_sessions').where({ id: sessionId }).update({ revoked_at: db.fn.now() });

  await db('audit_logs').insert({
    user_type: 'user',
    user_id: actorUserId,
    entity_type: 'partner_session',
    entity_id: sessionId,
    action: 'logout',
    old_value: null,
    new_value: JSON.stringify({ partner_id: scope.id }),
  });

  return { message: 'Session logged out.' };
}

export async function logoutAllOtherPartnerSessions(
  scope: PartnerScope,
  actorUserId: number,
  currentTokenHash: string | null,
) {
  let q = db('partner_sessions')
    .where({ partner_id: scope.id })
    .whereNull('revoked_at');

  if (currentTokenHash) {
    q = q.whereNot({ token_hash: currentTokenHash });
  }

  const revoked = await q.update({ revoked_at: db.fn.now() });

  await db('audit_logs').insert({
    user_type: 'user',
    user_id: actorUserId,
    entity_type: 'partner_session',
    entity_id: scope.id,
    action: 'logout_all',
    old_value: null,
    new_value: JSON.stringify({ sessions_revoked: revoked }),
  });

  return {
    sessions_revoked: revoked,
    message: 'All other sessions logged out.',
  };
}

export async function listPartnerLoginHistory(
  scope: PartnerScope,
  query: {
    status?: string;
    failure_reason?: string;
    ip_address?: string;
    date_from?: string;
    date_to?: string;
    page: number;
    limit: number;
    sort_order: 'asc' | 'desc';
  },
) {
  const offset = (query.page - 1) * query.limit;

  const base = db('login_history').where({ user_type: 'partner', user_id: scope.id });

  const apply = (qb: Knex.QueryBuilder) => {
    let q = qb;
    if (query.status && query.status !== 'all') {
      q = q.where('status', query.status);
    }
    if (query.failure_reason && query.failure_reason !== 'all') {
      q = q.where('failure_reason', query.failure_reason);
    }
    if (query.ip_address?.trim()) {
      q = q.whereILike('ip_address', `%${query.ip_address.trim()}%`);
    }
    if (query.date_from) {
      q = q.where('created_at', '>=', `${query.date_from}T00:00:00Z`);
    }
    if (query.date_to) {
      q = q.where('created_at', '<=', `${query.date_to}T23:59:59Z`);
    }
    return q;
  };

  const countRow = await apply(base.clone()).count('* as cnt').first();
  const total = Number(countRow?.cnt ?? 0);

  const rows = await apply(base.clone())
    .select('id', 'status', 'ip_address', 'user_agent', 'failure_reason', 'created_at')
    .orderBy('created_at', query.sort_order)
    .limit(query.limit)
    .offset(offset);

  return {
    data: rows.map((r: Record<string, unknown>) => ({
      id: Number(r.id),
      status: String(r.status),
      ip_address: r.ip_address ? String(r.ip_address) : '—',
      user_agent: r.user_agent ? String(r.user_agent) : 'Unknown',
      failure_reason: r.failure_reason ? String(r.failure_reason) : null,
      created_at: toIso(r.created_at) ?? new Date().toISOString(),
    })),
    pagination: {
      current_page: query.page,
      per_page: query.limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}
