import crypto from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { CALL_CENTER_SYSTEM_ROLES } from '@real-estate/shared';
import {
  createCallCenterUserSchema,
  updateCallCenterUserSchema,
} from '@real-estate/validation';
import { db, withTransaction } from '../../core/database/index.js';
import { emailService, emailTemplates, getAppBaseUrl } from '../../core/email/index.js';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';
import { hashPassword } from '../../core/security/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  assertCitiesExist,
  assertExecutiveCitiesSubsetOfManager,
  assertManagerCityRemovalAllowed,
  getUserCities,
  getUsersCitiesMap,
  replaceUserCities,
} from './user-cities.helper.js';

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

function isCallCenterRole(slug: unknown): boolean {
  return CALL_CENTER_SYSTEM_ROLES.includes(
    String(slug) as (typeof CALL_CENTER_SYSTEM_ROLES)[number],
  );
}

async function generateEmployeeCode(trx: typeof db): Promise<string> {
  const row = await trx('users').max<{ max_id: string | number }>('id as max_id').first();
  const next = Number(row?.max_id ?? 0) + 1;
  return `EMP${String(next).padStart(4, '0')}`;
}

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

  app.get(
    '/call-center/managers',
    { preHandler },
    async (_req: FastifyRequest, reply: FastifyReply) => {
      const managers = await db('users')
        .where({ role_slug: 'call_center_manager', status: 'active' })
        .whereNull('deleted_at')
        .orderBy('first_name', 'asc')
        .select('id', 'employee_code', 'first_name', 'last_name', 'email');

      const citiesMap = await getUsersCitiesMap(
        db,
        managers.map((m) => Number(m.id)),
      );

      return sendSuccess(
        reply,
        managers.map((m) => ({
          id: Number(m.id),
          employee_code: String(m.employee_code ?? ''),
          name: `${String(m.first_name ?? '')} ${String(m.last_name ?? '')}`.trim(),
          email: String(m.email ?? ''),
          cities: citiesMap.get(Number(m.id)) ?? [],
        })),
        'Call center managers retrieved',
      );
    },
  );

  app.get(
    '/call-center/:id',
    { preHandler },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { id } = parseOrThrow(idParamSchema, req.params);
      const user = await db('users as u')
        .leftJoin('roles as r', 'r.slug', 'u.role_slug')
        .leftJoin('users as mgr', 'mgr.id', 'u.manager_id')
        .where('u.id', id)
        .whereIn('u.role_slug', [...CALL_CENTER_SYSTEM_ROLES])
        .whereNull('u.deleted_at')
        .select(
          'u.id',
          'u.employee_code',
          'u.first_name',
          'u.last_name',
          'u.email',
          'u.mobile',
          'u.role_slug',
          'r.name as role_name',
          'u.manager_id',
          'mgr.first_name as mgr_first',
          'mgr.last_name as mgr_last',
          'u.status',
          'u.last_login_at',
          'u.created_at',
        )
        .first();

      if (!user) throw new NotFoundError('Call center user not found');

      const cities = await getUserCities(db, id);
      const directReports =
        user.role_slug === 'call_center_manager'
          ? await db('users')
              .where({ manager_id: id, role_slug: 'call_center_executive' })
              .whereNull('deleted_at')
              .select('id', 'employee_code', 'first_name', 'last_name', 'status')
          : [];

      return sendSuccess(
        reply,
        {
          id: Number(user.id),
          employee_code: String(user.employee_code ?? ''),
          first_name: String(user.first_name ?? ''),
          last_name: String(user.last_name ?? ''),
          email: String(user.email ?? ''),
          mobile: String(user.mobile ?? ''),
          role_slug: String(user.role_slug),
          role_name: String(user.role_name ?? user.role_slug),
          status: String(user.status),
          cities,
          manager: user.manager_id
            ? {
                id: Number(user.manager_id),
                name: `${String(user.mgr_first ?? '')} ${String(user.mgr_last ?? '')}`.trim(),
              }
            : null,
          direct_reports: directReports.map((d) => ({
            id: Number(d.id),
            employee_code: String(d.employee_code ?? ''),
            name: `${String(d.first_name ?? '')} ${String(d.last_name ?? '')}`.trim(),
            status: String(d.status),
          })),
        },
        'Call center user retrieved',
      );
    },
  );

  app.post(
    '/call-center',
    { preHandler },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const input = parseOrThrow(createCallCenterUserSchema, req.body ?? {});
      const cleanEmail = input.email.toLowerCase();
      const actorId = req.authUser?.sub ? Number(req.authUser.sub) : null;

      const { userId, inviteToken, expiresAt, cityNames } = await withTransaction(async (trx) => {
        const dupEmail = await trx('users')
          .whereRaw('LOWER(email) = ?', [cleanEmail])
          .whereNull('deleted_at')
          .first();
        if (dupEmail) throw new ConflictError('An active user with this email already exists');

        const dupMobile = await trx('users')
          .where({ mobile: input.mobile })
          .whereNull('deleted_at')
          .first();
        if (dupMobile) throw new ConflictError('An active user with this mobile number already exists');

        const role = await trx('roles').where({ slug: input.role }).first();
        if (!role) throw new ValidationError(`Role '${input.role}' is not seeded`);

        const validCities = await assertCitiesExist(trx, input.city_ids);

        let managerId: number | null = null;
        if (input.role === 'call_center_executive') {
          if (!input.manager_id) {
            throw new BadRequestError('manager_id is required for call_center_executive');
          }
          await assertExecutiveCitiesSubsetOfManager(trx, input.manager_id, input.city_ids);
          managerId = input.manager_id;
        }

        const employeeCode = await generateEmployeeCode(trx);
        const tempPasswordHash = await hashPassword(crypto.randomBytes(24).toString('hex'));
        const token = crypto.randomBytes(24).toString('hex');
        const now = new Date();
        const expires = new Date(now.getTime() + input.invite_expiry_hours * 3600 * 1000);

        const [inserted] = await trx('users')
          .insert({
            employee_code: employeeCode,
            first_name: input.first_name,
            last_name: input.last_name,
            email: cleanEmail,
            mobile: input.mobile,
            password_hash: tempPasswordHash,
            role_id: role.id,
            role_slug: input.role,
            role_category: 'internal',
            city_id: null,
            role_city_id: null,
            manager_id: managerId,
            status: 'pending_setup',
            twofa_enabled: false,
            invite_sent_at: now,
            invite_expires_at: expires,
            invite_resends: 0,
            invite_token: token,
            created_by: actorId,
          })
          .returning<{ id: number }[]>('id');

        const createdId = Number(inserted?.id);
        await replaceUserCities(trx, createdId, input.city_ids);

        await logAudit(
          {
            user_type: 'user',
            user_id: actorId,
            entity_type: 'user',
            entity_id: createdId,
            entity_label: `${input.first_name} ${input.last_name}`.trim(),
            action: 'create',
            old_value: null,
            new_value: {
              role: input.role,
              email: cleanEmail,
              city_ids: input.city_ids,
              manager_id: managerId,
              summary: `Created system role ${input.role} with cities [${validCities.map((c) => c.name).join(', ')}]`,
            },
            ip_address: req.ip ?? null,
            user_agent: req.headers['user-agent'] ?? null,
          },
          trx,
        );

        return {
          userId: createdId,
          inviteToken: token,
          expiresAt: expires,
          cityNames: validCities.map((c) => c.name).join(', '),
        };
      });

      const appUrl = getAppBaseUrl();
      await emailService.queueEmailSafe({
        to: cleanEmail,
        ...emailTemplates.staffInvite({
          name: `${input.first_name} ${input.last_name}`.trim(),
          role: input.role,
          cityName: cityNames,
          inviteUrl: `${appUrl}/invite/${inviteToken}`,
          loginUrl: `${appUrl}/login`,
          expiresHours: input.invite_expiry_hours,
        }),
      });

      const cities = await getUserCities(db, userId);
      return sendCreated(
        reply,
        {
          id: userId,
          role_slug: input.role,
          cities,
          manager_id: input.role === 'call_center_executive' ? input.manager_id : null,
          invite: { sent_to: cleanEmail, expires_at: expiresAt.toISOString() },
        },
        'Call center user created and invite sent',
      );
    },
  );

  app.patch(
    '/call-center/:id',
    { preHandler },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { id } = parseOrThrow(idParamSchema, req.params);
      const input = parseOrThrow(updateCallCenterUserSchema, req.body ?? {});
      const cleanEmail = input.email.toLowerCase();
      const actorId = req.authUser?.sub ? Number(req.authUser.sub) : null;

      await withTransaction(async (trx) => {
        const existing = await trx('users')
          .where({ id })
          .whereIn('role_slug', [...CALL_CENTER_SYSTEM_ROLES])
          .whereNull('deleted_at')
          .first();
        if (!existing) throw new NotFoundError('Call center user not found');

        const dupEmail = await trx('users')
          .whereRaw('LOWER(email) = ?', [cleanEmail])
          .whereNot({ id })
          .whereNull('deleted_at')
          .first();
        if (dupEmail) throw new ConflictError('Another active user already uses this email');

        const dupMobile = await trx('users')
          .where({ mobile: input.mobile })
          .whereNot({ id })
          .whereNull('deleted_at')
          .first();
        if (dupMobile) throw new ConflictError('Another active user already uses this mobile number');

        await assertCitiesExist(trx, input.city_ids);

        const roleSlug = String(existing.role_slug);
        let managerId: number | null = null;

        if (roleSlug === 'call_center_executive') {
          managerId =
            input.manager_id !== undefined
              ? input.manager_id
              : existing.manager_id
                ? Number(existing.manager_id)
                : null;
          if (!managerId) {
            throw new BadRequestError('manager_id is required for call_center_executive');
          }
          await assertExecutiveCitiesSubsetOfManager(trx, managerId, input.city_ids);
        } else if (roleSlug === 'call_center_manager') {
          await assertManagerCityRemovalAllowed(trx, id, input.city_ids);
        }

        const oldCityIds = (await getUserCities(trx, id)).map((c) => c.id);

        await trx('users').where({ id }).update({
          first_name: input.first_name,
          last_name: input.last_name,
          email: cleanEmail,
          mobile: input.mobile,
          city_id: null,
          role_city_id: null,
          manager_id: managerId,
          updated_by: actorId,
          updated_at: trx.fn.now(),
        });

        await replaceUserCities(trx, id, input.city_ids);

        await logAudit(
          {
            user_type: 'user',
            user_id: actorId,
            entity_type: 'user',
            entity_id: id,
            entity_label: `${input.first_name} ${input.last_name}`.trim(),
            action: 'update',
            old_value: {
              first_name: existing.first_name,
              last_name: existing.last_name,
              email: existing.email,
              mobile: existing.mobile,
              manager_id: existing.manager_id,
              city_ids: oldCityIds,
            },
            new_value: {
              first_name: input.first_name,
              last_name: input.last_name,
              email: cleanEmail,
              mobile: input.mobile,
              manager_id: managerId,
              city_ids: input.city_ids,
              summary: `Updated ${roleSlug} cities and profile`,
            },
            ip_address: req.ip ?? null,
            user_agent: req.headers['user-agent'] ?? null,
          },
          trx,
        );
      });

      const cities = await getUserCities(db, id);
      return sendSuccess(reply, { id, cities }, 'Call center user updated');
    },
  );

  app.get('/', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(listQuerySchema, req.query ?? {});

    const applyFilters = (qb: ReturnType<typeof db>) => {
      qb.whereNotIn('u.role_slug', EXCLUDED_ROLES);
      if (!q.show_deleted) qb.whereNull('u.deleted_at');
      if (q.role && q.role !== 'all') qb.where('u.role_slug', q.role);
      if (q.city_id) {
        qb.where((sub) => {
          sub.where('u.city_id', q.city_id).orWhereExists(function () {
            this.select(db.raw('1'))
              .from('user_cities as uc_f')
              .whereRaw('uc_f.user_id = u.id')
              .andWhere('uc_f.city_id', q.city_id!);
          });
        });
      }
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
      .leftJoin('cities as c', 'c.id', 'u.city_id')
      .leftJoin('users as mgr', 'mgr.id', 'u.manager_id');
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
        'u.manager_id',
        'mgr.first_name as mgr_first',
        'mgr.last_name as mgr_last',
        'u.status',
        'u.last_login_at',
        'u.deleted_at',
      )
      .orderBy('u.id', 'desc')
      .limit(q.limit)
      .offset((q.page - 1) * q.limit);

    const ccIds = rows.filter((r) => isCallCenterRole(r.role_slug)).map((r) => Number(r.id));
    const citiesMap = await getUsersCitiesMap(db, ccIds);

    return sendSuccess(
      reply,
      {
        data: rows.map((r) => {
          const id = Number(r.id);
          const singleCity = r.city_id
            ? { id: Number(r.city_id), name: String(r.city_name ?? '') }
            : null;
          const multiCities = isCallCenterRole(r.role_slug)
            ? (citiesMap.get(id) ?? []).map((c) => ({ id: c.id, name: c.name }))
            : singleCity
              ? [singleCity]
              : [];

          return {
            id,
            employee_code: String(r.employee_code ?? ''),
            name:
              `${String(r.first_name ?? '')} ${String(r.last_name ?? '')}`.trim() ||
              String(r.email ?? ''),
            email: String(r.email ?? ''),
            mobile: String(r.mobile ?? ''),
            role_slug: String(r.role_slug ?? ''),
            role_name: String(r.role_name ?? r.role_slug ?? ''),
            city: multiCities[0] ?? singleCity,
            cities: multiCities,
            manager: r.manager_id
              ? {
                  id: Number(r.manager_id),
                  name: `${String(r.mgr_first ?? '')} ${String(r.mgr_last ?? '')}`.trim(),
                }
              : null,
            status: String(r.status ?? ''),
            last_login_at: r.last_login_at ? String(r.last_login_at) : null,
            is_deleted: Boolean(r.deleted_at),
          };
        }),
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
