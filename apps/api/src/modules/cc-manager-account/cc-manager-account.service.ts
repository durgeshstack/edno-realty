import crypto from 'node:crypto';
import { db, withTransaction } from '../../core/database/index.js';
import { emailService } from '../../core/email/index.js';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../core/errors/index.js';
import { hashPassword, hashToken, verifyPassword } from '../../core/security/index.js';
import { logAudit } from '../audit/audit.service.js';
import type { CcmScope } from '../cc-manager-dashboard/cc-manager-dashboard.types.js';
import { generateBase32Secret, verifyTotpCode } from '../city-settings/city-settings.service.js';
import {
  getPasswordPolicy,
  validatePasswordAgainstPolicy,
} from '../partner-security/partner-security.service.js';
import {
  CCM_MAX_ACTIVE_SESSIONS,
  CCM_NOTIFICATION_CATEGORIES,
  CCM_NOTIFICATION_TYPE_DISPLAY,
  CCM_NOTIFICATION_TYPES,
  CCM_OTP_EXPIRY_SECONDS,
  CCM_OTP_MAX_ATTEMPTS,
  CCM_OTP_RATE_LIMIT_PER_HOUR,
  CCM_OTP_RESEND_COOLDOWN_SECONDS,
} from './cc-manager-account.constants.js';

interface AuditMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

function toIso(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function fullName(first: unknown, last: unknown, fallback = ''): string {
  return `${String(first ?? '')} ${String(last ?? '')}`.trim() || fallback;
}

function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function generateBackupCodes(count = 10): string[] {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: count }, () => {
    const part = (n: number) =>
      Array.from({ length: n }, () => chars[crypto.randomInt(0, chars.length)]).join('');
    return `${part(4)}-${part(4)}-${part(4)}`;
  });
}

export interface AccountNotificationTypeDef {
  readonly value: string;
  readonly label: string;
  readonly category: string;
}

export interface AccountModuleConfig {
  notificationTypes: readonly AccountNotificationTypeDef[];
  notificationCategories: readonly { readonly value: string; readonly label: string }[];
  notificationTypeDisplay: Record<string, string>;
  leadLinkPrefix: string;
  siteVisitLinkPrefix?: string;
  accountNotificationsLink: string;
  defaultRoleName: string;
  defaultManagerRoleName: string;
}

const DEFAULT_CCM_ACCOUNT_CONFIG: AccountModuleConfig = {
  notificationTypes: CCM_NOTIFICATION_TYPES,
  notificationCategories: CCM_NOTIFICATION_CATEGORIES,
  notificationTypeDisplay: CCM_NOTIFICATION_TYPE_DISPLAY,
  leadLinkPrefix: '/crm/cc-manager/leads',
  accountNotificationsLink: '/crm/cc-manager/account?tab=notifications',
  defaultRoleName: 'Call Center Manager',
  defaultManagerRoleName: 'City Admin',
};

function isTwofaMandatoryForRole(enforcedRolesRaw: unknown, roleSlug: string): boolean {
  if (Array.isArray(enforcedRolesRaw)) {
    return enforcedRolesRaw.map(String).includes(roleSlug);
  }
  return false;
}

export class CcManagerAccountService {
  private readonly cfg: AccountModuleConfig;

  constructor(config?: Partial<AccountModuleConfig>) {
    this.cfg = { ...DEFAULT_CCM_ACCOUNT_CONFIG, ...config };
  }

  private buildNotificationLink(refType: string | null, refId: number | null): string {
    if (refType === 'lead' && refId) return `${this.cfg.leadLinkPrefix}/${refId}`;
    if (refType === 'site_visit' && refId && this.cfg.siteVisitLinkPrefix) {
      return `${this.cfg.siteVisitLinkPrefix}/${refId}`;
    }
    return this.cfg.accountNotificationsLink;
  }
  // ─────────────────────────── PROFILE ───────────────────────────

  async getProfile(scope: CcmScope) {
    const row = await db('users as u')
      .join('roles as r', 'r.id', 'u.role_id')
      .leftJoin('cities as c', 'c.id', 'u.city_id')
      .leftJoin('states as s', 's.id', 'c.state_id')
      .leftJoin('users as m', 'm.id', 'u.manager_id')
      .leftJoin('roles as mr', 'mr.id', 'm.role_id')
      .where('u.id', scope.managerId)
      .whereNull('u.deleted_at')
      .select(
        'u.id',
        'u.employee_code',
        'u.first_name',
        'u.last_name',
        'u.email',
        'u.mobile',
        'u.email_verified_at',
        'u.mobile_verified_at',
        'u.role_id',
        'u.role_slug',
        'r.name as role_name',
        'u.city_id',
        'c.name as city_name',
        's.code as state_code',
        'u.manager_id',
        'm.first_name as mgr_first',
        'm.last_name as mgr_last',
        'mr.name as mgr_role_name',
        'u.status',
        'u.twofa_enabled',
        'u.last_login_at',
        'u.created_at',
      )
      .first();

    if (!row) throw new NotFoundError('Account not found');

    return {
      id: Number(row.id),
      employee_code: String(row.employee_code ?? ''),
      first_name: String(row.first_name ?? ''),
      last_name: String(row.last_name ?? ''),
      email: String(row.email ?? ''),
      mobile: row.mobile ? String(row.mobile) : null,
      email_verified: Boolean(row.email_verified_at),
      mobile_verified: Boolean(row.mobile_verified_at),
      role: {
        id: Number(row.role_id),
        slug: String(row.role_slug),
        name: String(row.role_name ?? this.cfg.defaultRoleName),
      },
      city: row.city_id
        ? {
            id: Number(row.city_id),
            name: String(row.city_name ?? ''),
            state_code: row.state_code ? String(row.state_code) : null,
          }
        : null,
      manager: row.manager_id
        ? {
            id: Number(row.manager_id),
            name: fullName(row.mgr_first, row.mgr_last, this.cfg.defaultManagerRoleName),
            role: String(row.mgr_role_name ?? this.cfg.defaultManagerRoleName),
          }
        : null,
      status: String(row.status),
      twofa_enabled: Boolean(row.twofa_enabled),
      last_login_at: toIso(row.last_login_at),
      joined_at: toIso(row.created_at) ?? new Date().toISOString(),
      actions_available: {
        can_edit_name: true,
        can_change_email: true,
        can_change_mobile: true,
        can_edit_employee_code: false,
        can_edit_role: false,
        can_edit_city: false,
        can_edit_manager: false,
      },
    };
  }

  async updateBasicProfile(
    scope: CcmScope,
    input: { first_name: string; last_name: string },
    meta: AuditMeta,
  ) {
    return withTransaction(async (trx) => {
      const existing = await trx('users')
        .where({ id: scope.managerId })
        .select('first_name', 'last_name')
        .first();
      if (!existing) throw new NotFoundError('Account not found');

      const [updated] = await trx('users')
        .where({ id: scope.managerId })
        .update({
          first_name: input.first_name,
          last_name: input.last_name,
          updated_by: scope.managerId,
          updated_at: trx.fn.now(),
        })
        .returning(['first_name', 'last_name', 'updated_at']);

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.managerId,
          entity_type: 'user',
          entity_id: scope.managerId,
          entity_label: scope.employeeCode,
          city_id: scope.cityId,
          action: 'update',
          old_value: { first_name: existing.first_name, last_name: existing.last_name },
          new_value: { first_name: input.first_name, last_name: input.last_name },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        first_name: String(updated?.first_name ?? input.first_name),
        last_name: String(updated?.last_name ?? input.last_name),
        updated_at: toIso(updated?.updated_at) ?? new Date().toISOString(),
        message: 'Profile updated.',
      };
    });
  }

  private async createAndSendOtp(params: {
    userId: number;
    purpose: 'email_change' | 'mobile_change';
    identifier: string;
    deliverToEmail: string;
    subject: string;
    bodyLabel: string;
  }) {
    const oneHourAgo = new Date(Date.now() - 3600_000);
    const rateRow = await db('otp_verifications')
      .where({ entity_type: 'user', entity_id: params.userId, purpose: params.purpose })
      .where('created_at', '>=', oneHourAgo)
      .count<{ count: string }[]>('id as count')
      .first();

    if (Number(rateRow?.count ?? 0) >= CCM_OTP_RATE_LIMIT_PER_HOUR) {
      throw new AppError('Too many OTP requests. Please wait an hour before trying again.', {
        statusCode: 429,
        code: 'OTP_RATE_LIMITED',
      });
    }

    const recent = await db('otp_verifications')
      .where({ entity_type: 'user', entity_id: params.userId, purpose: params.purpose })
      .whereNull('verified_at')
      .orderBy('created_at', 'desc')
      .select('last_sent_at', 'created_at')
      .first();
    if (recent) {
      const lastMs = new Date(String(recent.last_sent_at ?? recent.created_at)).getTime();
      const diffSec = Math.floor((Date.now() - lastMs) / 1000);
      if (diffSec < CCM_OTP_RESEND_COOLDOWN_SECONDS) {
        const waitSec = CCM_OTP_RESEND_COOLDOWN_SECONDS - diffSec;
        throw new AppError(`Please wait ${waitSec}s before requesting another OTP.`, {
          statusCode: 429,
          code: 'OTP_COOLDOWN',
        });
      }
    }

    const otp = generateSixDigitOtp();
    const otpHash = hashToken(otp);
    const expiresAt = new Date(Date.now() + CCM_OTP_EXPIRY_SECONDS * 1000);

    await db('otp_verifications').insert({
      entity_type: 'user',
      entity_id: params.userId,
      identifier: params.identifier,
      otp_hash: otpHash,
      purpose: params.purpose,
      attempts: 0,
      expires_at: expiresAt,
      last_sent_at: db.fn.now(),
    });

    await emailService
      .queueEmailSafe({
        to: params.deliverToEmail,
        subject: params.subject,
        html: `<p>Your EDNO Realty verification OTP for ${params.bodyLabel} is:</p><h2>${otp}</h2><p>This code expires in 10 minutes. Do not share it with anyone.</p>`,
        text: `Your EDNO Realty verification OTP for ${params.bodyLabel} is ${otp}. Valid for 10 minutes.`,
      })
      .catch(() => undefined);

    return {
      expires_in_seconds: CCM_OTP_EXPIRY_SECONDS,
      next_resend_at: new Date(Date.now() + CCM_OTP_RESEND_COOLDOWN_SECONDS * 1000).toISOString(),
    };
  }

  private async verifyStoredOtp(params: {
    userId: number;
    purpose: 'email_change' | 'mobile_change';
    identifier: string;
    otp: string;
  }) {
    const record = await db('otp_verifications')
      .where({
        entity_type: 'user',
        entity_id: params.userId,
        purpose: params.purpose,
        identifier: params.identifier,
      })
      .whereNull('verified_at')
      .orderBy('created_at', 'desc')
      .first();

    if (!record) throw new BadRequestError('No pending OTP request found. Please request a new OTP.');
    if (new Date(String(record.expires_at)).getTime() < Date.now()) {
      throw new BadRequestError('OTP expired. Request a new one.');
    }
    if (Number(record.attempts ?? 0) >= CCM_OTP_MAX_ATTEMPTS) {
      throw new BadRequestError('Maximum OTP attempts exceeded. Please request a new OTP.');
    }

    if (hashToken(params.otp) !== String(record.otp_hash)) {
      await db('otp_verifications')
        .where({ id: record.id })
        .update({ attempts: Number(record.attempts ?? 0) + 1 });
      throw new BadRequestError('Invalid OTP code.');
    }

    await db('otp_verifications').where({ id: record.id }).update({ verified_at: db.fn.now() });
  }

  async sendEmailChangeOtp(scope: CcmScope, newEmail: string) {
    const normalized = newEmail.toLowerCase();
    const conflict = await db('users')
      .whereRaw('LOWER(email) = ?', [normalized])
      .whereNot('id', scope.managerId)
      .whereNull('deleted_at')
      .first();
    if (conflict) throw new ConflictError('This email address is already in use.');

    const meta = await this.createAndSendOtp({
      userId: scope.managerId,
      purpose: 'email_change',
      identifier: normalized,
      deliverToEmail: normalized,
      subject: 'Verify your new EDNO Realty email',
      bodyLabel: `changing your email to ${normalized}`,
    });

    return {
      message: `OTP sent to ${normalized}`,
      ...meta,
    };
  }

  async verifyEmailChangeOtp(
    scope: CcmScope,
    input: { new_email: string; otp: string },
    auditMeta: AuditMeta,
  ) {
    const normalized = input.new_email.toLowerCase();
    const conflict = await db('users')
      .whereRaw('LOWER(email) = ?', [normalized])
      .whereNot('id', scope.managerId)
      .whereNull('deleted_at')
      .first();
    if (conflict) throw new ConflictError('This email address is already in use.');

    await this.verifyStoredOtp({
      userId: scope.managerId,
      purpose: 'email_change',
      identifier: normalized,
      otp: input.otp,
    });

    await withTransaction(async (trx) => {
      const prev = await trx('users').where({ id: scope.managerId }).select('email').first();
      await trx('users').where({ id: scope.managerId }).update({
        email: normalized,
        email_verified_at: trx.fn.now(),
        updated_by: scope.managerId,
        updated_at: trx.fn.now(),
      });

      await trx('notifications').insert({
        user_id: scope.managerId,
        recipient_type: 'user',
        recipient_id: scope.managerId,
        channel: 'in_app',
        type: 'account_email_changed',
        title: 'Account email updated',
        message: `Your account email was changed to ${normalized}.`,
        reference_type: 'user',
        reference_id: scope.managerId,
        is_read: false,
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.managerId,
          entity_type: 'user',
          entity_id: scope.managerId,
          entity_label: scope.employeeCode,
          city_id: scope.cityId,
          action: 'email_change',
          old_value: { email: prev?.email ?? null },
          new_value: { email: normalized },
          ip_address: auditMeta.ipAddress,
          user_agent: auditMeta.userAgent,
        },
        trx,
      );
    });

    return { email: normalized, email_verified: true, message: 'Email updated successfully.' };
  }

  async sendMobileChangeOtp(scope: CcmScope, newMobile: string) {
    const conflict = await db('users')
      .where({ mobile: newMobile })
      .whereNot('id', scope.managerId)
      .whereNull('deleted_at')
      .first();
    if (conflict) throw new ConflictError('This mobile number is already in use.');

    const current = await db('users').where({ id: scope.managerId }).select('email').first();
    if (!current?.email) throw new BadRequestError('No registered email available to send OTP.');

    const meta = await this.createAndSendOtp({
      userId: scope.managerId,
      purpose: 'mobile_change',
      identifier: newMobile,
      deliverToEmail: String(current.email),
      subject: 'Verify your mobile number change',
      bodyLabel: `changing your mobile number to ${newMobile}`,
    });

    return {
      message: `OTP sent to your current email (${String(current.email)})`,
      ...meta,
    };
  }

  async verifyMobileChangeOtp(
    scope: CcmScope,
    input: { new_mobile: string; otp: string },
    auditMeta: AuditMeta,
  ) {
    const conflict = await db('users')
      .where({ mobile: input.new_mobile })
      .whereNot('id', scope.managerId)
      .whereNull('deleted_at')
      .first();
    if (conflict) throw new ConflictError('This mobile number is already in use.');

    await this.verifyStoredOtp({
      userId: scope.managerId,
      purpose: 'mobile_change',
      identifier: input.new_mobile,
      otp: input.otp,
    });

    await withTransaction(async (trx) => {
      const prev = await trx('users').where({ id: scope.managerId }).select('mobile').first();
      await trx('users').where({ id: scope.managerId }).update({
        mobile: input.new_mobile,
        mobile_verified_at: trx.fn.now(),
        updated_by: scope.managerId,
        updated_at: trx.fn.now(),
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.managerId,
          entity_type: 'user',
          entity_id: scope.managerId,
          entity_label: scope.employeeCode,
          city_id: scope.cityId,
          action: 'mobile_change',
          old_value: { mobile: prev?.mobile ?? null },
          new_value: { mobile: input.new_mobile },
          ip_address: auditMeta.ipAddress,
          user_agent: auditMeta.userAgent,
        },
        trx,
      );
    });

    return {
      mobile: input.new_mobile,
      mobile_verified: true,
      message: 'Mobile updated successfully.',
    };
  }

  // ─────────────────────────── SECURITY ───────────────────────────

  async getSecurityOverview(scope: CcmScope) {
    const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000);
    const [user, backupRow, sessionRow, failedRow, enabledLog, policy, enforcedRow] =
      await Promise.all([
        db('users')
          .where({ id: scope.managerId })
          .select('twofa_enabled', 'password_changed_at', 'last_login_at', 'last_login_ip', 'updated_at')
          .first(),
        db('user_backup_codes')
          .where({ user_id: scope.managerId })
          .whereNull('used_at')
          .count<{ count: string }[]>('id as count')
          .first(),
        db('user_sessions')
          .where({ user_id: scope.managerId })
          .whereNull('revoked_at')
          .where('expires_at', '>', db.fn.now())
          .count<{ count: string }[]>('id as count')
          .first(),
        db('login_history')
          .where({ user_type: 'user', user_id: scope.managerId, status: 'failed' })
          .where('created_at', '>=', sevenDaysAgo)
          .count<{ count: string }[]>('id as count')
          .first(),
        db('audit_logs')
          .where({ entity_type: 'user', entity_id: scope.managerId, action: '2fa_enabled' })
          .orderBy('created_at', 'desc')
          .select('created_at')
          .first(),
        getPasswordPolicy(),
        db('settings').where('key', 'system.twofa_enforced_roles').select('value').first(),
      ]);

    if (!user) throw new NotFoundError('Account not found');

    const lastChangedIso = toIso(user.password_changed_at);
    const daysSinceChange = lastChangedIso
      ? Math.max(0, Math.floor((Date.now() - new Date(lastChangedIso).getTime()) / 86_400_000))
      : null;
    const mandatory = isTwofaMandatoryForRole(enforcedRow?.value, scope.role);
    const enabled = Boolean(user.twofa_enabled);

    return {
      user_id: scope.managerId,
      twofa: {
        enabled,
        enabled_at: enabled ? toIso(enabledLog?.created_at ?? user.updated_at) : null,
        backup_codes_remaining: Number(backupRow?.count ?? 0),
        mandatory,
        can_enable: !enabled,
        can_disable: enabled && !mandatory,
      },
      password: {
        last_changed_at: lastChangedIso,
        days_since_change: daysSinceChange,
      },
      sessions: {
        active_count: Number(sessionRow?.count ?? 0),
        max_allowed: CCM_MAX_ACTIVE_SESSIONS,
      },
      login_summary: {
        last_login_at: toIso(user.last_login_at),
        last_login_ip: user.last_login_ip ? String(user.last_login_ip) : null,
        failed_attempts_last_7_days: Number(failedRow?.count ?? 0),
      },
      password_policy: policy,
    };
  }

  async changePassword(
    scope: CcmScope,
    currentTokenHash: string | null,
    input: { current_password: string; new_password: string; confirm_password: string },
    meta: AuditMeta,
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

    const user = await db('users').where({ id: scope.managerId }).select('password_hash').first();
    if (!user?.password_hash) throw new UnauthorizedError('Invalid current password.');
    const matches = await verifyPassword(String(user.password_hash), input.current_password);
    if (!matches) throw new UnauthorizedError('Current password is incorrect.');

    const newHash = await hashPassword(input.new_password);
    const changedAt = new Date();

    const sessionsRevoked = await withTransaction(async (trx) => {
      await trx('users').where({ id: scope.managerId }).update({
        password_hash: newHash,
        password_changed_at: changedAt,
        updated_at: changedAt,
      });

      const revokeQb = trx('user_sessions')
        .where({ user_id: scope.managerId })
        .whereNull('revoked_at');
      if (currentTokenHash) {
        revokeQb.whereNot('token_hash', currentTokenHash);
      }
      const revoked = await revokeQb.update({ revoked_at: changedAt });

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.managerId,
          entity_type: 'user',
          entity_id: scope.managerId,
          entity_label: scope.employeeCode,
          city_id: scope.cityId,
          action: 'password_change',
          old_value: null,
          new_value: { sessions_revoked: revoked },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return revoked;
    });

    return {
      message: 'Password changed successfully. Other sessions logged out.',
      sessions_revoked: sessionsRevoked,
      password_changed_at: changedAt.toISOString(),
    };
  }

  async setup2fa(scope: CcmScope) {
    const user = await db('users')
      .where({ id: scope.managerId })
      .select('email', 'twofa_enabled')
      .first();
    if (!user) throw new NotFoundError('Account not found');
    if (user.twofa_enabled) throw new ConflictError('2FA is already enabled on your account.');

    const secret = generateBase32Secret();
    await db('users').where({ id: scope.managerId }).update({
      twofa_secret: secret,
      updated_at: db.fn.now(),
    });

    const label = encodeURIComponent(`EDNORealty:${String(user.email)}`);
    const qrCodeUrl = `otpauth://totp/${label}?secret=${secret}&issuer=EDNORealty`;

    return {
      twofa_secret: secret,
      qr_code_url: qrCodeUrl,
      manual_entry_key: secret,
      instructions:
        'Scan the QR code with Google Authenticator or Authy. Then enter the 6-digit code below.',
    };
  }

  async confirm2fa(scope: CcmScope, code: string, meta: AuditMeta) {
    const user = await db('users')
      .where({ id: scope.managerId })
      .select('twofa_enabled', 'twofa_secret')
      .first();
    if (!user) throw new NotFoundError('Account not found');
    if (user.twofa_enabled) throw new ConflictError('2FA is already enabled.');
    if (!user.twofa_secret) throw new BadRequestError('Start 2FA setup first before confirming.');

    if (!verifyTotpCode(String(user.twofa_secret), code)) {
      throw new BadRequestError('Invalid 6-digit authenticator code.');
    }

    const plainCodes = generateBackupCodes(10);
    await withTransaction(async (trx) => {
      await trx('users').where({ id: scope.managerId }).update({
        twofa_enabled: true,
        updated_at: trx.fn.now(),
      });
      await trx('user_backup_codes').where({ user_id: scope.managerId }).del();
      await trx('user_backup_codes').insert(
        plainCodes.map((c) => ({ user_id: scope.managerId, code_hash: hashToken(c) })),
      );
      await logAudit(
        {
          user_type: 'user',
          user_id: scope.managerId,
          entity_type: 'user',
          entity_id: scope.managerId,
          entity_label: scope.employeeCode,
          city_id: scope.cityId,
          action: '2fa_enabled',
          old_value: { twofa_enabled: false },
          new_value: { twofa_enabled: true },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );
    });

    return {
      status: 'enabled',
      backup_codes: plainCodes,
      message: '2FA enabled. Save these backup codes securely. They will not be shown again.',
    };
  }

  async disable2fa(scope: CcmScope, input: { password: string; code: string }, meta: AuditMeta) {
    const [user, enforcedRow] = await Promise.all([
      db('users')
        .where({ id: scope.managerId })
        .select('password_hash', 'twofa_enabled', 'twofa_secret')
        .first(),
      db('settings').where('key', 'system.twofa_enforced_roles').select('value').first(),
    ]);

    if (!user) throw new NotFoundError('Account not found');
    if (isTwofaMandatoryForRole(enforcedRow?.value, scope.role)) {
      throw new ForbiddenError('2FA is mandatory for your role and cannot be disabled.');
    }
    if (!user.twofa_enabled) throw new BadRequestError('2FA is not currently enabled.');

    const passOk = await verifyPassword(String(user.password_hash), input.password);
    if (!passOk) throw new UnauthorizedError('Password is incorrect.');

    let codeOk = Boolean(user.twofa_secret && verifyTotpCode(String(user.twofa_secret), input.code));
    if (!codeOk) {
      const codeHash = hashToken(input.code.toUpperCase());
      const backup = await db('user_backup_codes')
        .where({ user_id: scope.managerId, code_hash: codeHash })
        .whereNull('used_at')
        .first();
      if (backup) codeOk = true;
    }
    if (!codeOk) throw new BadRequestError('Invalid verification or backup code.');

    await withTransaction(async (trx) => {
      await trx('users').where({ id: scope.managerId }).update({
        twofa_enabled: false,
        twofa_secret: null,
        updated_at: trx.fn.now(),
      });
      await trx('user_backup_codes').where({ user_id: scope.managerId }).del();
      await logAudit(
        {
          user_type: 'user',
          user_id: scope.managerId,
          entity_type: 'user',
          entity_id: scope.managerId,
          entity_label: scope.employeeCode,
          city_id: scope.cityId,
          action: '2fa_disabled',
          old_value: { twofa_enabled: true },
          new_value: { twofa_enabled: false },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );
    });

    return { status: 'disabled', message: '2FA has been disabled.' };
  }

  async regenerateBackupCodes(scope: CcmScope, password: string, meta: AuditMeta) {
    const user = await db('users')
      .where({ id: scope.managerId })
      .select('password_hash', 'twofa_enabled')
      .first();
    if (!user) throw new NotFoundError('Account not found');
    if (!user.twofa_enabled) throw new BadRequestError('Enable 2FA first before regenerating backup codes.');

    const passOk = await verifyPassword(String(user.password_hash), password);
    if (!passOk) throw new UnauthorizedError('Password is incorrect.');

    const plainCodes = generateBackupCodes(10);
    await withTransaction(async (trx) => {
      await trx('user_backup_codes').where({ user_id: scope.managerId }).del();
      await trx('user_backup_codes').insert(
        plainCodes.map((c) => ({ user_id: scope.managerId, code_hash: hashToken(c) })),
      );
      await logAudit(
        {
          user_type: 'user',
          user_id: scope.managerId,
          entity_type: 'user',
          entity_id: scope.managerId,
          entity_label: scope.employeeCode,
          city_id: scope.cityId,
          action: 'backup_codes_regenerated',
          old_value: null,
          new_value: { count: plainCodes.length },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );
    });

    return {
      backup_codes: plainCodes,
      message: 'Backup codes regenerated. Save them securely.',
    };
  }

  async listSessions(scope: CcmScope, currentTokenHash: string | null) {
    const rows = await db('user_sessions')
      .where({ user_id: scope.managerId })
      .whereNull('revoked_at')
      .where('expires_at', '>', db.fn.now())
      .orderBy('created_at', 'desc')
      .select('id', 'token_hash', 'ip_address', 'user_agent', 'device_type', 'created_at', 'expires_at');

    const sessions = rows.map((r) => {
      const isCurrent = Boolean(currentTokenHash && String(r.token_hash) === currentTokenHash);
      return {
        id: Number(r.id),
        ip_address: r.ip_address ? String(r.ip_address) : null,
        user_agent: r.user_agent ? String(r.user_agent) : 'Web Browser',
        device_type: r.device_type ? String(r.device_type) : 'web',
        created_at: toIso(r.created_at) ?? new Date().toISOString(),
        last_active_at: toIso(r.created_at) ?? new Date().toISOString(),
        expires_at: toIso(r.expires_at) ?? new Date().toISOString(),
        is_current: isCurrent,
        actions_available: { can_logout: !isCurrent },
      };
    });

    return { sessions, total: sessions.length, max_allowed: CCM_MAX_ACTIVE_SESSIONS };
  }

  async logoutSession(
    scope: CcmScope,
    sessionId: number,
    currentTokenHash: string | null,
    meta: AuditMeta,
  ) {
    const session = await db('user_sessions').where({ id: sessionId }).first();
    if (!session) throw new NotFoundError('Session not found.');
    if (Number(session.user_id) !== scope.managerId) {
      throw new ForbiddenError('Cannot revoke another user session.');
    }
    if (currentTokenHash && String(session.token_hash) === currentTokenHash) {
      throw new BadRequestError('Cannot logout the current session from this action.');
    }

    await db('user_sessions').where({ id: sessionId }).update({ revoked_at: db.fn.now() });
    await logAudit({
      user_type: 'user',
      user_id: scope.managerId,
      entity_type: 'user_session',
      entity_id: sessionId,
      entity_label: scope.employeeCode,
      city_id: scope.cityId,
      action: 'logout',
      old_value: null,
      new_value: { session_id: sessionId },
      ip_address: meta.ipAddress,
      user_agent: meta.userAgent,
    });

    return { message: 'Session logged out.' };
  }

  async logoutAllOtherSessions(scope: CcmScope, currentTokenHash: string | null, meta: AuditMeta) {
    const qb = db('user_sessions').where({ user_id: scope.managerId }).whereNull('revoked_at');
    if (currentTokenHash) qb.whereNot('token_hash', currentTokenHash);
    const revoked = await qb.update({ revoked_at: db.fn.now() });

    await logAudit({
      user_type: 'user',
      user_id: scope.managerId,
      entity_type: 'user_session',
      entity_id: scope.managerId,
      entity_label: scope.employeeCode,
      city_id: scope.cityId,
      action: 'logout_all',
      old_value: null,
      new_value: { sessions_revoked: revoked },
      ip_address: meta.ipAddress,
      user_agent: meta.userAgent,
    });

    return { sessions_revoked: revoked, message: 'All other sessions logged out.' };
  }

  async listLoginHistory(
    scope: CcmScope,
    query: {
      status: string;
      failure_reason: string;
      ip_address?: string;
      date_from?: string;
      date_to?: string;
      page: number;
      limit: number;
    },
  ) {
    const apply = (qb: ReturnType<typeof db>) => {
      qb.where({ user_type: 'user', user_id: scope.managerId });
      if (query.status !== 'all') qb.where('status', query.status);
      if (query.failure_reason !== 'all') qb.where('failure_reason', query.failure_reason);
      if (query.ip_address) qb.whereILike('ip_address', `%${query.ip_address}%`);
      if (query.date_from) qb.where('created_at', '>=', `${query.date_from}T00:00:00.000Z`);
      if (query.date_to) qb.where('created_at', '<=', `${query.date_to}T23:59:59.999Z`);
    };

    const countQb = db('login_history');
    apply(countQb);
    const countRow = await countQb.count<{ count: string }[]>('id as count').first();
    const total = Number(countRow?.count ?? 0);

    const dataQb = db('login_history');
    apply(dataQb);
    const rows = await dataQb
      .orderBy('created_at', 'desc')
      .limit(query.limit)
      .offset((query.page - 1) * query.limit)
      .select('id', 'status', 'ip_address', 'user_agent', 'failure_reason', 'created_at');

    return {
      data: rows.map((r) => ({
        id: Number(r.id),
        status: String(r.status),
        ip_address: r.ip_address ? String(r.ip_address) : null,
        user_agent: r.user_agent ? String(r.user_agent) : null,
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

  // ─────────────────────────── NOTIFICATIONS ───────────────────────────

  private mapNotification(r: Record<string, unknown>) {
    const type = String(r.type ?? '');
    const refType = r.reference_type ? String(r.reference_type) : null;
    const refId = r.reference_id ? Number(r.reference_id) : null;
    return {
      id: Number(r.id),
      type,
      type_display: this.cfg.notificationTypeDisplay[type] ?? type.replace(/_/g, ' '),
      title: String(r.title ?? ''),
      message: String(r.message ?? ''),
      reference_type: refType,
      reference_id: refId,
      link: this.buildNotificationLink(refType, refId),
      is_read: Boolean(r.is_read),
      read_at: toIso(r.read_at),
      created_at: toIso(r.created_at) ?? new Date().toISOString(),
    };
  }

  async getUnreadCount(scope: CcmScope) {
    const row = await db('notifications')
      .where({ user_id: scope.managerId, is_read: false })
      .where((sub) => sub.whereNull('recipient_type').orWhere('recipient_type', 'user'))
      .count<{ count: string }[]>('id as count')
      .first();
    const count = Number(row?.count ?? 0);
    return { unread_count: count, badge_display: count > 99 ? '99+' : String(count) };
  }

  async listNotifications(
    scope: CcmScope,
    query: {
      search?: string;
      type: string;
      category: string;
      read_status: string;
      date_from?: string;
      date_to?: string;
      page: number;
      limit: number;
    },
  ) {
    const categoryTypes =
      query.category !== 'all'
        ? this.cfg.notificationTypes.filter((t) => t.category === query.category).map((t) => t.value)
        : null;

    const apply = (qb: ReturnType<typeof db>) => {
      qb.where('user_id', scope.managerId).where((sub) =>
        sub.whereNull('recipient_type').orWhere('recipient_type', 'user'),
      );
      if (query.type !== 'all') qb.where('type', query.type);
      if (categoryTypes) qb.whereIn('type', [...categoryTypes]);
      if (query.read_status === 'read') qb.where('is_read', true);
      else if (query.read_status === 'unread') qb.where('is_read', false);
      if (query.search && query.search.trim()) {
        const term = `%${query.search.trim()}%`;
        qb.where((sub) => sub.whereILike('title', term).orWhereILike('message', term));
      }
      if (query.date_from) qb.where('created_at', '>=', `${query.date_from}T00:00:00.000Z`);
      if (query.date_to) qb.where('created_at', '<=', `${query.date_to}T23:59:59.999Z`);
    };

    const countQb = db('notifications');
    apply(countQb);
    const countRow = await countQb.count<{ count: string }[]>('id as count').first();
    const total = Number(countRow?.count ?? 0);

    const dataQb = db('notifications');
    apply(dataQb);
    const rows = await dataQb
      .orderBy('created_at', 'desc')
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    return {
      data: rows.map((r) => this.mapNotification(r)),
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getRecentNotifications(scope: CcmScope) {
    const [rows, unread, totalRow] = await Promise.all([
      db('notifications')
        .where({ user_id: scope.managerId })
        .where((sub) => sub.whereNull('recipient_type').orWhere('recipient_type', 'user'))
        .orderBy('created_at', 'desc')
        .limit(5),
      this.getUnreadCount(scope),
      db('notifications')
        .where({ user_id: scope.managerId })
        .where((sub) => sub.whereNull('recipient_type').orWhere('recipient_type', 'user'))
        .count<{ count: string }[]>('id as count')
        .first(),
    ]);

    return {
      notifications: rows.map((r) => this.mapNotification(r)),
      unread_count: unread.unread_count,
      badge_display: unread.badge_display,
      total: Number(totalRow?.count ?? 0),
    };
  }

  async getNotificationDetail(scope: CcmScope, id: number) {
    const row = await db('notifications').where({ id }).first();
    if (!row) throw new NotFoundError('Notification not found.');
    if (Number(row.user_id) !== scope.managerId) {
      throw new ForbiddenError('Cannot access another user notification.');
    }
    if (!row.is_read) {
      const [updated] = await db('notifications')
        .where({ id })
        .update({ is_read: true, read_at: db.fn.now() })
        .returning('*');
      return this.mapNotification(updated ?? row);
    }
    return this.mapNotification(row);
  }

  async markNotificationReadState(scope: CcmScope, id: number, read: boolean) {
    const row = await db('notifications').where({ id }).first();
    if (!row) throw new NotFoundError('Notification not found.');
    if (Number(row.user_id) !== scope.managerId) {
      throw new ForbiddenError('Cannot update another user notification.');
    }

    const [updated] = await db('notifications')
      .where({ id })
      .update({ is_read: read, read_at: read ? db.fn.now() : null })
      .returning(['id', 'is_read', 'read_at']);
    const unread = await this.getUnreadCount(scope);
    return {
      id,
      is_read: Boolean(updated?.is_read),
      read_at: toIso(updated?.read_at),
      unread_count: unread.unread_count,
    };
  }

  async markAllNotificationsRead(scope: CcmScope) {
    const markedCount = await db('notifications')
      .where({ user_id: scope.managerId, is_read: false })
      .where((sub) => sub.whereNull('recipient_type').orWhere('recipient_type', 'user'))
      .update({ is_read: true, read_at: db.fn.now() });

    return {
      marked_count: markedCount,
      unread_count: 0,
      message: 'All notifications marked as read.',
    };
  }

  getNotificationFilters() {
    return {
      types: this.cfg.notificationTypes,
      categories: this.cfg.notificationCategories,
      read_statuses: [
        { value: 'read', label: 'Read' },
        { value: 'unread', label: 'Unread' },
        { value: 'all', label: 'All' },
      ],
    };
  }
}

export const ccManagerAccountService = new CcManagerAccountService();
