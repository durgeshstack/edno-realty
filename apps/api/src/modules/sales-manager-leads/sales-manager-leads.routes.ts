import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db, withTransaction } from '../../core/database/index.js';
import { emailService } from '../../core/email/index.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../core/errors/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import {
  computeFollowupDue,
  computeSlaStatus,
  formatCallDuration,
  maskMobileNumber,
} from '../cc-manager-leads/cc-manager-leads.repository.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  buildSmXlsx,
  getSmAuditMeta,
  getSmScopeFromRequest,
  type SmScope,
} from '../sales-manager-dashboard/sales-manager-scope.js';

const SM_OVERRIDE_STATUSES = [
  'assigned',
  'first_call_completed',
  'interested',
  'follow_up',
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'not_interested',
  'lost',
  'cancelled',
  'invalid',
] as const;

const SM_OVERRIDE_STATUS_SET = new Set<string>(SM_OVERRIDE_STATUSES);
const SOURCE_DISPLAY: Record<string, string> = {
  partner: 'Partner',
  customer_portal: 'Customer Portal',
  company_customer: 'Company',
  marketing: 'Marketing',
  walk_in: 'Walk-in',
};

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });
const listQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.string().trim().optional().default('all'),
  assignment: z.enum(['assigned', 'unassigned', 'all']).optional().default('all'),
  assigned_to: z.coerce.number().int().positive().optional(),
  sla: z.enum(['breached', 'at_risk', 'on_track', 'all']).optional().default('all'),
  source: z.string().trim().optional().default('all'),
  project_id: z.coerce.number().int().positive().optional(),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});
const assignSchema = z.object({
  assigned_to: z.coerce.number().int().positive(),
  reason: z.string().trim().max(500).optional(),
});
const reassignSchema = z.object({
  assigned_to: z.coerce.number().int().positive(),
  reason: z.string().trim().min(10).max(500),
});
const bulkAssignSchema = z.object({
  lead_ids: z.array(z.coerce.number().int().positive()).min(1).max(50),
  assigned_to: z.coerce.number().int().positive(),
  reason: z.string().trim().max(500).optional(),
});
const statusSchema = z.object({
  status: z.string().trim().min(2).max(50),
  reason: z.string().trim().min(10).max(500),
});
const escalateSchema = z.object({
  reason: z.string().trim().min(10).max(500),
});

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}
function toIso(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}
function fullName(f: unknown, l: unknown, fallback = 'Customer'): string {
  return `${String(f ?? '')} ${String(l ?? '')}`.trim() || fallback;
}

async function assertCitySalesLead(leadId: number, cityId: number, trx = db) {
  const lead = await trx('leads').where({ id: leadId }).whereNull('deleted_at').first();
  if (!lead) throw new NotFoundError('Lead not found');
  if (Number(lead.city_id) !== cityId || String(lead.assignment_queue) !== 'sales') {
    throw new ForbiddenError('Lead is outside your city sales queue');
  }
  return lead;
}

async function assertCitySalesExec(execId: number, cityId: number, trx = db) {
  const exec = await trx('users')
    .where({ id: execId, city_id: cityId, role_slug: 'sales_executive', status: 'active' })
    .whereNull('deleted_at')
    .first();
  if (!exec) throw new NotFoundError('Active Sales Executive not found in your city');
  return exec;
}

async function invalidateSmCache(cityId: number) {
  try {
    await cacheInvalidatePattern(`sm:dash:${cityId}:*`);
  } catch {
    // Non-fatal
  }
}

async function listSmLeads(scope: SmScope, query: z.infer<typeof listQuerySchema>, exportAll = false) {
  const latestAssign = db('lead_assignments as la1')
    .distinctOn('la1.lead_id')
    .select('la1.lead_id', 'la1.action_deadline', 'la1.sla_breached')
    .orderBy('la1.lead_id', 'asc')
    .orderBy('la1.created_at', 'desc')
    .as('la');
  const nextFu = db('lead_followups as lf1')
    .whereNull('lf1.outcome')
    .whereNotNull('lf1.next_followup_at')
    .groupBy('lf1.lead_id')
    .select('lf1.lead_id', db.raw('MIN(lf1.next_followup_at) as next_followup_at'))
    .as('nf');

  const apply = (qb: ReturnType<typeof db>) => {
    qb.where({ 'l.city_id': scope.cityId, 'l.assignment_queue': 'sales' }).whereNull('l.deleted_at');
    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`;
      qb.where((sub) => sub.whereILike('l.lead_code', term).orWhereILike('cu.first_name', term).orWhereILike('cu.last_name', term).orWhereILike('cu.mobile', term));
    }
    if (query.status !== 'all') qb.where('l.status', query.status);
    if (query.assignment === 'assigned') qb.whereNotNull('l.current_assigned_to');
    else if (query.assignment === 'unassigned') qb.whereNull('l.current_assigned_to');
    if (query.assigned_to) qb.where('l.current_assigned_to', query.assigned_to);
    if (query.source !== 'all') qb.where('l.source', query.source);
    if (query.project_id) qb.where('l.project_id', query.project_id);
    if (query.date_from) qb.where('l.created_at', '>=', `${query.date_from}T00:00:00.000Z`);
    if (query.date_to) qb.where('l.created_at', '<=', `${query.date_to}T23:59:59.999Z`);
    if (query.sla === 'breached') qb.where((sub) => sub.where('la.sla_breached', true).orWhereRaw('la.action_deadline < NOW()'));
  };

  const kpiRow = await db('leads as l')
    .leftJoin(latestAssign, 'la.lead_id', 'l.id')
    .where({ 'l.city_id': scope.cityId, 'l.assignment_queue': 'sales' })
    .whereNull('l.deleted_at')
    .select(
      db.raw('COUNT(*)::int as total'),
      db.raw('COUNT(*) FILTER (WHERE l.current_assigned_to IS NULL)::int as unassigned'),
      db.raw('COUNT(*) FILTER (WHERE l.current_assigned_to IS NOT NULL)::int as assigned'),
      db.raw(`COUNT(*) FILTER (WHERE COALESCE(la.sla_breached, FALSE) = TRUE OR la.action_deadline < NOW())::int as sla_breached`),
      db.raw(`COUNT(*) FILTER (WHERE l.status IN ('site_visit_scheduled','site_visit_completed'))::int as in_site_visit`),
      db.raw(`COUNT(*) FILTER (WHERE l.status IN ('booking_completed','booking_verified'))::int as booked`),
    )
    .first();

  const countQb = db('leads as l').join('customers as cu', 'cu.id', 'l.customer_id').leftJoin(latestAssign, 'la.lead_id', 'l.id');
  apply(countQb);
  const total = num((await countQb.count<{ count: string }[]>('l.id as count').first())?.count);

  const listQb = db('leads as l')
    .join('customers as cu', 'cu.id', 'l.customer_id')
    .leftJoin('projects as p', 'p.id', 'l.project_id')
    .leftJoin('users as u', 'u.id', 'l.current_assigned_to')
    .leftJoin(latestAssign, 'la.lead_id', 'l.id')
    .leftJoin(nextFu, 'nf.lead_id', 'l.id');
  apply(listQb);
  listQb
    .select(
      'l.id', 'l.lead_code', 'l.status', 'l.source', 'l.created_at',
      'cu.first_name as cf', 'cu.last_name as cl', 'cu.mobile',
      'p.id as project_id', 'p.name as project_name',
      'u.id as exec_id', 'u.employee_code as exec_code', 'u.first_name as ef', 'u.last_name as el',
      'la.action_deadline', 'la.sla_breached', 'nf.next_followup_at',
    )
    .orderBy('l.created_at', 'desc');
  if (exportAll) listQb.limit(5000);
  else listQb.limit(query.limit).offset((query.page - 1) * query.limit);

  const rows = await listQb;
  const nowMs = Date.now();
  return {
    data: rows.map((r) => {
      const dl = toIso(r.action_deadline);
      const nf = toIso(r.next_followup_at);
      return {
        id: num(r.id),
        lead_code: String(r.lead_code),
        status: String(r.status),
        status_display: String(r.status).replace(/_/g, ' '),
        source: String(r.source ?? ''),
        source_display: SOURCE_DISPLAY[String(r.source)] ?? String(r.source ?? ''),
        customer: { name: fullName(r.cf, r.cl), mobile: maskMobileNumber(r.mobile) },
        project: r.project_id ? { id: num(r.project_id), name: String(r.project_name) } : null,
        assigned_to: r.exec_id ? { id: num(r.exec_id), employee_code: String(r.exec_code ?? ''), name: fullName(r.ef, r.el, 'Exec') } : null,
        sla: { status: computeSlaStatus(Boolean(r.sla_breached), dl, String(r.status), nowMs), deadline: dl, breached: Boolean(r.sla_breached) },
        next_followup_at: nf,
        followup_due: computeFollowupDue(nf, nowMs),
        created_at: toIso(r.created_at) ?? new Date().toISOString(),
      };
    }),
    kpis: {
      total: num(kpiRow?.total),
      unassigned: num(kpiRow?.unassigned),
      assigned: num(kpiRow?.assigned),
      sla_breached: num(kpiRow?.sla_breached),
      in_site_visit: num(kpiRow?.in_site_visit),
      booked: num(kpiRow?.booked),
    },
    pagination: { current_page: query.page, per_page: query.limit, total, total_pages: Math.max(1, Math.ceil(total / query.limit)) },
  };
}

export async function salesManagerLeadsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('sales_manager')];

  app.get('/', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    return sendSuccess(reply, await listSmLeads(scope, parseOrThrow(listQuerySchema, req.query ?? {})), 'Sales queue leads retrieved');
  });

  app.get('/filters', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const projects = await db('leads as l').join('projects as p', 'p.id', 'l.project_id').where({ 'l.city_id': scope.cityId, 'l.assignment_queue': 'sales' }).whereNull('l.deleted_at').distinct('p.id', 'p.name').orderBy('p.name', 'asc');
    return sendSuccess(reply, {
      statuses: SM_OVERRIDE_STATUSES.map((v) => ({ value: v, label: v.replace(/_/g, ' ') })),
      sources: Object.entries(SOURCE_DISPLAY).map(([value, label]) => ({ value, label })),
      projects: projects.map((p) => ({ id: num(p.id), name: String(p.name) })),
    }, 'Filters retrieved');
  });

  app.get('/team-executives', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const execs = await db('users').where({ city_id: scope.cityId, role_slug: 'sales_executive', status: 'active' }).whereNull('deleted_at').orderBy('first_name', 'asc').select('id', 'employee_code', 'first_name', 'last_name');
    const counts = await db('leads').where({ city_id: scope.cityId, assignment_queue: 'sales' }).whereNull('deleted_at').whereNotNull('current_assigned_to').groupBy('current_assigned_to').select('current_assigned_to as id', db.raw('COUNT(*)::int as cnt'));
    const cm = new Map(counts.map((c) => [num(c.id), num(c.cnt)]));
    return sendSuccess(reply, {
      executives: execs.map((e) => ({ id: num(e.id), employee_code: String(e.employee_code ?? ''), name: fullName(e.first_name, e.last_name, 'Exec'), active_leads: cm.get(num(e.id)) ?? 0 })),
    }, 'Sales executives retrieved');
  });

  app.get('/export', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { data } = await listSmLeads(scope, parseOrThrow(listQuerySchema, req.query ?? {}), true);
    const buffer = buildSmXlsx(
      'Sales Leads',
      ['Lead Code', 'Customer', 'Mobile', 'Project', 'Source', 'Assigned To', 'Status', 'SLA', 'Created'],
      data.map((d) => [d.lead_code, d.customer.name, d.customer.mobile, d.project?.name ?? '', d.source_display, d.assigned_to?.name ?? 'Unassigned', d.status_display, d.sla.status, d.created_at.slice(0, 16)]),
    );
    const fileName = `SalesLeads_${scope.cityName.replace(/[^A-Za-z0-9_-]/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    await logAudit({ user_type: 'user', user_id: scope.managerId, entity_type: 'report_export', entity_id: scope.managerId, entity_label: fileName, city_id: scope.cityId, action: 'export', old_value: null, new_value: { row_count: data.length }, ip_address: getSmAuditMeta(req).ipAddress, user_agent: getSmAuditMeta(req).userAgent });
    return reply.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').header('Content-Disposition', `attachment; filename="${fileName}"`).send(buffer);
  });

  app.post('/bulk-assign', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const body = parseOrThrow(bulkAssignSchema, req.body ?? {});
    const meta = getSmAuditMeta(req);
    const res = await withTransaction(async (trx) => {
      const exec = await assertCitySalesExec(body.assigned_to, scope.cityId, trx);
      let assigned = 0;
      const skipped: Array<{ lead_id: number; reason: string }> = [];
      for (const leadId of body.lead_ids) {
        const lead = await trx('leads').where({ id: leadId, city_id: scope.cityId, assignment_queue: 'sales' }).whereNull('deleted_at').first();
        if (!lead) { skipped.push({ lead_id: leadId, reason: 'Not in city sales queue' }); continue; }
        await trx('leads').where({ id: leadId }).update({ current_assigned_to: body.assigned_to, status: lead.status === 'new' ? 'assigned' : lead.status, updated_at: trx.fn.now() });
        await trx('lead_assignments').insert({ lead_id: leadId, assigned_to: body.assigned_to, assigned_by: scope.managerId, assignment_type: 'sales_bulk_assign', action_deadline: new Date(Date.now() + 3600_000) });
        assigned++;
      }
      await logAudit({ user_type: 'user', user_id: scope.managerId, entity_type: 'lead', entity_id: body.assigned_to, entity_label: `Bulk assign (${assigned})`, city_id: scope.cityId, action: 'bulk_assign', old_value: null, new_value: { assigned_to: body.assigned_to, exec_name: fullName(exec.first_name, exec.last_name), assigned, skipped }, ip_address: meta.ipAddress, user_agent: meta.userAgent }, trx);
      return { assigned_count: assigned, skipped, message: `Assigned ${assigned} lead(s).` };
    });
    await invalidateSmCache(scope.cityId);
    return sendSuccess(reply, res, res.message);
  });

  app.post('/auto-assign', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const meta = getSmAuditMeta(req);
    const res = await withTransaction(async (trx) => {
      const execs = await trx('users')
        .where({ city_id: scope.cityId, role_slug: 'sales_executive', status: 'active' })
        .whereNull('deleted_at')
        .orderBy('id', 'asc')
        .select('id', 'first_name', 'last_name');
      if (execs.length === 0) throw new ConflictError('No active Sales Executives available in your city.');

      const unassigned = await trx('leads')
        .where({ city_id: scope.cityId, assignment_queue: 'sales' })
        .whereNull('current_assigned_to')
        .whereNull('deleted_at')
        .orderBy('created_at', 'asc')
        .limit(50)
        .select('id', 'lead_code', 'status');
      if (unassigned.length === 0) return { assigned_count: 0, message: 'No unassigned leads in the sales queue.' };

      const loads = await trx('leads')
        .where({ city_id: scope.cityId, assignment_queue: 'sales' })
        .whereNull('deleted_at')
        .whereNotNull('current_assigned_to')
        .groupBy('current_assigned_to')
        .select('current_assigned_to as id', db.raw('COUNT(*)::int as cnt'));
      const loadMap = new Map(execs.map((e) => [num(e.id), 0]));
      for (const l of loads) {
        if (loadMap.has(num(l.id))) loadMap.set(num(l.id), num(l.cnt));
      }

      for (const lead of unassigned) {
        let bestExec = execs[0]!;
        let bestLoad = loadMap.get(num(bestExec.id)) ?? 0;
        for (const e of execs) {
          const cur = loadMap.get(num(e.id)) ?? 0;
          if (cur < bestLoad) {
            bestExec = e;
            bestLoad = cur;
          }
        }
        const execId = num(bestExec.id);
        await trx('leads').where({ id: lead.id }).update({
          current_assigned_to: execId,
          status: lead.status === 'new' ? 'assigned' : lead.status,
          updated_at: trx.fn.now(),
        });
        await trx('lead_assignments').insert({
          lead_id: lead.id,
          assigned_to: execId,
          assigned_by: scope.managerId,
          assignment_type: 'sales_auto_assign',
          action_deadline: new Date(Date.now() + 3600_000),
        });
        loadMap.set(execId, bestLoad + 1);
      }

      await logAudit({
        user_type: 'user',
        user_id: scope.managerId,
        entity_type: 'lead',
        entity_id: scope.managerId,
        entity_label: `Auto-assign (${unassigned.length})`,
        city_id: scope.cityId,
        action: 'auto_assign',
        old_value: null,
        new_value: { assigned_count: unassigned.length, exec_pool: execs.length },
        ip_address: meta.ipAddress,
        user_agent: meta.userAgent,
      }, trx);
      return { assigned_count: unassigned.length, message: `Auto-assigned ${unassigned.length} lead(s) across ${execs.length} executive(s).` };
    });
    await invalidateSmCache(scope.cityId);
    return sendSuccess(reply, res, res.message);
  });

  app.get('/:id', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { id } = parseOrThrow(idParamSchema, req.params);
    await assertCitySalesLead(id, scope.cityId);
    const r = await db('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .leftJoin('builders as b', 'b.id', 'p.builder_id')
      .leftJoin('users as u', 'u.id', 'l.current_assigned_to')
      .where('l.id', id)
      .select('l.id', 'l.lead_code', 'l.status', 'l.source', 'l.source_referral_code', 'l.notes', 'l.created_at', 'l.updated_at', 'cu.id as cid', 'cu.first_name as cf', 'cu.last_name as cl', 'cu.mobile', 'cu.email', 'p.id as pid', 'p.name as pname', 'p.location as ploc', 'b.name as bname', 'u.id as eid', 'u.employee_code as ecode', 'u.first_name as ef', 'u.last_name as el')
      .first();
    if (!r) throw new NotFoundError('Lead not found');
    const [calls, fus, visits, bookings, timeline, assignments] = await Promise.all([
      db('communications').where({ entity_type: 'lead', entity_id: id, channel: 'call' }).orderBy('created_at', 'desc').select('id', 'status', 'content', 'duration', 'created_at'),
      db('lead_followups').where({ lead_id: id }).orderBy('created_at', 'desc').select('id', 'type', 'outcome', 'notes', 'next_followup_at', 'created_at'),
      db('site_visits').where({ lead_id: id }).orderBy('created_at', 'desc').select('id', 'site_visit_code', 'scheduled_date', 'scheduled_time', 'status', 'feedback'),
      db('bookings').where({ lead_id: id }).orderBy('created_at', 'desc').select('id', 'booking_code', 'status', 'booking_date', 'booking_amount', 'total_value', 'clawback_status'),
      db('lead_status_history').where({ lead_id: id }).orderBy('created_at', 'desc').select('from_status', 'to_status', 'notes', 'created_at'),
      db('lead_assignments as la')
        .leftJoin('users as ua', 'ua.id', 'la.assigned_to')
        .leftJoin('users as ub', 'ub.id', 'la.assigned_by')
        .where('la.lead_id', id)
        .orderBy('la.created_at', 'desc')
        .select('la.id', 'la.assignment_type', 'la.action_deadline', 'la.reassigned_at', 'la.reassign_reason', 'la.escalated_at', 'la.sla_breached', 'la.created_at', 'ua.first_name as af', 'ua.last_name as al', 'ub.first_name as bf', 'ub.last_name as bl'),
    ]);
    return sendSuccess(reply, {
      id: num(r.id),
      lead_code: String(r.lead_code),
      status: String(r.status),
      source: String(r.source ?? ''),
      source_display: SOURCE_DISPLAY[String(r.source)] ?? String(r.source ?? ''),
      source_referral_code: r.source_referral_code ? String(r.source_referral_code) : null,
      notes: r.notes ? String(r.notes) : null,
      customer: { id: num(r.cid), name: fullName(r.cf, r.cl), mobile: String(r.mobile ?? ''), email: r.email ? String(r.email) : null },
      project: r.pid ? { id: num(r.pid), name: String(r.pname), location: r.ploc ? String(r.ploc) : null, builder_name: r.bname ? String(r.bname) : null } : null,
      assigned_to: r.eid ? { id: num(r.eid), employee_code: String(r.ecode ?? ''), name: fullName(r.ef, r.el, 'Exec') } : null,
      calls: calls.map((c) => ({ id: num(c.id), status: c.status, content: c.content, duration_formatted: formatCallDuration(c.duration !== null ? num(c.duration) : null), created_at: toIso(c.created_at) })),
      followups: fus.map((f) => ({ id: num(f.id), type: f.type, outcome: f.outcome, notes: f.notes, next_followup_at: toIso(f.next_followup_at), created_at: toIso(f.created_at) })),
      site_visits: visits.map((v) => ({ id: num(v.id), site_visit_code: String(v.site_visit_code), scheduled_date: v.scheduled_date instanceof Date ? v.scheduled_date.toISOString().slice(0, 10) : String(v.scheduled_date).slice(0, 10), scheduled_time: v.scheduled_time ? String(v.scheduled_time).slice(0, 5) : null, status: String(v.status), feedback: v.feedback ? String(v.feedback) : null })),
      bookings: bookings.map((b) => ({ id: num(b.id), booking_code: String(b.booking_code), status: String(b.status), booking_date: b.booking_date instanceof Date ? b.booking_date.toISOString().slice(0, 10) : String(b.booking_date).slice(0, 10), booking_amount: num(b.booking_amount), total_value: num(b.total_value), clawback_status: b.clawback_status })),
      timeline: timeline.map((t) => ({ from_status: t.from_status, to_status: t.to_status, notes: t.notes, created_at: toIso(t.created_at) })),
      assignments: assignments.map((a) => ({
        id: num(a.id),
        assignment_type: String(a.assignment_type ?? ''),
        assigned_to_name: fullName(a.af, a.al, 'Unassigned'),
        assigned_by_name: fullName(a.bf, a.bl, 'System'),
        action_deadline: toIso(a.action_deadline),
        reassigned_at: toIso(a.reassigned_at),
        reassign_reason: a.reassign_reason ? String(a.reassign_reason) : null,
        escalated_at: toIso(a.escalated_at),
        sla_breached: Boolean(a.sla_breached),
        created_at: toIso(a.created_at),
      })),
    }, 'Lead detail retrieved');
  });

  app.patch('/:id/assign', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { id } = parseOrThrow(idParamSchema, req.params);
    const body = parseOrThrow(assignSchema, req.body ?? {});
    const meta = getSmAuditMeta(req);
    const res = await withTransaction(async (trx) => {
      const lead = await assertCitySalesLead(id, scope.cityId, trx);
      const exec = await assertCitySalesExec(body.assigned_to, scope.cityId, trx);
      await trx('leads').where({ id }).update({ current_assigned_to: body.assigned_to, status: lead.status === 'new' ? 'assigned' : lead.status, updated_at: trx.fn.now() });
      await trx('lead_assignments').insert({ lead_id: id, assigned_to: body.assigned_to, assigned_by: scope.managerId, assignment_type: 'sales_assign', action_deadline: new Date(Date.now() + 3600_000) });
      await trx('notifications').insert({ user_id: body.assigned_to, recipient_type: 'user', recipient_id: body.assigned_to, channel: 'in_app', type: 'lead_assigned', title: `Lead ${String(lead.lead_code)} assigned`, message: body.reason ?? 'Assigned by Sales Manager.', reference_type: 'lead', reference_id: id, is_read: false });
      await logAudit({ user_type: 'user', user_id: scope.managerId, entity_type: 'lead', entity_id: id, entity_label: String(lead.lead_code), city_id: scope.cityId, action: 'assign', old_value: { assigned_to: lead.current_assigned_to }, new_value: { assigned_to: body.assigned_to, exec_name: fullName(exec.first_name, exec.last_name) }, ip_address: meta.ipAddress, user_agent: meta.userAgent }, trx);
      return { id, message: 'Lead assigned to Sales Executive.' };
    });
    await invalidateSmCache(scope.cityId);
    return sendSuccess(reply, res, res.message);
  });

  app.patch('/:id/reassign', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { id } = parseOrThrow(idParamSchema, req.params);
    const body = parseOrThrow(reassignSchema, req.body ?? {});
    const meta = getSmAuditMeta(req);
    const res = await withTransaction(async (trx) => {
      const lead = await assertCitySalesLead(id, scope.cityId, trx);
      await assertCitySalesExec(body.assigned_to, scope.cityId, trx);
      if (num(lead.current_assigned_to) === body.assigned_to) throw new ConflictError('Lead is already assigned to this executive.');
      const prevId = lead.current_assigned_to ? num(lead.current_assigned_to) : null;
      await trx('leads').where({ id }).update({ current_assigned_to: body.assigned_to, updated_at: trx.fn.now() });
      await trx('lead_assignments').insert({ lead_id: id, assigned_to: body.assigned_to, assigned_by: scope.managerId, assignment_type: 'sales_reassign', reassign_reason: body.reason, reassigned_at: new Date(), action_deadline: new Date(Date.now() + 3600_000) });
      await trx('notifications').insert({ user_id: body.assigned_to, recipient_type: 'user', recipient_id: body.assigned_to, channel: 'in_app', type: 'lead_reassigned_in', title: `Lead ${String(lead.lead_code)} reassigned to you`, message: body.reason, reference_type: 'lead', reference_id: id, is_read: false });
      await logAudit({ user_type: 'user', user_id: scope.managerId, entity_type: 'lead', entity_id: id, entity_label: String(lead.lead_code), city_id: scope.cityId, action: 'reassign', old_value: { assigned_to: prevId }, new_value: { assigned_to: body.assigned_to, reason: body.reason }, ip_address: meta.ipAddress, user_agent: meta.userAgent }, trx);
      return { id, message: 'Lead reassigned.' };
    });
    await invalidateSmCache(scope.cityId);
    return sendSuccess(reply, res, res.message);
  });

  app.patch('/:id/status', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { id } = parseOrThrow(idParamSchema, req.params);
    const body = parseOrThrow(statusSchema, req.body ?? {});
    if (!SM_OVERRIDE_STATUS_SET.has(body.status)) {
      throw new BadRequestError('Sales Manager cannot set this status (finance/verification statuses are protected).');
    }
    const meta = getSmAuditMeta(req);
    const res = await withTransaction(async (trx) => {
      const lead = await assertCitySalesLead(id, scope.cityId, trx);
      await trx('leads').where({ id }).update({ status: body.status, updated_at: trx.fn.now() });
      await trx('lead_status_history').insert({ lead_id: id, from_status: String(lead.status), to_status: body.status, changed_by: scope.managerId, notes: body.reason });
      await logAudit({ user_type: 'user', user_id: scope.managerId, entity_type: 'lead', entity_id: id, entity_label: String(lead.lead_code), city_id: scope.cityId, action: 'status_change', old_value: { status: lead.status }, new_value: { status: body.status, reason: body.reason }, ip_address: meta.ipAddress, user_agent: meta.userAgent }, trx);
      return { id, message: 'Lead status overridden.' };
    });
    await invalidateSmCache(scope.cityId);
    return sendSuccess(reply, res, res.message);
  });

  app.post('/:id/escalate', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { id } = parseOrThrow(idParamSchema, req.params);
    const body = parseOrThrow(escalateSchema, req.body ?? {});
    const meta = getSmAuditMeta(req);
    const res = await withTransaction(async (trx) => {
      const lead = await assertCitySalesLead(id, scope.cityId, trx);
      const cityAdmin = await trx('users').where({ city_id: scope.cityId, role_slug: 'city_admin', status: 'active' }).whereNull('deleted_at').first();
      if (cityAdmin) {
        await trx('notifications').insert({ user_id: num(cityAdmin.id), recipient_type: 'user', recipient_id: num(cityAdmin.id), channel: 'in_app', type: 'lead_escalated', title: `Lead ${String(lead.lead_code)} escalated by Sales Manager`, message: body.reason, reference_type: 'lead', reference_id: id, is_read: false });
        if (cityAdmin.email) {
          await emailService.queueEmailSafe({ to: String(cityAdmin.email), subject: `Lead escalated: ${String(lead.lead_code)}`, text: body.reason, html: `<p>${body.reason}</p>` }).catch(() => undefined);
        }
      }
      await logAudit({ user_type: 'user', user_id: scope.managerId, entity_type: 'lead', entity_id: id, entity_label: String(lead.lead_code), city_id: scope.cityId, action: 'escalate', old_value: null, new_value: { escalated_to_role: 'city_admin', reason: body.reason }, ip_address: meta.ipAddress, user_agent: meta.userAgent }, trx);
      return { id, message: 'Lead escalated to City Admin.' };
    });
    await invalidateSmCache(scope.cityId);
    return sendSuccess(reply, res, res.message);
  });
}
