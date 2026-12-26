import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db, withTransaction } from '../../core/database/index.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import { maskMobileNumber } from '../cc-manager-leads/cc-manager-leads.repository.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { buildSmXlsx, getSmAuditMeta, getSmScopeFromRequest, type SmScope } from '../sales-manager-dashboard/sales-manager-scope.js';

const idParam = z.object({ id: z.coerce.number().int().positive() });
const listQuery = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['requested', 'scheduled', 'completed', 'cancelled', 'no_show', 'all']).optional().default('all'),
  executive_id: z.coerce.number().int().positive().optional(),
  project_id: z.coerce.number().int().positive().optional(),
  preset: z.enum(['requested', 'today', 'upcoming_7_days', 'all', 'completed', 'cancelled', 'rescheduled', 'missing_feedback']).optional().default('all'),
  feedback_filter: z.enum(['all', 'with_feedback', 'missing_feedback']).optional().default('all'),
  rescheduled_only: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});
const approveSchema = z.object({
  assigned_sales_executive: z.coerce.number().int().positive(),
  scheduled_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  scheduled_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  notes: z.string().trim().max(500).optional(),
});
const reassignSchema = z.object({ assigned_sales_executive: z.coerce.number().int().positive(), reason: z.string().trim().min(10).max(500) });
const cancelSchema = z.object({ reason: z.string().trim().min(10).max(500) });

function num(v: unknown): number { return Number.isFinite(Number(v ?? 0)) ? Number(v ?? 0) : 0; }
function toDateStr(v: unknown): string { return v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '').slice(0, 10); }
function fullName(f: unknown, l: unknown, fallback = '—'): string { return `${String(f ?? '')} ${String(l ?? '')}`.trim() || fallback; }

async function listSmSiteVisits(scope: SmScope, q: z.infer<typeof listQuery>, exportAll = false) {
  const apply = (qb: ReturnType<typeof db>) => {
    qb.where('l.city_id', scope.cityId).whereNull('l.deleted_at');
    if (q.search?.trim()) {
      const t = `%${q.search.trim()}%`;
      qb.where((sub) => sub.whereILike('sv.site_visit_code', t).orWhereILike('l.lead_code', t).orWhereILike('cu.first_name', t).orWhereILike('cu.last_name', t).orWhereILike('p.name', t));
    }
    if (q.status !== 'all') qb.where('sv.status', q.status);
    if (q.executive_id) qb.where('sv.assigned_sales_executive', q.executive_id);
    if (q.project_id) qb.where('sv.project_id', q.project_id);
    if (q.date_from) qb.where('sv.scheduled_date', '>=', q.date_from);
    if (q.date_to) qb.where('sv.scheduled_date', '<=', q.date_to);
    if (q.preset === 'requested') qb.where('sv.status', 'requested');
    else if (q.preset === 'today') qb.whereRaw(`sv.scheduled_date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date`);
    else if (q.preset === 'upcoming_7_days') qb.whereRaw(`sv.scheduled_date BETWEEN (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 1 AND (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 7`);
    else if (q.preset === 'completed') qb.where('sv.status', 'completed');
    else if (q.preset === 'cancelled') qb.where('sv.status', 'cancelled');
    else if (q.preset === 'rescheduled') qb.where('sv.reschedule_count', '>', 0);
    else if (q.preset === 'missing_feedback') qb.where('sv.status', 'completed').where((sub) => sub.whereNull('sv.feedback').orWhereRaw(`TRIM(COALESCE(sv.feedback, '')) = ''`));
    if (q.rescheduled_only) qb.where('sv.reschedule_count', '>', 0);
    if (q.feedback_filter === 'with_feedback') qb.whereNotNull('sv.feedback').whereRaw(`TRIM(sv.feedback) <> ''`);
    else if (q.feedback_filter === 'missing_feedback') qb.where('sv.status', 'completed').where((sub) => sub.whereNull('sv.feedback').orWhereRaw(`TRIM(COALESCE(sv.feedback, '')) = ''`));
  };

  const kpi = await db('site_visits as sv').join('leads as l', 'l.id', 'sv.lead_id').where('l.city_id', scope.cityId).whereNull('l.deleted_at').select(
    db.raw('COUNT(*)::int as total'),
    db.raw(`COUNT(*) FILTER (WHERE sv.status = 'requested')::int as requested_count`),
    db.raw(`COUNT(*) FILTER (WHERE sv.status = 'scheduled')::int as scheduled`),
    db.raw(`COUNT(*) FILTER (WHERE sv.status = 'completed')::int as completed`),
    db.raw(`COUNT(*) FILTER (WHERE sv.status = 'cancelled')::int as cancelled`),
    db.raw(`COUNT(*) FILTER (WHERE sv.scheduled_date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date)::int as today_count`),
    db.raw(`COUNT(*) FILTER (WHERE COALESCE(sv.reschedule_count, 0) > 0)::int as rescheduled_count`),
    db.raw(`COUNT(*) FILTER (WHERE sv.status = 'completed' AND TRIM(COALESCE(sv.feedback, '')) = '')::int as feedback_pending_count`),
  ).first();

  const countQb = db('site_visits as sv').join('leads as l', 'l.id', 'sv.lead_id').join('customers as cu', 'cu.id', 'l.customer_id').join('projects as p', 'p.id', 'sv.project_id');
  apply(countQb);
  const total = num((await countQb.count<{ count: string }[]>('sv.id as count').first())?.count);

  const listQb = db('site_visits as sv')
    .join('leads as l', 'l.id', 'sv.lead_id')
    .join('customers as cu', 'cu.id', 'l.customer_id')
    .join('projects as p', 'p.id', 'sv.project_id')
    .leftJoin('users as u', 'u.id', 'sv.assigned_sales_executive');
  apply(listQb);
  listQb.select('sv.id', 'sv.site_visit_code', 'sv.scheduled_date', 'sv.scheduled_time', 'sv.status', 'sv.reschedule_count', 'sv.reschedule_reason', 'sv.feedback', 'sv.visit_mode', 'l.id as lead_id', 'l.lead_code', 'cu.first_name as cf', 'cu.last_name as cl', 'cu.mobile', 'p.id as pid', 'p.name as pname', 'u.id as eid', 'u.first_name as ef', 'u.last_name as el').orderBy('sv.scheduled_date', 'desc').orderBy('sv.id', 'desc');
  if (exportAll) listQb.limit(5000);
  else listQb.limit(q.limit).offset((q.page - 1) * q.limit);

  const rows = await listQb;
  return {
    data: rows.map((r) => ({
      id: num(r.id),
      site_visit_code: String(r.site_visit_code),
      scheduled_date: toDateStr(r.scheduled_date),
      scheduled_time: r.scheduled_time ? String(r.scheduled_time).slice(0, 5) : null,
      status: String(r.status),
      visit_mode: r.visit_mode ? String(r.visit_mode) : null,
      reschedule_count: num(r.reschedule_count),
      reschedule_reason: r.reschedule_reason ? String(r.reschedule_reason) : null,
      feedback: r.feedback ? String(r.feedback) : null,
      lead: { id: num(r.lead_id), lead_code: String(r.lead_code) },
      customer: { name: fullName(r.cf, r.cl), mobile: maskMobileNumber(r.mobile) },
      project: { id: num(r.pid), name: String(r.pname) },
      executive: r.eid ? { id: num(r.eid), name: fullName(r.ef, r.el) } : null,
    })),
    kpis: {
      total: num(kpi?.total),
      requested_count: num(kpi?.requested_count),
      scheduled: num(kpi?.scheduled),
      completed: num(kpi?.completed),
      cancelled: num(kpi?.cancelled),
      today_count: num(kpi?.today_count),
      rescheduled_count: num(kpi?.rescheduled_count),
      feedback_pending_count: num(kpi?.feedback_pending_count),
    },
    pagination: { current_page: q.page, per_page: q.limit, total, total_pages: Math.max(1, Math.ceil(total / q.limit)) },
  };
}

export async function salesManagerSiteVisitsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('sales_manager')];

  app.get('/', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) =>
    sendSuccess(reply, await listSmSiteVisits(await getSmScopeFromRequest(req), parseOrThrow(listQuery, req.query ?? {})), 'Site visits retrieved'));

  app.get('/filters', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const [execs, projects] = await Promise.all([
      db('users').where({ city_id: scope.cityId, role_slug: 'sales_executive', status: 'active' }).whereNull('deleted_at').select('id', 'first_name', 'last_name').orderBy('first_name', 'asc'),
      db('projects').where({ city_id: scope.cityId }).whereNull('deleted_at').select('id', 'name').orderBy('name', 'asc'),
    ]);
    return sendSuccess(reply, {
      executives: execs.map((e) => ({ id: num(e.id), name: fullName(e.first_name, e.last_name) })),
      projects: projects.map((p) => ({ id: num(p.id), name: String(p.name) })),
    }, 'Filters retrieved');
  });

  app.get('/export', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { data } = await listSmSiteVisits(scope, parseOrThrow(listQuery, req.query ?? {}), true);
    const buffer = buildSmXlsx('Site Visits', ['Code', 'Lead', 'Customer', 'Mobile', 'Project', 'Executive', 'Date', 'Time', 'Status'], data.map((d) => [d.site_visit_code, d.lead.lead_code, d.customer.name, d.customer.mobile, d.project.name, d.executive?.name ?? 'Unassigned', d.scheduled_date, d.scheduled_time ?? '', d.status]));
    const fileName = `SalesSiteVisits_${scope.cityName.replace(/[^A-Za-z0-9_-]/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    return reply.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').header('Content-Disposition', `attachment; filename="${fileName}"`).send(buffer);
  });

  app.get('/:id', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { id } = parseOrThrow(idParam, req.params);
    const r = await db('site_visits as sv')
      .join('leads as l', 'l.id', 'sv.lead_id')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .join('projects as p', 'p.id', 'sv.project_id')
      .leftJoin('users as u', 'u.id', 'sv.assigned_sales_executive')
      .where('sv.id', id)
      .select('sv.*', 'l.city_id as lead_city_id', 'l.lead_code', 'cu.first_name as cf', 'cu.last_name as cl', 'cu.mobile', 'cu.email', 'p.name as pname', 'p.location as ploc', 'u.first_name as ef', 'u.last_name as el')
      .first();
    if (!r) throw new NotFoundError('Site visit not found');
    if (num(r.lead_city_id) !== scope.cityId) throw new ForbiddenError('Site visit is outside your city');
    return sendSuccess(reply, {
      id: num(r.id),
      site_visit_code: String(r.site_visit_code),
      scheduled_date: toDateStr(r.scheduled_date),
      scheduled_time: r.scheduled_time ? String(r.scheduled_time).slice(0, 5) : null,
      status: String(r.status),
      reschedule_count: num(r.reschedule_count),
      feedback: r.feedback ? String(r.feedback) : null,
      cancellation_reason: r.cancellation_reason ? String(r.cancellation_reason) : null,
      lead: { id: num(r.lead_id), lead_code: String(r.lead_code) },
      customer: { name: fullName(r.cf, r.cl), mobile: String(r.mobile ?? ''), email: r.email ? String(r.email) : null },
      project: { id: num(r.project_id), name: String(r.pname), location: r.ploc ? String(r.ploc) : null },
      executive: r.assigned_sales_executive ? { id: num(r.assigned_sales_executive), name: fullName(r.ef, r.el) } : null,
    }, 'Site visit detail retrieved');
  });

  app.post('/:id/approve', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { id } = parseOrThrow(idParam, req.params);
    const body = parseOrThrow(approveSchema, req.body ?? {});
    const meta = getSmAuditMeta(req);
    const res = await withTransaction(async (trx) => {
      const sv = await trx('site_visits as sv')
        .join('leads as l', 'l.id', 'sv.lead_id')
        .where('sv.id', id)
        .select('sv.*', 'l.city_id as lead_city_id', 'l.status as lead_status')
        .first();
      if (!sv) throw new NotFoundError('Site visit not found');
      if (num(sv.lead_city_id) !== scope.cityId) throw new ForbiddenError('Site visit is outside your city');
      if (String(sv.status) !== 'requested') {
        throw new ConflictError(`Only requested site visits can be approved (current: ${String(sv.status)}).`);
      }
      const exec = await trx('users')
        .where({ id: body.assigned_sales_executive, city_id: scope.cityId, role_slug: 'sales_executive', status: 'active' })
        .whereNull('deleted_at')
        .first();
      if (!exec) throw new NotFoundError('Active Sales Executive not found in your city');

      const nextDate = body.scheduled_date ?? toDateStr(sv.scheduled_date);
      const nextTime = body.scheduled_time ?? (sv.scheduled_time ? String(sv.scheduled_time).slice(0, 8) : null);

      await trx('site_visits').where({ id }).update({
        status: 'scheduled',
        assigned_sales_executive: body.assigned_sales_executive,
        scheduled_date: nextDate,
        scheduled_time: nextTime,
        updated_at: trx.fn.now(),
      });

      await trx('site_visit_status_history').insert({
        site_visit_id: id,
        from_status: 'requested',
        to_status: 'scheduled',
        changed_by: scope.managerId,
        notes: body.notes ?? `Approved and assigned to ${fullName(exec.first_name, exec.last_name)} by Sales Manager`,
      });

      const protectedLeadStatuses = new Set(['booking_completed', 'booking_verified', 'commission_received', 'partner_paid']);
      const leadUpdate: Record<string, unknown> = {
        assignment_queue: 'sales',
        current_assigned_to: body.assigned_sales_executive,
        updated_at: trx.fn.now(),
      };
      if (!protectedLeadStatuses.has(String(sv.lead_status))) {
        leadUpdate.status = 'site_visit_scheduled';
      }
      await trx('leads').where({ id: sv.lead_id }).update(leadUpdate);

      await trx('notifications').insert({
        user_id: body.assigned_sales_executive,
        recipient_type: 'user',
        recipient_id: body.assigned_sales_executive,
        channel: 'in_app',
        type: 'site_visit_scheduled',
        title: `Site visit ${String(sv.site_visit_code)} confirmed & assigned`,
        message: body.notes ?? `Scheduled for ${nextDate}${nextTime ? ` at ${nextTime.slice(0, 5)}` : ''}.`,
        reference_type: 'site_visit',
        reference_id: id,
        is_read: false,
      });

      await logAudit({
        user_type: 'user',
        user_id: scope.managerId,
        entity_type: 'site_visit',
        entity_id: id,
        entity_label: String(sv.site_visit_code),
        city_id: scope.cityId,
        action: 'approve',
        old_value: { status: 'requested', assigned_sales_executive: sv.assigned_sales_executive },
        new_value: { status: 'scheduled', assigned_sales_executive: body.assigned_sales_executive, scheduled_date: nextDate, scheduled_time: nextTime },
        ip_address: meta.ipAddress,
        user_agent: meta.userAgent,
      }, trx);

      return { id, status: 'scheduled', message: `Site visit ${String(sv.site_visit_code)} approved and assigned.` };
    });
    try { await cacheInvalidatePattern(`sm:dash:${scope.cityId}:*`); } catch { /* non-fatal */ }
    return sendSuccess(reply, res, res.message);
  });

  app.patch('/:id/reassign', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { id } = parseOrThrow(idParam, req.params);
    const body = parseOrThrow(reassignSchema, req.body ?? {});
    const meta = getSmAuditMeta(req);
    const res = await withTransaction(async (trx) => {
      const sv = await trx('site_visits as sv').join('leads as l', 'l.id', 'sv.lead_id').where('sv.id', id).select('sv.*', 'l.city_id as lead_city_id').first();
      if (!sv) throw new NotFoundError('Site visit not found');
      if (num(sv.lead_city_id) !== scope.cityId) throw new ForbiddenError('Site visit is outside your city');
      if (!['requested', 'scheduled'].includes(String(sv.status))) throw new ConflictError('Only requested or scheduled site visits can be reassigned.');
      const target = await trx('users').where({ id: body.assigned_sales_executive, city_id: scope.cityId, role_slug: 'sales_executive', status: 'active' }).whereNull('deleted_at').first();
      if (!target) throw new NotFoundError('Active Sales Executive not found in your city');
      await trx('site_visits').where({ id }).update({ assigned_sales_executive: body.assigned_sales_executive, reassigned_by: scope.managerId, reassigned_at: new Date(), reassignment_reason: body.reason, updated_at: trx.fn.now() });
      await trx('notifications').insert({ user_id: body.assigned_sales_executive, recipient_type: 'user', recipient_id: body.assigned_sales_executive, channel: 'in_app', type: 'site_visit_scheduled', title: `Site visit ${String(sv.site_visit_code)} assigned to you`, message: body.reason, reference_type: 'site_visit', reference_id: id, is_read: false });
      await logAudit({ user_type: 'user', user_id: scope.managerId, entity_type: 'site_visit', entity_id: id, entity_label: String(sv.site_visit_code), city_id: scope.cityId, action: 'reassign', old_value: { assigned_sales_executive: sv.assigned_sales_executive }, new_value: { assigned_sales_executive: body.assigned_sales_executive, reason: body.reason }, ip_address: meta.ipAddress, user_agent: meta.userAgent }, trx);
      return { id, message: 'Site visit reassigned.' };
    });
    try { await cacheInvalidatePattern(`sm:dash:${scope.cityId}:*`); } catch { /* non-fatal */ }
    return sendSuccess(reply, res, res.message);
  });

  app.post('/:id/cancel', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { id } = parseOrThrow(idParam, req.params);
    const body = parseOrThrow(cancelSchema, req.body ?? {});
    const meta = getSmAuditMeta(req);
    const res = await withTransaction(async (trx) => {
      const sv = await trx('site_visits as sv').join('leads as l', 'l.id', 'sv.lead_id').where('sv.id', id).select('sv.*', 'l.city_id as lead_city_id').first();
      if (!sv) throw new NotFoundError('Site visit not found');
      if (num(sv.lead_city_id) !== scope.cityId) throw new ForbiddenError('Site visit is outside your city');
      if (!['requested', 'scheduled'].includes(String(sv.status))) throw new ConflictError('Only requested or scheduled site visits can be cancelled.');
      await trx('site_visits').where({ id }).update({ status: 'cancelled', cancelled_by: scope.managerId, cancelled_at: new Date(), cancellation_reason: body.reason, updated_at: trx.fn.now() });
      await trx('site_visit_status_history').insert({
        site_visit_id: id,
        from_status: String(sv.status),
        to_status: 'cancelled',
        changed_by: scope.managerId,
        notes: body.reason,
      });
      await logAudit({ user_type: 'user', user_id: scope.managerId, entity_type: 'site_visit', entity_id: id, entity_label: String(sv.site_visit_code), city_id: scope.cityId, action: 'cancel', old_value: { status: sv.status }, new_value: { status: 'cancelled', reason: body.reason }, ip_address: meta.ipAddress, user_agent: meta.userAgent }, trx);
      return { id, message: 'Site visit cancelled.' };
    });
    try { await cacheInvalidatePattern(`sm:dash:${scope.cityId}:*`); } catch { /* non-fatal */ }
    return sendSuccess(reply, res, res.message);
  });
}
