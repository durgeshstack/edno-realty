import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db, withTransaction } from '../../core/database/index.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { buildSmXlsx, getSmAuditMeta, getSmScopeFromRequest, type SmScope } from '../sales-manager-dashboard/sales-manager-scope.js';

const idParam = z.object({ id: z.coerce.number().int().positive() });
const listQuery = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['pending', 'builder_confirmed', 'crm_verified', 'confirmed', 'cancelled', 'auto_cancelled', 'rejected', 'all']).optional().default('all'),
  executive_id: z.coerce.number().int().positive().optional(),
  project_id: z.coerce.number().int().positive().optional(),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});
const cancelSchema = z.object({ reason: z.string().trim().min(10).max(500) });

const STATUS_DISPLAY: Record<string, string> = {
  pending: 'Pending Builder Confirmation',
  builder_confirmed: 'Pending CRM Verification',
  crm_verified: 'CRM Verified',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  auto_cancelled: 'Auto-Cancelled',
  rejected: 'Rejected',
};

function num(v: unknown): number { return Number.isFinite(Number(v ?? 0)) ? Number(v ?? 0) : 0; }
function toDateStr(v: unknown): string { return v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '').slice(0, 10); }
function toIso(v: unknown): string | null { return v instanceof Date ? v.toISOString() : v ? String(v) : null; }
function fullName(f: unknown, l: unknown, fallback = '—'): string { return `${String(f ?? '')} ${String(l ?? '')}`.trim() || fallback; }

async function listSmBookings(scope: SmScope, q: z.infer<typeof listQuery>, exportAll = false) {
  const apply = (qb: ReturnType<typeof db>) => {
    qb.where('p.city_id', scope.cityId);
    if (q.search?.trim()) {
      const t = `%${q.search.trim()}%`;
      qb.where((sub) => sub.whereILike('b.booking_code', t).orWhereILike('cu.first_name', t).orWhereILike('cu.last_name', t).orWhereILike('p.name', t).orWhereILike('u.unit_number', t));
    }
    if (q.status !== 'all') qb.where('b.status', q.status);
    if (q.executive_id) qb.where('b.sales_exec_id', q.executive_id);
    if (q.project_id) qb.where('b.project_id', q.project_id);
    if (q.date_from) qb.where('b.booking_date', '>=', q.date_from);
    if (q.date_to) qb.where('b.booking_date', '<=', q.date_to);
  };

  const kpi = await db('bookings as b').join('projects as p', 'p.id', 'b.project_id').where('p.city_id', scope.cityId).select(
    db.raw('COUNT(*)::int as total'),
    db.raw(`COUNT(*) FILTER (WHERE b.status = 'pending')::int as pending_builder`),
    db.raw(`COUNT(*) FILTER (WHERE b.status = 'builder_confirmed')::int as pending_crm`),
    db.raw(`COUNT(*) FILTER (WHERE b.status = 'confirmed')::int as confirmed`),
    db.raw(`COUNT(*) FILTER (WHERE b.status IN ('cancelled','auto_cancelled'))::int as cancelled`),
    db.raw(`COALESCE(SUM(b.total_value) FILTER (WHERE b.status = 'confirmed'), 0)::numeric as revenue_confirmed`),
  ).first();

  const countQb = db('bookings as b').join('projects as p', 'p.id', 'b.project_id').join('customers as cu', 'cu.id', 'b.customer_id').join('units as u', 'u.id', 'b.unit_id');
  apply(countQb);
  const total = num((await countQb.count<{ count: string }[]>('b.id as count').first())?.count);

  const listQb = db('bookings as b')
    .join('projects as p', 'p.id', 'b.project_id')
    .join('customers as cu', 'cu.id', 'b.customer_id')
    .join('units as u', 'u.id', 'b.unit_id')
    .leftJoin('users as ex', 'ex.id', 'b.sales_exec_id');
  apply(listQb);
  listQb.select('b.id', 'b.booking_code', 'b.status', 'b.booking_date', 'b.booking_amount', 'b.total_value', 'b.agreement_value', 'b.builder_confirmed_at', 'b.crm_verified_at', 'b.clawback_status', 'cu.first_name as cf', 'cu.last_name as cl', 'p.id as pid', 'p.name as pname', 'u.unit_number', 'u.unit_type', 'ex.id as eid', 'ex.first_name as ef', 'ex.last_name as el').orderBy('b.created_at', 'desc');
  if (exportAll) listQb.limit(5000);
  else listQb.limit(q.limit).offset((q.page - 1) * q.limit);

  const rows = await listQb;
  return {
    data: rows.map((r) => ({
      id: num(r.id),
      booking_code: String(r.booking_code),
      status: String(r.status),
      status_display: STATUS_DISPLAY[String(r.status)] ?? String(r.status),
      booking_date: toDateStr(r.booking_date),
      booking_amount: num(r.booking_amount),
      total_value: num(r.total_value),
      agreement_value: r.agreement_value !== null ? num(r.agreement_value) : null,
      builder_confirmed_at: toIso(r.builder_confirmed_at),
      crm_verified_at: toIso(r.crm_verified_at),
      clawback_status: r.clawback_status ? String(r.clawback_status) : null,
      customer: { name: fullName(r.cf, r.cl) },
      project: { id: num(r.pid), name: String(r.pname) },
      unit: { unit_number: String(r.unit_number ?? ''), unit_type: r.unit_type ? String(r.unit_type) : null },
      executive: r.eid ? { id: num(r.eid), name: fullName(r.ef, r.el) } : null,
    })),
    kpis: { total: num(kpi?.total), pending_builder: num(kpi?.pending_builder), pending_crm: num(kpi?.pending_crm), confirmed: num(kpi?.confirmed), cancelled: num(kpi?.cancelled), revenue_confirmed: num(kpi?.revenue_confirmed) },
    pagination: { current_page: q.page, per_page: q.limit, total, total_pages: Math.max(1, Math.ceil(total / q.limit)) },
  };
}

export async function salesManagerBookingsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('sales_manager')];

  app.get('/', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) =>
    sendSuccess(reply, await listSmBookings(await getSmScopeFromRequest(req), parseOrThrow(listQuery, req.query ?? {})), 'Bookings retrieved'));

  app.get('/filters', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const [execs, projects] = await Promise.all([
      db('users').where({ city_id: scope.cityId, role_slug: 'sales_executive', status: 'active' }).whereNull('deleted_at').select('id', 'first_name', 'last_name').orderBy('first_name', 'asc'),
      db('projects').where({ city_id: scope.cityId }).whereNull('deleted_at').select('id', 'name').orderBy('name', 'asc'),
    ]);
    return sendSuccess(reply, { executives: execs.map((e) => ({ id: num(e.id), name: fullName(e.first_name, e.last_name) })), projects: projects.map((p) => ({ id: num(p.id), name: String(p.name) })) }, 'Filters retrieved');
  });

  app.get('/export', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { data } = await listSmBookings(scope, parseOrThrow(listQuery, req.query ?? {}), true);
    const buffer = buildSmXlsx('Bookings', ['Booking Code', 'Customer', 'Project', 'Unit', 'Executive', 'Date', 'Booking Amount', 'Total Value', 'Status', 'Clawback'], data.map((d) => [d.booking_code, d.customer.name, d.project.name, d.unit.unit_number, d.executive?.name ?? '—', d.booking_date, String(d.booking_amount), String(d.total_value), d.status_display, d.clawback_status ?? '—']));
    const fileName = `SalesBookings_${scope.cityName.replace(/[^A-Za-z0-9_-]/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    return reply.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').header('Content-Disposition', `attachment; filename="${fileName}"`).send(buffer);
  });

  app.get('/:id', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { id } = parseOrThrow(idParam, req.params);
    const r = await db('bookings as b')
      .join('projects as p', 'p.id', 'b.project_id')
      .leftJoin('builders as bl', 'bl.id', 'p.builder_id')
      .join('customers as cu', 'cu.id', 'b.customer_id')
      .join('units as u', 'u.id', 'b.unit_id')
      .leftJoin('users as ex', 'ex.id', 'b.sales_exec_id')
      .leftJoin('leads as l', 'l.id', 'b.lead_id')
      .where('b.id', id)
      .select('b.id', 'b.booking_code', 'b.status', 'b.booking_date', 'b.booking_amount', 'b.total_value', 'b.agreement_value', 'b.notes', 'b.builder_confirmed_at', 'b.crm_verified_at', 'b.confirmed_at', 'b.cancelled_at', 'b.cancellation_reason', 'b.clawback_status', 'p.city_id', 'p.name as pname', 'bl.name as bname', 'cu.first_name as cf', 'cu.last_name as cl', 'cu.mobile', 'u.unit_number', 'u.unit_type', 'ex.first_name as ef', 'ex.last_name as el', 'l.id as lid', 'l.lead_code')
      .first();
    if (!r) throw new NotFoundError('Booking not found');
    if (num(r.city_id) !== scope.cityId) throw new ForbiddenError('Booking is outside your city');
    return sendSuccess(reply, {
      id: num(r.id),
      booking_code: String(r.booking_code),
      status: String(r.status),
      status_display: STATUS_DISPLAY[String(r.status)] ?? String(r.status),
      booking_date: toDateStr(r.booking_date),
      booking_amount: num(r.booking_amount),
      total_value: num(r.total_value),
      agreement_value: r.agreement_value !== null ? num(r.agreement_value) : null,
      notes: r.notes ? String(r.notes) : null,
      builder_confirmed_at: toIso(r.builder_confirmed_at),
      crm_verified_at: toIso(r.crm_verified_at),
      confirmed_at: toIso(r.confirmed_at),
      cancelled_at: toIso(r.cancelled_at),
      cancellation_reason: r.cancellation_reason ? String(r.cancellation_reason) : null,
      clawback_status: r.clawback_status ? String(r.clawback_status) : null,
      customer: { name: fullName(r.cf, r.cl), mobile: String(r.mobile ?? '') },
      project: { name: String(r.pname), builder_name: r.bname ? String(r.bname) : null },
      unit: { unit_number: String(r.unit_number ?? ''), unit_type: r.unit_type ? String(r.unit_type) : null },
      executive: { name: fullName(r.ef, r.el) },
      lead: r.lid ? { id: num(r.lid), lead_code: String(r.lead_code) } : null,
      can_cancel: !['cancelled', 'auto_cancelled', 'rejected'].includes(String(r.status)),
    }, 'Booking detail retrieved');
  });

  app.post('/:id/cancel', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const { id } = parseOrThrow(idParam, req.params);
    const body = parseOrThrow(cancelSchema, req.body ?? {});
    const meta = getSmAuditMeta(req);
    const res = await withTransaction(async (trx) => {
      const b = await trx('bookings as b').join('projects as p', 'p.id', 'b.project_id').where('b.id', id).select('b.*', 'p.city_id').first();
      if (!b) throw new NotFoundError('Booking not found');
      if (num(b.city_id) !== scope.cityId) throw new ForbiddenError('Booking is outside your city');
      if (['cancelled', 'auto_cancelled', 'rejected'].includes(String(b.status))) {
        throw new ConflictError(`Booking is already ${String(b.status)}.`);
      }
      const clawbackStatus = String(b.status) === 'confirmed' ? 'pending_review' : b.clawback_status;
      await trx('bookings').where({ id }).update({ status: 'cancelled', cancelled_at: new Date(), cancellation_date: new Date().toISOString().slice(0, 10), cancelled_by: `user:${scope.managerId}`, cancellation_reason: body.reason, clawback_status: clawbackStatus, updated_at: trx.fn.now() });
      await trx('units').where({ id: b.unit_id }).update({ status: 'available', updated_at: trx.fn.now() });
      await logAudit({ user_type: 'user', user_id: scope.managerId, entity_type: 'booking', entity_id: id, entity_label: String(b.booking_code), city_id: scope.cityId, action: 'cancel', old_value: { status: b.status }, new_value: { status: 'cancelled', reason: body.reason, clawback_status: clawbackStatus }, ip_address: meta.ipAddress, user_agent: meta.userAgent }, trx);
      return { id, status: 'cancelled', message: 'Booking cancelled and unit released.' };
    });
    try { await cacheInvalidatePattern(`sm:dash:${scope.cityId}:*`); } catch { /* non-fatal */ }
    return sendSuccess(reply, res, res.message);
  });
}
