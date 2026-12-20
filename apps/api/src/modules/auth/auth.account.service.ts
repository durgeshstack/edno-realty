import crypto from 'node:crypto';
import { ERROR_CODES } from '@real-estate/shared';
import { env } from '../../config/env.js';
import { recordAuditLog } from '../../core/audit/index.js';
import { db } from '../../core/database/index.js';
import { emailService, emailTemplates } from '../../core/email/index.js';
import { BadRequestError, ConflictError, UnauthorizedError } from '../../core/errors/index.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from '../../core/security/index.js';
import type { RequestMeta } from './auth.types.js';

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const EMAIL_CHANGE_OTP_TTL_MS = 15 * 60 * 1000; // 15 minutes
const EMAIL_CHANGE_MAX_ATTEMPTS = 5;

function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

/**
 * Common account recovery & security service shared across all login roles
 * (Super Admin, City Admin, Internal Users, etc.).
 * Uses `password_reset_tokens`, `otp_verifications`, and `user_sessions`.
 */
export class AuthAccountService {
  /**
   * Always resolves without leaking whether the email exists.
   */
  async forgotPassword(email: string, meta: RequestMeta): Promise<void> {
    const normalizedEmail = email.toLowerCase();
    const user = await db('users')
      .whereRaw('LOWER(email) = ?', [normalizedEmail])
      .whereNull('deleted_at')
      .first();

    if (!user) {
      return;
    }

    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    await db('password_reset_tokens').insert({
      user_id: user.id,
      token_hash: tokenHash,
      expires_at: expiresAt,
    });

    const appUrl = env.CORS_ORIGIN.split(',')[0]?.trim() || 'http://localhost:3000';
    const resetUrl = `${appUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

    await emailService.queueEmail({
      to: user.email,
      ...emailTemplates.passwordReset({
        name: user.first_name ?? 'User',
        resetUrl,
      }),
    });

    await recordAuditLog({
      actorId: String(user.id),
      actorEmail: user.email,
      action: 'auth.forgot_password_requested',
      resourceType: 'user',
      resourceId: String(user.id),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });
  }

  async resetPassword(token: string, newPassword: string, meta: RequestMeta): Promise<void> {
    const tokenHash = hashToken(token);
    const record = await db('password_reset_tokens')
      .where({ token_hash: tokenHash })
      .whereNull('used_at')
      .where('expires_at', '>', new Date())
      .first();

    if (!record) {
      throw new BadRequestError('Reset token is invalid or expired', [], ERROR_CODES.TOKEN_INVALID);
    }

    const passwordHash = await hashPassword(newPassword);
    const now = new Date();

    await db('users').where({ id: record.user_id }).update({
      password_hash: passwordHash,
      password_changed_at: now,
      failed_login_attempts: 0,
      locked_until: null,
      updated_at: now,
    });

    await db('password_reset_tokens').where({ id: record.id }).update({ used_at: now });

    // Revoke all active sessions after password reset
    await db('user_sessions')
      .where({ user_id: record.user_id })
      .whereNull('revoked_at')
      .update({ revoked_at: now });

    await recordAuditLog({
      actorId: String(record.user_id),
      action: 'auth.password_reset',
      resourceType: 'user',
      resourceId: String(record.user_id),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    meta: RequestMeta,
  ): Promise<void> {
    const user = await db('users').where({ id: userId }).whereNull('deleted_at').first();
    if (!user) {
      throw new UnauthorizedError('Account not found');
    }

    const valid = await verifyPassword(currentPassword, user.password_hash);
    if (!valid) {
      throw new UnauthorizedError('Current password is incorrect', ERROR_CODES.INVALID_CREDENTIALS);
    }

    const passwordHash = await hashPassword(newPassword);
    const now = new Date();

    await db('users').where({ id: userId }).update({
      password_hash: passwordHash,
      password_changed_at: now,
      updated_at: now,
    });

    await db('user_sessions')
      .where({ user_id: userId })
      .whereNull('revoked_at')
      .update({ revoked_at: now });

    await recordAuditLog({
      actorId: String(userId),
      actorEmail: user.email,
      action: 'auth.password_changed',
      resourceType: 'user',
      resourceId: String(userId),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });
  }

  /**
   * Step 1 of email change: verifies current password, checks uniqueness,
   * stores hashed 6-digit OTP in `otp_verifications`, and sends it to the NEW email.
   */
  async requestEmailChange(
    userId: string,
    newEmail: string,
    currentPassword: string,
    meta: RequestMeta,
  ): Promise<{ expiresInMinutes: number }> {
    const normalizedNewEmail = newEmail.toLowerCase();
    const user = await db('users').where({ id: userId }).whereNull('deleted_at').first();
    if (!user) {
      throw new UnauthorizedError('Account not found');
    }

    const valid = await verifyPassword(currentPassword, user.password_hash);
    if (!valid) {
      throw new UnauthorizedError('Current password is incorrect', ERROR_CODES.INVALID_CREDENTIALS);
    }

    if (String(user.email).toLowerCase() === normalizedNewEmail) {
      throw new BadRequestError('New email must be different from your current email');
    }

    const existing = await db('users')
      .whereRaw('LOWER(email) = ?', [normalizedNewEmail])
      .whereNot({ id: userId })
      .first();
    if (existing) {
      throw new ConflictError('This email address is already in use');
    }

    const code = generateSixDigitOtp();
    const otpHash = hashToken(code);
    const expiresAt = new Date(Date.now() + EMAIL_CHANGE_OTP_TTL_MS);

    await db('otp_verifications').insert({
      entity_type: 'user',
      entity_id: userId,
      identifier: normalizedNewEmail,
      otp_hash: otpHash,
      purpose: 'email_change',
      attempts: 0,
      expires_at: expiresAt,
    });

    await emailService.queueEmail({
      to: normalizedNewEmail,
      ...emailTemplates.emailChangeOtp({
        name: user.first_name ?? 'User',
        code,
        expiresMinutes: 15,
      }),
    });

    await recordAuditLog({
      actorId: String(userId),
      actorEmail: user.email,
      action: 'auth.email_change_requested',
      resourceType: 'user',
      resourceId: String(userId),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
      metadata: { newEmail: normalizedNewEmail },
    });

    return { expiresInMinutes: 15 };
  }

  /**
   * Step 2 of email change: verifies the 6-digit code sent to the new email
   * and updates the account email only after successful verification.
   */
  async confirmEmailChange(
    userId: string,
    newEmail: string,
    code: string,
    meta: RequestMeta,
  ): Promise<{ email: string }> {
    const normalizedNewEmail = newEmail.toLowerCase();
    const otpRecord = await db('otp_verifications')
      .where({
        entity_type: 'user',
        entity_id: userId,
        identifier: normalizedNewEmail,
        purpose: 'email_change',
      })
      .whereNull('verified_at')
      .where('expires_at', '>', new Date())
      .orderBy('created_at', 'desc')
      .first();

    if (!otpRecord) {
      throw new BadRequestError('Verification code is invalid or expired', [], ERROR_CODES.TOKEN_INVALID);
    }

    if (Number(otpRecord.attempts) >= EMAIL_CHANGE_MAX_ATTEMPTS) {
      throw new BadRequestError('Too many invalid attempts. Please request a new code.');
    }

    if (otpRecord.otp_hash !== hashToken(code)) {
      await db('otp_verifications')
        .where({ id: otpRecord.id })
        .update({ attempts: Number(otpRecord.attempts) + 1 });
      throw new BadRequestError('Invalid verification code', [], ERROR_CODES.VALIDATION_ERROR);
    }

    const existing = await db('users')
      .whereRaw('LOWER(email) = ?', [normalizedNewEmail])
      .whereNot({ id: userId })
      .first();
    if (existing) {
      throw new ConflictError('This email address is already in use');
    }

    const now = new Date();
    await db('otp_verifications').where({ id: otpRecord.id }).update({ verified_at: now });
    await db('users').where({ id: userId }).update({
      email: normalizedNewEmail,
      email_verified_at: now,
      updated_at: now,
    });

    await recordAuditLog({
      actorId: String(userId),
      actorEmail: normalizedNewEmail,
      action: 'auth.email_changed',
      resourceType: 'user',
      resourceId: String(userId),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { email: normalizedNewEmail };
  }
}

export const authAccountService = new AuthAccountService();
