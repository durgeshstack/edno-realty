import crypto from 'node:crypto';
import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { db, withTransaction } from '../../core/database/index.js';
import { emailService, emailTemplates, getAppBaseUrl } from '../../core/email/index.js';
import { ConflictError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { hashPassword } from '../../core/security/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const userIdParamSchema = z.object({ id: z.coerce.number().int().positive() });

const createCityAdminSchema = z.object({
  first_name: z.string().trim().min(2).max(100),
  last_name: z.string().trim().max(100).optional().default(''),
  email: z.string().trim().email().max(255),
  mobile: z.string().trim().regex(/^\d{10}$/, 'Mobile must be exactly 10 digits'),
  city_id: z.coerce.number().int().positive().nullable().optional().default(null),
  invite_expiry_hours: z.coerce.number().int().min(24).max(168).default(48),
});

const createExternalUserSchema = z.object({
  first_name: z.string().trim().min(2).max(100),
  last_name: z.string().trim().max(100).optional().default(''),
  email: z.string().trim().email().max(255),
  mobile: z.string().trim().regex(/^\d{10}$/, 'Mobile must be exactly 10 digits'),
  role: z.enum(['accountant', 'marketing']),
  invite_expiry_hours: z.coerce.number().int().min(24).max(168).default(48),
});

const updateUserSchema = z.object({
  first_name: z.string().trim().min(2).max(100),
  last_name: z.string().trim().max(100).optional().default(''),
  email: z.string().trim().email().max(255),
  mobile: z.string().trim().regex(/^\d{10}$/, 'Mobile must be exactly 10 digits'),
});

const statusSchema = z.object({
  status: z.enum(['active', 'inactive', 'suspended']),
});

const assignCitySchema = z.object({
  city_id: z.coerce.number().int().positive(),
});

function getActorId(request: FastifyRequest): number | null {
  return request.authUser ? Number(request.authUser.sub) || null : null;
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value ? String(value) : new Date().toISOString();
}

async function invalidateDashboardCaches(): Promise<void> {
  try {
    await cacheInvalidatePattern('dashboard:super_admin:*');
  } catch (err) {
    logger.warn({ err }, 'Failed to invalidate dashboard cache after user change');
  }
}

async function mapCityRef(cityId: number | null) {
  if (!cityId) return null;
  const row = await db('cities as c')
    .join('states as s', 's.id', 'c.state_id')
    .where('c.id', cityId)
    .select(
      'c.id',
      'c.name',
      's.code as state_code',
      db.raw("(SELECT COUNT(*)::int FROM partner_city_mappings pcm JOIN partners pt ON pt.id = pcm.partner_id WHERE pcm.city_id = c.id AND pt.deleted_at IS NULL AND pt.status = 'approved') AS active_partners"),
      db.raw("(SELECT COUNT(*)::int FROM builder_city_mappings bcm JOIN builders b ON b.id = bcm.builder_id WHERE bcm.city_id = c.id AND b.deleted_at IS NULL AND b.status = 'active') AS active_builders"),
      db.raw("(SELECT COUNT(*)::int FROM projects p WHERE p.city_id = c.id AND p.deleted_at IS NULL AND p.status = 'published') AS active_projects"),
    )
    .first();
  if (!row) return null;
  return {
    id: Number(row.id),
    name: String(row.name),
    state_code: String(row.state_code),
    active_partners: Number(row.active_partners ?? 0),
    active_builders: Number(row.active_builders ?? 0),
    active_projects: Number(row.active_projects ?? 0),
  };
}

async function fetchUserSessionsMap(userIds: number[]) {
  const map = new Map<number, Array<{ id: string; device: string; ip_address: string; last_active_at: string }>>();
  if (userIds.length === 0) return map;
  const sessions = await db('user_sessions')
    .whereIn('user_id', userIds)
    .whereNull('revoked_at')
    .andWhere('expires_at', '>', db.fn.now())
    .select('id', 'user_id', 'user_agent', 'ip_address', 'created_at');

  for (const s of sessions) {
    const uid = Number(s.user_id);
    const list = map.get(uid) ?? [];
    list.push({
      id: String(s.id),
      device: String(s.user_agent ?? 'Web Session').slice(0, 60),
      ip_address: String(s.ip_address ?? '—'),
      last_active_at: toIso(s.created_at),
    });
    map.set(uid, list);
  }
  return map;
}

async function listUserAuditLogs(userIds: number[], singleUserId?: number) {
  const qb = db('audit_logs as al')
    .leftJoin('users as u', 'u.id', 'al.user_id')
    .where('al.entity_type', 'user')
    .select(
      'al.id',
      'al.entity_id',
      'al.action',
      'al.new_value',
      db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS actor_name"),
      'al.created_at',
    )
    .orderBy('al.created_at', 'desc')
    .limit(100);

  if (singleUserId !== undefined) {
    qb.where('al.entity_id', singleUserId);
  } else if (userIds.length > 0) {
    qb.whereIn('al.entity_id', userIds);
  } else {
    return [];
  }

  const rows = await qb;
  return rows.map((r) => {
    const val = typeof r.new_value === 'string' ? (JSON.parse(r.new_value) as Record<string, unknown>) : r.new_value;
    return {
      id: String(r.id),
      user_id: Number(r.entity_id),
      action: String(r.action),
      summary: typeof val?.summary === 'string' ? val.summary : `User ${r.action}`,
      actor: String(r.actor_name ?? 'Super Admin'),
      timestamp: toIso(r.created_at),
    };
  });
}

async function generateEmployeeCode(trx: typeof db): Promise<string> {
  const row = await trx('users').max('id as max_id').first();
  const nextNum = Number(row?.max_id ?? 0) + 1;
  return `EMP${String(nextNum).padStart(4, '0')}`;
}

async function listCityAdminsPayload() {
  const rows = await db('users as u')
    .leftJoin('users as creator', 'creator.id', 'u.created_by')
    .where('u.role_slug', 'city_admin')
    .select(
      'u.*',
      db.raw("NULLIF(TRIM(COALESCE(creator.first_name, '') || ' ' || COALESCE(creator.last_name, '')), '') AS created_by_name"),
    )
    .orderBy('u.created_at', 'desc');

  const ids = rows.map((r) => Number(r.id));
  const [sessionsMap, auditLogs] = await Promise.all([
    fetchUserSessionsMap(ids),
    listUserAuditLogs(ids),
  ]);

  const records = await Promise.all(
    rows.map(async (r) => ({
      id: Number(r.id),
      employee_code: String(r.employee_code),
      first_name: String(r.first_name ?? ''),
      last_name: String(r.last_name ?? ''),
      email: String(r.email),
      mobile: String(r.mobile ?? ''),
      city: await mapCityRef(r.city_id ? Number(r.city_id) : null),
      status: r.deleted_at ? 'deleted' : String(r.status),
      twofa_enabled: Boolean(r.twofa_enabled),
      email_verified_at: r.email_verified_at ? toIso(r.email_verified_at) : null,
      last_login_at: r.last_login_at ? toIso(r.last_login_at) : null,
      last_login_ip: r.last_login_ip ? String(r.last_login_ip) : null,
      created_by: String(r.created_by_name ?? 'Super Admin'),
      created_at: toIso(r.created_at),
      updated_at: toIso(r.updated_at),
      deleted_at: r.deleted_at ? toIso(r.deleted_at) : null,
      invite_status: {
        sent_at: r.invite_sent_at ? toIso(r.invite_sent_at) : toIso(r.created_at),
        expires_at: r.invite_expires_at ? toIso(r.invite_expires_at) : toIso(r.created_at),
        completed_at: r.invite_completed_at ? toIso(r.invite_completed_at) : null,
        resends: Number(r.invite_resends ?? 0),
        invite_token: String(r.invite_token ?? ''),
      },
      active_sessions: sessionsMap.get(Number(r.id)) ?? [],
    })),
  );

  return { records, audit_logs: auditLogs };
}

async function listExternalUsersPayload() {
  const rows = await db('users as u')
    .leftJoin('users as creator', 'creator.id', 'u.created_by')
    .whereIn('u.role_slug', ['accountant', 'marketing'])
    .select(
      'u.*',
      db.raw("NULLIF(TRIM(COALESCE(creator.first_name, '') || ' ' || COALESCE(creator.last_name, '')), '') AS created_by_name"),
    )
    .orderBy('u.created_at', 'desc');

  const ids = rows.map((r) => Number(r.id));
  const [sessionsMap, auditLogs] = await Promise.all([
    fetchUserSessionsMap(ids),
    listUserAuditLogs(ids),
  ]);

  const records = rows.map((r) => ({
    id: Number(r.id),
    employee_code: String(r.employee_code),
    first_name: String(r.first_name ?? ''),
    last_name: String(r.last_name ?? ''),
    email: String(r.email),
    mobile: String(r.mobile ?? ''),
    role: r.role_slug === 'marketing' ? 'marketing' : 'accountant',
    status: r.deleted_at ? 'deleted' : String(r.status),
    twofa_enabled: Boolean(r.twofa_enabled),
    email_verified_at: r.email_verified_at ? toIso(r.email_verified_at) : null,
    last_login_at: r.last_login_at ? toIso(r.last_login_at) : null,
    last_login_ip: r.last_login_ip ? String(r.last_login_ip) : null,
    created_by: String(r.created_by_name ?? 'Super Admin'),
    created_at: toIso(r.created_at),
    updated_at: toIso(r.updated_at),
    deleted_at: r.deleted_at ? toIso(r.deleted_at) : null,
    invite_status: {
      sent_at: r.invite_sent_at ? toIso(r.invite_sent_at) : toIso(r.created_at),
      expires_at: r.invite_expires_at ? toIso(r.invite_expires_at) : toIso(r.created_at),
      completed_at: r.invite_completed_at ? toIso(r.invite_completed_at) : null,
      resends: Number(r.invite_resends ?? 0),
      invite_token: String(r.invite_token ?? ''),
    },
    active_sessions: sessionsMap.get(Number(r.id)) ?? [],
  }));

  return { records, audit_logs: auditLogs };
}

export async function cityAdminsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];

  app.get('/', { preHandler }, async (_req, reply) => {
    return sendSuccess(reply, await listCityAdminsPayload(), 'City admins retrieved');
  });

  app.post('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(createCityAdminSchema, request.body);
    const actorId = getActorId(request);
    const cleanEmail = input.email.toLowerCase();

    const created = await withTransaction(async (trx) => {
      const dupEmail = await trx('users').whereRaw('LOWER(email) = ?', [cleanEmail]).whereNull('deleted_at').first();
      if (dupEmail) throw new ConflictError('An active user with this email already exists');
      const dupMobile = await trx('users').where({ mobile: input.mobile }).whereNull('deleted_at').first();
      if (dupMobile) throw new ConflictError('An active user with this mobile number already exists');

      const role = await trx('roles').where({ slug: 'city_admin' }).first();
      if (!role) throw new ValidationError('city_admin role is not seeded');

      let assignedCityName: string | null = null;
      if (input.city_id !== null) {
        const city = await trx('cities').where({ id: input.city_id }).whereNull('deleted_at').first();
        if (!city) throw new ValidationError('Selected city does not exist');
        if (city.city_admin_id) {
          throw new ConflictError(`${city.name} already has a City Admin assigned`);
        }
        assignedCityName = String(city.name);
      }

      const employeeCode = await generateEmployeeCode(trx);
      const tempPasswordHash = await hashPassword(crypto.randomBytes(24).toString('hex'));
      const inviteToken = crypto.randomBytes(24).toString('hex');
      const now = new Date();
      const expiresAt = new Date(now.getTime() + input.invite_expiry_hours * 3600 * 1000);

      const [inserted] = await trx('users')
        .insert({
          employee_code: employeeCode,
          first_name: input.first_name,
          last_name: input.last_name,
          email: cleanEmail,
          mobile: input.mobile,
          password_hash: tempPasswordHash,
          role_id: role.id,
          role_slug: 'city_admin',
          role_category: 'internal',
          city_id: input.city_id,
          role_city_id: input.city_id,
          status: 'pending_setup',
          twofa_enabled: false,
          invite_sent_at: now,
          invite_expires_at: expiresAt,
          invite_resends: 0,
          invite_token: inviteToken,
          created_by: actorId,
        })
        .returning<{ id: number }[]>('id');

      const userId = Number(inserted?.id);
      if (input.city_id !== null) {
        await trx('cities').where({ id: input.city_id }).update({
          city_admin_id: userId,
          updated_at: trx.fn.now(),
        });
      }

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: userId,
        action: 'create',
        old_value: null,
        new_value: JSON.stringify({
          email: cleanEmail,
          city_id: input.city_id,
          summary: `Created City Admin ${input.first_name} ${input.last_name}`.trim(),
        }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });

      return { userId, inviteToken, assignedCityName };
    });

    const appUrl = getAppBaseUrl();
    await emailService.queueEmailSafe({
      to: cleanEmail,
      ...emailTemplates.staffInvite({
        name: `${input.first_name} ${input.last_name}`.trim(),
        role: 'city_admin',
        inviteUrl: `${appUrl}/invite/${created.inviteToken}`,
        loginUrl: `${appUrl}/login`,
        expiresHours: input.invite_expiry_hours,
        cityName: created.assignedCityName,
      }),
      metadata: { userId: created.userId, role: 'city_admin' },
    });

    const payload = await listCityAdminsPayload();
    await invalidateDashboardCaches();
    return sendCreated(reply, payload.records.find((r) => r.id === created.userId), 'City Admin created');
  });

  app.patch('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(userIdParamSchema, request.params);
    const input = parseOrThrow(updateUserSchema, request.body);
    const actorId = getActorId(request);
    const cleanEmail = input.email.toLowerCase();

    await withTransaction(async (trx) => {
      const user = await trx('users').where({ id, role_slug: 'city_admin' }).first();
      if (!user) throw new NotFoundError('City Admin not found');
      const dupEmail = await trx('users').whereRaw('LOWER(email) = ?', [cleanEmail]).whereNot({ id }).whereNull('deleted_at').first();
      if (dupEmail) throw new ConflictError('Email is already in use');

      await trx('users').where({ id }).update({
        first_name: input.first_name,
        last_name: input.last_name,
        email: cleanEmail,
        mobile: input.mobile,
        updated_by: actorId,
        updated_at: trx.fn.now(),
      });

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: id,
        action: 'update',
        old_value: JSON.stringify({ email: user.email, mobile: user.mobile }),
        new_value: JSON.stringify({ email: cleanEmail, mobile: input.mobile, summary: `Updated profile for ${input.first_name} ${input.last_name}`.trim() }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    const payload = await listCityAdminsPayload();
    return sendSuccess(reply, payload.records.find((r) => r.id === id), 'City Admin updated');
  });

  app.patch('/:id/status', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(userIdParamSchema, request.params);
    const { status } = parseOrThrow(statusSchema, request.body);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const user = await trx('users').where({ id, role_slug: 'city_admin' }).first();
      if (!user) throw new NotFoundError('City Admin not found');

      if ((status === 'inactive' || status === 'suspended') && user.city_id) {
        const ref = await mapCityRef(Number(user.city_id));
        if (ref && (ref.active_partners > 0 || ref.active_builders > 0 || ref.active_projects > 0)) {
          throw new ConflictError(`Cannot deactivate while ${ref.name} has active data`);
        }
        await trx('cities').where({ id: user.city_id }).update({ city_admin_id: null, updated_at: trx.fn.now() });
        await trx('users').where({ id }).update({ city_id: null, role_city_id: null });
      }

      await trx('users').where({ id }).update({ status, updated_by: actorId, updated_at: trx.fn.now() });
      if (status === 'inactive' || status === 'suspended') {
        await trx('user_sessions').where({ user_id: id }).whereNull('revoked_at').update({ revoked_at: trx.fn.now() });
      }
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: id,
        action: 'status_change',
        old_value: JSON.stringify({ status: user.status }),
        new_value: JSON.stringify({ status, summary: `Status changed: ${user.status} → ${status}` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    const payload = await listCityAdminsPayload();
    await invalidateDashboardCaches();
    return sendSuccess(reply, payload.records.find((r) => r.id === id), 'Status updated');
  });

  app.post('/:id/assign-city', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(userIdParamSchema, request.params);
    const { city_id } = parseOrThrow(assignCitySchema, request.body);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const user = await trx('users').where({ id, role_slug: 'city_admin' }).first();
      if (!user) throw new NotFoundError('City Admin not found');
      const city = await trx('cities').where({ id: city_id }).whereNull('deleted_at').first();
      if (!city) throw new NotFoundError('City not found');
      if (city.city_admin_id && Number(city.city_admin_id) !== id) {
        throw new ConflictError(`${city.name} is already assigned to another City Admin`);
      }
      if (user.city_id && Number(user.city_id) !== city_id) {
        await trx('cities').where({ id: user.city_id }).update({ city_admin_id: null, updated_at: trx.fn.now() });
      }
      await trx('cities').where({ id: city_id }).update({ city_admin_id: id, updated_at: trx.fn.now() });
      await trx('users').where({ id }).update({ city_id, role_city_id: city_id, updated_at: trx.fn.now() });

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: id,
        action: 'assign_admin',
        old_value: JSON.stringify({ city_id: user.city_id }),
        new_value: JSON.stringify({ city_id, summary: `Assigned city ${city.name}` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    const payload = await listCityAdminsPayload();
    return sendSuccess(reply, payload.records.find((r) => r.id === id), 'City assigned');
  });

  app.post('/:id/unassign-city', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(userIdParamSchema, request.params);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const user = await trx('users').where({ id, role_slug: 'city_admin' }).first();
      if (!user) throw new NotFoundError('City Admin not found');
      if (user.city_id) {
        await trx('cities').where({ id: user.city_id }).update({ city_admin_id: null, updated_at: trx.fn.now() });
      }
      await trx('users').where({ id }).update({ city_id: null, role_city_id: null, updated_at: trx.fn.now() });

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: id,
        action: 'unassign_admin',
        old_value: JSON.stringify({ city_id: user.city_id }),
        new_value: JSON.stringify({ city_id: null, summary: 'Unassigned city' }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    const payload = await listCityAdminsPayload();
    return sendSuccess(reply, payload.records.find((r) => r.id === id), 'City unassigned');
  });

  app.delete('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(userIdParamSchema, request.params);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const user = await trx('users').where({ id, role_slug: 'city_admin' }).first();
      if (!user) throw new NotFoundError('City Admin not found');
      if (user.city_id) throw new ConflictError('Unassign the city before deleting this City Admin');

      await trx('users').where({ id }).update({ deleted_at: trx.fn.now(), status: 'inactive', updated_by: actorId });
      await trx('user_sessions').where({ user_id: id }).update({ revoked_at: trx.fn.now() });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: id,
        action: 'delete',
        old_value: null,
        new_value: JSON.stringify({ summary: `Soft-deleted City Admin ${user.email}` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    await invalidateDashboardCaches();
    return sendSuccess(reply, { id }, 'City Admin deleted');
  });

  app.post('/:id/restore', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(userIdParamSchema, request.params);
    const actorId = getActorId(request);
    await withTransaction(async (trx) => {
      const user = await trx('users').where({ id, role_slug: 'city_admin' }).first();
      if (!user) throw new NotFoundError('City Admin not found');
      await trx('users').where({ id }).update({ deleted_at: null, status: 'active', updated_by: actorId, updated_at: trx.fn.now() });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: id,
        action: 'restore',
        old_value: null,
        new_value: JSON.stringify({ summary: `Restored City Admin ${user.email}` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });
    await invalidateDashboardCaches();
    const payload = await listCityAdminsPayload();
    return sendSuccess(reply, payload.records.find((r) => r.id === id), 'City Admin restored');
  });

  app.post('/:id/resend-invite', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(userIdParamSchema, request.params);
    const actorId = getActorId(request);
    const resent = await withTransaction(async (trx) => {
      const user = await trx('users').where({ id, role_slug: 'city_admin' }).whereNull('deleted_at').first();
      if (!user) throw new NotFoundError('City Admin not found');
      if (user.status !== 'pending_setup') {
        throw new ConflictError('Invite can only be resent for pending_setup users');
      }
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 48 * 3600 * 1000);
      const nextResends = Number(user.invite_resends ?? 0) + 1;
      const inviteToken = crypto.randomBytes(24).toString('hex');
      await trx('users').where({ id }).update({
        invite_sent_at: now,
        invite_expires_at: expiresAt,
        invite_resends: nextResends,
        invite_token: inviteToken,
        updated_by: actorId,
        updated_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: id,
        action: 'invite_resent',
        old_value: null,
        new_value: JSON.stringify({ summary: `Invite resent to ${user.email} (#${nextResends})` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
      const city = user.city_id
        ? await trx('cities').where({ id: user.city_id }).first()
        : null;
      return {
        email: String(user.email),
        name: `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || String(user.email),
        inviteToken,
        cityName: city ? String(city.name) : null,
      };
    });
    const appUrl = getAppBaseUrl();
    await emailService.queueEmailSafe({
      to: resent.email,
      ...emailTemplates.staffInvite({
        name: resent.name,
        role: 'city_admin',
        inviteUrl: `${appUrl}/invite/${resent.inviteToken}`,
        loginUrl: `${appUrl}/login`,
        expiresHours: 48,
        cityName: resent.cityName,
        isResend: true,
      }),
      metadata: { userId: id, role: 'city_admin', isResend: true },
    });
    const payload = await listCityAdminsPayload();
    return sendSuccess(reply, payload.records.find((r) => r.id === id), 'Invite resent');
  });

  app.post('/:id/force-logout', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(userIdParamSchema, request.params);
    const actorId = getActorId(request);
    const count = await withTransaction(async (trx) => {
      const revoked = await trx('user_sessions').where({ user_id: id }).whereNull('revoked_at').update({ revoked_at: trx.fn.now() });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: id,
        action: 'force_logout',
        old_value: null,
        new_value: JSON.stringify({ sessions_revoked: revoked, summary: `Force logout (${revoked} session(s) revoked)` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
      return revoked;
    });
    return sendSuccess(reply, { sessions_revoked: count }, 'Sessions revoked');
  });
}

export async function externalUsersRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];

  app.get('/', { preHandler }, async (_req, reply) => {
    return sendSuccess(reply, await listExternalUsersPayload(), 'External users retrieved');
  });

  app.post('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(createExternalUserSchema, request.body);
    const actorId = getActorId(request);
    const cleanEmail = input.email.toLowerCase();

    const created = await withTransaction(async (trx) => {
      const dupEmail = await trx('users').whereRaw('LOWER(email) = ?', [cleanEmail]).whereNull('deleted_at').first();
      if (dupEmail) throw new ConflictError('An active user with this email already exists');
      const dupMobile = await trx('users').where({ mobile: input.mobile }).whereNull('deleted_at').first();
      if (dupMobile) throw new ConflictError('An active user with this mobile number already exists');

      const role = await trx('roles').where({ slug: input.role }).first();
      if (!role) throw new ValidationError(`Role "${input.role}" is not seeded`);

      const employeeCode = await generateEmployeeCode(trx);
      const tempPasswordHash = await hashPassword(crypto.randomBytes(24).toString('hex'));
      const inviteToken = crypto.randomBytes(24).toString('hex');
      const now = new Date();
      const expiresAt = new Date(now.getTime() + input.invite_expiry_hours * 3600 * 1000);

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
          role_category: 'external',
          city_id: null,
          status: 'pending_setup',
          twofa_enabled: false,
          invite_sent_at: now,
          invite_expires_at: expiresAt,
          invite_resends: 0,
          invite_token: inviteToken,
          created_by: actorId,
        })
        .returning<{ id: number }[]>('id');

      const userId = Number(inserted?.id);
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: userId,
        action: 'create',
        old_value: null,
        new_value: JSON.stringify({
          role: input.role,
          email: cleanEmail,
          summary: `Created ${input.role} user ${input.first_name} ${input.last_name}`.trim(),
        }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });

      return { userId, inviteToken };
    });

    const appUrl = getAppBaseUrl();
    await emailService.queueEmailSafe({
      to: cleanEmail,
      ...emailTemplates.staffInvite({
        name: `${input.first_name} ${input.last_name}`.trim(),
        role: input.role,
        inviteUrl: `${appUrl}/invite/${created.inviteToken}`,
        loginUrl: `${appUrl}/login`,
        expiresHours: input.invite_expiry_hours,
      }),
      metadata: { userId: created.userId, role: input.role },
    });

    const payload = await listExternalUsersPayload();
    return sendCreated(reply, payload.records.find((r) => r.id === created.userId), 'External user created');
  });

  app.patch('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(userIdParamSchema, request.params);
    const input = parseOrThrow(updateUserSchema, request.body);
    const actorId = getActorId(request);
    const cleanEmail = input.email.toLowerCase();

    await withTransaction(async (trx) => {
      const user = await trx('users').where({ id }).whereIn('role_slug', ['accountant', 'marketing']).first();
      if (!user) throw new NotFoundError('User not found');

      await trx('users').where({ id }).update({
        first_name: input.first_name,
        last_name: input.last_name,
        email: cleanEmail,
        mobile: input.mobile,
        updated_by: actorId,
        updated_at: trx.fn.now(),
      });

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: id,
        action: 'update',
        old_value: JSON.stringify({ email: user.email }),
        new_value: JSON.stringify({ email: cleanEmail, summary: `Updated ${input.first_name} ${input.last_name}`.trim() }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    const payload = await listExternalUsersPayload();
    return sendSuccess(reply, payload.records.find((r) => r.id === id), 'External user updated');
  });

  app.patch('/:id/status', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(userIdParamSchema, request.params);
    const { status } = parseOrThrow(statusSchema, request.body);
    const actorId = getActorId(request);
    await withTransaction(async (trx) => {
      const user = await trx('users').where({ id }).whereIn('role_slug', ['accountant', 'marketing']).first();
      if (!user) throw new NotFoundError('User not found');
      await trx('users').where({ id }).update({ status, updated_by: actorId, updated_at: trx.fn.now() });
      if (status !== 'active') {
        await trx('user_sessions').where({ user_id: id }).whereNull('revoked_at').update({ revoked_at: trx.fn.now() });
      }
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: id,
        action: 'status_change',
        old_value: JSON.stringify({ status: user.status }),
        new_value: JSON.stringify({ status, summary: `Status changed: ${user.status} → ${status}` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });
    const payload = await listExternalUsersPayload();
    return sendSuccess(reply, payload.records.find((r) => r.id === id), 'Status updated');
  });

  app.delete('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(userIdParamSchema, request.params);
    const actorId = getActorId(request);
    await withTransaction(async (trx) => {
      const user = await trx('users').where({ id }).whereIn('role_slug', ['accountant', 'marketing']).first();
      if (!user) throw new NotFoundError('User not found');
      await trx('users').where({ id }).update({ deleted_at: trx.fn.now(), status: 'inactive', updated_by: actorId, updated_at: trx.fn.now() });
      await trx('user_sessions').where({ user_id: id }).whereNull('revoked_at').update({ revoked_at: trx.fn.now() });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: id,
        action: 'delete',
        old_value: null,
        new_value: JSON.stringify({ summary: `Soft-deleted ${user.role_slug} user ${user.email}` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });
    return sendSuccess(reply, { id }, 'External user deleted');
  });

  app.post('/:id/restore', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(userIdParamSchema, request.params);
    const actorId = getActorId(request);
    await withTransaction(async (trx) => {
      const user = await trx('users').where({ id }).whereIn('role_slug', ['accountant', 'marketing']).first();
      if (!user) throw new NotFoundError('User not found');
      await trx('users').where({ id }).update({ deleted_at: null, status: 'active', updated_by: actorId, updated_at: trx.fn.now() });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: id,
        action: 'restore',
        old_value: null,
        new_value: JSON.stringify({ summary: `Restored user ${user.email}` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });
    const payload = await listExternalUsersPayload();
    return sendSuccess(reply, payload.records.find((r) => r.id === id), 'External user restored');
  });

  app.post('/:id/resend-invite', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(userIdParamSchema, request.params);
    const actorId = getActorId(request);
    const resent = await withTransaction(async (trx) => {
      const user = await trx('users').where({ id }).whereIn('role_slug', ['accountant', 'marketing']).whereNull('deleted_at').first();
      if (!user) throw new NotFoundError('User not found');
      if (user.status !== 'pending_setup') {
        throw new ConflictError('Invite can only be resent for pending_setup users');
      }
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 48 * 3600 * 1000);
      const nextResends = Number(user.invite_resends ?? 0) + 1;
      const inviteToken = crypto.randomBytes(24).toString('hex');
      await trx('users').where({ id }).update({
        invite_sent_at: now,
        invite_expires_at: expiresAt,
        invite_resends: nextResends,
        invite_token: inviteToken,
        updated_by: actorId,
        updated_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: id,
        action: 'invite_resent',
        old_value: null,
        new_value: JSON.stringify({ summary: `Invite resent to ${user.email} (#${nextResends})` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
      return {
        email: String(user.email),
        name: `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || String(user.email),
        role: String(user.role_slug) as 'accountant' | 'marketing',
        inviteToken,
      };
    });
    const appUrl = getAppBaseUrl();
    await emailService.queueEmailSafe({
      to: resent.email,
      ...emailTemplates.staffInvite({
        name: resent.name,
        role: resent.role,
        inviteUrl: `${appUrl}/invite/${resent.inviteToken}`,
        loginUrl: `${appUrl}/login`,
        expiresHours: 48,
        isResend: true,
      }),
      metadata: { userId: id, role: resent.role, isResend: true },
    });
    const payload = await listExternalUsersPayload();
    return sendSuccess(reply, payload.records.find((r) => r.id === id), 'Invite resent');
  });

  app.post('/:id/force-logout', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(userIdParamSchema, request.params);
    const actorId = getActorId(request);
    const count = await withTransaction(async (trx) => {
      const revoked = await trx('user_sessions').where({ user_id: id }).whereNull('revoked_at').update({ revoked_at: trx.fn.now() });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'user',
        entity_id: id,
        action: 'force_logout',
        old_value: null,
        new_value: JSON.stringify({ sessions_revoked: revoked, summary: `Force logout (${revoked} session(s) revoked)` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
      return revoked;
    });
    return sendSuccess(reply, { sessions_revoked: count }, 'Sessions revoked');
  });
}
