import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { db, withTransaction } from '../../core/database/index.js';
import { emailService, emailTemplates } from '../../core/email/index.js';
import { notificationService } from '../../core/notifications/index.js';
import { dispatchProjectPublishedNotificationsAsync } from '../property-alerts/property-alerts.service.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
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
  billing_model: z.enum(['commission', 'lead_sale']).default('commission'),
  builder_commission_percent: z.coerce.number().gt(0, 'Commission % must be greater than 0').max(100).optional(),
  lead_price: z.coerce.number().gt(0, 'Price per qualified lead must be greater than 0').optional(),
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

async function resolveCityScope(request: FastifyRequest): Promise<number | null> {
  if (request.authUser?.role !== 'city_admin') {
    return null;
  }
  const actorId = getActorId(request);
  if (!actorId) {
    throw new ForbiddenError('City Admin identity required');
  }
  const row = await db('users as u')
    .join('cities as c', 'c.id', 'u.city_id')
    .where('u.id', actorId)
    .where('u.role_slug', 'city_admin')
    .where('u.status', 'active')
    .whereNull('u.deleted_at')
    .where('c.status', 'active')
    .whereNull('c.deleted_at')
    .select('c.id')
    .first();
  if (!row) {
    throw new ForbiddenError('City Admin must be assigned to an active city');
  }
  return Number(row.id);
}

async function assertProjectCityScope(
  projectId: number,
  cityId: number | null,
): Promise<void> {
  if (cityId === null) return;
  const row = await db('projects')
    .where({ id: projectId })
    .whereNull('deleted_at')
    .select('city_id')
    .first();
  if (!row) {
    throw new NotFoundError('Project not found');
  }
  if (Number(row.city_id) !== cityId) {
    throw new ForbiddenError('Cannot access project outside your city');
  }
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function buildProjectsExcelXml(projects: Array<Record<string, unknown>>): Buffer {
  const headers = [
    'Project Code',
    'Name',
    'Builder',
    'City',
    'Type',
    'RERA Number',
    'Status',
    'Created At',
  ];
  const headerXml = headers
    .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('');

  const dataXml = projects
    .map((p) => {
      const builder = (p.builder as Record<string, unknown>) ?? {};
      const city = (p.city as Record<string, unknown>) ?? {};
      const cells = [
        p.project_code,
        p.name,
        builder.name ?? '—',
        city.name ?? '—',
        p.project_type ?? '—',
        p.rera_number ?? '—',
        p.status ?? '—',
        p.created_at ?? '—',
      ]
        .map((c) => `<Cell><Data ss:Type="String">${escapeXml(String(c))}</Data></Cell>`)
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="Projects"><Table><Row>${headerXml}</Row>${dataXml}</Table></Worksheet>
</Workbook>`;

  return Buffer.from(xml, 'utf8');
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

async function listProjectsPayload(cityId: number | null = null) {
  const projectsQuery = db('projects as p')
    .join('builders as b', 'b.id', 'p.builder_id')
    .join('cities as c', 'c.id', 'p.city_id')
    .join('states as s', 's.id', 'c.state_id')
    .whereNull('p.deleted_at');

  if (cityId !== null) {
    projectsQuery.where('p.city_id', cityId);
  }

  const [rows, mediaRows, unitRows, activeBookingCounts, historyRows] = await Promise.all([
    projectsQuery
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
      billing_model: r.billing_model === 'lead_sale' ? 'lead_sale' : 'commission',
      expected_lead_price:
        r.expected_lead_price !== null && r.expected_lead_price !== undefined
          ? Number(r.expected_lead_price)
          : null,
      lead_price: r.lead_price !== null && r.lead_price !== undefined ? Number(r.lead_price) : null,
      builder_commission_percent:
        r.builder_commission_percent !== null && r.builder_commission_percent !== undefined
          ? Number(r.builder_commission_percent)
          : null,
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
  const sharedPreHandler = [authenticate, requireRoles('super_admin', 'city_admin')];

  app.get('/', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const cityId = await resolveCityScope(request);
    return sendSuccess(reply, await listProjectsPayload(cityId), 'Projects retrieved');
  });

  app.get('/stats', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const cityId = await resolveCityScope(request);
    const payload = await listProjectsPayload(cityId);
    const byStatus: Record<string, number> = {
      draft: 0,
      pending_approval: 0,
      published: 0,
      rejected: 0,
      archived: 0,
    };
    for (const p of payload.projects) {
      const st = String(p.status ?? 'draft');
      byStatus[st] = (byStatus[st] ?? 0) + 1;
    }
    return sendSuccess(
      reply,
      {
        city_id: cityId,
        total_projects: payload.projects.length,
        pending_approval: byStatus.pending_approval ?? 0,
        published: byStatus.published ?? 0,
        rejected: byStatus.rejected ?? 0,
        by_status: byStatus,
      },
      'Project stats retrieved',
    );
  });

  app.get('/export', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const cityId = await resolveCityScope(request);
    const actorId = getActorId(request);
    const payload = await listProjectsPayload(cityId);
    const buffer = buildProjectsExcelXml(payload.projects);
    const dateStr = new Date().toISOString().slice(0, 10);
    const fileName = `Projects_${dateStr}.xls`;

    if (actorId) {
      await logAudit({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'report_export',
        entity_id: cityId ?? 0,
        entity_label: 'Projects',
        city_id: cityId,
        action: 'export',
        old_value: null,
        new_value: { exported_count: payload.projects.length, summary: `Exported ${payload.projects.length} projects` },
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    }

    reply.header('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="${fileName}"`);
    return reply.send(buffer);
  });

  app.get('/:id', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const cityId = await resolveCityScope(request);
    await assertProjectCityScope(id, cityId);
    const payload = await listProjectsPayload(cityId);
    const project = payload.projects.find((p) => p.id === id);
    if (!project) throw new NotFoundError('Project not found');
    return sendSuccess(reply, project, 'Project retrieved');
  });

  app.get('/:id/history', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const cityId = await resolveCityScope(request);
    await assertProjectCityScope(id, cityId);
    const payload = await listProjectsPayload(cityId);
    const history = payload.history.filter((h) => h.project_id === id);
    return sendSuccess(reply, { project_id: id, history }, 'Project history retrieved');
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
    const { internal_notes, billing_model, builder_commission_percent, lead_price } = parseOrThrow(
      approveSchema,
      request.body ?? {},
    );
    const actorId = getActorId(request);
    const actorName = getActorName(request);
    const cityId = await resolveCityScope(request);
    await assertProjectCityScope(id, cityId);

    await withTransaction(async (trx) => {
      const target = await trx('projects').where({ id }).whereNull('deleted_at').first();
      if (!target) throw new NotFoundError('Project not found');
      if (target.status !== 'pending_approval') {
        throw new ConflictError('Only pending_approval projects can be approved');
      }
      const existingPct =
        target.builder_commission_percent !== null && target.builder_commission_percent !== undefined
          ? Number(target.builder_commission_percent)
          : null;
      const existingLeadPrice =
        target.lead_price !== null && target.lead_price !== undefined
          ? Number(target.lead_price)
          : null;
      const existingBillingModel = target.billing_model === 'lead_sale' ? 'lead_sale' : 'commission';

      let effectivePct: number | null = existingPct;
      let effectiveLeadPrice: number | null = existingLeadPrice;

      if (billing_model === 'lead_sale') {
        effectiveLeadPrice = lead_price ?? existingLeadPrice;
        if (effectiveLeadPrice === null || !Number.isFinite(effectiveLeadPrice) || effectiveLeadPrice <= 0) {
          throw new ValidationError(
            'Price per Qualified Lead (₹) greater than 0 is required before approving a Lead Sale project.',
          );
        }
        effectivePct = builder_commission_percent ?? existingPct;
      } else {
        effectivePct = builder_commission_percent ?? existingPct;
        if (effectivePct === null || !Number.isFinite(effectivePct) || effectivePct <= 0) {
          throw new ValidationError(
            'Default Builder Commission (%) greater than 0 is required before approving a project.',
          );
        }
      }

      await trx('projects').where({ id }).update({
        status: 'published',
        billing_model,
        builder_commission_percent: effectivePct,
        lead_price: billing_model === 'lead_sale' ? effectiveLeadPrice : null,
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
        old_value: JSON.stringify({
          status: target.status,
          billing_model: existingBillingModel,
          builder_commission_percent: existingPct,
          lead_price: existingLeadPrice,
        }),
        new_value: JSON.stringify({
          status: 'published',
          billing_model,
          builder_commission_percent: effectivePct,
          lead_price: billing_model === 'lead_sale' ? effectiveLeadPrice : null,
          summary:
            billing_model === 'lead_sale'
              ? `Approved project "${target.name}" as lead_sale at ₹${effectiveLeadPrice} per qualified lead`
              : `Approved project "${target.name}" with ${effectivePct}% default builder commission`,
        }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
      if (
        billing_model === 'commission' &&
        builder_commission_percent !== undefined &&
        builder_commission_percent !== existingPct
      ) {
        await trx('audit_logs').insert({
          user_type: 'user',
          user_id: actorId,
          entity_type: 'builder_commission_rule',
          entity_id: id,
          entity_label: `${String(target.name)} — Project Default (Approval)`,
          city_id: target.city_id ? Number(target.city_id) : null,
          action: existingPct === null ? 'create_default' : 'update_default',
          old_value: JSON.stringify({ builder_commission_percent: existingPct }),
          new_value: JSON.stringify({
            builder_commission_percent: effectivePct,
            actor_name: actorName,
            actor_role: 'super_admin',
            actor_id: actorId,
            summary: `${actorName} (super_admin) set default commission to ${effectivePct}% during project approval`,
          }),
          ip_address: request.ip,
          user_agent: request.headers['user-agent'] ?? null,
        });
      }
    });

    await invalidateDashboard();
    const payload = await listProjectsPayload(cityId);
    const approvedProject = payload.projects.find((p) => p.id === id);
    if (approvedProject?.builder.id) {
      notificationService.dispatchProjectReviewedAsync({
        projectId: id,
        projectCode: approvedProject.project_code,
        projectName: approvedProject.name,
        builderId: approvedProject.builder.id,
        decision: 'approved',
      });
      dispatchProjectPublishedNotificationsAsync(id);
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
    const cityId = await resolveCityScope(request);
    await assertProjectCityScope(id, cityId);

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
    const payload = await listProjectsPayload(cityId);
    const rejectedProject = payload.projects.find((p) => p.id === id);
    if (rejectedProject?.builder.id) {
      notificationService.dispatchProjectReviewedAsync({
        projectId: id,
        projectCode: rejectedProject.project_code,
        projectName: rejectedProject.name,
        builderId: rejectedProject.builder.id,
        decision: 'rejected',
        reason,
      });
    }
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

  app.post('/:id/unpublish', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(reasonSchema, request.body);
    const actorId = getActorId(request);
    const actorName = getActorName(request);
    const cityId = await resolveCityScope(request);
    await assertProjectCityScope(id, cityId);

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
    const payload = await listProjectsPayload(cityId);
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

  app.post('/:id/publish', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const actorId = getActorId(request);
    const actorName = getActorName(request);

    await withTransaction(async (trx) => {
      const target = await trx('projects').where({ id }).whereNull('deleted_at').first();
      if (!target) throw new NotFoundError('Project not found');
      if (!['draft', 'unpublished', 'auto_unpublished'].includes(String(target.status))) {
        throw new ConflictError('Only draft or unpublished projects can be published directly');
      }

      const targetBillingModel = target.billing_model === 'lead_sale' ? 'lead_sale' : 'commission';
      if (targetBillingModel === 'lead_sale') {
        const lp =
          target.lead_price !== null && target.lead_price !== undefined
            ? Number(target.lead_price)
            : null;
        if (lp === null || !Number.isFinite(lp) || lp <= 0) {
          throw new ValidationError(
            'Price per Qualified Lead (₹) must be set (> 0) before publishing this Lead Sale project.',
          );
        }
      } else {
        const commPct =
          target.builder_commission_percent !== null && target.builder_commission_percent !== undefined
            ? Number(target.builder_commission_percent)
            : null;
        if (commPct === null || !Number.isFinite(commPct) || commPct <= 0) {
          throw new ValidationError(
            'Default Builder Commission (%) must be set (> 0%) before publishing this project.',
          );
        }
      }

      const fromStatus = String(target.status);
      await trx('projects').where({ id }).update({
        status: 'published',
        approved_by: actorId,
        approved_at: trx.fn.now(),
        reviewed_by: actorName,
        reviewed_at: trx.fn.now(),
        published_at: trx.fn.now(),
        unpublished_reason: null,
        updated_at: trx.fn.now(),
      });
      await trx('project_review_history').insert({
        project_id: id,
        from_status: fromStatus,
        to_status: 'published',
        action: 'published',
        actor_type: 'super_admin',
        actor_name: actorName,
        internal_notes: 'Re-published directly by Super Admin',
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'project',
        entity_id: id,
        action: 'publish',
        old_value: JSON.stringify({ status: fromStatus }),
        new_value: JSON.stringify({ status: 'published', summary: `Re-published project "${target.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    await invalidateDashboard();
    dispatchProjectPublishedNotificationsAsync(id);
    const payload = await listProjectsPayload(null);
    const publishedProject = payload.projects.find((p) => p.id === id);
    if (publishedProject?.builder.id) {
      const b = await db('builders').where({ id: publishedProject.builder.id }).select('name', 'login_email', 'contact_email').first();
      const to = b?.login_email || b?.contact_email;
      if (to) {
        await emailService.queueEmailSafe({
          to: String(to),
          ...emailTemplates.projectStatusUpdate({
            builderName: String(b?.name ?? publishedProject.builder.name),
            projectName: publishedProject.name,
            projectCode: publishedProject.project_code,
            status: 'approved',
          }),
          metadata: { projectId: id, action: 'published' },
        });
      }
    }
    return sendSuccess(reply, publishedProject, 'Project published');
  });

  app.post('/:id/archive', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(reasonSchema, request.body);
    const actorId = getActorId(request);
    const actorName = getActorName(request);
    const cityId = await resolveCityScope(request);
    await assertProjectCityScope(id, cityId);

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
    const payload = await listProjectsPayload(cityId);
    return sendSuccess(reply, payload.projects.find((p) => p.id === id), 'Project archived');
  });

  app.patch('/:id/notes', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { internal_notes } = parseOrThrow(notesSchema, request.body);
    const actorId = getActorId(request);
    const actorName = getActorName(request);
    const cityId = await resolveCityScope(request);
    await assertProjectCityScope(id, cityId);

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

    const payload = await listProjectsPayload(cityId);
    return sendSuccess(reply, payload.projects.find((p) => p.id === id), 'Notes saved');
  });
}
