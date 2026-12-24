import crypto from 'node:crypto';
import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import {
  AppError,
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from '../../core/errors/index.js';
import { hashPassword, hashToken, verifyPassword } from '../../core/security/index.js';
import type { BuilderScope } from '../builder-dashboard/builder-dashboard.service.js';
import { generateBase32Secret, verifyTotpCode } from '../city-settings/city-settings.service.js';
import {
  getPasswordPolicy,
  validatePasswordAgainstPolicy,
} from '../partner-security/partner-security.service.js';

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

export async function getBuilderSecurityOverview(scope: BuilderScope) {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [builder, backupRow, sessionsRow, failedRow, enabledLog, policy] = await Promise.all([
    db('builders')
      .where({ id: scope.id })
      .select('twofa_enabled', 'password_changed_at', 'last_login_at', 'last_login_ip', 'updated_at')
      .first(),
    db('builder_backup_codes')
      .where({ builder_id: scope.id })
      .whereNull('used_at')
      .count('* as cnt')
      .first(),
    db('builder_sessions')
      .where({ builder_id: scope.id })
      .whereNull('revoked_at')
      .where('expires_at', '>', db.fn.now())
      .count('* as cnt')
      .first(),
    db('login_history')
      .where({ user_type: 'builder', user_id: scope.id, status: 'failed' })
      .where('created_at', '>=', sevenDaysAgo)
      .count('* as cnt')
      .first(),
    db('audit_logs')
      .where({ entity_type: 'builder', entity_id: scope.id, action: '2fa_enabled' })
      .orderBy('created_at', 'desc')
      .select('created_at')
      .first(),
    getPasswordPolicy(),
  ]);

  if (!builder) {
    throw new NotFoundError('Builder not found.');
  }

  return {
    twofa: {
      enabled: Boolean(builder.twofa_enabled),
      enabled_at: builder.twofa_enabled ? toIso(enabledLog?.created_at ?? builder.updated_at) : null,
      backup_codes_remaining: Number(backupRow?.cnt ?? 0),
    },
    password: {
      last_changed_at: toIso(builder.password_changed_at),
    },
    sessions: {
      active_count: Number(sessionsRow?.cnt ?? 0),
    },
    last_login: {
      at: toIso(builder.last_login_at),
      ip_address: builder.last_login_ip ? String(builder.last_login_ip) : null,
    },
    failed_attempts_7d: Number(failedRow?.cnt ?? 0),
    password_policy: policy,
  };
}

export async function changeBuilderPassword(
  scope: BuilderScope,
  currentTokenHash: string | null,
  input: { current_password: string; new_password: string; confirm_password: string },
) {
  if (input.new_password !== input.confirm_password) {
    throw new BadRequestError('New password and confirmation do not match.');
  }
  if (input.new_password === input.current_password) {
    throw new BadRequestError('New password must be different from your current password.');
  }

  const policy = await getPasswordPolicy();
  const violations = validatePasswordAgainstPolicy(input.new_password, policy);
  if (violations.length > 0) {
    throw new AppError('Password does not meet security policy requirements.', {
      statusCode: 400,
      code: 'WEAK_PASSWORD',
      errors: violations.map((v) => ({ field: 'new_password', message: v })),
    });
  }

  const builder = await db('builders')
    .where({ id: scope.id })
    .select('id', 'password_hash')
    .first();

  if (!builder || !builder.password_hash) {
    throw new NotFoundError('Builder credentials not found.');
  }

  const valid = await verifyPassword(input.current_password, String(builder.password_hash));
  if (!valid) {
    throw new UnauthorizedError('Current password is incorrect.');
  }

  const newHash = await hashPassword(input.new_password);
  const now = new Date();

  let sessionsLoggedOut = 0;
  await db.transaction(async (trx: Knex.Transaction) => {
    await trx('builders')
      .where({ id: scope.id })
      .update({
        password_hash: newHash,
        password_changed_at: now,
        updated_at: now,
      });

    const revokeQuery = trx('builder_sessions')
      .where({ builder_id: scope.id })
      .whereNull('revoked_at');
    if (currentTokenHash) {
      revokeQuery.whereNot('token_hash', currentTokenHash);
    }
    sessionsLoggedOut = Number(await revokeQuery.update({ revoked_at: now }));

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'builder',
      entity_id: scope.id,
      action: 'password_change',
      old_value: null,
      new_value: JSON.stringify({ sessions_logged_out: sessionsLoggedOut }),
    });
  });

  return {
    message: 'Password changed successfully. Other sessions have been logged out.',
    sessions_logged_out: sessionsLoggedOut,
  };
}

export async function setupBuilder2FA(scope: BuilderScope) {
  const builder = await db('builders')
    .where({ id: scope.id })
    .select('id', 'login_email', 'twofa_enabled')
    .first();

  if (!builder) throw new NotFoundError('Builder not found.');
  if (builder.twofa_enabled) {
    throw new ConflictError('Two-factor authentication is already enabled.');
  }

  const secret = generateBase32Secret(20);
  await db('builders')
    .where({ id: scope.id })
    .update({ twofa_secret: secret, updated_at: db.fn.now() });

  const issuer = encodeURIComponent('Edno Realty');
  const label = encodeURIComponent(`Edno Realty:${String(builder.login_email)}`);
  const otpauthUri = `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}`;

  return {
    secret,
    manual_entry_key: secret,
    otpauth_uri: otpauthUri,
  };
}

export async function confirmBuilder2FA(scope: BuilderScope, code: string) {
  const builder = await db('builders')
    .where({ id: scope.id })
    .select('id', 'twofa_enabled', 'twofa_secret')
    .first();

  if (!builder) throw new NotFoundError('Builder not found.');
  if (builder.twofa_enabled) {
    throw new ConflictError('Two-factor authentication is already enabled.');
  }
  if (!builder.twofa_secret) {
    throw new BadRequestError('Please initiate 2FA setup first.');
  }
  if (!verifyTotpCode(String(builder.twofa_secret), code)) {
    throw new BadRequestError('Invalid verification code. Please check your authenticator app.');
  }

  const plainCodes = generateBackupCodeList(10);
  await db.transaction(async (trx: Knex.Transaction) => {
    await trx('builders')
      .where({ id: scope.id })
      .update({ twofa_enabled: true, updated_at: trx.fn.now() });

    await trx('builder_backup_codes').where({ builder_id: scope.id }).del();
    await trx('builder_backup_codes').insert(
      plainCodes.map((c) => ({
        builder_id: scope.id,
        code_hash: hashToken(c),
      })),
    );

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'builder',
      entity_id: scope.id,
      action: '2fa_enabled',
      old_value: null,
      new_value: JSON.stringify({ backup_codes_generated: plainCodes.length }),
    });
  });

  return {
    twofa_enabled: true,
    backup_codes: plainCodes,
    message: '2FA enabled successfully. Save your backup codes in a safe place.',
  };
}

export async function disableBuilder2FA(
  scope: BuilderScope,
  input: { password: string; code: string },
) {
  const builder = await db('builders')
    .where({ id: scope.id })
    .select('id', 'password_hash', 'twofa_enabled', 'twofa_secret')
    .first();

  if (!builder) throw new NotFoundError('Builder not found.');
  if (!builder.twofa_enabled) {
    throw new BadRequestError('Two-factor authentication is not currently enabled.');
  }

  const pwdOk = builder.password_hash
    ? await verifyPassword(input.password, String(builder.password_hash))
    : false;
  if (!pwdOk) {
    throw new UnauthorizedError('Password is incorrect.');
  }

  const normalizedCode = input.code.trim().toUpperCase();
  const totpValid = builder.twofa_secret
    ? verifyTotpCode(String(builder.twofa_secret), normalizedCode)
    : false;

  let backupCodeId: number | null = null;
  if (!totpValid) {
    const hashed = hashToken(normalizedCode);
    const match = await db('builder_backup_codes')
      .where({ builder_id: scope.id, code_hash: hashed })
      .whereNull('used_at')
      .first();
    if (!match) {
      throw new BadRequestError('Invalid 2FA or backup code.');
    }
    backupCodeId = Number(match.id);
  }

  await db.transaction(async (trx: Knex.Transaction) => {
    await trx('builders')
      .where({ id: scope.id })
      .update({
        twofa_enabled: false,
        twofa_secret: null,
        updated_at: trx.fn.now(),
      });

    if (backupCodeId) {
      await trx('builder_backup_codes').where({ id: backupCodeId }).update({ used_at: trx.fn.now() });
    }
    await trx('builder_backup_codes').where({ builder_id: scope.id }).del();

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'builder',
      entity_id: scope.id,
      action: '2fa_disabled',
      old_value: null,
      new_value: JSON.stringify({ disabled: true }),
    });
  });

  return {
    twofa_enabled: false,
    message: '2FA disabled.',
  };
}

export async function regenerateBuilderBackupCodes(scope: BuilderScope, password: string) {
  const builder = await db('builders')
    .where({ id: scope.id })
    .select('id', 'password_hash', 'twofa_enabled')
    .first();

  if (!builder) throw new NotFoundError('Builder not found.');
  if (!builder.twofa_enabled) {
    throw new BadRequestError('Enable 2FA before regenerating backup codes.');
  }

  const pwdOk = builder.password_hash
    ? await verifyPassword(password, String(builder.password_hash))
    : false;
  if (!pwdOk) {
    throw new UnauthorizedError('Password is incorrect.');
  }

  const plainCodes = generateBackupCodeList(10);
  await db.transaction(async (trx: Knex.Transaction) => {
    await trx('builder_backup_codes').where({ builder_id: scope.id }).del();
    await trx('builder_backup_codes').insert(
      plainCodes.map((c) => ({
        builder_id: scope.id,
        code_hash: hashToken(c),
      })),
    );
    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'builder',
      entity_id: scope.id,
      action: 'backup_codes_regenerated',
      old_value: null,
      new_value: JSON.stringify({ count: plainCodes.length }),
    });
  });

  return {
    backup_codes: plainCodes,
    message: 'New backup codes generated. Previous codes are now invalid.',
  };
}

export async function getBuilderBackupCodesCount(scope: BuilderScope) {
  const row = await db('builder_backup_codes')
    .where({ builder_id: scope.id })
    .whereNull('used_at')
    .count('* as cnt')
    .first();
  return { remaining: Number(row?.cnt ?? 0) };
}

export async function listBuilderSessions(scope: BuilderScope, currentTokenHash: string | null) {
  const rows = await db('builder_sessions')
    .where({ builder_id: scope.id })
    .whereNull('revoked_at')
    .where('expires_at', '>', db.fn.now())
    .orderBy('last_active_at', 'desc')
    .orderBy('created_at', 'desc')
    .select(
      'id',
      'token_hash',
      'ip_address',
      'user_agent',
      'device_type',
      'last_active_at',
      'created_at',
      'expires_at',
    );

  const sessions = rows.map((r: Record<string, unknown>) => ({
    id: Number(r.id),
    device_type: r.device_type ? String(r.device_type) : parseDeviceType(r.user_agent ? String(r.user_agent) : null),
    user_agent: r.user_agent ? String(r.user_agent) : 'Unknown browser',
    ip_address: r.ip_address ? String(r.ip_address) : '—',
    last_active_at: toIso(r.last_active_at ?? r.created_at),
    created_at: toIso(r.created_at),
    expires_at: toIso(r.expires_at),
    is_current: Boolean(currentTokenHash && String(r.token_hash) === currentTokenHash),
  }));

  return { sessions, total: sessions.length };
}

export async function logoutBuilderSession(
  scope: BuilderScope,
  sessionId: number,
  currentTokenHash: string | null,
) {
  const row = await db('builder_sessions').where({ id: sessionId }).first();
  if (!row || Number(row.builder_id) !== scope.id) {
    throw new NotFoundError('Session not found.');
  }
  if (currentTokenHash && String(row.token_hash) === currentTokenHash) {
    throw new BadRequestError('Use Logout in the top bar to end your current session.');
  }

  await db('builder_sessions').where({ id: sessionId }).update({ revoked_at: db.fn.now() });

  await db('audit_logs').insert({
    user_type: 'builder',
    user_id: scope.id,
    entity_type: 'builder',
    entity_id: scope.id,
    action: 'session_logout',
    old_value: null,
    new_value: JSON.stringify({ session_id: sessionId }),
  });

  return { message: 'Session logged out.' };
}

export async function logoutAllOtherBuilderSessions(
  scope: BuilderScope,
  currentTokenHash: string | null,
) {
  const q = db('builder_sessions')
    .where({ builder_id: scope.id })
    .whereNull('revoked_at');
  if (currentTokenHash) {
    q.whereNot('token_hash', currentTokenHash);
  }
  const loggedOut = Number(await q.update({ revoked_at: db.fn.now() }));

  await db('audit_logs').insert({
    user_type: 'builder',
    user_id: scope.id,
    entity_type: 'builder',
    entity_id: scope.id,
    action: 'session_logout_all',
    old_value: null,
    new_value: JSON.stringify({ sessions_logged_out: loggedOut }),
  });

  return {
    sessions_logged_out: loggedOut,
    message: `${loggedOut} other session(s) logged out.`,
  };
}

export async function listBuilderLoginHistory(
  scope: BuilderScope,
  params: {
    status?: string;
    failure_reason?: string;
    ip_address?: string;
    date_from?: string;
    date_to?: string;
    page?: number;
    limit?: number;
    sort_order?: 'asc' | 'desc';
  },
) {
  const page = Math.max(1, Number(params.page ?? 1));
  const limit = Math.min(100, Math.max(1, Number(params.limit ?? 20)));
  const offset = (page - 1) * limit;
  const sortOrder = params.sort_order === 'asc' ? 'asc' : 'desc';

  const base = db('login_history').where({ user_type: 'builder', user_id: scope.id });
  if (params.status && params.status !== 'all') base.where('status', params.status);
  if (params.failure_reason && params.failure_reason !== 'all') {
    base.where('failure_reason', params.failure_reason);
  }
  if (params.ip_address) base.whereILike('ip_address', `%${params.ip_address.trim()}%`);
  if (params.date_from) base.where('created_at', '>=', `${params.date_from}T00:00:00Z`);
  if (params.date_to) base.where('created_at', '<=', `${params.date_to}T23:59:59Z`);

  const [rows, countRow] = (await Promise.all([
    base.clone().orderBy('created_at', sortOrder).limit(limit).offset(offset),
    base.clone().count('* as cnt').first(),
  ])) as [Array<Record<string, unknown>>, { cnt?: unknown } | undefined];

  const total = Number(countRow?.cnt ?? 0);
  return {
    data: rows.map((r) => ({
      id: Number(r.id),
      status: String(r.status),
      failure_reason: r.failure_reason ? String(r.failure_reason) : null,
      ip_address: r.ip_address ? String(r.ip_address) : '—',
      user_agent: r.user_agent ? String(r.user_agent) : 'Unknown',
      device_type: parseDeviceType(r.user_agent ? String(r.user_agent) : null),
      created_at: toIso(r.created_at),
    })),
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
