import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db } from '../../core/database/index.js';
import { NotFoundError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const EXCLUDED_ROLES = ['builder', 'partner', 'customer', 'super_admin'];

const listQuerySchema = z.object({
  search: z.string().trim().optional(),
  role: z.string().trim().optional().default('all'),
  city_id: z.coerce.number().int().positive().optional(),
  status: z.string().trim().optional().default('all'),
  show_deleted: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => v === true || v === 'true' || v === '1'),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });
const statusBodySchema = z.object({
  status: z.enum(['active', 'inactive', 'suspended']),
});

export async function superAdminUsersRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];

  app.get('/filters', { preHandler }, async (_req: FastifyRequest, reply: FastifyReply) => {
    const [roles, cities] = await Promise.all([
      db('roles')
        .whereNotIn('slug', EXCLUDED_ROLES)
        .orderBy('name', 'asc')
        .select('slug', 'name'),
      db('cities')
        .where({ status: 'active' })
        .whereNull('deleted_at')
        .orderBy('name', 'asc')
        .select('id', 'name'),
    ]);
    return sendSuccess(
      reply,
      {
        roles: roles.map((r) => ({ value: String(r.slug), label: String(r.name) })),
        cities: cities.map((c) => ({ id: Number(c.id), name: String(c.name) })),
      },
      'User filters retrieved',
    );
  });

  app.get('/', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(listQuerySchema, req.query ?? {});

    const applyFilters = (qb: ReturnType<typeof db>) => {
      qb.whereNotIn('u.role_slug', EXCLUDED_ROLES);
      if (!q.show_deleted) qb.whereNull('u.deleted_at');
      if (q.role && q.role !== 'all') qb.where('u.role_slug', q.role);
      if (q.city_id) qb.where('u.city_id', q.city_id);
      if (q.status && q.status !== 'all') qb.where('u.status', q.status);
      if (q.search) {
        const term = `%${q.search}%`;
        qb.where((sub) => {
          sub
            .whereILike('u.first_name', term)
            .orWhereILike('u.last_name', term)
            .orWhereILike('u.email', term)
            .orWhereILike('u.mobile', term)
            .orWhereILike('u.employee_code', term);
        });
      }
    };

    const countQb = db('users as u');
    applyFilters(countQb);
    const countRow = await countQb.count<{ count: string }[]>('u.id as count').first();
    const total = Number(countRow?.count ?? 0);

    const listQb = db('users as u')
      .leftJoin('roles as r', 'r.slug', 'u.role_slug')
      .leftJoin('cities as c', 'c.id', 'u.city_id');
    applyFilters(listQb);
    const rows = await listQb
      .select(
        'u.id',
        'u.employee_code',
        'u.first_name',
        'u.last_name',
        'u.email',
        'u.mobile',
        'u.role_slug',
        'r.name as role_name',
        'u.city_id',
        'c.name as city_name',
        'u.status',
        'u.last_login_at',
        'u.deleted_at',
      )
      .orderBy('u.id', 'desc')
      .limit(q.limit)
      .offset((q.page - 1) * q.limit);

    return sendSuccess(
      reply,
      {
        data: rows.map((r) => ({
          id: Number(r.id),
          employee_code: String(r.employee_code ?? ''),
          name: `${String(r.first_name ?? '')} ${String(r.last_name ?? '')}`.trim() || String(r.email ?? ''),
          email: String(r.email ?? ''),
          mobile: String(r.mobile ?? ''),
          role_slug: String(r.role_slug ?? ''),
          role_name: String(r.role_name ?? r.role_slug ?? ''),
          city: r.city_id ? { id: Number(r.city_id), name: String(r.city_name ?? '') } : null,
          status: String(r.status ?? ''),
          last_login_at: r.last_login_at ? String(r.last_login_at) : null,
          is_deleted: Boolean(r.deleted_at),
        })),
        pagination: {
          current_page: q.page,
          per_page: q.limit,
          total,
          total_pages: Math.max(1, Math.ceil(total / q.limit)),
        },
      },
      'Users retrieved',
    );
  });

  app.patch('/:id/status', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, req.params);
    const { status } = parseOrThrow(statusBodySchema, req.body ?? {});
    const existing = await db('users').where({ id }).first();
    if (!existing) throw new NotFoundError('User not found');

    await db('users').where({ id }).update({ status, updated_at: db.fn.now() });
    await logAudit({
      user_type: 'user',
      user_id: req.authUser?.sub ? Number(req.authUser.sub) : null,
      entity_type: 'user',
      entity_id: id,
      entity_label: String(existing.employee_code ?? existing.email ?? id),
      action: 'status_change',
      old_value: { status: existing.status },
      new_value: { status },
      ip_address: req.ip ?? null,
      user_agent: req.headers['user-agent'] ?? null,
    });

    return sendSuccess(reply, { id, status }, `User status updated to ${status}`);
  });
}
