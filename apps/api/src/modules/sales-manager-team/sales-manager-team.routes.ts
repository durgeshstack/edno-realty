import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db, withTransaction } from '../../core/database/index.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { buildSmXlsx, getSmAuditMeta, getSmScopeFromRequest } from '../sales-manager-dashboard/sales-manager-scope.js';

const execIdParam = z.object({ executiveId: z.coerce.number().int().positive() });
const listQuery = z.object({
  scope: z.enum(['all', 'direct']).optional().default('all'),
});
const reassignAllSchema = z.object({
  target_executive_id: z.coerce.number().int().positive(),
  reason: z.string().trim().min(10).max(500),
});
const TERMINAL = ['lost', 'not_interested', 'cancelled', 'invalid', 'booking_verified', 'commission_received', 'partner_paid', 'duplicate'];

function num(v: unknown): number { return Number.isFinite(Number(v ?? 0)) ? Number(v ?? 0) : 0; }
function round1(v: number): number { return Math.round(v * 10) / 10; }
function pct(part: number, whole: number): number { return whole > 0 ? round1((part / whole) * 100) : 0; }
function fullName(f: unknown, l: unknown): string { return `${String(f ?? '')} ${String(l ?? '')}`.trim() || 'Executive'; }
function toDateStr(v: unknown): string { return v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '').slice(0, 10); }

async function getTeamRows(cityId: number, managerId: number, scopeMode: 'all' | 'direct' = 'all') {
  const execQb = db('users')
    .where({ city_id: cityId, role_slug: 'sales_executive' })
    .whereNull('deleted_at')
    .orderBy('first_name', 'asc')
    .select('id', 'employee_code', 'first_name', 'last_name', 'email', 'status', 'manager_id', 'last_login_at', 'created_at');
  if (scopeMode === 'direct') execQb.where('manager_id', managerId);
  const execs = await execQb;

  const [leads, assignments, svs, bks] = await Promise.all([
    db('leads')
      .where({ city_id: cityId, assignment_queue: 'sales' })
      .whereNull('deleted_at')
      .whereNotNull('current_assigned_to')
      .groupBy('current_assigned_to')
      .select(
        'current_assigned_to as id',
        db.raw('COUNT(*)::int as total'),
        db.raw(`COUNT(*) FILTER (WHERE status NOT IN (${TERMINAL.map((s) => `'${s}'`).join(',')}))::int as active`),
      ),
    db('lead_assignments as la')
      .join('leads as l', 'l.id', 'la.lead_id')
      .where('l.city_id', cityId)
      .whereNotNull('la.assigned_to')
      .groupBy('la.assigned_to')
      .select(
        'la.assigned_to as id',
        db.raw('COUNT(*)::int as total_assignments'),
        db.raw('COUNT(*) FILTER (WHERE COALESCE(la.sla_breached, FALSE) = TRUE)::int as sla_breached'),
        db.raw('COUNT(*) FILTER (WHERE la.escalated_at IS NOT NULL)::int as escalated'),
      ),
    db('site_visits as sv')
      .join('leads as l', 'l.id', 'sv.lead_id')
      .where('l.city_id', cityId)
      .groupBy('sv.assigned_sales_executive')
      .select(
        'sv.assigned_sales_executive as id',
        db.raw('COUNT(*)::int as total'),
        db.raw(`COUNT(*) FILTER (WHERE sv.status = 'completed')::int as completed`),
        db.raw(`COUNT(*) FILTER (WHERE sv.status = 'scheduled')::int as scheduled`),
      ),
    db('bookings as b')
      .join('projects as p', 'p.id', 'b.project_id')
      .where('p.city_id', cityId)
      .groupBy('b.sales_exec_id')
      .select(
        'b.sales_exec_id as id',
        db.raw('COUNT(*)::int as total'),
        db.raw(`COUNT(*) FILTER (WHERE b.status IN ('confirmed','crm_verified'))::int as confirmed`),
        db.raw(`COALESCE(SUM(b.total_value) FILTER (WHERE b.status IN ('confirmed','crm_verified')), 0)::numeric as revenue`),
      ),
  ]);

  const lm = new Map(leads.map((r) => [num(r.id), { total: num(r.total), active: num(r.active) }]));
  const am = new Map(assignments.map((r) => [num(r.id), { total: num(r.total_assignments), breached: num(r.sla_breached), escalated: num(r.escalated) }]));
  const svm = new Map(svs.map((r) => [num(r.id), { total: num(r.total), completed: num(r.completed), scheduled: num(r.scheduled) }]));
  const bkm = new Map(bks.map((r) => [num(r.id), { total: num(r.total), confirmed: num(r.confirmed), revenue: num(r.revenue) }]));

  return execs.map((e) => {
    const id = num(e.id);
    const l = lm.get(id) ?? { total: 0, active: 0 };
    const a = am.get(id) ?? { total: 0, breached: 0, escalated: 0 };
    const s = svm.get(id) ?? { total: 0, completed: 0, scheduled: 0 };
    const b = bkm.get(id) ?? { total: 0, confirmed: 0, revenue: 0 };
    const slaAdherence = a.total > 0 ? pct(a.total - a.breached, a.total) : 100;
    return {
      id,
      employee_code: String(e.employee_code ?? ''),
      name: fullName(e.first_name, e.last_name),
      email: String(e.email ?? ''),
      status: String(e.status),
      manager_id: e.manager_id ? num(e.manager_id) : null,
      is_direct_report: e.manager_id ? num(e.manager_id) === managerId : false,
      active_leads: l.active,
      total_leads: l.total,
      total_assignments: a.total,
      sla_breached_count: a.breached,
      escalated_count: a.escalated,
      sla_adherence_pct: slaAdherence,
      site_visits_total: s.total,
      site_visits_scheduled: s.scheduled,
      site_visits_completed: s.completed,
      sv_completion_pct: pct(s.completed, s.total),
      bookings_total: b.total,
      bookings_confirmed: b.confirmed,
      visit_to_booking_pct: pct(b.total, s.completed),
      lead_to_booking_pct: pct(b.total, l.total),
      revenue_confirmed: b.revenue,
      last_login_at: e.last_login_at instanceof Date ? e.last_login_at.toISOString() : e.last_login_at ? String(e.last_login_at) : null,
      joined_at: e.created_at instanceof Date ? e.created_at.toISOString() : String(e.created_at ?? ''),
    };
  });
}

export async function salesManagerTeamRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('sales_manager')];

  app.get('/', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const q = parseOrThrow(listQuery, req.query ?? {});
    const executives = await getTeamRows(scope.cityId, scope.managerId, q.scope);
    const directCount = executives.filter((e) => e.is_direct_report).length;
    const avgSla = executives.length > 0 ? round1(executives.reduce((s, e) => s + e.sla_adherence_pct, 0) / executives.length) : 100;
    return sendSuccess(reply, {
      executives,
      total: executives.length,
      summary: {
        direct_reports: directCount,
        total_active_leads: executives.reduce((s, e) => s + e.active_leads, 0),
        avg_sla_adherence_pct: avgSla,
        total_revenue_confirmed: executives.reduce((s, e) => s + e.revenue_confirmed, 0),
      },
    }, 'Sales team retrieved');
  });

  app.get('/export', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const q = parseOrThrow(listQuery, req.query ?? {});
    const rows = await getTeamRows(scope.cityId, scope.managerId, q.scope);
    const buffer = buildSmXlsx(
      'Sales Team',
      ['Code', 'Name', 'Direct Report', 'Status', 'Active Leads', 'SLA %', 'SLA Breached', 'Site Visits', 'SV Completed', 'Bookings', 'Confirmed', 'SV->Bk %', 'Revenue (INR)'],
      rows.map((r) => [r.employee_code, r.name, r.is_direct_report ? 'Yes' : 'No', r.status, String(r.active_leads), `${r.sla_adherence_pct}%`, String(r.sla_breached_count), String(r.site_visits_total), String(r.site_visits_completed), String(r.bookings_total), String(r.bookings_confirmed), `${r.visit_to_booking_pct}%`, String(r.revenue_confirmed)]),
    );
    const fileName = `SalesTeam_${scope.cityName.replace(/[^A-Za-z0-9_-]/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    return reply.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').header('Content-Disposition', `attachment; filename="${fileName}"`).send(buffer);
  });

  app.get('/:executiveId', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { executiveId } = parseOrThrow(execIdParam, req.params);
    const rows = await getTeamRows(scope.cityId, scope.managerId, 'all');
    const exec = rows.find((r) => r.id === executiveId);
    if (!exec) throw new NotFoundError('Sales Executive not found in your city');
    const [visits, bookings] = await Promise.all([
      db('site_visits as sv').join('leads as l', 'l.id', 'sv.lead_id').join('projects as p', 'p.id', 'sv.project_id').where({ 'sv.assigned_sales_executive': executiveId, 'l.city_id': scope.cityId }).orderBy('sv.scheduled_date', 'desc').limit(20).select('sv.id', 'sv.site_visit_code', 'sv.scheduled_date', 'sv.scheduled_time', 'sv.status', 'p.name as project_name'),
      db('bookings as b').join('projects as p', 'p.id', 'b.project_id').join('units as u', 'u.id', 'b.unit_id').where({ 'b.sales_exec_id': executiveId, 'p.city_id': scope.cityId }).orderBy('b.created_at', 'desc').limit(20).select('b.id', 'b.booking_code', 'b.booking_date', 'b.status', 'b.total_value', 'p.name as project_name', 'u.unit_number'),
    ]);
    return sendSuccess(reply, {
      executive: exec,
      site_visits: visits.map((v) => ({ id: num(v.id), site_visit_code: String(v.site_visit_code), scheduled_date: toDateStr(v.scheduled_date), scheduled_time: v.scheduled_time ? String(v.scheduled_time).slice(0, 5) : null, status: String(v.status), project_name: String(v.project_name) })),
      bookings: bookings.map((b) => ({ id: num(b.id), booking_code: String(b.booking_code), booking_date: toDateStr(b.booking_date), status: String(b.status), total_value: num(b.total_value), project_name: String(b.project_name), unit_number: String(b.unit_number) })),
    }, 'Sales executive detail retrieved');
  });

  app.post('/:executiveId/reassign-all', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { executiveId } = parseOrThrow(execIdParam, req.params);
    const body = parseOrThrow(reassignAllSchema, req.body ?? {});
    if (executiveId === body.target_executive_id) throw new ConflictError('Target executive must be different.');
    const meta = getSmAuditMeta(req);
    const res = await withTransaction(async (trx) => {
      const fromExec = await trx('users').where({ id: executiveId, city_id: scope.cityId, role_slug: 'sales_executive' }).whereNull('deleted_at').first();
      if (!fromExec) throw new ForbiddenError('Executive is outside your city');
      const toExec = await trx('users').where({ id: body.target_executive_id, city_id: scope.cityId, role_slug: 'sales_executive', status: 'active' }).whereNull('deleted_at').first();
      if (!toExec) throw new NotFoundError('Active target Sales Executive not found in your city');

      const activeLeads = await trx('leads')
        .where({ current_assigned_to: executiveId, city_id: scope.cityId, assignment_queue: 'sales' })
        .whereNotIn('status', TERMINAL)
        .whereNull('deleted_at')
        .select('id');

      if (activeLeads.length > 0) {
        const ids = activeLeads.map((l) => num(l.id));
        await trx('leads').whereIn('id', ids).update({ current_assigned_to: body.target_executive_id, updated_at: trx.fn.now() });
        await trx('lead_assignments').insert(ids.map((id) => ({ lead_id: id, assigned_to: body.target_executive_id, assigned_by: scope.managerId, assignment_type: 'sales_bulk_reassign', reassign_reason: body.reason, reassigned_at: new Date(), action_deadline: new Date(Date.now() + 3600_000) })));
        await trx('notifications').insert({ user_id: body.target_executive_id, recipient_type: 'user', recipient_id: body.target_executive_id, channel: 'in_app', type: 'lead_reassigned_in', title: `${ids.length} lead(s) reassigned to you`, message: body.reason, reference_type: 'user', reference_id: scope.managerId, is_read: false });
      }
      await logAudit({ user_type: 'user', user_id: scope.managerId, entity_type: 'user', entity_id: executiveId, entity_label: `Reassign all (${activeLeads.length})`, city_id: scope.cityId, action: 'reassign_all', old_value: { from: executiveId }, new_value: { to: body.target_executive_id, count: activeLeads.length, reason: body.reason }, ip_address: meta.ipAddress, user_agent: meta.userAgent }, trx);
      return { reassigned_count: activeLeads.length, message: `Reassigned ${activeLeads.length} active lead(s).` };
    });
    try { await cacheInvalidatePattern(`sm:dash:${scope.cityId}:*`); } catch { /* non-fatal */ }
    return sendSuccess(reply, res, res.message);
  });
}
