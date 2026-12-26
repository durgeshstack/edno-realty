import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db } from '../../core/database/index.js';
import { NotFoundError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { buildSmXlsx, getSmAuditMeta, getSmScopeFromRequest } from '../sales-manager-dashboard/sales-manager-scope.js';

const REPORT_CATALOG = [
  { code: 'conversion_funnel', slug: 'conversion-funnel', title: 'Conversion Funnel', category: 'pipeline', description: 'End-to-end conversion ratios from sales leads to confirmed bookings.' },
  { code: 'lead_pipeline', slug: 'lead-pipeline', title: 'Sales Lead Pipeline', category: 'pipeline', description: 'Stage-wise lead counts across the sales queue.' },
  { code: 'source_conversion', slug: 'source-conversion', title: 'Lead Source Conversion', category: 'pipeline', description: 'Leads and confirmed bookings grouped by source.' },
  { code: 'se_performance', slug: 'se-performance', title: 'SE Productivity & Performance', category: 'team', description: 'Leads, site visits, bookings, conversion %, and confirmed revenue per SE.' },
  { code: 'se_workload', slug: 'se-workload', title: 'Executive Workload', category: 'team', description: 'Active open leads and SLA breaches per Sales Executive.' },
  { code: 'site_visit_summary', slug: 'site-visit-summary', title: 'Site Visit Summary', category: 'operations', description: 'Site visits grouped by status in your city.' },
  { code: 'booking_summary', slug: 'booking-summary', title: 'Booking Summary', category: 'bookings', description: 'Bookings and total value grouped by status.' },
  { code: 'project_sales', slug: 'project-sales', title: 'Project-Wise Sales & Commissions', category: 'bookings', description: 'Bookings, confirmed revenue, and builder commission pipeline per project.' },
  { code: 'builder_bookings', slug: 'builder-bookings', title: 'Builder Booking & Commission Report', category: 'bookings', description: 'Bookings, confirmed value, expected/received builder commissions, and TDS.' },
  { code: 'cancellation_watch', slug: 'cancellation-watch', title: 'Cancellation & Clawback Watch', category: 'bookings', description: 'Cancelled bookings and clawback status flags.' },
] as const;

const codeParam = z.object({ reportCode: z.string().trim().min(2).max(60) });
const reportQuery = z.object({
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

function num(v: unknown): number { return Number.isFinite(Number(v ?? 0)) ? Number(v ?? 0) : 0; }
function pct(part: number, whole: number): string { return whole > 0 ? `${Math.round((part / whole) * 1000) / 10}%` : '0%'; }

async function generateReport(cityId: number, code: string, q: { date_from?: string; date_to?: string }) {
  const meta = REPORT_CATALOG.find((r) => r.code === code || r.slug === code);
  if (!meta) throw new NotFoundError('Report not found');

  const fromIso = q.date_from ? `${q.date_from}T00:00:00.000Z` : undefined;
  const toIso = q.date_to ? `${q.date_to}T23:59:59.999Z` : undefined;

  if (meta.code === 'conversion_funnel') {
    const lQb = db('leads').where({ city_id: cityId, assignment_queue: 'sales' }).whereNull('deleted_at');
    const svQb = db('site_visits as sv').join('leads as l', 'l.id', 'sv.lead_id').where('l.city_id', cityId);
    const bkQb = db('bookings as b').join('projects as p', 'p.id', 'b.project_id').where('p.city_id', cityId);
    if (fromIso) { lQb.where('created_at', '>=', fromIso); bkQb.where('b.created_at', '>=', fromIso); }
    if (toIso) { lQb.where('created_at', '<=', toIso); bkQb.where('b.created_at', '<=', toIso); }
    if (q.date_from) svQb.where('sv.scheduled_date', '>=', q.date_from);
    if (q.date_to) svQb.where('sv.scheduled_date', '<=', q.date_to);
    const [lr, svr, bkr] = await Promise.all([
      lQb.count<{ count: string }[]>('id as count').first(),
      svQb.select(db.raw('COUNT(*)::int as scheduled'), db.raw(`COUNT(*) FILTER (WHERE sv.status = 'completed')::int as completed`)).first(),
      bkQb.select(db.raw('COUNT(*)::int as created'), db.raw(`COUNT(*) FILTER (WHERE b.status IN ('confirmed','crm_verified'))::int as confirmed`)).first(),
    ]);
    const leads = num(lr?.count);
    const svSched = num(svr?.scheduled);
    const svComp = num(svr?.completed);
    const bkCreated = num(bkr?.created);
    const bkConf = num(bkr?.confirmed);
    return {
      meta,
      columns: ['Stage', 'Count', 'Conversion from Previous', 'Overall from Leads'],
      rows: [
        ['Sales Queue Leads', leads, '100%', '100%'],
        ['Site Visits Scheduled', svSched, pct(svSched, leads), pct(svSched, leads)],
        ['Site Visits Completed', svComp, pct(svComp, svSched), pct(svComp, leads)],
        ['Bookings Created', bkCreated, pct(bkCreated, svComp), pct(bkCreated, leads)],
        ['Bookings Confirmed', bkConf, pct(bkConf, bkCreated), pct(bkConf, leads)],
      ],
    };
  }
  if (meta.code === 'lead_pipeline') {
    const qb = db('leads').where({ city_id: cityId, assignment_queue: 'sales' }).whereNull('deleted_at');
    if (fromIso) qb.where('created_at', '>=', fromIso);
    if (toIso) qb.where('created_at', '<=', toIso);
    const rows = await qb.groupBy('status').select('status', db.raw('COUNT(*)::int as count'));
    return { meta, columns: ['Status', 'Leads'], rows: rows.map((r) => [String(r.status).replace(/_/g, ' '), num(r.count)]) };
  }
  if (meta.code === 'source_conversion') {
    const qb = db('leads as l').leftJoin('bookings as b', 'b.lead_id', 'l.id').where({ 'l.city_id': cityId, 'l.assignment_queue': 'sales' }).whereNull('l.deleted_at');
    if (fromIso) qb.where('l.created_at', '>=', fromIso);
    if (toIso) qb.where('l.created_at', '<=', toIso);
    const rows = await qb.groupBy('l.source').select('l.source', db.raw('COUNT(DISTINCT l.id)::int as leads'), db.raw(`COUNT(DISTINCT b.id) FILTER (WHERE b.status IN ('confirmed','crm_verified'))::int as confirmed`));
    return { meta, columns: ['Source', 'Leads', 'Confirmed Bookings', 'Conversion %'], rows: rows.map((r) => [String(r.source ?? 'unknown'), num(r.leads), num(r.confirmed), pct(num(r.confirmed), num(r.leads))]) };
  }
  if (meta.code === 'se_performance') {
    const rows = await db('users as u')
      .leftJoin('leads as l', function () { this.on('l.current_assigned_to', 'u.id').andOnVal('l.assignment_queue', 'sales').andOnNull('l.deleted_at'); })
      .leftJoin('site_visits as sv', 'sv.assigned_sales_executive', 'u.id')
      .leftJoin('bookings as b', 'b.sales_exec_id', 'u.id')
      .where({ 'u.city_id': cityId, 'u.role_slug': 'sales_executive' })
      .whereNull('u.deleted_at')
      .groupBy('u.id', 'u.employee_code', 'u.first_name', 'u.last_name')
      .select(
        'u.employee_code', 'u.first_name', 'u.last_name',
        db.raw('COUNT(DISTINCT l.id)::int as leads'),
        db.raw(`COUNT(DISTINCT sv.id) FILTER (WHERE sv.status = 'completed')::int as sv_completed`),
        db.raw(`COUNT(DISTINCT b.id) FILTER (WHERE b.status IN ('confirmed','crm_verified'))::int as confirmed`),
        db.raw(`COALESCE(SUM(b.total_value) FILTER (WHERE b.status IN ('confirmed','crm_verified')), 0)::numeric as revenue`),
      );
    return { meta, columns: ['Code', 'Executive', 'Leads', 'SV Completed', 'Confirmed Bookings', 'Conv %', 'Revenue (INR)'], rows: rows.map((r) => [String(r.employee_code ?? ''), `${String(r.first_name ?? '')} ${String(r.last_name ?? '')}`.trim(), num(r.leads), num(r.sv_completed), num(r.confirmed), pct(num(r.confirmed), num(r.leads)), num(r.revenue)]) };
  }
  if (meta.code === 'se_workload') {
    const rows = await db('users as u')
      .leftJoin('leads as l', function () { this.on('l.current_assigned_to', 'u.id').andOnVal('l.assignment_queue', 'sales').andOnNull('l.deleted_at'); })
      .leftJoin('lead_assignments as la', 'la.assigned_to', 'u.id')
      .where({ 'u.city_id': cityId, 'u.role_slug': 'sales_executive' })
      .whereNull('u.deleted_at')
      .groupBy('u.id', 'u.employee_code', 'u.first_name', 'u.last_name')
      .select(
        'u.employee_code', 'u.first_name', 'u.last_name',
        db.raw('COUNT(DISTINCT l.id)::int as leads'),
        db.raw('COUNT(DISTINCT la.id) FILTER (WHERE COALESCE(la.sla_breached, FALSE) = TRUE)::int as sla_breached'),
      );
    return { meta, columns: ['Code', 'Executive', 'Active Leads', 'SLA Breached'], rows: rows.map((r) => [String(r.employee_code ?? ''), `${String(r.first_name ?? '')} ${String(r.last_name ?? '')}`.trim(), num(r.leads), num(r.sla_breached)]) };
  }
  if (meta.code === 'site_visit_summary') {
    const qb = db('site_visits as sv').join('leads as l', 'l.id', 'sv.lead_id').where('l.city_id', cityId);
    if (q.date_from) qb.where('sv.scheduled_date', '>=', q.date_from);
    if (q.date_to) qb.where('sv.scheduled_date', '<=', q.date_to);
    const rows = await qb.groupBy('sv.status').select('sv.status', db.raw('COUNT(*)::int as count'));
    return { meta, columns: ['Status', 'Site Visits'], rows: rows.map((r) => [String(r.status), num(r.count)]) };
  }
  if (meta.code === 'booking_summary') {
    const qb = db('bookings as b').join('projects as p', 'p.id', 'b.project_id').where('p.city_id', cityId);
    if (q.date_from) qb.where('b.booking_date', '>=', q.date_from);
    if (q.date_to) qb.where('b.booking_date', '<=', q.date_to);
    const rows = await qb.groupBy('b.status').select('b.status', db.raw('COUNT(*)::int as count'), db.raw('COALESCE(SUM(b.total_value), 0)::numeric as value'));
    return { meta, columns: ['Status', 'Bookings', 'Total Value (INR)'], rows: rows.map((r) => [String(r.status), num(r.count), num(r.value)]) };
  }
  if (meta.code === 'project_sales') {
    const rows = await db('projects as p')
      .leftJoin('builders as bl', 'bl.id', 'p.builder_id')
      .leftJoin('bookings as b', 'b.project_id', 'p.id')
      .leftJoin('builder_commissions as bc', 'bc.project_id', 'p.id')
      .where('p.city_id', cityId)
      .whereNull('p.deleted_at')
      .groupBy('p.id', 'p.name', 'bl.name')
      .select(
        'p.name', 'bl.name as builder_name',
        db.raw('COUNT(DISTINCT b.id)::int as bookings'),
        db.raw(`COALESCE(SUM(DISTINCT b.total_value) FILTER (WHERE b.status IN ('confirmed','crm_verified')), 0)::numeric as revenue`),
        db.raw('COALESCE(SUM(DISTINCT bc.expected_amount), 0)::numeric as expected_comm'),
        db.raw('COALESCE(SUM(DISTINCT bc.received_amount), 0)::numeric as received_comm'),
      );
    return { meta, columns: ['Project', 'Builder', 'Bookings', 'Confirmed Revenue (INR)', 'Expected Comm. (INR)', 'Received Comm. (INR)'], rows: rows.map((r) => [String(r.name), String(r.builder_name ?? '—'), num(r.bookings), num(r.revenue), num(r.expected_comm), num(r.received_comm)]) };
  }
  if (meta.code === 'builder_bookings') {
    const rows = await db('builders as bl')
      .join('projects as p', 'p.builder_id', 'bl.id')
      .leftJoin('bookings as b', 'b.project_id', 'p.id')
      .leftJoin('builder_commissions as bc', 'bc.builder_id', 'bl.id')
      .where('p.city_id', cityId)
      .whereNull('p.deleted_at')
      .groupBy('bl.id', 'bl.name')
      .select(
        'bl.name',
        db.raw('COUNT(DISTINCT b.id)::int as bookings'),
        db.raw(`COUNT(DISTINCT b.id) FILTER (WHERE b.status IN ('confirmed','crm_verified'))::int as confirmed`),
        db.raw('COALESCE(SUM(DISTINCT bc.expected_amount), 0)::numeric as expected_comm'),
        db.raw('COALESCE(SUM(DISTINCT bc.received_amount), 0)::numeric as received_comm'),
        db.raw('COALESCE(SUM(DISTINCT bc.tds_deducted), 0)::numeric as tds'),
      );
    return { meta, columns: ['Builder', 'Bookings', 'Confirmed', 'Expected Comm. (INR)', 'Received Comm. (INR)', 'TDS (INR)'], rows: rows.map((r) => [String(r.name), num(r.bookings), num(r.confirmed), num(r.expected_comm), num(r.received_comm), num(r.tds)]) };
  }
  const rows = await db('bookings as b').join('projects as p', 'p.id', 'b.project_id').where('p.city_id', cityId).whereIn('b.status', ['cancelled', 'auto_cancelled', 'rejected']).orderBy('b.updated_at', 'desc').limit(100).select('b.booking_code', 'p.name as project_name', 'b.total_value', 'b.clawback_status', 'b.cancellation_reason');
  return { meta, columns: ['Booking Code', 'Project', 'Total Value (INR)', 'Clawback Status', 'Reason'], rows: rows.map((r) => [String(r.booking_code), String(r.project_name), num(r.total_value), String(r.clawback_status ?? 'none'), String(r.cancellation_reason ?? '—')]) };
}

export async function salesManagerReportsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('sales_manager')];

  app.get('/catalog', { preHandler }, async (_req: FastifyRequest, reply: FastifyReply) =>
    sendSuccess(reply, { reports: REPORT_CATALOG }, 'Reports catalog retrieved'));

  app.get('/:reportCode', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { reportCode } = parseOrThrow(codeParam, req.params);
    const q = parseOrThrow(reportQuery, req.query ?? {});
    return sendSuccess(reply, await generateReport(scope.cityId, reportCode, q), 'Report generated');
  });

  app.get('/:reportCode/export', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { reportCode } = parseOrThrow(codeParam, req.params);
    const q = parseOrThrow(reportQuery, req.query ?? {});
    const rep = await generateReport(scope.cityId, reportCode, q);
    const buffer = buildSmXlsx(rep.meta.title.slice(0, 30), [...rep.columns], rep.rows.map((r) => r.map(String)));
    const fileName = `SM_${rep.meta.code}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    await logAudit({ user_type: 'user', user_id: scope.managerId, entity_type: 'report_export', entity_id: scope.managerId, entity_label: fileName, city_id: scope.cityId, action: 'export', old_value: null, new_value: { report_code: rep.meta.code, row_count: rep.rows.length }, ip_address: getSmAuditMeta(req).ipAddress, user_agent: getSmAuditMeta(req).userAgent });
    return reply.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').header('Content-Disposition', `attachment; filename="${fileName}"`).send(buffer);
  });
}
