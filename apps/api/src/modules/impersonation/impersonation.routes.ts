import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { CITY_ADMIN_EMPLOYEE_ROLES } from '@real-estate/shared';
import { startImpersonationSchema } from '@real-estate/validation';
import { db, withTransaction } from '../../core/database/index.js';
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../core/errors/index.js';
import { signAccessToken, verifyPassword } from '../../core/security/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { logAudit } from '../audit/audit.service.js';

const endImpersonationSchema = z.object({
  target_user_id: z.coerce.number().int().positive().optional(),
});

export async function impersonationRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin', 'city_admin')];

  app.post('/start', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const actorId = Number(request.authUser?.sub);
    if (!Number.isInteger(actorId) || actorId <= 0) {
      throw new UnauthorizedError('Valid user identity required');
    }

    const input = parseOrThrow(startImpersonationSchema, request.body);

    const actor = await db('users')
      .where({ id: actorId })
      .whereNull('deleted_at')
      .first();
    if (!actor || !actor.password_hash) {
      throw new UnauthorizedError('Actor account not found');
    }

    const validPassword = await verifyPassword(input.password, String(actor.password_hash));
    if (!validPassword) {
      throw new UnauthorizedError('Invalid password. Re-authentication failed.');
    }

    const target = await db('users as u')
      .join('roles as r', 'r.id', 'u.role_id')
      .leftJoin('cities as c', 'c.id', 'u.city_id')
      .where('u.id', input.target_user_id)
      .whereNull('u.deleted_at')
      .select('u.*', 'r.name as role_name', 'c.name as city_name')
      .first();

    if (!target) {
      throw new NotFoundError('Target user not found');
    }
    if (target.status !== 'active') {
      throw new ValidationError('Only active accounts can be impersonated');
    }

    if (request.authUser?.role === 'city_admin') {
      if (Number(target.city_id) !== Number(actor.city_id)) {
        throw new ForbiddenError('Cannot impersonate employees from other cities');
      }
      if (
        !CITY_ADMIN_EMPLOYEE_ROLES.includes(
          String(target.role_slug) as (typeof CITY_ADMIN_EMPLOYEE_ROLES)[number],
        )
      ) {
        throw new ForbiddenError('Can only impersonate own city team members');
      }
    }

    const permRows = await db('role_permissions as rp')
      .join('permissions as p', 'p.id', 'rp.permission_id')
      .where('rp.role_id', target.role_id)
      .select('p.module', 'p.action');

    const permissions = permRows.map((p) => `${String(p.module)}.${String(p.action)}`);
    const accessToken = await signAccessToken({
      sub: String(target.id),
      email: String(target.email),
      role: String(target.role_slug),
      permissions,
    });

    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    await withTransaction(async (trx) => {
      await logAudit(
        {
          user_type: 'user',
          user_id: actorId,
          entity_type: 'impersonation',
          entity_id: Number(target.id),
          entity_label: `${target.first_name} ${target.last_name ?? ''}`.trim(),
          city_id: target.city_id ? Number(target.city_id) : null,
          action: 'start',
          old_value: null,
          new_value: {
            impersonator_id: actorId,
            impersonated_user_id: Number(target.id),
            role: target.role_slug,
            expires_at: expiresAt,
            read_only: true,
            summary: `Started read-only impersonation of ${target.first_name} ${target.last_name ?? ''}`.trim(),
          },
          ip_address: request.ip,
          user_agent: request.headers['user-agent'] ?? null,
          impersonator_id: actorId,
        },
        trx,
      );
    });

    return sendSuccess(
      reply,
      {
        access_token: accessToken,
        target_user_id: Number(target.id),
        target_name: `${target.first_name} ${target.last_name ?? ''}`.trim(),
        target_role: String(target.role_slug),
        target_role_name: String(target.role_name),
        target_city: target.city_name ? String(target.city_name) : null,
        impersonator_id: actorId,
        impersonator_name: `${actor.first_name} ${actor.last_name ?? ''}`.trim(),
        expires_at: expiresAt,
        read_only: true,
      },
      'Impersonation session started',
    );
  });

  app.post('/end', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const actorId = Number(request.authUser?.sub);
    if (!Number.isInteger(actorId) || actorId <= 0) {
      throw new UnauthorizedError('Valid user identity required');
    }

    const input = parseOrThrow(endImpersonationSchema, request.body ?? {});
    const targetId = input.target_user_id ?? actorId;

    await logAudit({
      user_type: 'user',
      user_id: actorId,
      entity_type: 'impersonation',
      entity_id: targetId,
      action: 'end',
      old_value: null,
      new_value: {
        impersonator_id: actorId,
        impersonated_user_id: targetId,
        summary: 'Ended impersonation session',
      },
      ip_address: request.ip,
      user_agent: request.headers['user-agent'] ?? null,
      impersonator_id: actorId,
    });

    return sendSuccess(reply, { ended: true }, 'Impersonation session ended');
  });

  app.get('/active', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    return sendSuccess(
      reply,
      {
        active: false,
        actor_id: Number(request.authUser?.sub ?? 0),
      },
      'Impersonation status retrieved',
    );
  });
}
