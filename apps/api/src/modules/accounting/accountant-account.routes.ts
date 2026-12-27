import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { indianMobileSchema } from '@real-estate/validation';
import { db } from '../../core/database/index.js';
import { BadRequestError, NotFoundError, UnauthorizedError } from '../../core/errors/index.js';
import { hashPassword, verifyPassword } from '../../core/security/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const updateProfileSchema = z.object({
  first_name: z.string().trim().min(1).max(80),
  last_name: z.string().trim().max(80).optional().default(''),
  mobile: indianMobileSchema,
});

const changePasswordSchema = z.object({
  current_password: z.string().min(1),
  new_password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Must include an uppercase letter')
    .regex(/[a-z]/, 'Must include a lowercase letter')
    .regex(/\d/, 'Must include a number')
    .regex(/[^A-Za-z0-9]/, 'Must include a special character'),
});

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

function getUserId(req: FastifyRequest): number {
  const id = Number(req.authUser?.sub);
  if (!Number.isFinite(id) || id <= 0) throw new UnauthorizedError('Authentication required');
  return id;
}

export async function accountantAccountRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('accountant', 'super_admin')];

  app.get('/profile', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const userId = getUserId(req);
    const u = await db('users')
      .where({ id: userId })
      .select('id', 'employee_code', 'first_name', 'last_name', 'email', 'mobile', 'role_slug', 'status', 'twofa_enabled', 'last_login_at', 'created_at')
      .first();
    if (!u) throw new NotFoundError('User not found');
    return sendSuccess(reply, {
      id: Number(u.id),
      employee_code: String(u.employee_code ?? ''),
      first_name: String(u.first_name ?? ''),
      last_name: String(u.last_name ?? ''),
      email: String(u.email ?? ''),
      mobile: String(u.mobile ?? ''),
      role_slug: String(u.role_slug ?? ''),
      status: String(u.status ?? ''),
      twofa_enabled: Boolean(u.twofa_enabled),
      last_login_at: u.last_login_at ? String(u.last_login_at) : null,
    }, 'Profile retrieved');
  });

  app.patch('/profile', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const userId = getUserId(req);
    const input = parseOrThrow(updateProfileSchema, req.body ?? {});
    await db('users').where({ id: userId }).update({
      first_name: input.first_name,
      last_name: input.last_name || null,
      mobile: input.mobile,
      updated_at: db.fn.now(),
    });
    await logAudit({
      user_type: 'user',
      user_id: userId,
      entity_type: 'user',
      entity_id: userId,
      action: 'profile_update',
      old_value: null,
      new_value: { first_name: input.first_name, last_name: input.last_name, mobile: input.mobile },
      ip_address: req.ip ?? null,
      user_agent: req.headers['user-agent'] ?? null,
    });
    return sendSuccess(reply, { updated: true }, 'Profile updated');
  });

  app.post('/change-password', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const userId = getUserId(req);
    const input = parseOrThrow(changePasswordSchema, req.body ?? {});
    const u = await db('users').where({ id: userId }).select('id', 'password_hash').first();
    if (!u || !u.password_hash) throw new NotFoundError('User not found');
    const ok = await verifyPassword(input.current_password, String(u.password_hash));
    if (!ok) throw new BadRequestError('Current password is incorrect.');
    const nextHash = await hashPassword(input.new_password);
    await db('users').where({ id: userId }).update({ password_hash: nextHash, updated_at: db.fn.now() });
    await logAudit({
      user_type: 'user',
      user_id: userId,
      entity_type: 'user',
      entity_id: userId,
      action: 'password_change',
      old_value: null,
      new_value: { changed: true },
      ip_address: req.ip ?? null,
      user_agent: req.headers['user-agent'] ?? null,
    });
    return sendSuccess(reply, { changed: true }, 'Password changed successfully');
  });

  app.get('/sessions', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const userId = getUserId(req);
    const rows = await db('user_sessions')
      .where({ user_id: userId })
      .whereNull('revoked_at')
      .orderBy('created_at', 'desc')
      .limit(10)
      .select('id', 'ip_address', 'user_agent', 'created_at', 'expires_at');
    return sendSuccess(reply, {
      sessions: rows.map((r) => ({
        id: Number(r.id),
        ip_address: String(r.ip_address ?? ''),
        user_agent: String(r.user_agent ?? ''),
        created_at: r.created_at ? String(r.created_at) : null,
        expires_at: r.expires_at ? String(r.expires_at) : null,
      })),
    }, 'Active sessions retrieved');
  });

  app.delete('/sessions/:id', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const userId = getUserId(req);
    const { id } = parseOrThrow(idParamSchema, req.params);
    await db('user_sessions').where({ id, user_id: userId }).update({ revoked_at: db.fn.now() });
    return sendSuccess(reply, { revoked: true }, 'Session revoked');
  });

  app.post('/sessions/revoke-all', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const userId = getUserId(req);
    await db('user_sessions').where({ user_id: userId }).whereNull('revoked_at').update({ revoked_at: db.fn.now() });
    return sendSuccess(reply, { revoked_all: true }, 'All sessions revoked');
  });

  app.get('/notifications', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const userId = getUserId(req);
    const q = (req.query ?? {}) as { filter?: string };
    const qb = db('notifications').where({ user_id: userId }).orderBy('created_at', 'desc').limit(50);
    if (q.filter === 'unread') qb.where('is_read', false);
    const rows = await qb.select('id', 'type', 'title', 'message', 'reference_type', 'reference_id', 'is_read', 'created_at');
    return sendSuccess(reply, {
      notifications: rows.map((r) => ({
        id: Number(r.id),
        type: String(r.type ?? ''),
        title: String(r.title ?? ''),
        message: String(r.message ?? ''),
        reference_type: r.reference_type ? String(r.reference_type) : null,
        reference_id: r.reference_id ? Number(r.reference_id) : null,
        is_read: Boolean(r.is_read),
        created_at: r.created_at ? String(r.created_at) : null,
      })),
    }, 'Notifications retrieved');
  });

  app.post('/notifications/:id/read', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const userId = getUserId(req);
    const { id } = parseOrThrow(idParamSchema, req.params);
    await db('notifications').where({ id, user_id: userId }).update({ is_read: true, read_at: db.fn.now() });
    return sendSuccess(reply, { read: true }, 'Notification marked as read');
  });

  app.post('/notifications/read-all', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const userId = getUserId(req);
    await db('notifications').where({ user_id: userId, is_read: false }).update({ is_read: true, read_at: db.fn.now() });
    return sendSuccess(reply, { read_all: true }, 'All notifications marked as read');
  });
}
