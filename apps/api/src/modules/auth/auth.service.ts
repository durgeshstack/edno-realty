import crypto from 'node:crypto';
import { ERROR_CODES, type AuthUser } from '@real-estate/shared';
import { env } from '../../config/env.js';
import { recordAuditLog } from '../../core/audit/index.js';
import { db } from '../../core/database/index.js';
import { emailService } from '../../core/email/index.js';
import { ConflictError, NotFoundError, UnauthorizedError } from '../../core/errors/index.js';
import {
  hashPassword,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../../core/security/index.js';
import { AUTH_CONSTANTS } from './auth.constants.js';
import { authRepository, type AuthRepository } from './auth.repository.js';
import type { LoginInput, RegisterInput } from './auth.schema.js';
import type { RequestMeta, UserWithRoleRow } from './auth.types.js';

interface PartnerAuthRow {
  id: number | string;
  partner_code: string;
  name: string;
  email: string;
  password_hash: string | null;
  status: string;
  email_verified: boolean;
  created_at: Date;
  updated_at: Date;
}

interface BuilderAuthRow {
  id: number | string;
  builder_code: string;
  name: string;
  login_email: string;
  password_hash: string | null;
  status: string;
  email_verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

function partnerToAuthUser(partner: PartnerAuthRow, permissions: string[]): AuthUser {
  const parts = String(partner.name ?? 'Partner').trim().split(/\s+/);
  const firstName = parts[0] || 'Partner';
  const lastName = parts.slice(1).join(' ');
  const createdAt = partner.created_at instanceof Date ? partner.created_at : new Date(String(partner.created_at));
  const updatedAt = partner.updated_at instanceof Date ? partner.updated_at : new Date(String(partner.updated_at));
  return {
    id: String(partner.id),
    email: partner.email,
    firstName,
    lastName,
    role: 'partner',
    permissions,
    isActive: partner.status === 'active' || partner.status === 'approved',
    emailVerifiedAt: partner.email_verified ? updatedAt.toISOString() : null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

function builderToAuthUser(builder: BuilderAuthRow, permissions: string[]): AuthUser {
  const parts = String(builder.name ?? 'Builder').trim().split(/\s+/);
  const firstName = parts[0] || 'Builder';
  const lastName = parts.slice(1).join(' ');
  const createdAt = builder.created_at instanceof Date ? builder.created_at : new Date(String(builder.created_at));
  const updatedAt = builder.updated_at instanceof Date ? builder.updated_at : new Date(String(builder.updated_at));
  const emailVerifiedAt = builder.email_verified_at
    ? (builder.email_verified_at instanceof Date
        ? builder.email_verified_at
        : new Date(String(builder.email_verified_at))
      ).toISOString()
    : null;
  return {
    id: String(builder.id),
    email: builder.login_email,
    firstName,
    lastName,
    role: 'builder',
    permissions,
    isActive: builder.status === 'active' || builder.status === 'approved',
    emailVerifiedAt,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

function toAuthUser(row: UserWithRoleRow, permissions: string[]): AuthUser {
  return {
    id: String(row.id),
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name ?? '',
    role: row.role_slug,
    permissions,
    isActive: row.status === 'active',
    emailVerifiedAt: row.email_verified_at ? row.email_verified_at.toISOString() : null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export class AuthService {
  constructor(private readonly repo: AuthRepository = authRepository) {}

  async register(input: RegisterInput, meta: RequestMeta): Promise<{ user: AuthUser }> {
    const existing = await this.repo.findUserByEmail(input.email);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const defaultRole = await this.repo.findRoleBySlug('customer');
    if (!defaultRole) {
      throw new NotFoundError('Default role is not seeded in the database');
    }

    const passwordHash = await hashPassword(input.password);
    const employeeCode = `USR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const placeholderMobile = `90${String(crypto.randomInt(10000000, 99999999))}`;

    const userId = await this.repo.createUser({
      employeeCode,
      email: input.email,
      mobile: placeholderMobile,
      passwordHash,
      firstName: input.firstName,
      lastName: input.lastName,
      roleId: defaultRole.id,
      roleSlug: defaultRole.slug,
      roleCategory: defaultRole.role_category,
    });

    const created = await this.repo.findUserById(userId);
    if (!created) {
      throw new NotFoundError('Created user could not be loaded');
    }
    const permissions = await this.repo.getPermissionsForRole(created.role_id);

    await recordAuditLog({
      actorId: String(created.id),
      actorEmail: created.email,
      action: 'auth.register',
      resourceType: 'user',
      resourceId: String(created.id),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { user: toAuthUser(created, permissions) };
  }

  private async issueSessionForUser(
    userRow: UserWithRoleRow,
    meta: RequestMeta,
    action: 'auth.login' | 'auth.login_otp' = 'auth.login',
  ): Promise<{ user: AuthUser; accessToken: string; refreshToken: string; expiresIn: string }> {
    const permissions = await this.repo.getPermissionsForRole(userRow.role_id);
    const payload = {
      sub: String(userRow.id),
      email: userRow.email,
      role: userRow.role_slug,
      permissions,
    };

    const accessToken = await signAccessToken(payload);
    const refreshToken = await signRefreshToken(payload);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + AUTH_CONSTANTS.REFRESH_TOKEN_TTL_DAYS);

    await this.repo.saveSession({
      userId: String(userRow.id),
      tokenHash: hashToken(refreshToken),
      expiresAt,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await this.repo.updateLastLogin(String(userRow.id), meta.ipAddress);

    await recordAuditLog({
      actorId: String(userRow.id),
      actorEmail: userRow.email,
      action,
      resourceType: 'user',
      resourceId: String(userRow.id),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      user: toAuthUser(userRow, permissions),
      accessToken,
      refreshToken,
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    };
  }

  private async getRolePermissions(slug: string): Promise<string[]> {
    const role = await this.repo.findRoleBySlug(slug);
    if (!role) return [];
    return this.repo.getPermissionsForRole(role.id);
  }

  private async findPartnerByEmail(email: string): Promise<PartnerAuthRow | null> {
    const row = await db('partners')
      .whereRaw('LOWER(email) = ?', [email.trim().toLowerCase()])
      .whereNull('deleted_at')
      .first();
    return (row as PartnerAuthRow | undefined) ?? null;
  }

  private async findBuilderByEmail(email: string): Promise<BuilderAuthRow | null> {
    const row = await db('builders')
      .whereRaw('LOWER(login_email) = ?', [email.trim().toLowerCase()])
      .whereNull('deleted_at')
      .first();
    return (row as BuilderAuthRow | undefined) ?? null;
  }

  private async issueSessionForPartner(
    partner: PartnerAuthRow,
    meta: RequestMeta,
    action: 'auth.login' | 'auth.login_otp' = 'auth.login',
  ): Promise<{ user: AuthUser; accessToken: string; refreshToken: string; expiresIn: string }> {
    const permissions = await this.getRolePermissions('partner');
    const payload = {
      sub: String(partner.id),
      email: partner.email,
      role: 'partner',
      permissions,
    };

    const accessToken = await signAccessToken(payload);
    const refreshToken = await signRefreshToken(payload);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + AUTH_CONSTANTS.REFRESH_TOKEN_TTL_DAYS);

    const ua = meta.userAgent ?? '';
    const deviceType = /iphone|android|mobile|ipad/i.test(ua) ? 'mobile' : 'web';

    await db('partner_sessions').insert({
      partner_id: partner.id,
      token_hash: hashToken(refreshToken),
      ip_address: meta.ipAddress,
      user_agent: meta.userAgent,
      device_type: deviceType,
      last_active_at: new Date(),
      expires_at: expiresAt,
    });

    await db('partners')
      .where({ id: partner.id })
      .update({
        last_login_at: new Date(),
        last_login_ip: meta.ipAddress,
        failed_login_attempts: 0,
        updated_at: new Date(),
      });

    await db('login_history').insert({
      user_type: 'partner',
      user_id: partner.id,
      ip_address: meta.ipAddress,
      user_agent: meta.userAgent,
      status: 'success',
    });

    await recordAuditLog({
      actorId: String(partner.id),
      actorEmail: partner.email,
      action,
      resourceType: 'partner',
      resourceId: String(partner.id),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      user: partnerToAuthUser(partner, permissions),
      accessToken,
      refreshToken,
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    };
  }

  private async issueSessionForBuilder(
    builder: BuilderAuthRow,
    meta: RequestMeta,
    action: 'auth.login' | 'auth.login_otp' = 'auth.login',
  ): Promise<{ user: AuthUser; accessToken: string; refreshToken: string; expiresIn: string }> {
    const permissions = await this.getRolePermissions('builder');
    const payload = {
      sub: String(builder.id),
      email: builder.login_email,
      role: 'builder',
      permissions,
    };

    const accessToken = await signAccessToken(payload);
    const refreshToken = await signRefreshToken(payload);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + AUTH_CONSTANTS.REFRESH_TOKEN_TTL_DAYS);

    await db('builder_sessions').insert({
      builder_id: builder.id,
      token_hash: hashToken(refreshToken),
      ip_address: meta.ipAddress,
      user_agent: meta.userAgent,
      expires_at: expiresAt,
    });

    await db('builders')
      .where({ id: builder.id })
      .update({
        last_login_at: new Date(),
        last_login_ip: meta.ipAddress,
        failed_login_attempts: 0,
        updated_at: new Date(),
      });

    await db('login_history').insert({
      user_type: 'builder',
      user_id: builder.id,
      ip_address: meta.ipAddress,
      user_agent: meta.userAgent,
      status: 'success',
    });

    await recordAuditLog({
      actorId: String(builder.id),
      actorEmail: builder.login_email,
      action,
      resourceType: 'builder',
      resourceId: String(builder.id),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      user: builderToAuthUser(builder, permissions),
      accessToken,
      refreshToken,
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    };
  }

  async login(
    input: LoginInput,
    meta: RequestMeta,
  ): Promise<{ user: AuthUser; accessToken: string; refreshToken: string; expiresIn: string }> {
    const portal = input.portal;

    if (!portal || portal === 'staff') {
      const userRow = await this.repo.findUserByEmail(input.email);
      if (userRow) {
        if (userRow.status !== 'active') {
          throw new UnauthorizedError('This account has been disabled', ERROR_CODES.ACCOUNT_DISABLED);
        }

        const valid = await verifyPassword(input.password, userRow.password_hash);
        if (!valid) {
          throw new UnauthorizedError('Invalid email or password', ERROR_CODES.INVALID_CREDENTIALS);
        }

        return this.issueSessionForUser(userRow, meta, 'auth.login');
      }

      if (portal === 'staff') {
        throw new UnauthorizedError(
          'Invalid staff or admin credentials. Use the Builder or Partner portal for external accounts.',
          ERROR_CODES.INVALID_CREDENTIALS,
        );
      }
    }

    if (!portal || portal === 'partner') {
      const partner = await this.findPartnerByEmail(input.email);
      if (partner) {
        if (partner.status !== 'active' && partner.status !== 'approved') {
          throw new UnauthorizedError('This account has been disabled', ERROR_CODES.ACCOUNT_DISABLED);
        }

        if (!partner.password_hash) {
          throw new UnauthorizedError(
            'Please complete your account setup from the invite link before signing in',
            ERROR_CODES.INVALID_CREDENTIALS,
          );
        }

        const validPartnerPwd = await verifyPassword(input.password, partner.password_hash);
        if (!validPartnerPwd) {
          await db('partners').where({ id: partner.id }).increment('failed_login_attempts', 1);
          await db('login_history').insert({
            user_type: 'partner',
            user_id: partner.id,
            ip_address: meta.ipAddress,
            user_agent: meta.userAgent,
            status: 'failed',
            failure_reason: 'bad_password',
          });
          throw new UnauthorizedError('Invalid email or password', ERROR_CODES.INVALID_CREDENTIALS);
        }

        return this.issueSessionForPartner(partner, meta, 'auth.login');
      }

      if (portal === 'partner') {
        throw new UnauthorizedError(
          'No active partner account found for this email. Please use the correct portal.',
          ERROR_CODES.INVALID_CREDENTIALS,
        );
      }
    }

    const builder = await this.findBuilderByEmail(input.email);
    if (!builder) {
      throw new UnauthorizedError(
        portal === 'builder'
          ? 'No active builder account found for this email. Please use the correct portal.'
          : 'Invalid email or password',
        ERROR_CODES.INVALID_CREDENTIALS,
      );
    }

    if (builder.status !== 'active' && builder.status !== 'approved') {
      throw new UnauthorizedError('This account has been disabled', ERROR_CODES.ACCOUNT_DISABLED);
    }

    if (!builder.password_hash) {
      throw new UnauthorizedError(
        'Please complete your account setup from the invite link before signing in',
        ERROR_CODES.INVALID_CREDENTIALS,
      );
    }

    const validBuilderPwd = await verifyPassword(input.password, builder.password_hash);
    if (!validBuilderPwd) {
      await db('builders').where({ id: builder.id }).increment('failed_login_attempts', 1);
      await db('login_history').insert({
        user_type: 'builder',
        user_id: builder.id,
        ip_address: meta.ipAddress,
        user_agent: meta.userAgent,
        status: 'failed',
        failure_reason: 'bad_password',
      });
      throw new UnauthorizedError('Invalid email or password', ERROR_CODES.INVALID_CREDENTIALS);
    }

    return this.issueSessionForBuilder(builder, meta, 'auth.login');
  }

  async requestLoginOtp(
    email: string,
    meta: RequestMeta,
    portal?: 'builder' | 'partner' | 'staff',
  ): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();

    let entityType: 'user' | 'partner' | 'builder' = 'user';
    let entityId: string | number | null = null;
    let recipientEmail = '';
    let recipientName = 'User';

    if (!portal || portal === 'staff') {
      const userRow = await this.repo.findUserByEmail(normalizedEmail);
      if (userRow && userRow.status === 'active') {
        entityType = 'user';
        entityId = userRow.id;
        recipientEmail = userRow.email;
        recipientName = userRow.first_name ?? 'User';
      } else if (portal === 'staff') {
        return;
      }
    }

    if (entityId === null && (!portal || portal === 'partner')) {
      const partner = await this.findPartnerByEmail(normalizedEmail);
      if (partner && (partner.status === 'active' || partner.status === 'approved')) {
        entityType = 'partner';
        entityId = partner.id;
        recipientEmail = partner.email;
        recipientName = partner.name;
      } else if (portal === 'partner') {
        return;
      }
    }

    if (entityId === null && (!portal || portal === 'builder')) {
      const builder = await this.findBuilderByEmail(normalizedEmail);
      if (!builder || (builder.status !== 'active' && builder.status !== 'approved')) {
        return;
      }
      entityType = 'builder';
      entityId = builder.id;
      recipientEmail = builder.login_email;
      recipientName = builder.name;
    }

    if (entityId === null) {
      return;
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);

    await db('otp_verifications')
      .where({ identifier: normalizedEmail, purpose: 'login_otp' })
      .whereNull('verified_at')
      .update({ expires_at: now });

    await db('otp_verifications').insert({
      entity_type: entityType,
      entity_id: entityId,
      identifier: normalizedEmail,
      otp_hash: hashToken(code),
      purpose: 'login_otp',
      attempts: 0,
      expires_at: expiresAt,
    });

    await emailService.queueEmail({
      to: recipientEmail,
      subject: 'Your Edno Realty sign-in verification code',
      text: `Hi ${recipientName}, your 6-digit sign-in code is: ${code}. This code expires in 10 minutes.`,
      html: `<p>Hi ${recipientName},</p><p>Your 6-digit sign-in code is: <strong>${code}</strong></p><p>This code expires in 10 minutes.</p>`,
    });

    await recordAuditLog({
      actorId: String(entityId),
      actorEmail: recipientEmail,
      action: 'auth.login_otp_requested',
      resourceType: entityType,
      resourceId: String(entityId),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });
  }

  async loginWithOtp(
    email: string,
    code: string,
    meta: RequestMeta,
    portal?: 'builder' | 'partner' | 'staff',
  ): Promise<{ user: AuthUser; accessToken: string; refreshToken: string; expiresIn: string }> {
    const normalizedEmail = email.trim().toLowerCase();
    const record = await db('otp_verifications')
      .where({ identifier: normalizedEmail, purpose: 'login_otp' })
      .whereNull('verified_at')
      .where('expires_at', '>', new Date())
      .orderBy('created_at', 'desc')
      .first();

    if (!record) {
      throw new UnauthorizedError('Invalid or expired verification code', ERROR_CODES.INVALID_CREDENTIALS);
    }

    if (Number(record.attempts ?? 0) >= 5) {
      throw new UnauthorizedError('Too many failed attempts. Please request a new code.', ERROR_CODES.INVALID_CREDENTIALS);
    }

    if (record.otp_hash !== hashToken(code.trim())) {
      await db('otp_verifications').where({ id: record.id }).increment('attempts', 1);
      throw new UnauthorizedError('Invalid or expired verification code', ERROR_CODES.INVALID_CREDENTIALS);
    }

    if (portal === 'staff' && record.entity_type !== 'user') {
      throw new UnauthorizedError(
        'Only staff and admin accounts can sign in here.',
        ERROR_CODES.INVALID_CREDENTIALS,
      );
    }
    if (portal === 'partner' && record.entity_type !== 'partner') {
      throw new UnauthorizedError(
        'Only partner accounts can sign in here.',
        ERROR_CODES.INVALID_CREDENTIALS,
      );
    }
    if (portal === 'builder' && record.entity_type !== 'builder') {
      throw new UnauthorizedError(
        'Only builder accounts can sign in here.',
        ERROR_CODES.INVALID_CREDENTIALS,
      );
    }

    await db('otp_verifications').where({ id: record.id }).update({ verified_at: new Date() });

    if (record.entity_type === 'partner') {
      const partner = await this.findPartnerByEmail(normalizedEmail);
      if (!partner || (partner.status !== 'active' && partner.status !== 'approved')) {
        throw new UnauthorizedError('Account not found or disabled', ERROR_CODES.ACCOUNT_DISABLED);
      }
      return this.issueSessionForPartner(partner, meta, 'auth.login_otp');
    }

    if (record.entity_type === 'builder') {
      const builder = await this.findBuilderByEmail(normalizedEmail);
      if (!builder || (builder.status !== 'active' && builder.status !== 'approved')) {
        throw new UnauthorizedError('Account not found or disabled', ERROR_CODES.ACCOUNT_DISABLED);
      }
      return this.issueSessionForBuilder(builder, meta, 'auth.login_otp');
    }

    if (!portal || portal === 'staff') {
      const userRow = await this.repo.findUserByEmail(normalizedEmail);
      if (userRow && userRow.status === 'active') {
        return this.issueSessionForUser(userRow, meta, 'auth.login_otp');
      }
    }

    if (!portal || portal === 'partner') {
      const partner = await this.findPartnerByEmail(normalizedEmail);
      if (partner && (partner.status === 'active' || partner.status === 'approved')) {
        return this.issueSessionForPartner(partner, meta, 'auth.login_otp');
      }
    }

    if (!portal || portal === 'builder') {
      const builder = await this.findBuilderByEmail(normalizedEmail);
      if (builder && (builder.status === 'active' || builder.status === 'approved')) {
        return this.issueSessionForBuilder(builder, meta, 'auth.login_otp');
      }
    }

    throw new UnauthorizedError('Account not found or disabled', ERROR_CODES.ACCOUNT_DISABLED);
  }

  async refresh(
    rawRefreshToken: string,
    meta: RequestMeta,
  ): Promise<{ accessToken: string; refreshToken: string; expiresIn: string }> {
    const decoded = await verifyRefreshToken(rawRefreshToken);
    const tokenHash = hashToken(rawRefreshToken);

    if (decoded.role === 'partner') {
      const session = await db('partner_sessions')
        .where({ token_hash: tokenHash })
        .whereNull('revoked_at')
        .where('expires_at', '>', new Date())
        .first();
      if (!session) {
        throw new UnauthorizedError('Refresh token revoked or expired', ERROR_CODES.TOKEN_INVALID);
      }

      const partner = (await db('partners')
        .where({ id: Number(decoded.sub) })
        .whereNull('deleted_at')
        .first()) as PartnerAuthRow | undefined;
      if (!partner || (partner.status !== 'active' && partner.status !== 'approved')) {
        throw new UnauthorizedError('Account unavailable', ERROR_CODES.UNAUTHORIZED);
      }

      await db('partner_sessions').where({ token_hash: tokenHash }).update({ revoked_at: new Date() });

      const permissions = await this.getRolePermissions('partner');
      const payload = {
        sub: String(partner.id),
        email: partner.email,
        role: 'partner',
        permissions,
      };
      const accessToken = await signAccessToken(payload);
      const refreshToken = await signRefreshToken(payload);

      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + AUTH_CONSTANTS.REFRESH_TOKEN_TTL_DAYS);

      await db('partner_sessions').insert({
        partner_id: partner.id,
        token_hash: hashToken(refreshToken),
        ip_address: meta.ipAddress,
        user_agent: meta.userAgent,
        last_active_at: new Date(),
        expires_at: expiresAt,
      });

      return { accessToken, refreshToken, expiresIn: env.JWT_ACCESS_EXPIRES_IN };
    }

    if (decoded.role === 'builder') {
      const session = await db('builder_sessions')
        .where({ token_hash: tokenHash })
        .whereNull('revoked_at')
        .where('expires_at', '>', new Date())
        .first();
      if (!session) {
        throw new UnauthorizedError('Refresh token revoked or expired', ERROR_CODES.TOKEN_INVALID);
      }

      const builder = (await db('builders')
        .where({ id: Number(decoded.sub) })
        .whereNull('deleted_at')
        .first()) as BuilderAuthRow | undefined;
      if (!builder || (builder.status !== 'active' && builder.status !== 'approved')) {
        throw new UnauthorizedError('Account unavailable', ERROR_CODES.UNAUTHORIZED);
      }

      await db('builder_sessions').where({ token_hash: tokenHash }).update({ revoked_at: new Date() });

      const permissions = await this.getRolePermissions('builder');
      const payload = {
        sub: String(builder.id),
        email: builder.login_email,
        role: 'builder',
        permissions,
      };
      const accessToken = await signAccessToken(payload);
      const refreshToken = await signRefreshToken(payload);

      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + AUTH_CONSTANTS.REFRESH_TOKEN_TTL_DAYS);

      await db('builder_sessions').insert({
        builder_id: builder.id,
        token_hash: hashToken(refreshToken),
        ip_address: meta.ipAddress,
        user_agent: meta.userAgent,
        expires_at: expiresAt,
      });

      return { accessToken, refreshToken, expiresIn: env.JWT_ACCESS_EXPIRES_IN };
    }

    const stored = await this.repo.findActiveSession(tokenHash);
    if (!stored) {
      throw new UnauthorizedError('Refresh token revoked or expired', ERROR_CODES.TOKEN_INVALID);
    }

    const userRow = await this.repo.findUserById(decoded.sub);
    if (!userRow || userRow.status !== 'active') {
      throw new UnauthorizedError('Account unavailable', ERROR_CODES.UNAUTHORIZED);
    }

    await this.repo.revokeSession(tokenHash);

    const permissions = await this.repo.getPermissionsForRole(userRow.role_id);
    const payload = {
      sub: String(userRow.id),
      email: userRow.email,
      role: userRow.role_slug,
      permissions,
    };

    const accessToken = await signAccessToken(payload);
    const refreshToken = await signRefreshToken(payload);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + AUTH_CONSTANTS.REFRESH_TOKEN_TTL_DAYS);

    await this.repo.saveSession({
      userId: String(userRow.id),
      tokenHash: hashToken(refreshToken),
      expiresAt,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return { accessToken, refreshToken, expiresIn: env.JWT_ACCESS_EXPIRES_IN };
  }

  async logout(rawRefreshToken?: string): Promise<void> {
    if (rawRefreshToken) {
      const tokenHash = hashToken(rawRefreshToken);
      await this.repo.revokeSession(tokenHash);
      await db('partner_sessions').where({ token_hash: tokenHash }).update({ revoked_at: new Date() });
      await db('builder_sessions').where({ token_hash: tokenHash }).update({ revoked_at: new Date() });
    }
  }

  async me(userId: string, role?: string): Promise<AuthUser> {
    if (role === 'partner') {
      const partner = (await db('partners')
        .where({ id: Number(userId) })
        .whereNull('deleted_at')
        .first()) as PartnerAuthRow | undefined;
      if (!partner) {
        throw new UnauthorizedError('Partner account not found');
      }
      const permissions = await this.getRolePermissions('partner');
      return partnerToAuthUser(partner, permissions);
    }

    if (role === 'builder') {
      const builder = (await db('builders')
        .where({ id: Number(userId) })
        .whereNull('deleted_at')
        .first()) as BuilderAuthRow | undefined;
      if (!builder) {
        throw new UnauthorizedError('Builder account not found');
      }
      const permissions = await this.getRolePermissions('builder');
      return builderToAuthUser(builder, permissions);
    }

    const userRow = await this.repo.findUserById(userId);
    if (!userRow) {
      throw new UnauthorizedError('User not found');
    }
    const permissions = await this.repo.getPermissionsForRole(userRow.role_id);
    return toAuthUser(userRow, permissions);
  }
}

export const authService = new AuthService();
