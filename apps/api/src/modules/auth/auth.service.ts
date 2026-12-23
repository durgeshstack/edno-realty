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

  async login(
    input: LoginInput,
    meta: RequestMeta,
  ): Promise<{ user: AuthUser; accessToken: string; refreshToken: string; expiresIn: string }> {
    const userRow = await this.repo.findUserByEmail(input.email);
    if (!userRow) {
      throw new UnauthorizedError('Invalid email or password', ERROR_CODES.INVALID_CREDENTIALS);
    }

    if (userRow.status !== 'active') {
      throw new UnauthorizedError('This account has been disabled', ERROR_CODES.ACCOUNT_DISABLED);
    }

    const valid = await verifyPassword(input.password, userRow.password_hash);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password', ERROR_CODES.INVALID_CREDENTIALS);
    }

    return this.issueSessionForUser(userRow, meta, 'auth.login');
  }

  async requestLoginOtp(email: string, meta: RequestMeta): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const userRow = await this.repo.findUserByEmail(normalizedEmail);
    if (!userRow || userRow.status !== 'active') {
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
      entity_type: 'user',
      entity_id: userRow.id,
      identifier: normalizedEmail,
      otp_hash: hashToken(code),
      purpose: 'login_otp',
      attempts: 0,
      expires_at: expiresAt,
    });

    await emailService.queueEmail({
      to: userRow.email,
      subject: 'Your Edno Realty sign-in verification code',
      text: `Hi ${userRow.first_name ?? 'User'}, your 6-digit sign-in code is: ${code}. This code expires in 10 minutes.`,
      html: `<p>Hi ${userRow.first_name ?? 'User'},</p><p>Your 6-digit sign-in code is: <strong>${code}</strong></p><p>This code expires in 10 minutes.</p>`,
    });

    await recordAuditLog({
      actorId: String(userRow.id),
      actorEmail: userRow.email,
      action: 'auth.login_otp_requested',
      resourceType: 'user',
      resourceId: String(userRow.id),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });
  }

  async loginWithOtp(
    email: string,
    code: string,
    meta: RequestMeta,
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

    await db('otp_verifications').where({ id: record.id }).update({ verified_at: new Date() });

    const userRow = await this.repo.findUserByEmail(normalizedEmail);
    if (!userRow || userRow.status !== 'active') {
      throw new UnauthorizedError('Account not found or disabled', ERROR_CODES.ACCOUNT_DISABLED);
    }

    return this.issueSessionForUser(userRow, meta, 'auth.login_otp');
  }

  async refresh(
    rawRefreshToken: string,
    meta: RequestMeta,
  ): Promise<{ accessToken: string; refreshToken: string; expiresIn: string }> {
    const decoded = await verifyRefreshToken(rawRefreshToken);
    const tokenHash = hashToken(rawRefreshToken);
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
      await this.repo.revokeSession(hashToken(rawRefreshToken));
    }
  }

  async me(userId: string): Promise<AuthUser> {
    const userRow = await this.repo.findUserById(userId);
    if (!userRow) {
      throw new UnauthorizedError('User not found');
    }
    const permissions = await this.repo.getPermissionsForRole(userRow.role_id);
    return toAuthUser(userRow, permissions);
  }
}

export const authService = new AuthService();
