import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db } from '../../core/database/index.js';
import { NotFoundError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const idParam = z.object({ id: z.coerce.number().int().positive() });
const listQuery = z.object({
  search: z.string().trim().max(120).optional(),
  city_id: z.coerce.number().int().positive().optional(),
  status: z.string().trim().optional().default('all'),
  queue: z.enum(['all', 'call_center', 'sales']).optional().default('all'),
  source: z.string().trim().optional().default('all'),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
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

function fullName(first: unknown, last: unknown, fallback = '—'): string {
  return `${String(first ?? '')} ${String(last ?? '')}`.trim() || fallback;
}

export async function superAdminLeadsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];

  app.get('/filters', { preHandler }, async (_req: FastifyRequest, reply: FastifyReply) => {
    const [cities, sources, statuses] = await Promise.all([
      db('cities').whereNull('deleted_at').orderBy('name', 'asc').select('id', 'name'),
      db('leads').whereNull('deleted_at').whereNotNull('source').distinct('source').orderBy('source', 'asc'),
      db('leads').whereNull('deleted_at').whereNotNull('status').distinct('status').orderBy('status', 'asc'),
    ]);
    return sendSuccess(
      reply,
      {
        cities: cities.map((c) => ({ id: num(c.id), name: String(c.name) })),
        sources: sources.map((s) => ({ value: String(s.source), label: String(s.source).replace(/_/g, ' ') })),
        statuses: statuses.map((s) => ({ value: String(s.status), label: String(s.status).replace(/_/g, ' ') })),
      },
      'Super Admin lead filters retrieved',
    );
  });

  app.get('/', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(listQuery, req.query ?? {});

    const apply = (qb: ReturnType<typeof db>) => {
      qb.whereNull('l.deleted_at');
      if (q.city_id) qb.where('l.city_id', q.city_id);
      if (q.status !== 'all') qb.where('l.status', q.status);
      if (q.queue !== 'all') qb.where('l.assignment_queue', q.queue);
      if (q.source !== 'all') qb.where('l.source', q.source);
      if (q.search?.trim()) {
        const term = `%${q.search.trim()}%`;
        qb.where((sub) =>
          sub
            .whereILike('l.lead_code', term)
            .orWhereILike('cu.first_name', term)
            .orWhereILike('cu.last_name', term)
            .orWhereILike('cu.mobile', term)
            .orWhereILike('p.name', term),
        );
      }
    };

    const kpiQb = db('leads as l').whereNull('l.deleted_at');
    if (q.city_id) kpiQb.where('l.city_id', q.city_id);
    const kpi = await kpiQb
      .select(
        db.raw('COUNT(*)::int as total'),
        db.raw('COUNT(*) FILTER (WHERE l.current_assigned_to IS NULL)::int as unassigned'),
        db.raw(`COUNT(*) FILTER (WHERE l.assignment_queue = 'call_center')::int as call_center_queue`),
        db.raw(`COUNT(*) FILTER (WHERE l.assignment_queue = 'sales')::int as sales_queue`),
        db.raw(`COUNT(*) FILTER (WHERE l.status IN ('site_visit_scheduled','site_visit_completed'))::int as site_visits`),
        db.raw(`COUNT(*) FILTER (WHERE l.status IN ('booking_completed','booking_verified','commission_received','partner_paid'))::int as booked`),
      )
      .first();

    const countQb = db('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id');
    apply(countQb);
    const total = num((await countQb.count<{ count: string }[]>('l.id as count').first())?.count);

    const listQb = db('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('cities as c', 'c.id', 'l.city_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .leftJoin('users as u', 'u.id', 'l.current_assigned_to');
    apply(listQb);
    const rows = await listQb
      .select(
        'l.id', 'l.lead_code', 'l.status', 'l.source', 'l.assignment_queue', 'l.duplicate_status', 'l.created_at',
        'c.id as city_id', 'c.name as city_name',
        'cu.first_name as cf', 'cu.last_name as cl', 'cu.mobile',
        'p.id as project_id', 'p.name as project_name',
        'u.id as exec_id', 'u.first_name as ef', 'u.last_name as el',
      )
      .orderBy('l.created_at', 'desc')
      .limit(q.limit)
      .offset((q.page - 1) * q.limit);

    return sendSuccess(
      reply,
      {
        data: rows.map((r) => ({
          id: num(r.id),
          lead_code: String(r.lead_code),
          status: String(r.status),
          source: String(r.source ?? ''),
          assignment_queue: String(r.assignment_queue ?? ''),
          duplicate_status: String(r.duplicate_status ?? 'none'),
          city: { id: num(r.city_id), name: String(r.city_name ?? '—') },
          customer: { name: fullName(r.cf, r.cl, 'Customer'), mobile: String(r.mobile ?? '') },
          project: r.project_id ? { id: num(r.project_id), name: String(r.project_name) } : null,
          assigned_to: r.exec_id ? { id: num(r.exec_id), name: fullName(r.ef, r.el) } : null,
          created_at: toIso(r.created_at) ?? new Date().toISOString(),
        })),
        kpis: {
          total: num(kpi?.total),
          unassigned: num(kpi?.unassigned),
          call_center_queue: num(kpi?.call_center_queue),
          sales_queue: num(kpi?.sales_queue),
          site_visits: num(kpi?.site_visits),
          booked: num(kpi?.booked),
        },
        pagination: {
          current_page: q.page,
          per_page: q.limit,
          total,
          total_pages: Math.max(1, Math.ceil(total / q.limit)),
        },
      },
      'Super Admin leads retrieved',
    );
  });

  app.get('/employees', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(
      z.object({ city_id: z.coerce.number().int().positive().optional() }),
      req.query ?? {},
    );
    const qb = db('users')
      .where({ status: 'active' })
      .whereIn('role_slug', ['call_center_executive', 'sales_executive', 'call_center_manager', 'sales_manager'])
      .whereNull('deleted_at')
      .orderBy('first_name', 'asc')
      .select('id', 'employee_code', 'first_name', 'last_name', 'role_slug', 'city_id');
    if (q.city_id) qb.where('city_id', q.city_id);
    const rows = (await qb) as Array<Record<string, unknown>>;
    return sendSuccess(
      reply,
      {
        employees: rows.map((e) => ({
          id: num(e.id),
          employee_code: String(e.employee_code ?? ''),
          name: fullName(e.first_name, e.last_name, 'Employee'),
          role_slug: String(e.role_slug ?? ''),
          city_id: e.city_id ? num(e.city_id) : null,
        })),
      },
      'Employees retrieved',
    );
  });

  app.patch('/:id/assign', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParam, req.params);
    const body = parseOrThrow(
      z.object({
        assigned_to: z.coerce.number().int().positive(),
        queue: z.enum(['call_center', 'sales']).optional(),
        reason: z.string().trim().max(500).optional(),
      }),
      req.body ?? {},
    );
    const actorId = Number(req.authUser?.sub) || null;
    const lead = await db('leads').where({ id }).whereNull('deleted_at').first();
    if (!lead) throw new NotFoundError('Lead not found');

    const emp = await db('users').where({ id: body.assigned_to, status: 'active' }).whereNull('deleted_at').first();
    if (!emp) throw new NotFoundError('Active employee not found');

    const nextQueue = body.queue ?? String(lead.assignment_queue ?? 'call_center');
    const nextStatus = String(lead.status) === 'new' ? 'assigned' : String(lead.status);
    await db('leads').where({ id }).update({
      current_assigned_to: body.assigned_to,
      assignment_queue: nextQueue,
      status: nextStatus,
      updated_at: db.fn.now(),
    });
    await db('lead_assignments').insert({
      lead_id: id,
      assigned_to: body.assigned_to,
      assigned_by: actorId,
      assignment_type: 'super_admin_assign',
      reassign_reason: body.reason ?? 'Assigned by Super Admin',
      action_deadline: new Date(Date.now() + 3600_000),
    });
    await db('lead_status_history').insert({
      lead_id: id,
      from_status: String(lead.status),
      to_status: nextStatus,
      changed_by: actorId,
      notes: body.reason ?? `Assigned to ${fullName(emp.first_name, emp.last_name)} by Super Admin`,
    });
    return sendSuccess(reply, { id, assigned_to: body.assigned_to, queue: nextQueue, status: nextStatus }, 'Lead assigned');
  });

  app.patch('/:id/status', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParam, req.params);
    const body = parseOrThrow(
      z.object({
        status: z.string().trim().min(2).max(50),
        reason: z.string().trim().max(500).optional(),
      }),
      req.body ?? {},
    );
    const actorId = Number(req.authUser?.sub) || null;
    const lead = await db('leads').where({ id }).whereNull('deleted_at').first();
    if (!lead) throw new NotFoundError('Lead not found');

    await db('leads').where({ id }).update({ status: body.status, updated_at: db.fn.now() });
    await db('lead_status_history').insert({
      lead_id: id,
      from_status: String(lead.status),
      to_status: body.status,
      changed_by: actorId,
      notes: body.reason ?? 'Status updated by Super Admin',
    });
    return sendSuccess(reply, { id, status: body.status }, 'Lead status updated');
  });

  app.get('/:id', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParam, req.params);
    const r = await db('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('cities as c', 'c.id', 'l.city_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .leftJoin('users as u', 'u.id', 'l.current_assigned_to')
      .where('l.id', id)
      .whereNull('l.deleted_at')
      .select(
        'l.*',
        'c.name as city_name',
        'cu.first_name as cf', 'cu.last_name as cl', 'cu.mobile', 'cu.email',
        'p.name as project_name',
        'u.first_name as ef', 'u.last_name as el',
      )
      .first();
    if (!r) throw new NotFoundError('Lead not found');

    const [timeline, siteVisits, assignments] = await Promise.all([
      db('lead_status_history').where({ lead_id: id }).orderBy('created_at', 'desc').select('from_status', 'to_status', 'notes', 'created_at'),
      db('site_visits').where({ lead_id: id }).orderBy('created_at', 'desc').select('id', 'site_visit_code', 'scheduled_date', 'scheduled_time', 'status'),
      db('lead_assignments as la')
        .leftJoin('users as u', 'u.id', 'la.assigned_to')
        .where('la.lead_id', id)
        .orderBy('la.created_at', 'desc')
        .select('la.id', 'la.assignment_type', 'la.sla_breached', 'la.created_at', 'u.first_name as uf', 'u.last_name as ul'),
    ]);

    return sendSuccess(
      reply,
      {
        id: num(r.id),
        lead_code: String(r.lead_code),
        status: String(r.status),
        source: String(r.source ?? ''),
        assignment_queue: String(r.assignment_queue ?? ''),
        notes: r.notes ? String(r.notes) : null,
        city_name: String(r.city_name ?? '—'),
        customer: { name: fullName(r.cf, r.cl, 'Customer'), mobile: String(r.mobile ?? ''), email: r.email ? String(r.email) : null },
        project_name: r.project_name ? String(r.project_name) : null,
        assigned_to_name: r.current_assigned_to ? fullName(r.ef, r.el) : 'Unassigned',
        created_at: toIso(r.created_at),
        timeline: timeline.map((t) => ({ from_status: t.from_status, to_status: t.to_status, notes: t.notes, created_at: toIso(t.created_at) })),
        site_visits: siteVisits.map((v) => ({
          id: num(v.id),
          site_visit_code: String(v.site_visit_code),
          scheduled_date: v.scheduled_date instanceof Date ? v.scheduled_date.toISOString().slice(0, 10) : String(v.scheduled_date).slice(0, 10),
          scheduled_time: v.scheduled_time ? String(v.scheduled_time).slice(0, 5) : null,
          status: String(v.status),
        })),
        assignments: assignments.map((a) => ({
          id: num(a.id),
          assignment_type: String(a.assignment_type ?? ''),
          assigned_to_name: fullName(a.uf, a.ul, 'Unassigned'),
          sla_breached: Boolean(a.sla_breached),
          created_at: toIso(a.created_at),
        })),
      },
      'Super Admin lead detail retrieved',
    );
  });
}
