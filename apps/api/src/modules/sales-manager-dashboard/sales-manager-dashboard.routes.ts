import { z } from 'zod';
import { db } from '../../core/database/index.js';
import { getRedisClient } from '../../core/redis/index.js';
import { maskMobileNumber } from '../cc-manager-leads/cc-manager-leads.repository.js';
import {
  calcCcmDeltaPercent,
  getCcmPreviousPeriod,
  validateCcmDateRange,
} from '../cc-manager-dashboard/cc-manager-dashboard.service.js';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { getSmScopeFromRequest, type SmScope } from './sales-manager-scope.js';

const dateRangeSchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  project_id: z.coerce.number().int().positive().optional(),
  builder_id: z.coerce.number().int().positive().optional(),
  source: z.string().trim().max(60).optional(),
  bypass_cache: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
});

const BOOKING_STATUS_DISPLAY: Record<string, string> = {
  pending: 'Pending Builder Confirmation',
  builder_confirmed: 'Pending CRM Verification',
  crm_verified: 'CRM Verified',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  auto_cancelled: 'Auto-Cancelled',
  rejected: 'Rejected',
};

interface SmDashFilters {
  project_id?: number;
  builder_id?: number;
  source?: string;
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return round2((part / whole) * 100);
}

function toIso(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function toDateStr(v: unknown): string {
  if (!v) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

function fullName(first: unknown, last: unknown, fallback = ''): string {
  return `${String(first ?? '')} ${String(last ?? '')}`.trim() || fallback;
}

async function withSmCache<T>(key: string, ttl: number, bypass: boolean, loader: () => Promise<T>): Promise<T> {
  if (!bypass) {
    try {
      const cached = await getRedisClient().get(key);
      if (cached) return JSON.parse(cached) as T;
    } catch {
      // Fallback to DB
    }
  }
  const data = await loader();
  try {
    await getRedisClient().set(key, JSON.stringify(data), 'EX', ttl);
  } catch {
    // Non-fatal
  }
  return data;
}

async function getPeriodKpis(cityId: number, from: string, to: string, filters: SmDashFilters) {
  const fromIso = `${from}T00:00:00.000Z`;
  const toIsoEnd = `${to}T23:59:59.999Z`;
  const sourceFilter = filters.source && filters.source !== 'all' ? filters.source : undefined;

  const leadsQb = db('leads as l')
    .where({ 'l.city_id': cityId, 'l.assignment_queue': 'sales' })
    .whereNull('l.deleted_at')
    .whereBetween('l.created_at', [fromIso, toIsoEnd]);
  if (filters.project_id) leadsQb.where('l.project_id', filters.project_id);
  if (sourceFilter) leadsQb.where('l.source', sourceFilter);
  if (filters.builder_id) {
    leadsQb.join('projects as lp', 'lp.id', 'l.project_id').where('lp.builder_id', filters.builder_id);
  }

  const svQb = db('site_visits as sv')
    .join('leads as l', 'l.id', 'sv.lead_id')
    .where('l.city_id', cityId)
    .whereBetween('sv.scheduled_date', [from, to]);
  if (filters.project_id) svQb.where('sv.project_id', filters.project_id);
  if (sourceFilter) svQb.where('l.source', sourceFilter);
  if (filters.builder_id) {
    svQb.join('projects as sp', 'sp.id', 'sv.project_id').where('sp.builder_id', filters.builder_id);
  }

  const bkQb = db('bookings as b')
    .join('projects as p', 'p.id', 'b.project_id')
    .where('p.city_id', cityId)
    .whereBetween('b.created_at', [fromIso, toIsoEnd]);
  if (filters.project_id) bkQb.where('b.project_id', filters.project_id);
  if (filters.builder_id) bkQb.where('p.builder_id', filters.builder_id);
  if (sourceFilter) {
    bkQb.join('leads as bl', 'bl.id', 'b.lead_id').where('bl.source', sourceFilter);
  }

  const [leadsRow, svRow, bkRow] = await Promise.all([
    leadsQb.count<{ count: string }[]>('l.id as count').first(),
    svQb
      .select(
        db.raw('COUNT(*)::int as scheduled'),
        db.raw(`COUNT(*) FILTER (WHERE sv.status = 'completed')::int as completed`),
      )
      .first(),
    bkQb
      .select(
        db.raw('COUNT(*)::int as created'),
        db.raw(`COUNT(*) FILTER (WHERE b.status IN ('confirmed','crm_verified'))::int as confirmed`),
        db.raw(`COALESCE(SUM(b.total_value) FILTER (WHERE b.status IN ('confirmed','crm_verified')), 0)::numeric as revenue_confirmed`),
        db.raw(`COALESCE(SUM(b.total_value) FILTER (WHERE b.status IN ('pending','builder_confirmed')), 0)::numeric as revenue_pipeline`),
      )
      .first(),
  ]);

  return {
    sales_leads: num(leadsRow?.count),
    site_visits_scheduled: num(svRow?.scheduled),
    site_visits_completed: num(svRow?.completed),
    bookings_created: num(bkRow?.created),
    bookings_confirmed: num(bkRow?.confirmed),
    revenue_confirmed: round2(num(bkRow?.revenue_confirmed)),
    revenue_pipeline: round2(num(bkRow?.revenue_pipeline)),
  };
}

async function getCommissionPipeline(cityId: number, from: string, to: string, filters: SmDashFilters) {
  const fromIso = `${from}T00:00:00.000Z`;
  const toIsoEnd = `${to}T23:59:59.999Z`;

  const bcQb = db('builder_commissions as bc')
    .join('projects as p', 'p.id', 'bc.project_id')
    .where('p.city_id', cityId)
    .whereBetween('bc.created_at', [fromIso, toIsoEnd]);
  if (filters.project_id) bcQb.where('bc.project_id', filters.project_id);
  if (filters.builder_id) bcQb.where('bc.builder_id', filters.builder_id);

  const pcQb = db('partner_commissions as pc')
    .join('bookings as b', 'b.id', 'pc.booking_id')
    .join('projects as p', 'p.id', 'b.project_id')
    .where('p.city_id', cityId)
    .whereBetween('pc.created_at', [fromIso, toIsoEnd]);
  if (filters.project_id) pcQb.where('b.project_id', filters.project_id);
  if (filters.builder_id) pcQb.where('p.builder_id', filters.builder_id);

  const [bc, pc] = await Promise.all([
    bcQb
      .select(
        db.raw('COUNT(*)::int as total_entries'),
        db.raw('COALESCE(SUM(bc.expected_amount), 0)::numeric as expected_amount'),
        db.raw('COALESCE(SUM(bc.received_amount), 0)::numeric as received_amount'),
        db.raw('COALESCE(SUM(bc.tds_deducted), 0)::numeric as tds_deducted'),
        db.raw(`COALESCE(SUM(bc.expected_amount - bc.received_amount) FILTER (WHERE bc.status NOT IN ('received','cancelled','reversed')), 0)::numeric as pending_amount`),
      )
      .first(),
    pcQb
      .select(
        db.raw('COUNT(*)::int as total_entries'),
        db.raw('COALESCE(SUM(pc.total_amount), 0)::numeric as calculated_amount'),
        db.raw(`COALESCE(SUM(pc.total_amount) FILTER (WHERE pc.status IN ('payable','approved')), 0)::numeric as payable_amount`),
        db.raw('COALESCE(SUM(pc.paid_amount), 0)::numeric as paid_amount'),
        db.raw('COALESCE(SUM(pc.reversed_amount), 0)::numeric as reversed_amount'),
      )
      .first(),
  ]);

  return {
    builder: {
      total_entries: num(bc?.total_entries),
      expected_amount: round2(num(bc?.expected_amount)),
      received_amount: round2(num(bc?.received_amount)),
      pending_amount: round2(Math.max(0, num(bc?.pending_amount))),
      tds_deducted: round2(num(bc?.tds_deducted)),
    },
    partner: {
      total_entries: num(pc?.total_entries),
      calculated_amount: round2(num(pc?.calculated_amount)),
      payable_amount: round2(num(pc?.payable_amount)),
      paid_amount: round2(num(pc?.paid_amount)),
      reversed_amount: round2(num(pc?.reversed_amount)),
    },
  };
}

export class SalesManagerDashboardService {
  private key(scope: SmScope, widget: string, suffix = '') {
    return `sm:dash:${scope.cityId}:${widget}${suffix ? `:${suffix}` : ''}`;
  }

  async getFilters(scope: SmScope) {
    const [projects, builders, sources] = await Promise.all([
      db('projects')
        .where({ city_id: scope.cityId })
        .whereNull('deleted_at')
        .orderBy('name', 'asc')
        .select('id', 'name', 'builder_id'),
      db('builders as b')
        .join('projects as p', 'p.builder_id', 'b.id')
        .where('p.city_id', scope.cityId)
        .whereNull('p.deleted_at')
        .distinct('b.id', 'b.name')
        .orderBy('b.name', 'asc'),
      db('leads')
        .where({ city_id: scope.cityId, assignment_queue: 'sales' })
        .whereNull('deleted_at')
        .whereNotNull('source')
        .distinct('source')
        .orderBy('source', 'asc'),
    ]);

    return {
      projects: projects.map((p) => ({
        id: num(p.id),
        name: String(p.name),
        builder_id: p.builder_id ? num(p.builder_id) : null,
      })),
      builders: builders.map((b) => ({ id: num(b.id), name: String(b.name) })),
      sources: sources.map((s) => ({
        value: String(s.source),
        label: String(s.source).replace(/_/g, ' '),
      })),
    };
  }

  async getSummary(scope: SmScope, from: string, to: string, filters: SmDashFilters, bypass: boolean) {
    const fKey = `${from}:${to}:${filters.project_id ?? ''}:${filters.builder_id ?? ''}:${filters.source ?? ''}`;
    const data = await withSmCache(this.key(scope, 'summary', fKey), 60, bypass, async () => {
      const prev = getCcmPreviousPeriod(from, to);
      const latestAssign = db('lead_assignments as la1')
        .distinctOn('la1.lead_id')
        .select('la1.lead_id', 'la1.action_deadline', 'la1.sla_breached', 'la1.escalated_at')
        .orderBy('la1.lead_id', 'asc')
        .orderBy('la1.created_at', 'desc')
        .as('la');

      const [cur, previous, commissionPipeline, leadPending, svToday, bkPending, execCount] = await Promise.all([
        getPeriodKpis(scope.cityId, from, to, filters),
        getPeriodKpis(scope.cityId, prev.from, prev.to, filters),
        getCommissionPipeline(scope.cityId, from, to, filters),
        db('leads as l')
          .leftJoin(latestAssign, 'la.lead_id', 'l.id')
          .where({ 'l.city_id': scope.cityId, 'l.assignment_queue': 'sales' })
          .whereNull('l.deleted_at')
          .select(
            db.raw(`COUNT(*) FILTER (WHERE l.current_assigned_to IS NULL)::int as unassigned`),
            db.raw(`COUNT(*) FILTER (WHERE COALESCE(la.sla_breached, FALSE) = TRUE OR la.action_deadline < NOW())::int as sla_breached`),
            db.raw(`COUNT(*) FILTER (WHERE la.escalated_at IS NOT NULL)::int as escalations`),
          )
          .first(),
        db('site_visits as sv')
          .join('leads as l', 'l.id', 'sv.lead_id')
          .where('l.city_id', scope.cityId)
          .where('sv.status', 'scheduled')
          .whereRaw(`sv.scheduled_date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date`)
          .count<{ count: string }[]>('sv.id as count')
          .first(),
        db('bookings as b')
          .join('projects as p', 'p.id', 'b.project_id')
          .where('p.city_id', scope.cityId)
          .select(
            db.raw(`COUNT(*) FILTER (WHERE b.status = 'builder_confirmed')::int as pending_crm`),
            db.raw(`COUNT(*) FILTER (WHERE b.status = 'pending')::int as pending_builder`),
            db.raw(`COUNT(*) FILTER (WHERE b.status IN ('cancelled','auto_cancelled'))::int as cancelled`),
          )
          .first(),
        db('users')
          .where({ city_id: scope.cityId, role_slug: 'sales_executive', status: 'active' })
          .whereNull('deleted_at')
          .count<{ count: string }[]>('id as count')
          .first(),
      ]);

      return {
        manager: { id: scope.managerId, name: scope.managerName, employee_code: scope.employeeCode },
        city: { id: scope.cityId, name: scope.cityName, state_code: scope.stateCode },
        filters: {
          from,
          to,
          project_id: filters.project_id ?? null,
          builder_id: filters.builder_id ?? null,
          source: filters.source ?? 'all',
          previous_period: prev,
        },
        kpi: {
          sales_leads: { total: cur.sales_leads, previous_total: previous.sales_leads, delta_percent: calcCcmDeltaPercent(cur.sales_leads, previous.sales_leads) },
          site_visits_scheduled: { total: cur.site_visits_scheduled, previous_total: previous.site_visits_scheduled, delta_percent: calcCcmDeltaPercent(cur.site_visits_scheduled, previous.site_visits_scheduled) },
          site_visits_completed: { total: cur.site_visits_completed, previous_total: previous.site_visits_completed, delta_percent: calcCcmDeltaPercent(cur.site_visits_completed, previous.site_visits_completed) },
          bookings_created: { total: cur.bookings_created, previous_total: previous.bookings_created, delta_percent: calcCcmDeltaPercent(cur.bookings_created, previous.bookings_created) },
          bookings_confirmed: { total: cur.bookings_confirmed, previous_total: previous.bookings_confirmed, delta_percent: calcCcmDeltaPercent(cur.bookings_confirmed, previous.bookings_confirmed) },
          revenue_confirmed: { total: cur.revenue_confirmed, previous_total: previous.revenue_confirmed, delta_percent: calcCcmDeltaPercent(cur.revenue_confirmed, previous.revenue_confirmed) },
          revenue_pipeline: { total: cur.revenue_pipeline, previous_total: previous.revenue_pipeline, delta_percent: calcCcmDeltaPercent(cur.revenue_pipeline, previous.revenue_pipeline) },
        },
        conversion_ratios: {
          lead_to_visit_pct: pct(cur.site_visits_completed, cur.sales_leads),
          visit_to_booking_pct: pct(cur.bookings_created, cur.site_visits_completed),
          lead_to_booking_pct: pct(cur.bookings_created, cur.sales_leads),
          booking_confirmation_pct: pct(cur.bookings_confirmed, cur.bookings_created),
        },
        commission_pipeline: commissionPipeline,
        pending_actions: {
          unassigned_sales_queue: num(leadPending?.unassigned),
          today_site_visits: num(svToday?.count),
          bookings_pending_crm: num(bkPending?.pending_crm),
          bookings_pending_builder: num(bkPending?.pending_builder),
          active_escalations: num(leadPending?.escalations),
          sla_breached: num(leadPending?.sla_breached),
          active_sales_execs: num(execCount?.count),
          cancelled_bookings: num(bkPending?.cancelled),
        },
        generated_at: new Date().toISOString(),
      };
    });
    return { ...data, refreshed_manually: bypass };
  }

  async getFunnel(scope: SmScope, bypass: boolean) {
    return withSmCache(this.key(scope, 'funnel'), 300, bypass, async () => {
      const rows = await db('leads')
        .where({ city_id: scope.cityId, assignment_queue: 'sales' })
        .whereNull('deleted_at')
        .groupBy('status')
        .select('status', db.raw('COUNT(*)::int as count'));
      const map = Object.fromEntries(rows.map((r) => [String(r.status), num(r.count)]));
      const stages = [
        { key: 'assigned', label: 'Assigned', count: (map.new ?? 0) + (map.assigned ?? 0) },
        { key: 'interested', label: 'Contacted / Interested', count: (map.first_call_completed ?? 0) + (map.interested ?? 0) + (map.follow_up ?? 0) },
        { key: 'site_visit_scheduled', label: 'Site Visit Scheduled', count: map.site_visit_scheduled ?? 0 },
        { key: 'site_visit_completed', label: 'Site Visit Completed', count: map.site_visit_completed ?? 0 },
        { key: 'booking_completed', label: 'Booking Created', count: map.booking_completed ?? 0 },
        { key: 'booking_verified', label: 'Verified / Confirmed', count: (map.booking_verified ?? 0) + (map.commission_received ?? 0) + (map.partner_paid ?? 0) },
      ];
      return { total: Object.values(map).reduce((a, b) => a + b, 0), stages };
    });
  }

  async getTeamSnapshot(scope: SmScope, bypass: boolean) {
    return withSmCache(this.key(scope, 'team'), 120, bypass, async () => {
      const execs = await db('users')
        .where({ city_id: scope.cityId, role_slug: 'sales_executive', status: 'active' })
        .whereNull('deleted_at')
        .orderBy('first_name', 'asc')
        .select('id', 'employee_code', 'first_name', 'last_name');

      const [leadStats, svStats, bkStats] = await Promise.all([
        db('leads')
          .where({ city_id: scope.cityId, assignment_queue: 'sales' })
          .whereNull('deleted_at')
          .whereNotNull('current_assigned_to')
          .groupBy('current_assigned_to')
          .select('current_assigned_to as exec_id', db.raw('COUNT(*)::int as active_leads')),
        db('site_visits as sv')
          .join('leads as l', 'l.id', 'sv.lead_id')
          .where('l.city_id', scope.cityId)
          .groupBy('sv.assigned_sales_executive')
          .select(
            'sv.assigned_sales_executive as exec_id',
            db.raw(`COUNT(*) FILTER (WHERE sv.status = 'scheduled')::int as sv_scheduled`),
            db.raw(`COUNT(*) FILTER (WHERE sv.status = 'completed')::int as sv_completed`),
          ),
        db('bookings as b')
          .join('projects as p', 'p.id', 'b.project_id')
          .where('p.city_id', scope.cityId)
          .groupBy('b.sales_exec_id')
          .select(
            'b.sales_exec_id as exec_id',
            db.raw('COUNT(*)::int as bookings_created'),
            db.raw(`COUNT(*) FILTER (WHERE b.status IN ('confirmed','crm_verified'))::int as bookings_confirmed`),
            db.raw(`COALESCE(SUM(b.total_value) FILTER (WHERE b.status IN ('confirmed','crm_verified')), 0)::numeric as revenue_confirmed`),
          ),
      ]);

      const lm = new Map(leadStats.map((r) => [num(r.exec_id), num(r.active_leads)]));
      const svm = new Map(svStats.map((r) => [num(r.exec_id), { scheduled: num(r.sv_scheduled), completed: num(r.sv_completed) }]));
      const bkm = new Map(bkStats.map((r) => [num(r.exec_id), { created: num(r.bookings_created), confirmed: num(r.bookings_confirmed), revenue: round2(num(r.revenue_confirmed)) }]));

      return {
        executives: execs.map((e) => {
          const id = num(e.id);
          const sv = svm.get(id) ?? { scheduled: 0, completed: 0 };
          const bk = bkm.get(id) ?? { created: 0, confirmed: 0, revenue: 0 };
          return {
            id,
            employee_code: String(e.employee_code ?? ''),
            name: fullName(e.first_name, e.last_name, 'Executive'),
            active_leads: lm.get(id) ?? 0,
            sv_scheduled: sv.scheduled,
            sv_completed: sv.completed,
            bookings_created: bk.created,
            bookings_confirmed: bk.confirmed,
            revenue_confirmed: bk.revenue,
          };
        }),
      };
    });
  }

  async getTodaySiteVisits(scope: SmScope, bypass: boolean) {
    return withSmCache(this.key(scope, 'today-sv'), 30, bypass, async () => {
      const rows = await db('site_visits as sv')
        .join('leads as l', 'l.id', 'sv.lead_id')
        .join('customers as cu', 'cu.id', 'l.customer_id')
        .join('projects as p', 'p.id', 'sv.project_id')
        .leftJoin('users as u', 'u.id', 'sv.assigned_sales_executive')
        .where('l.city_id', scope.cityId)
        .where('sv.status', 'scheduled')
        .whereRaw(`sv.scheduled_date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date`)
        .orderBy('sv.scheduled_time', 'asc')
        .limit(10)
        .select('sv.id', 'sv.site_visit_code', 'sv.scheduled_time', 'cu.first_name as cf', 'cu.last_name as cl', 'p.name as project_name', 'u.first_name as uf', 'u.last_name as ul');

      return {
        total: rows.length,
        site_visits: rows.map((r) => ({
          id: num(r.id),
          site_visit_code: String(r.site_visit_code),
          scheduled_time: r.scheduled_time ? String(r.scheduled_time).slice(0, 5) : null,
          customer_name: fullName(r.cf, r.cl, 'Customer'),
          project_name: String(r.project_name),
          executive_name: fullName(r.uf, r.ul, 'Unassigned'),
        })),
      };
    });
  }

  async getBookingsWatch(scope: SmScope, bypass: boolean) {
    return withSmCache(this.key(scope, 'bookings-watch'), 120, bypass, async () => {
      const rows = await db('bookings as b')
        .join('projects as p', 'p.id', 'b.project_id')
        .join('customers as cu', 'cu.id', 'b.customer_id')
        .join('units as u', 'u.id', 'b.unit_id')
        .leftJoin('users as ex', 'ex.id', 'b.sales_exec_id')
        .where('p.city_id', scope.cityId)
        .whereIn('b.status', ['pending', 'builder_confirmed', 'cancelled', 'auto_cancelled'])
        .orderBy('b.updated_at', 'desc')
        .limit(10)
        .select('b.id', 'b.booking_code', 'b.status', 'b.booking_date', 'b.total_value', 'b.clawback_status', 'cu.first_name as cf', 'cu.last_name as cl', 'p.name as project_name', 'u.unit_number', 'ex.first_name as ef', 'ex.last_name as el');

      return {
        total: rows.length,
        bookings: rows.map((r) => ({
          id: num(r.id),
          booking_code: String(r.booking_code),
          status: String(r.status),
          status_display: BOOKING_STATUS_DISPLAY[String(r.status)] ?? String(r.status),
          booking_date: toDateStr(r.booking_date),
          total_value: num(r.total_value),
          clawback_status: r.clawback_status ? String(r.clawback_status) : null,
          customer_name: fullName(r.cf, r.cl, 'Customer'),
          project_name: String(r.project_name),
          unit_number: String(r.unit_number ?? ''),
          executive_name: fullName(r.ef, r.el, 'Unassigned'),
        })),
      };
    });
  }

  async getEscalations(scope: SmScope, bypass: boolean) {
    return withSmCache(this.key(scope, 'escalations'), 60, bypass, async () => {
      const latestAssign = db('lead_assignments as la1')
        .distinctOn('la1.lead_id')
        .select('la1.lead_id', 'la1.escalated_at')
        .orderBy('la1.lead_id', 'asc')
        .orderBy('la1.created_at', 'desc')
        .as('la');

      const rows = await db('leads as l')
        .join(latestAssign, 'la.lead_id', 'l.id')
        .join('customers as cu', 'cu.id', 'l.customer_id')
        .leftJoin('users as u', 'u.id', 'l.current_assigned_to')
        .where({ 'l.city_id': scope.cityId, 'l.assignment_queue': 'sales' })
        .whereNotNull('la.escalated_at')
        .whereNull('l.deleted_at')
        .orderBy('la.escalated_at', 'desc')
        .limit(10)
        .select('l.id', 'l.lead_code', 'l.status', 'cu.first_name as cf', 'cu.last_name as cl', 'cu.mobile', 'u.first_name as uf', 'u.last_name as ul', 'la.escalated_at');

      return {
        total: rows.length,
        escalations: rows.map((r) => ({
          lead_id: num(r.id),
          lead_code: String(r.lead_code),
          status: String(r.status),
          customer_name: fullName(r.cf, r.cl, 'Customer'),
          customer_mobile: maskMobileNumber(r.mobile),
          executive_name: fullName(r.uf, r.ul, 'Unassigned'),
          escalated_at: toIso(r.escalated_at),
        })),
      };
    });
  }

  async getActivityFeed(scope: SmScope, bypass: boolean) {
    return withSmCache(this.key(scope, 'activity'), 30, bypass, async () => {
      const [visits, bookings, statuses] = await Promise.all([
        db('site_visits as sv')
          .join('leads as l', 'l.id', 'sv.lead_id')
          .where('l.city_id', scope.cityId)
          .orderBy('sv.updated_at', 'desc')
          .limit(5)
          .select('sv.site_visit_code', 'sv.status', 'l.lead_code', 'sv.updated_at'),
        db('bookings as b')
          .join('projects as p', 'p.id', 'b.project_id')
          .where('p.city_id', scope.cityId)
          .orderBy('b.updated_at', 'desc')
          .limit(5)
          .select('b.booking_code', 'b.status', 'b.updated_at'),
        db('lead_status_history as h')
          .join('leads as l', 'l.id', 'h.lead_id')
          .where({ 'l.city_id': scope.cityId, 'l.assignment_queue': 'sales' })
          .orderBy('h.created_at', 'desc')
          .limit(5)
          .select('l.lead_code', 'h.to_status', 'h.created_at'),
      ]);

      const events = [
        ...visits.map((v) => ({ type: 'site_visit', title: `Site visit ${String(v.status)}: ${String(v.site_visit_code)}`, description: `Lead ${String(v.lead_code)}`, timestamp: toIso(v.updated_at) ?? new Date().toISOString() })),
        ...bookings.map((b) => ({ type: 'booking', title: `Booking ${String(b.status)}: ${String(b.booking_code)}`, description: BOOKING_STATUS_DISPLAY[String(b.status)] ?? String(b.status), timestamp: toIso(b.updated_at) ?? new Date().toISOString() })),
        ...statuses.map((s) => ({ type: 'status', title: `Lead updated: ${String(s.lead_code)}`, description: `Status → ${String(s.to_status).replace(/_/g, ' ')}`, timestamp: toIso(s.created_at) ?? new Date().toISOString() })),
      ]
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0, 10);

      return { events };
    });
  }
}

export const salesManagerDashboardService = new SalesManagerDashboardService();

export async function salesManagerDashboardRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('sales_manager')];

  app.get('/filters', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    return sendSuccess(reply, await salesManagerDashboardService.getFilters(scope), 'SM dashboard filters retrieved');
  });
  app.get('/summary', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const q = parseOrThrow(dateRangeSchema, req.query ?? {});
    const { from, to } = validateCcmDateRange(q.from, q.to);
    return sendSuccess(
      reply,
      await salesManagerDashboardService.getSummary(
        scope,
        from,
        to,
        { project_id: q.project_id, builder_id: q.builder_id, source: q.source },
        Boolean(q.bypass_cache),
      ),
      'SM dashboard summary retrieved',
    );
  });
  app.get('/funnel', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const q = parseOrThrow(dateRangeSchema, req.query ?? {});
    return sendSuccess(reply, await salesManagerDashboardService.getFunnel(scope, Boolean(q.bypass_cache)), 'Sales funnel retrieved');
  });
  app.get('/team-snapshot', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const q = parseOrThrow(dateRangeSchema, req.query ?? {});
    return sendSuccess(reply, await salesManagerDashboardService.getTeamSnapshot(scope, Boolean(q.bypass_cache)), 'Team snapshot retrieved');
  });
  app.get('/site-visits-today', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const q = parseOrThrow(dateRangeSchema, req.query ?? {});
    return sendSuccess(reply, await salesManagerDashboardService.getTodaySiteVisits(scope, Boolean(q.bypass_cache)), "Today's site visits retrieved");
  });
  app.get('/bookings-watch', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const q = parseOrThrow(dateRangeSchema, req.query ?? {});
    return sendSuccess(reply, await salesManagerDashboardService.getBookingsWatch(scope, Boolean(q.bypass_cache)), 'Bookings watch retrieved');
  });
  app.get('/escalations', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const q = parseOrThrow(dateRangeSchema, req.query ?? {});
    return sendSuccess(reply, await salesManagerDashboardService.getEscalations(scope, Boolean(q.bypass_cache)), 'Escalations retrieved');
  });
  app.get('/activity-feed', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await getSmScopeFromRequest(req);
    const q = parseOrThrow(dateRangeSchema, req.query ?? {});
    return sendSuccess(reply, await salesManagerDashboardService.getActivityFeed(scope, Boolean(q.bypass_cache)), 'Activity feed retrieved');
  });
}
