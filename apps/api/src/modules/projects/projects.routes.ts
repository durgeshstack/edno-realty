import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { db, withTransaction } from '../../core/database/index.js';
import { emailService, emailTemplates } from '../../core/email/index.js';
import { ConflictError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

const createProjectSchema = z.object({
  builder_id: z.coerce.number().int().positive(),
  city_id: z.coerce.number().int().positive(),
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().max(4000).optional().default(''),
  project_type: z.enum(['residential', 'commercial']),
  location: z.string().trim().max(500).optional().default(''),
  rera_number: z.string().trim().max(100).optional().default(''),
  status: z.enum(['draft', 'pending_approval', 'published']).optional().default('pending_approval'),
});

const reasonSchema = z.object({
  reason: z.string().trim().min(3).max(2000),
});

const approveSchema = z.object({
  internal_notes: z.string().trim().max(2000).optional(),
});

const notesSchema = z.object({
  internal_notes: z.string().trim().max(2000),
});

function getActorId(request: FastifyRequest): number | null {
  return request.authUser ? Number(request.authUser.sub) || null : null;
}

function getActorName(request: FastifyRequest): string {
  return request.authUser?.email ?? 'Super Admin';
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value ? String(value) : new Date().toISOString();
}

async function invalidateDashboard(): Promise<void> {
  try {
    await cacheInvalidatePattern('dashboard:super_admin:*');
  } catch (err) {
    logger.warn({ err }, 'Failed to invalidate dashboard cache after project change');
  }
}

async function listProjectsPayload() {
  const [rows, mediaRows, unitRows, activeBookingCounts, historyRows] = await Promise.all([
    db('projects as p')
      .join('builders as b', 'b.id', 'p.builder_id')
      .join('cities as c', 'c.id', 'p.city_id')
      .join('states as s', 's.id', 'c.state_id')
      .whereNull('p.deleted_at')
      .select(
        'p.*',
        'b.builder_code',
        'b.name as builder_name',
        'b.type as builder_type',
        'b.contact_email as builder_email',
        'b.contact_mobile as builder_mobile',
        'c.name as city_name',
        's.code as state_code',
        'c.city_admin_id',
      )
      .orderBy('p.created_at', 'desc'),
    db('project_media').orderBy(['project_id', 'sort_order']),
    db('units').whereNull('deleted_at').orderBy('id', 'asc'),
    db('bookings')
      .whereIn('status', ['pending', 'builder_confirmed', 'crm_verified', 'confirmed'])
      .groupBy('project_id')
      .select('project_id', db.raw('COUNT(*)::int AS cnt')),
    db('project_review_history').orderBy('created_at', 'desc').limit(300),
  ]);

  const mediaMap = new Map<number, Array<Record<string, unknown>>>();
  for (const m of mediaRows) {
    const pid = Number(m.project_id);
    const list = mediaMap.get(pid) ?? [];
    list.push({
      id: Number(m.id),
      type: String(m.media_type),
      label: String(m.label ?? m.media_type),
      file_name: String(m.file_name ?? ''),
      url: String(m.url),
      sort_order: Number(m.sort_order ?? 0),
    });
    mediaMap.set(pid, list);
  }

  const unitsMap = new Map<
    number,
    {
      total: number;
      by_status: { available: number; on_hold: number; blocked: number };
      sample: Array<Record<string, unknown>>;
    }
  >();
  for (const u of unitRows) {
    const pid = Number(u.project_id);
    const bucket = unitsMap.get(pid) ?? {
      total: 0,
      by_status: { available: 0, on_hold: 0, blocked: 0 },
      sample: [],
    };
    bucket.total += 1;
    if (u.status === 'available') bucket.by_status.available += 1;
    else if (u.status === 'on_hold') bucket.by_status.on_hold += 1;
    else bucket.by_status.blocked += 1;
    if (bucket.sample.length < 10) {
      bucket.sample.push({
        id: Number(u.id),
        unit_number: String(u.unit_number),
        floor: String(u.floor ?? ''),
        unit_type: String(u.unit_type ?? ''),
        area_sqft: Number(u.area_sqft ?? 0),
        price: Number(u.price ?? 0),
        status: u.status === 'on_hold' || u.status === 'blocked' ? u.status : 'available',
      });
    }
    unitsMap.set(pid, bucket);
  }

  const bookingsMap = new Map<number, number>(
    activeBookingCounts.map((b) => [Number(b.project_id), Number(b.cnt ?? 0)]),
  );

  const projects = rows.map((r) => {
    const id = Number(r.id);
    const units = unitsMap.get(id) ?? {
      total: 0,
      by_status: { available: 0, on_hold: 0, blocked: 0 },
      sample: [],
    };
    return {
      id,
      project_code: String(r.project_code),
      name: String(r.name),
      description: String(r.description ?? ''),
      project_type: r.project_type === 'commercial' ? 'commercial' : 'residential',
      location: String(r.location ?? ''),
      rera_number: String(r.rera_number ?? ''),
      status: String(r.status),
      builder: {
        id: Number(r.builder_id),
        builder_code: String(r.builder_code),
        name: String(r.builder_name),
        type: String(r.builder_type),
        contact_email: String(r.builder_email ?? ''),
        contact_mobile: String(r.builder_mobile ?? ''),
      },
      city: {
        id: Number(r.city_id),
        name: String(r.city_name),
        state_code: String(r.state_code),
        has_city_admin: Boolean(r.city_admin_id),
      },
      media: mediaMap.get(id) ?? [],
      units,
      active_bookings_count: bookingsMap.get(id) ?? 0,
      submitted_at: r.submitted_at ? toIso(r.submitted_at) : null,
      reviewed_by: r.reviewed_by ? String(r.reviewed_by) : null,
      reviewed_at: r.reviewed_at ? toIso(r.reviewed_at) : null,
      published_at: r.published_at ? toIso(r.published_at) : null,
      rejection_reason: r.rejection_reason ? String(r.rejection_reason) : null,
      unpublished_by: r.unpublished_by ? String(r.unpublished_by) : null,
      unpublished_at: r.unpublished_at ? toIso(r.unpublished_at) : null,
      unpublished_reason: r.unpublished_reason ? String(r.unpublished_reason) : null,
      archived_by: r.archived_by ? String(r.archived_by) : null,
      archived_at: r.archived_at ? toIso(r.archived_at) : null,
      archived_reason: r.archived_reason ? String(r.archived_reason) : null,
      internal_notes: String(r.internal_notes ?? ''),
      created_at: toIso(r.created_at),
      updated_at: toIso(r.updated_at),
    };
  });

  const history = historyRows.map((h) => ({
    id: String(h.id),
    project_id: Number(h.project_id),
    from_status: String(h.from_status),
    to_status: String(h.to_status),
    action: String(h.action),
    actor_type: String(h.actor_type),
    actor_name: String(h.actor_name),
    reason: h.reason ? String(h.reason) : null,
    internal_notes: h.internal_notes ? String(h.internal_notes) : null,
    created_at: toIso(h.created_at),
  }));

  return { projects, history };
}

export async function projectsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];

  app.get('/', { preHandler }, async (_req, reply) => {
    return sendSuccess(reply, await listProjectsPayload(), 'Projects retrieved');
  });

  app.post('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(createProjectSchema, request.body);
    const actorId = getActorId(request);
    const actorName = getActorName(request);

    const createdId = await withTransaction(async (trx) => {
      const [builder, city] = await Promise.all([
        trx('builders').where({ id: input.builder_id }).whereNull('deleted_at').first(),
        trx('cities').where({ id: input.city_id }).whereNull('deleted_at').first(),
      ]);
      if (!builder) throw new ValidationError('Builder does not exist');
      if (!city) throw new ValidationError('City does not exist');

      const maxRow = await trx('projects').max('id as max_id').first();
      const projectCode = `PRJ${String(Number(maxRow?.max_id ?? 0) + 1).padStart(4, '0')}`;
      const now = new Date();

      const [inserted] = await trx('projects')
        .insert({
          project_code: projectCode,
          builder_id: input.builder_id,
          city_id: input.city_id,
          name: input.name,
          description: input.description,
          project_type: input.project_type,
          location: input.location,
          rera_number: input.rera_number || null,
          status: input.status,
          created_by: actorId,
          submitted_at: input.status === 'pending_approval' ? now : null,
          published_at: input.status === 'published' ? now : null,
          approved_by: input.status === 'published' ? actorId : null,
          approved_at: input.status === 'published' ? now : null,
        })
        .returning<{ id: number }[]>('id');

      const pid = Number(inserted?.id);
      await trx('project_review_history').insert({
        project_id: pid,
        from_status: 'draft',
        to_status: input.status,
        action: input.status === 'published' ? 'approved' : 'submitted',
        actor_type: 'super_admin',
        actor_name: actorName,
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'project',
        entity_id: pid,
        action: 'create',
        old_value: null,
        new_value: JSON.stringify({ name: input.name, status: input.status, summary: `Created project "${input.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
      return pid;
    });

    await invalidateDashboard();
    const payload = await listProjectsPayload();
    return sendCreated(reply, payload.projects.find((p) => p.id === createdId), 'Project created');
  });

  app.post('/:id/approve', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { internal_notes } = parseOrThrow(approveSchema, request.body ?? {});
    const actorId = getActorId(request);
    const actorName = getActorName(request);

    await withTransaction(async (trx) => {
      const target = await trx('projects').where({ id }).whereNull('deleted_at').first();
      if (!target) throw new NotFoundError('Project not found');
      if (target.status !== 'pending_approval') {
        throw new ConflictError('Only pending_approval projects can be approved');
      }
      await trx('projects').where({ id }).update({
        status: 'published',
        approved_by: actorId,
        approved_at: trx.fn.now(),
        reviewed_by: actorName,
        reviewed_at: trx.fn.now(),
        published_at: trx.fn.now(),
        rejection_reason: null,
        internal_notes: internal_notes?.trim() || target.internal_notes,
        updated_at: trx.fn.now(),
      });
      await trx('project_review_history').insert({
        project_id: id,
        from_status: 'pending_approval',
        to_status: 'published',
        action: 'approved',
        actor_type: 'super_admin',
        actor_name: actorName,
        internal_notes: internal_notes?.trim() || null,
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'project',
        entity_id: id,
        action: 'approve',
        old_value: JSON.stringify({ status: target.status }),
        new_value: JSON.stringify({ status: 'published', summary: `Approved project "${target.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    await invalidateDashboard();
    const payload = await listProjectsPayload();
    const approvedProject = payload.projects.find((p) => p.id === id);
    if (approvedProject?.builder.id) {
      const b = await db('builders').where({ id: approvedProject.builder.id }).select('name', 'login_email', 'contact_email').first();
      const to = b?.login_email || b?.contact_email;
      if (to) {
        await emailService.queueEmailSafe({
          to: String(to),
          ...emailTemplates.projectStatusUpdate({
            builderName: String(b?.name ?? approvedProject.builder.name),
            projectName: approvedProject.name,
            projectCode: approvedProject.project_code,
            status: 'approved',
          }),
          metadata: { projectId: id, action: 'approved' },
        });
      }
    }
    return sendSuccess(reply, approvedProject, 'Project approved');
  });

  app.post('/:id/reject', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(reasonSchema, request.body);
    const actorId = getActorId(request);
    const actorName = getActorName(request);

    await withTransaction(async (trx) => {
      const target = await trx('projects').where({ id }).whereNull('deleted_at').first();
      if (!target) throw new NotFoundError('Project not found');
      if (target.status !== 'pending_approval') {
        throw new ConflictError('Only pending_approval projects can be rejected');
      }
      await trx('projects').where({ id }).update({
        status: 'rejected',
        reviewed_by: actorName,
        reviewed_at: trx.fn.now(),
        rejection_reason: reason,
        updated_at: trx.fn.now(),
      });
      await trx('project_review_history').insert({
        project_id: id,
        from_status: 'pending_approval',
        to_status: 'rejected',
        action: 'rejected',
        actor_type: 'super_admin',
        actor_name: actorName,
        reason,
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'project',
        entity_id: id,
        action: 'reject',
        old_value: JSON.stringify({ status: target.status }),
        new_value: JSON.stringify({ status: 'rejected', reason, summary: `Rejected project "${target.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    await invalidateDashboard();
    const payload = await listProjectsPayload();
    const rejectedProject = payload.projects.find((p) => p.id === id);
    if (rejectedProject?.builder.id) {
      const b = await db('builders').where({ id: rejectedProject.builder.id }).select('name', 'login_email', 'contact_email').first();
      const to = b?.login_email || b?.contact_email;
      if (to) {
        await emailService.queueEmailSafe({
          to: String(to),
          ...emailTemplates.projectStatusUpdate({
            builderName: String(b?.name ?? rejectedProject.builder.name),
            projectName: rejectedProject.name,
            projectCode: rejectedProject.project_code,
            status: 'rejected',
            reason,
          }),
          metadata: { projectId: id, action: 'rejected' },
        });
      }
    }
    return sendSuccess(reply, rejectedProject, 'Project rejected');
  });

  app.post('/:id/unpublish', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(reasonSchema, request.body);
    const actorId = getActorId(request);
    const actorName = getActorName(request);

    await withTransaction(async (trx) => {
      const target = await trx('projects').where({ id }).whereNull('deleted_at').first();
      if (!target) throw new NotFoundError('Project not found');
      if (target.status !== 'published') {
        throw new ConflictError('Only published projects can be unpublished');
      }
      await trx('projects').where({ id }).update({
        status: 'draft',
        unpublished_by: actorName,
        unpublished_at: trx.fn.now(),
        unpublished_reason: reason,
        updated_at: trx.fn.now(),
      });
      await trx('project_review_history').insert({
        project_id: id,
        from_status: 'published',
        to_status: 'draft',
        action: 'unpublished',
        actor_type: 'super_admin',
        actor_name: actorName,
        reason,
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'project',
        entity_id: id,
        action: 'unpublish',
        old_value: JSON.stringify({ status: 'published' }),
        new_value: JSON.stringify({ status: 'draft', reason, summary: `Unpublished project "${target.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    await invalidateDashboard();
    const payload = await listProjectsPayload();
    const unpublishedProject = payload.projects.find((p) => p.id === id);
    if (unpublishedProject?.builder.id) {
      const b = await db('builders').where({ id: unpublishedProject.builder.id }).select('name', 'login_email', 'contact_email').first();
      const to = b?.login_email || b?.contact_email;
      if (to) {
        await emailService.queueEmailSafe({
          to: String(to),
          ...emailTemplates.projectStatusUpdate({
            builderName: String(b?.name ?? unpublishedProject.builder.name),
            projectName: unpublishedProject.name,
            projectCode: unpublishedProject.project_code,
            status: 'unpublished',
            reason,
          }),
          metadata: { projectId: id, action: 'unpublished' },
        });
      }
    }
    return sendSuccess(reply, unpublishedProject, 'Project unpublished');
  });

  app.post('/:id/archive', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(reasonSchema, request.body);
    const actorId = getActorId(request);
    const actorName = getActorName(request);

    await withTransaction(async (trx) => {
      const target = await trx('projects').where({ id }).whereNull('deleted_at').first();
      if (!target) throw new NotFoundError('Project not found');
      const bkRow = await trx('bookings')
        .where({ project_id: id })
        .whereIn('status', ['pending', 'builder_confirmed', 'crm_verified', 'confirmed'])
        .count('* as c')
        .first();
      if (Number(bkRow?.c ?? 0) > 0) {
        throw new ConflictError(`Cannot archive project with ${Number(bkRow?.c)} active booking(s)`);
      }
      await trx('projects').where({ id }).update({
        status: 'archived',
        archived_by: actorName,
        archived_at: trx.fn.now(),
        archived_reason: reason,
        updated_at: trx.fn.now(),
      });
      await trx('project_review_history').insert({
        project_id: id,
        from_status: String(target.status),
        to_status: 'archived',
        action: 'archived',
        actor_type: 'super_admin',
        actor_name: actorName,
        reason,
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'project',
        entity_id: id,
        action: 'archive',
        old_value: JSON.stringify({ status: target.status }),
        new_value: JSON.stringify({ status: 'archived', reason, summary: `Archived project "${target.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    await invalidateDashboard();
    const payload = await listProjectsPayload();
    return sendSuccess(reply, payload.projects.find((p) => p.id === id), 'Project archived');
  });

  app.patch('/:id/notes', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { internal_notes } = parseOrThrow(notesSchema, request.body);
    const actorId = getActorId(request);
    const actorName = getActorName(request);

    await withTransaction(async (trx) => {
      const target = await trx('projects').where({ id }).whereNull('deleted_at').first();
      if (!target) throw new NotFoundError('Project not found');
      await trx('projects').where({ id }).update({ internal_notes, updated_at: trx.fn.now() });
      await trx('project_review_history').insert({
        project_id: id,
        from_status: String(target.status),
        to_status: String(target.status),
        action: 'internal_notes_update',
        actor_type: 'super_admin',
        actor_name: actorName,
        internal_notes,
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'project',
        entity_id: id,
        action: 'update',
        old_value: null,
        new_value: JSON.stringify({ summary: `Updated internal notes on "${target.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    const payload = await listProjectsPayload();
    return sendSuccess(reply, payload.projects.find((p) => p.id === id), 'Notes saved');
  });
}
