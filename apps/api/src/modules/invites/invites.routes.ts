import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { db, withTransaction } from '../../core/database/index.js';
import { AppError, BadRequestError, NotFoundError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { hashPassword } from '../../core/security/index.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const accountTypeSchema = z.enum(['user', 'builder', 'partner']);

const verifyInviteQuerySchema = z.object({
  token: z.string().trim().min(1, 'Invite token is required'),
  type: accountTypeSchema.optional().default('user'),
});

const completeInviteSchema = z.object({
  token: z.string().trim().min(1, 'Invite token is required'),
  account_type: accountTypeSchema.optional().default('user'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least 1 uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least 1 lowercase letter')
    .regex(/\d/, 'Password must contain at least 1 number')
    .regex(/[^A-Za-z0-9]/, 'Password must contain at least 1 special character'),
  twofa_enabled: z.boolean().optional().default(false),
});

async function invalidateDashboard(): Promise<void> {
  try {
    await cacheInvalidatePattern('dashboard:super_admin:*');
  } catch (err) {
    logger.warn({ err }, 'Failed to invalidate dashboard cache after invite completion');
  }
}

export async function invitesRoutes(app: FastifyInstance): Promise<void> {
  app.get('/verify', async (request: FastifyRequest, reply: FastifyReply) => {
    const { token, type } = parseOrThrow(verifyInviteQuerySchema, request.query);

    if (type === 'builder') {
      const builder = await db('builders')
        .where({ invite_token: token })
        .whereNull('deleted_at')
        .first();
      if (!builder) {
        throw new NotFoundError('This invite link is invalid or has already been used.');
      }
      if (builder.invite_expires_at && new Date(builder.invite_expires_at).getTime() < Date.now()) {
        throw new AppError('This invite link has expired. Ask Super Admin to resend the invite.', {
          statusCode: 410,
          code: 'INVITE_EXPIRED',
        });
      }
      return sendSuccess(
        reply,
        {
          valid: true,
          account_type: 'builder',
          role: 'builder',
          name: String(builder.authorized_contact || builder.name),
          email: String(builder.login_email),
          twofa_required: true,
          expires_at: builder.invite_expires_at
            ? new Date(builder.invite_expires_at).toISOString()
            : null,
        },
        'Invite link verified',
      );
    }

    if (type === 'partner') {
      const partner = await db('partners')
        .where({ invite_token: token })
        .whereNull('deleted_at')
        .first();
      if (!partner) {
        throw new NotFoundError('This setup link is invalid or has already been used.');
      }
      return sendSuccess(
        reply,
        {
          valid: true,
          account_type: 'partner',
          role: 'partner',
          name: String(partner.name),
          email: String(partner.email ?? ''),
          twofa_required: false,
          expires_at: null,
        },
        'Partner setup link verified',
      );
    }

    const user = await db('users')
      .where({ invite_token: token })
      .whereNull('deleted_at')
      .first();
    if (!user) {
      throw new NotFoundError('This invite link is invalid or has already been used.');
    }
      if (user.invite_expires_at && new Date(user.invite_expires_at).getTime() < Date.now()) {
        throw new AppError('This invite link has expired. Ask Super Admin to resend the invite.', {
          statusCode: 410,
          code: 'INVITE_EXPIRED',
        });
      }
    const roleSlug = String(user.role_slug ?? 'city_admin');
    const twofaRequired = roleSlug !== 'marketing';
    const fullName = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || String(user.email);

    return sendSuccess(
      reply,
      {
        valid: true,
        account_type: 'user',
        role: roleSlug,
        name: fullName,
        email: String(user.email),
        twofa_required: twofaRequired,
        expires_at: user.invite_expires_at ? new Date(user.invite_expires_at).toISOString() : null,
      },
      'Invite link verified',
    );
  });

  app.post('/complete', async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(completeInviteSchema, request.body);
    const passwordHash = await hashPassword(input.password);

    const result = await withTransaction(async (trx) => {
      if (input.account_type === 'builder') {
        const builder = await trx('builders')
          .where({ invite_token: input.token })
          .whereNull('deleted_at')
          .forUpdate()
          .first();
        if (!builder) {
          throw new NotFoundError('This invite link is invalid or has already been used.');
        }
        if (builder.invite_expires_at && new Date(builder.invite_expires_at).getTime() < Date.now()) {
          throw new AppError('This invite link has expired. Ask Super Admin to resend the invite.', {
          statusCode: 410,
          code: 'INVITE_EXPIRED',
        });
        }
        if (!input.twofa_enabled) {
          throw new BadRequestError('Two-factor authentication (2FA) is mandatory for builders.');
        }

        await trx('builders')
          .where({ id: builder.id })
          .update({
            password_hash: passwordHash,
            email_verified_at: builder.email_verified_at ?? trx.fn.now(),
            status: 'active',
            twofa_enabled: true,
            invite_completed_at: trx.fn.now(),
            invite_token: null,
            updated_at: trx.fn.now(),
          });

        await trx('audit_logs').insert({
          user_type: 'builder',
          user_id: builder.id,
          entity_type: 'builder',
          entity_id: builder.id,
          action: 'invite_completed',
          old_value: JSON.stringify({ status: builder.status }),
          new_value: JSON.stringify({
            status: 'active',
            twofa_enabled: true,
            summary: `Builder "${builder.name}" completed invite setup and activated account`,
          }),
          ip_address: request.ip,
          user_agent: request.headers['user-agent'] ?? null,
        });

        return {
          status: 'active',
          account_type: 'builder' as const,
          email: String(builder.login_email),
          twofa_enabled: true,
        };
      }

      if (input.account_type === 'partner') {
        const partner = await trx('partners')
          .where({ invite_token: input.token })
          .whereNull('deleted_at')
          .forUpdate()
          .first();
        if (!partner) {
          throw new NotFoundError('This setup link is invalid or has already been used.');
        }

        await trx('partners')
          .where({ id: partner.id })
          .update({
            password_hash: passwordHash,
            email_verified: true,
            status: 'approved',
            twofa_enabled: input.twofa_enabled,
            invite_token: null,
            updated_at: trx.fn.now(),
          });

        await trx('audit_logs').insert({
          user_type: 'partner',
          user_id: partner.id,
          entity_type: 'partner',
          entity_id: partner.id,
          action: 'invite_completed',
          old_value: JSON.stringify({ status: partner.status }),
          new_value: JSON.stringify({
            status: 'approved',
            twofa_enabled: input.twofa_enabled,
            summary: `Partner "${partner.name}" completed password setup`,
          }),
          ip_address: request.ip,
          user_agent: request.headers['user-agent'] ?? null,
        });

        return {
          status: 'active',
          account_type: 'partner' as const,
          email: String(partner.email ?? ''),
          twofa_enabled: input.twofa_enabled,
        };
      }

      const user = await trx('users')
        .where({ invite_token: input.token })
        .whereNull('deleted_at')
        .forUpdate()
        .first();
      if (!user) {
        throw new NotFoundError('This invite link is invalid or has already been used.');
      }
      if (user.invite_expires_at && new Date(user.invite_expires_at).getTime() < Date.now()) {
        throw new AppError('This invite link has expired. Ask Super Admin to resend the invite.', {
          statusCode: 410,
          code: 'INVITE_EXPIRED',
        });
      }
      const roleSlug = String(user.role_slug ?? 'city_admin');
      const twofaRequired = roleSlug !== 'marketing';
      if (twofaRequired && !input.twofa_enabled) {
        throw new BadRequestError('Two-factor authentication (2FA) is mandatory for this role.');
      }

      await trx('users')
        .where({ id: user.id })
        .update({
          password_hash: passwordHash,
          password_changed_at: trx.fn.now(),
          email_verified_at: user.email_verified_at ?? trx.fn.now(),
          status: 'active',
          twofa_enabled: input.twofa_enabled,
          invite_completed_at: trx.fn.now(),
          invite_token: null,
          updated_at: trx.fn.now(),
        });

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: user.id,
        entity_type: 'user',
        entity_id: user.id,
        action: 'invite_completed',
        old_value: JSON.stringify({ status: user.status }),
        new_value: JSON.stringify({
          status: 'active',
          twofa_enabled: input.twofa_enabled,
          summary: `User "${user.email}" completed invite setup and activated account`,
        }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });

      return {
        status: 'active',
        account_type: 'user' as const,
        email: String(user.email),
        twofa_enabled: input.twofa_enabled,
      };
    });

    await invalidateDashboard();
    return sendSuccess(reply, result, 'Account activated successfully');
  });
}
