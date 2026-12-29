import crypto from 'node:crypto';
import { z } from 'zod';
import { indianGstinSchema, indianMobileSchema, indianPanSchema } from '@real-estate/validation';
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

const builderIdParamSchema = z.object({ id: z.coerce.number().int().positive() });
const builderCityParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  cityId: z.coerce.number().int().positive(),
});

const createBuilderSchema = z.object({
  name: z.string().trim().min(2).max(200),
  type: z.enum(['international', 'national', 'regional', 'local']),
  gstin: indianGstinSchema,
  pan: indianPanSchema,
  rera_number: z.string().trim().max(100).optional().default(''),
  authorized_contact: z
    .string()
    .trim()
    .min(2)
    .max(150)
    .regex(/^[A-Za-z\s.'-]+$/, 'Authorized contact must contain only letters'),
  contact_mobile: indianMobileSchema,
  contact_email: z.string().trim().email().max(255),
  login_email: z.string().trim().email().max(255),
  city_ids: z.array(z.coerce.number().int().positive()).optional().default([]),
  invite_expiry_hours: z.coerce.number().int().min(24).max(168).default(48),
});

const updateBuilderSchema = z.object({
  name: z.string().trim().min(2).max(200),
  type: z.enum(['international', 'national', 'regional', 'local']),
  gstin: indianGstinSchema,
  pan: indianPanSchema,
  rera_number: z.string().trim().max(100).optional().default(''),
  authorized_contact: z
    .string()
    .trim()
    .min(2)
    .max(150)
    .regex(/^[A-Za-z\s.'-]+$/, 'Authorized contact must contain only letters'),
  contact_mobile: indianMobileSchema,
  contact_email: z.string().trim().email().max(255),
  login_email: z.string().trim().email().max(255),
});

const statusSchema = z.object({
  status: z.enum(['active', 'inactive', 'suspended', 'deactivated']),
});

const addCitiesSchema = z.object({
  city_ids: z.array(z.coerce.number().int().positive()).min(1),
});

const agreementSchema = z.object({
  file_name: z.string().trim().min(1).max(255),
});

function getActorId(request: FastifyRequest): number | null {
  return request.authUser ? Number(request.authUser.sub) || null : null;
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value ? String(value) : new Date().toISOString();
}

async function invalidateDashboard(): Promise<void> {
  try {
    await cacheInvalidatePattern('dashboard:super_admin:*');
  } catch (err) {
    logger.warn({ err }, 'Failed to invalidate dashboard cache after builder change');
  }
}

async function listBuildersPayload() {
  const [rows, mappings, projects, bookingsCounts, sessions, auditRows] = await Promise.all([
    db('builders as b')
      .leftJoin('users as u', 'u.id', 'b.onboarded_by')
      .select(
        'b.*',
        db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS onboarded_by_name"),
      )
      .orderBy('b.created_at', 'desc'),
    db('builder_city_mappings as bcm')
      .join('cities as c', 'c.id', 'bcm.city_id')
      .join('states as s', 's.id', 'c.state_id')
      .select(
        'bcm.builder_id',
        'c.id',
        'c.name',
        's.code as state_code',
        'bcm.status',
        db.raw("(SELECT COUNT(*)::int FROM projects p WHERE p.builder_id = bcm.builder_id AND p.city_id = c.id AND p.deleted_at IS NULL AND p.status = 'published') AS published_projects"),
      ),
    db('projects as p')
      .join('cities as c', 'c.id', 'p.city_id')
      .whereNull('p.deleted_at')
      .select('p.id', 'p.builder_id', 'p.name', 'p.city_id', 'c.name as city_name', 'p.status'),
    db('bookings as bk')
      .join('projects as p', 'p.id', 'bk.project_id')
      .whereIn('bk.status', ['pending', 'builder_confirmed', 'crm_verified', 'confirmed'])
      .groupBy('p.builder_id')
      .select('p.builder_id', db.raw('COUNT(*)::int AS cnt')),
    db('builder_sessions')
      .whereNull('revoked_at')
      .andWhere('expires_at', '>', db.fn.now())
      .select('id', 'builder_id', 'user_agent', 'ip_address', 'created_at'),
    db('audit_logs as al')
      .leftJoin('users as u', 'u.id', 'al.user_id')
      .where('al.entity_type', 'builder')
      .select(
        'al.id',
        'al.entity_id',
        'al.action',
        'al.new_value',
        db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS actor_name"),
        'al.created_at',
      )
      .orderBy('al.created_at', 'desc')
      .limit(150),
  ]);

  const citiesByBuilder = new Map<number, Array<Record<string, unknown>>>();
  for (const m of mappings) {
    const bid = Number(m.builder_id);
    const list = citiesByBuilder.get(bid) ?? [];
    list.push({
      id: Number(m.id),
      name: String(m.name),
      state_code: String(m.state_code),
      status: m.status === 'suspended' ? 'suspended' : 'active',
      published_projects: Number(m.published_projects ?? 0),
    });
    citiesByBuilder.set(bid, list);
  }

  const projectsByBuilder = new Map<number, Array<Record<string, unknown>>>();
  for (const p of projects) {
    const bid = Number(p.builder_id);
    const list = projectsByBuilder.get(bid) ?? [];
    list.push({
      id: Number(p.id),
      name: String(p.name),
      city_id: Number(p.city_id),
      city_name: String(p.city_name),
      status: p.status === 'published' || p.status === 'archived' ? p.status : 'draft',
    });
    projectsByBuilder.set(bid, list);
  }

  const bookingsByBuilder = new Map<number, number>();
  for (const b of bookingsCounts) {
    bookingsByBuilder.set(Number(b.builder_id), Number(b.cnt ?? 0));
  }

  const sessionsByBuilder = new Map<number, Array<Record<string, unknown>>>();
  for (const s of sessions) {
    const bid = Number(s.builder_id);
    const list = sessionsByBuilder.get(bid) ?? [];
    list.push({
      id: String(s.id),
      device: String(s.user_agent ?? 'Web Session').slice(0, 60),
      ip_address: String(s.ip_address ?? '—'),
      last_active_at: toIso(s.created_at),
    });
    sessionsByBuilder.set(bid, list);
  }

  const builders = rows.map((r) => {
    const id = Number(r.id);
    return {
      id,
      builder_code: String(r.builder_code),
      name: String(r.name),
      type: String(r.type) as 'international' | 'national' | 'regional' | 'local',
      gstin: String(r.gstin ?? ''),
      pan: String(r.pan ?? ''),
      rera_number: String(r.rera_number ?? ''),
      authorized_contact: String(r.authorized_contact ?? ''),
      contact_mobile: String(r.contact_mobile ?? ''),
      contact_email: String(r.contact_email ?? ''),
      login_email: String(r.login_email),
      agreement_document_name: r.agreement_document_name ? String(r.agreement_document_name) : null,
      agreement_signed_at: r.agreement_signed_at ? toIso(r.agreement_signed_at) : null,
      cities: citiesByBuilder.get(id) ?? [],
      projects: projectsByBuilder.get(id) ?? [],
      active_bookings_count: bookingsByBuilder.get(id) ?? 0,
      status: r.deleted_at ? 'deleted' : String(r.status),
      twofa_enabled: Boolean(r.twofa_enabled),
      email_verified_at: r.email_verified_at ? toIso(r.email_verified_at) : null,
      last_login_at: r.last_login_at ? toIso(r.last_login_at) : null,
      last_login_ip: r.last_login_ip ? String(r.last_login_ip) : null,
      onboarded_by: String(r.onboarded_by_name ?? 'Super Admin'),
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
      active_sessions: sessionsByBuilder.get(id) ?? [],
    };
  });

  const auditLogs = auditRows.map((a) => {
    const val = typeof a.new_value === 'string' ? (JSON.parse(a.new_value) as Record<string, unknown>) : a.new_value;
    return {
      id: String(a.id),
      builder_id: Number(a.entity_id),
      action: String(a.action),
      summary: typeof val?.summary === 'string' ? val.summary : `Builder ${a.action}`,
      actor: String(a.actor_name ?? 'Super Admin'),
      timestamp: toIso(a.created_at),
    };
  });

  return { builders, audit_logs: auditLogs };
}

export async function buildersRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];

  app.get('/', { preHandler }, async (_req, reply) => {
    return sendSuccess(reply, await listBuildersPayload(), 'Builders retrieved');
  });

  app.post('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(createBuilderSchema, request.body);
    const actorId = getActorId(request);
    const loginEmail = input.login_email.toLowerCase();

    const created = await withTransaction(async (trx) => {
      const dup = await trx('builders')
        .whereRaw('LOWER(login_email) = ?', [loginEmail])
        .whereNull('deleted_at')
        .first();
      if (dup) throw new ConflictError('A builder with this login email already exists');

      const maxRow = await trx('builders').max('id as max_id').first();
      const nextNum = Number(maxRow?.max_id ?? 0) + 1;
      const builderCode = `BLD${String(nextNum).padStart(4, '0')}`;
      const passwordHash = await hashPassword(crypto.randomBytes(24).toString('hex'));
      const inviteToken = crypto.randomBytes(24).toString('hex');
      const now = new Date();
      const expiresAt = new Date(now.getTime() + input.invite_expiry_hours * 3600 * 1000);

      const [inserted] = await trx('builders')
        .insert({
          builder_code: builderCode,
          name: input.name,
          type: input.type,
          gstin: input.gstin.toUpperCase(),
          pan: input.pan.toUpperCase(),
          rera_number: input.rera_number || null,
          authorized_contact: input.authorized_contact,
          contact_mobile: input.contact_mobile,
          contact_email: input.contact_email.toLowerCase(),
          login_email: loginEmail,
          password_hash: passwordHash,
          status: 'pending_setup',
          onboarded_by: actorId,
          twofa_enabled: false,
          invite_sent_at: now,
          invite_expires_at: expiresAt,
          invite_resends: 0,
          invite_token: inviteToken,
        })
        .returning<{ id: number }[]>('id');

      const builderId = Number(inserted?.id);
      for (const cid of Array.from(new Set(input.city_ids))) {
        const city = await trx('cities').where({ id: cid }).whereNull('deleted_at').first();
        if (!city) throw new ValidationError(`City ID ${cid} does not exist`);
        await trx('builder_city_mappings')
          .insert({ builder_id: builderId, city_id: cid, status: 'active', created_by: actorId })
          .onConflict(['builder_id', 'city_id'])
          .ignore();
      }

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'builder',
        entity_id: builderId,
        action: 'create',
        old_value: null,
        new_value: JSON.stringify({
          builder_code: builderCode,
          name: input.name,
          summary: `Onboarded builder "${input.name}" (${builderCode})`,
        }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });

      return { builderId, builderCode, inviteToken };
    });

    const appUrl = getAppBaseUrl();
    await emailService.queueEmailSafe({
      to: loginEmail,
      ...emailTemplates.builderInvite({
        name: input.authorized_contact || input.name,
        builderCode: created.builderCode,
        loginEmail,
        inviteUrl: `${appUrl}/builder-invite/${created.inviteToken}`,
        loginUrl: `${appUrl}/login`,
        expiresHours: input.invite_expiry_hours,
      }),
      metadata: { builderId: created.builderId, builderCode: created.builderCode },
    });

    await invalidateDashboard();
    const payload = await listBuildersPayload();
    return sendCreated(reply, payload.builders.find((b) => b.id === created.builderId), 'Builder created');
  });

  app.patch('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(builderIdParamSchema, request.params);
    const input = parseOrThrow(updateBuilderSchema, request.body);
    const actorId = getActorId(request);
    const loginEmail = input.login_email.toLowerCase();

    await withTransaction(async (trx) => {
      const target = await trx('builders').where({ id }).first();
      if (!target) throw new NotFoundError('Builder not found');
      const dup = await trx('builders')
        .whereRaw('LOWER(login_email) = ?', [loginEmail])
        .whereNot({ id })
        .whereNull('deleted_at')
        .first();
      if (dup) throw new ConflictError('Another builder uses this login email');

      await trx('builders').where({ id }).update({
        name: input.name,
        type: input.type,
        gstin: input.gstin.toUpperCase(),
        pan: input.pan.toUpperCase(),
        rera_number: input.rera_number || null,
        authorized_contact: input.authorized_contact,
        contact_mobile: input.contact_mobile,
        contact_email: input.contact_email.toLowerCase(),
        login_email: loginEmail,
        updated_at: trx.fn.now(),
      });

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'builder',
        entity_id: id,
        action: 'update',
        old_value: JSON.stringify({ name: target.name, type: target.type }),
        new_value: JSON.stringify({ name: input.name, summary: `Updated builder "${input.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    const payload = await listBuildersPayload();
    return sendSuccess(reply, payload.builders.find((b) => b.id === id), 'Builder updated');
  });

  app.patch('/:id/status', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(builderIdParamSchema, request.params);
    const { status } = parseOrThrow(statusSchema, request.body);
    const actorId = getActorId(request);

    const projectsArchived = await withTransaction(async (trx) => {
      const target = await trx('builders').where({ id }).first();
      if (!target) throw new NotFoundError('Builder not found');

      let archivedCount = 0;
      if (status === 'suspended' || status === 'deactivated' || status === 'inactive') {
        await trx('builder_sessions').where({ builder_id: id }).whereNull('revoked_at').update({ revoked_at: trx.fn.now() });
      }
      if (status === 'deactivated') {
        archivedCount = await trx('projects')
          .where({ builder_id: id, status: 'published' })
          .whereNull('deleted_at')
          .update({ status: 'archived', archived_at: trx.fn.now(), archived_by: 'Super Admin', updated_at: trx.fn.now() });
      }

      await trx('builders').where({ id }).update({ status, updated_at: trx.fn.now() });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'builder',
        entity_id: id,
        action: 'status_change',
        old_value: JSON.stringify({ status: target.status }),
        new_value: JSON.stringify({
          status,
          projects_archived: archivedCount,
          summary: `Status changed: ${target.status} → ${status}`,
        }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
      return archivedCount;
    });

    await invalidateDashboard();
    const payload = await listBuildersPayload();
    return sendSuccess(
      reply,
      { builder: payload.builders.find((b) => b.id === id), projects_archived: projectsArchived },
      'Builder status updated',
    );
  });

  app.post('/:id/cities', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(builderIdParamSchema, request.params);
    const { city_ids } = parseOrThrow(addCitiesSchema, request.body);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const target = await trx('builders').where({ id }).first();
      if (!target) throw new NotFoundError('Builder not found');
      for (const cid of Array.from(new Set(city_ids))) {
        const city = await trx('cities').where({ id: cid }).whereNull('deleted_at').first();
        if (!city) throw new ValidationError(`City ID ${cid} does not exist`);
        await trx('builder_city_mappings')
          .insert({ builder_id: id, city_id: cid, status: 'active', created_by: actorId })
          .onConflict(['builder_id', 'city_id'])
          .merge({ status: 'active', updated_at: trx.fn.now() });
      }
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'builder',
        entity_id: id,
        action: 'city_added',
        old_value: null,
        new_value: JSON.stringify({ city_ids, summary: `Added ${city_ids.length} city mapping(s)` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    await invalidateDashboard();
    const payload = await listBuildersPayload();
    return sendSuccess(reply, payload.builders.find((b) => b.id === id), 'Cities added');
  });

  app.delete('/:id/cities/:cityId', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id, cityId } = parseOrThrow(builderCityParamSchema, request.params);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const pubCount = await trx('projects')
        .where({ builder_id: id, city_id: cityId, status: 'published' })
        .whereNull('deleted_at')
        .count('* as c')
        .first();
      if (Number(pubCount?.c ?? 0) > 0) {
        throw new ConflictError('Cannot remove city while builder has published projects in it');
      }
      await trx('builder_city_mappings').where({ builder_id: id, city_id: cityId }).del();
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'builder',
        entity_id: id,
        action: 'city_removed',
        old_value: JSON.stringify({ city_id: cityId }),
        new_value: JSON.stringify({ summary: `Removed city ID ${cityId}` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    await invalidateDashboard();
    const payload = await listBuildersPayload();
    return sendSuccess(reply, payload.builders.find((b) => b.id === id), 'City removed');
  });

  app.post('/:id/agreement', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(builderIdParamSchema, request.params);
    const { file_name } = parseOrThrow(agreementSchema, request.body);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      await trx('builders').where({ id }).update({
        agreement_document_name: file_name,
        agreement_signed_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'builder',
        entity_id: id,
        action: 'agreement_uploaded',
        old_value: null,
        new_value: JSON.stringify({ file_name, summary: `Uploaded agreement "${file_name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    const payload = await listBuildersPayload();
    return sendSuccess(reply, payload.builders.find((b) => b.id === id), 'Agreement saved');
  });

  app.delete('/:id/agreement', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(builderIdParamSchema, request.params);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      await trx('builders').where({ id }).update({
        agreement_document_name: null,
        agreement_signed_at: null,
        updated_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'builder',
        entity_id: id,
        action: 'agreement_removed',
        old_value: null,
        new_value: JSON.stringify({ summary: 'Removed agreement document' }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    const payload = await listBuildersPayload();
    return sendSuccess(reply, payload.builders.find((b) => b.id === id), 'Agreement removed');
  });

  app.post('/:id/resend-invite', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(builderIdParamSchema, request.params);
    const actorId = getActorId(request);

    const resent = await withTransaction(async (trx) => {
      const target = await trx('builders').where({ id }).whereNull('deleted_at').first();
      if (!target) throw new NotFoundError('Builder not found');
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 48 * 3600 * 1000);
      const inviteToken = crypto.randomBytes(24).toString('hex');
      await trx('builders').where({ id }).update({
        invite_sent_at: now,
        invite_expires_at: expiresAt,
        invite_resends: Number(target.invite_resends ?? 0) + 1,
        invite_token: inviteToken,
        updated_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'builder',
        entity_id: id,
        action: 'invite_resent',
        old_value: null,
        new_value: JSON.stringify({ summary: `Resent invite to ${target.login_email}` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
      return {
        name: String(target.authorized_contact || target.name),
        builderCode: String(target.builder_code),
        loginEmail: String(target.login_email),
        inviteToken,
      };
    });

    const appUrl = getAppBaseUrl();
    await emailService.queueEmailSafe({
      to: resent.loginEmail,
      ...emailTemplates.builderInvite({
        name: resent.name,
        builderCode: resent.builderCode,
        loginEmail: resent.loginEmail,
        inviteUrl: `${appUrl}/builder-invite/${resent.inviteToken}`,
        loginUrl: `${appUrl}/login`,
        expiresHours: 48,
        isResend: true,
      }),
      metadata: { builderId: id, builderCode: resent.builderCode, isResend: true },
    });

    const payload = await listBuildersPayload();
    return sendSuccess(reply, payload.builders.find((b) => b.id === id), 'Invite resent');
  });

  app.post('/:id/force-logout', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(builderIdParamSchema, request.params);
    const actorId = getActorId(request);

    const sessionsRevoked = await withTransaction(async (trx) => {
      const count = await trx('builder_sessions').where({ builder_id: id }).whereNull('revoked_at').update({ revoked_at: trx.fn.now() });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'builder',
        entity_id: id,
        action: 'force_logout',
        old_value: null,
        new_value: JSON.stringify({ sessions_revoked: count, summary: `Force logout (${count} session(s))` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
      return count;
    });

    return sendSuccess(reply, { sessions_revoked: sessionsRevoked }, 'Sessions revoked');
  });

  app.delete('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(builderIdParamSchema, request.params);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const target = await trx('builders').where({ id }).first();
      if (!target) throw new NotFoundError('Builder not found');
      const pubRow = await trx('projects').where({ builder_id: id, status: 'published' }).whereNull('deleted_at').count('* as c').first();
      const bkRow = await trx('bookings as bk').join('projects as p', 'p.id', 'bk.project_id').where('p.builder_id', id).whereIn('bk.status', ['pending', 'builder_confirmed', 'crm_verified', 'confirmed']).count('* as c').first();
      const pubCount = Number(pubRow?.c ?? 0);
      const bkCount = Number(bkRow?.c ?? 0);
      if (pubCount > 0 || bkCount > 0) {
        throw new ConflictError(`Cannot delete builder: ${pubCount} published project(s) and ${bkCount} active booking(s) exist`);
      }

      await trx('builders').where({ id }).update({ deleted_at: trx.fn.now(), status: 'inactive', updated_at: trx.fn.now() });
      await trx('builder_sessions').where({ builder_id: id }).whereNull('revoked_at').update({ revoked_at: trx.fn.now() });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'builder',
        entity_id: id,
        action: 'delete',
        old_value: null,
        new_value: JSON.stringify({ summary: `Soft-deleted builder "${target.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    await invalidateDashboard();
    return sendSuccess(reply, { id }, 'Builder deleted');
  });

  app.post('/:id/restore', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(builderIdParamSchema, request.params);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const target = await trx('builders').where({ id }).first();
      if (!target) throw new NotFoundError('Builder not found');
      await trx('builders').where({ id }).update({ deleted_at: null, status: 'inactive', updated_at: trx.fn.now() });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'builder',
        entity_id: id,
        action: 'restore',
        old_value: null,
        new_value: JSON.stringify({ summary: `Restored builder "${target.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    await invalidateDashboard();
    const payload = await listBuildersPayload();
    return sendSuccess(reply, payload.builders.find((b) => b.id === id), 'Builder restored');
  });
}
