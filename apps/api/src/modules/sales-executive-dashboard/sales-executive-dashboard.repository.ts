import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import { maskMobileNumber } from '../cc-manager-leads/cc-manager-leads.repository.js';
import { SE_BOOKING_STATUS_DISPLAY, SE_SOURCE_DISPLAY } from './sales-executive-dashboard.constants.js';

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function fullName(first: unknown, last: unknown, fallback = 'Customer'): string {
  return `${String(first ?? '')} ${String(last ?? '')}`.trim() || fallback;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function computeHoursUntil(dateStr: string, timeStr: string | null): number {
  const t = timeStr ? timeStr.slice(0, 5) : '09:00';
  const target = new Date(`${dateStr}T${t}:00+05:30`);
  if (Number.isNaN(target.getTime())) return 0;
  return round2((target.getTime() - Date.now()) / 3_600_000);
}

export class SalesExecutiveDashboardRepository {
  constructor(private readonly database: Knex = db) {}

  async getExecutiveProfile(userId: number) {
    return this.database('users as u')
      .leftJoin('cities as c', 'c.id', 'u.city_id')
      .leftJoin('states as s', 's.id', 'c.state_id')
      .where('u.id', userId)
      .whereNull('u.deleted_at')
      .select(
        'u.id',
        'u.employee_code',
        'u.first_name',
        'u.last_name',
        'u.role_slug',
        'u.city_id',
        'u.manager_id',
        'u.status',
        'c.name as city_name',
        'c.status as city_status',
        's.code as state_code',
      )
      .first();
  }

  async getPeriodKpis(execId: number, cityId: number, from: string, to: string) {
    const fromIso = `${from}T00:00:00.000Z`;
    const toIsoEnd = `${to}T23:59:59.999Z`;

    const [leadsRow, svRow, bookingsRow] = await Promise.all([
      this.database('leads')
        .where({ current_assigned_to: execId, city_id: cityId, assignment_queue: 'sales' })
        .whereNull('deleted_at')
        .whereBetween('created_at', [fromIso, toIsoEnd])
        .count<{ count: string }[]>('id as count')
        .first(),
      this.database('site_visits as sv')
        .where('sv.assigned_sales_executive', execId)
        .whereBetween('sv.scheduled_date', [from, to])
        .select(
          this.database.raw('COUNT(*)::int as scheduled'),
          this.database.raw(`COUNT(*) FILTER (WHERE sv.status = 'completed')::int as completed`),
        )
        .first(),
      this.database('bookings as b')
        .where('b.sales_exec_id', execId)
        .whereBetween('b.created_at', [fromIso, toIsoEnd])
        .select(
          this.database.raw('COUNT(*)::int as created'),
          this.database.raw(`COUNT(*) FILTER (WHERE b.status = 'confirmed')::int as confirmed`),
          this.database.raw(
            `COALESCE(SUM(b.total_value) FILTER (WHERE b.status = 'confirmed'), 0)::numeric as revenue_confirmed`,
          ),
        )
        .first(),
    ]);

    return {
      my_leads: num(leadsRow?.count),
      site_visits_scheduled: num(svRow?.scheduled),
      site_visits_completed: num(svRow?.completed),
      bookings_created: num(bookingsRow?.created),
      bookings_confirmed: num(bookingsRow?.confirmed),
      revenue_confirmed: round2(num(bookingsRow?.revenue_confirmed)),
    };
  }

  async getPendingActions(execId: number, cityId: number) {
    const [svRow, leadsRow, bookingsRow] = await Promise.all([
      this.database('site_visits')
        .where('assigned_sales_executive', execId)
        .whereRaw(`scheduled_date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date`)
        .select(
          this.database.raw(`COUNT(*) FILTER (WHERE status = 'scheduled')::int as today_scheduled`),
          this.database.raw('COUNT(*)::int as total_today'),
        )
        .first(),
      this.database('leads')
        .where({
          current_assigned_to: execId,
          city_id: cityId,
          assignment_queue: 'sales',
          status: 'assigned',
        })
        .whereNull('deleted_at')
        .count<{ count: string }[]>('id as count')
        .first(),
      this.database('bookings')
        .where('sales_exec_id', execId)
        .select(
          this.database.raw(`COUNT(*) FILTER (WHERE status = 'builder_confirmed')::int as pending_crm`),
          this.database.raw(
            `COUNT(*) FILTER (WHERE status IN ('pending','builder_confirmed','crm_verified'))::int as in_progress`,
          ),
          this.database.raw(`COUNT(*) FILTER (WHERE status = 'crm_verified')::int as crm_verified`),
        )
        .first(),
    ]);

    return {
      today_site_visits: num(svRow?.today_scheduled),
      bookings_pending_crm: num(bookingsRow?.pending_crm),
      new_leads_first_contact: num(leadsRow?.count),
      site_visits_today: num(svRow?.total_today),
      bookings_in_progress: num(bookingsRow?.in_progress),
      crm_verified: num(bookingsRow?.crm_verified),
    };
  }

  async getTodaySiteVisits(execId: number) {
    const rows = await this.database('site_visits as sv')
      .join('leads as l', 'l.id', 'sv.lead_id')
      .join('customers as c', 'c.id', 'l.customer_id')
      .join('projects as p', 'p.id', 'sv.project_id')
      .where('sv.assigned_sales_executive', execId)
      .where('sv.status', 'scheduled')
      .whereRaw(`sv.scheduled_date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date`)
      .orderBy('sv.scheduled_time', 'asc')
      .select(
        'sv.id',
        'sv.site_visit_code',
        'sv.scheduled_date',
        'sv.scheduled_time',
        'sv.status',
        'sv.visit_mode',
        'l.id as lead_id',
        'l.lead_code',
        'c.first_name as cust_first',
        'c.last_name as cust_last',
        'c.mobile as cust_mobile',
        'p.id as project_id',
        'p.name as project_name',
      );

    return {
      total: rows.length,
      site_visits: rows.map((r) => {
        const scheduledDate =
          r.scheduled_date instanceof Date
            ? r.scheduled_date.toISOString().slice(0, 10)
            : String(r.scheduled_date).slice(0, 10);
        const scheduledTime = r.scheduled_time ? String(r.scheduled_time).slice(0, 5) : null;
        return {
          id: num(r.id),
          site_visit_code: String(r.site_visit_code),
          lead_id: num(r.lead_id),
          lead_code: String(r.lead_code),
          customer: {
            name: fullName(r.cust_first, r.cust_last),
            mobile: maskMobileNumber(r.cust_mobile),
          },
          project: { id: num(r.project_id), name: String(r.project_name) },
          scheduled_date: scheduledDate,
          scheduled_time: scheduledTime,
          visit_mode: r.visit_mode ? String(r.visit_mode) : null,
          status: String(r.status),
          hours_until_visit: computeHoursUntil(scheduledDate, scheduledTime),
        };
      }),
    };
  }

  async getUpcomingSiteVisits(execId: number) {
    const rows = await this.database('site_visits as sv')
      .join('leads as l', 'l.id', 'sv.lead_id')
      .join('customers as c', 'c.id', 'l.customer_id')
      .join('projects as p', 'p.id', 'sv.project_id')
      .where('sv.assigned_sales_executive', execId)
      .where('sv.status', 'scheduled')
      .whereRaw(
        `sv.scheduled_date BETWEEN (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 1 AND (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 7`,
      )
      .orderBy('sv.scheduled_date', 'asc')
      .orderBy('sv.scheduled_time', 'asc')
      .limit(10)
      .select(
        'sv.id',
        'sv.site_visit_code',
        'sv.scheduled_date',
        'sv.scheduled_time',
        'l.id as lead_id',
        'l.lead_code',
        'c.first_name as cust_first',
        'c.last_name as cust_last',
        'p.id as project_id',
        'p.name as project_name',
      );

    return {
      total: rows.length,
      site_visits: rows.map((r) => ({
        id: num(r.id),
        site_visit_code: String(r.site_visit_code),
        lead_id: num(r.lead_id),
        lead_code: String(r.lead_code),
        scheduled_date:
          r.scheduled_date instanceof Date
            ? r.scheduled_date.toISOString().slice(0, 10)
            : String(r.scheduled_date).slice(0, 10),
        scheduled_time: r.scheduled_time ? String(r.scheduled_time).slice(0, 5) : null,
        customer: { name: fullName(r.cust_first, r.cust_last) },
        project: { id: num(r.project_id), name: String(r.project_name) },
      })),
    };
  }

  async getNewLeads(execId: number, cityId: number) {
    const latestAssign = this.database('lead_assignments as la1')
      .distinctOn('la1.lead_id')
      .select('la1.lead_id', 'la1.created_at as assigned_at')
      .orderBy('la1.lead_id', 'asc')
      .orderBy('la1.created_at', 'desc')
      .as('la');

    const rows = await this.database('leads as l')
      .join('customers as c', 'c.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .leftJoin(latestAssign, 'la.lead_id', 'l.id')
      .where({
        'l.current_assigned_to': execId,
        'l.city_id': cityId,
        'l.assignment_queue': 'sales',
        'l.status': 'assigned',
      })
      .whereNull('l.deleted_at')
      .orderByRaw('COALESCE(la.assigned_at, l.created_at) DESC')
      .limit(5)
      .select(
        'l.id as lead_id',
        'l.lead_code',
        'l.source',
        'l.notes',
        'l.created_at',
        'c.first_name as cust_first',
        'c.last_name as cust_last',
        'c.mobile as cust_mobile',
        'p.id as project_id',
        'p.name as project_name',
        'la.assigned_at',
      );

    return {
      total: rows.length,
      leads: rows.map((r) => {
        const src = String(r.source ?? 'customer_portal');
        return {
          lead_id: num(r.lead_id),
          lead_code: String(r.lead_code),
          source_display: SE_SOURCE_DISPLAY[src] ?? src.replace(/_/g, ' '),
          customer: {
            name: fullName(r.cust_first, r.cust_last),
            mobile: maskMobileNumber(r.cust_mobile),
          },
          project: r.project_id ? { id: num(r.project_id), name: String(r.project_name) } : null,
          assigned_at: toIso(r.assigned_at ?? r.created_at),
          notes: r.notes ? String(r.notes) : null,
        };
      }),
    };
  }

  async getBookingsInProgress(execId: number) {
    // Privacy: NEVER select partner_id, commission_amount, commission_status
    const rows = await this.database('bookings as b')
      .join('customers as c', 'c.id', 'b.customer_id')
      .join('projects as p', 'p.id', 'b.project_id')
      .join('units as u', 'u.id', 'b.unit_id')
      .where('b.sales_exec_id', execId)
      .whereIn('b.status', ['pending', 'builder_confirmed', 'crm_verified'])
      .orderBy('b.created_at', 'desc')
      .limit(5)
      .select(
        'b.id',
        'b.booking_code',
        'b.status',
        'b.booking_date',
        'b.total_value',
        'b.agreement_value',
        'c.first_name as cust_first',
        'c.last_name as cust_last',
        'p.id as project_id',
        'p.name as project_name',
        'u.unit_number',
        'u.unit_type',
      );

    return {
      total: rows.length,
      bookings: rows.map((r) => {
        const status = String(r.status);
        return {
          id: num(r.id),
          booking_code: String(r.booking_code),
          status,
          status_display: SE_BOOKING_STATUS_DISPLAY[status] ?? status.replace(/_/g, ' '),
          customer: { name: fullName(r.cust_first, r.cust_last) },
          project: { id: num(r.project_id), name: String(r.project_name) },
          unit: {
            unit_number: String(r.unit_number ?? ''),
            unit_type: r.unit_type ? String(r.unit_type) : null,
          },
          booking_date:
            r.booking_date instanceof Date
              ? r.booking_date.toISOString().slice(0, 10)
              : String(r.booking_date ?? '').slice(0, 10),
          total_value: num(r.total_value),
          agreement_value: r.agreement_value !== null ? num(r.agreement_value) : null,
        };
      }),
    };
  }

  async getStatusBreakdown(execId: number, cityId: number) {
    const rows = await this.database('leads')
      .where({ current_assigned_to: execId, city_id: cityId, assignment_queue: 'sales' })
      .whereNull('deleted_at')
      .groupBy('status')
      .select('status', this.database.raw('COUNT(*)::int as count'));

    const breakdown: Record<string, number> = {
      new: 0,
      assigned: 0,
      first_call_completed: 0,
      interested: 0,
      follow_up: 0,
      site_visit_scheduled: 0,
      site_visit_completed: 0,
      booking_completed: 0,
      booking_verified: 0,
      lost_or_closed: 0,
    };
    let total = 0;

    for (const r of rows) {
      const s = String(r.status);
      const cnt = num(r.count);
      total += cnt;
      if (['lost', 'not_interested', 'cancelled', 'invalid'].includes(s)) {
        breakdown.lost_or_closed = (breakdown.lost_or_closed ?? 0) + cnt;
      } else {
        breakdown[s] = (breakdown[s] ?? 0) + cnt;
      }
    }

    return { total, breakdown };
  }

  async getPerformance(execId: number, cityId: number, from: string, to: string) {
    const kpis = await this.getPeriodKpis(execId, cityId, from, to);
    const leadToBooking =
      kpis.my_leads > 0 ? round2((kpis.bookings_created / kpis.my_leads) * 100) : 0;
    const svToBooking =
      kpis.site_visits_scheduled > 0
        ? round2((kpis.bookings_created / kpis.site_visits_scheduled) * 100)
        : 0;
    const avgBookingValue =
      kpis.bookings_confirmed > 0 ? round2(kpis.revenue_confirmed / kpis.bookings_confirmed) : 0;

    return {
      period: { from, to },
      leads_assigned: kpis.my_leads,
      site_visits_scheduled: kpis.site_visits_scheduled,
      site_visits_completed: kpis.site_visits_completed,
      bookings_created: kpis.bookings_created,
      bookings_confirmed: kpis.bookings_confirmed,
      revenue_confirmed: kpis.revenue_confirmed,
      lead_to_booking_percent: leadToBooking,
      site_visit_to_booking_percent: svToBooking,
      avg_booking_value: avgBookingValue,
    };
  }

  async getActivityFeed(execId: number) {
    const [visits, bookings, statuses, assigns, calls] = await Promise.all([
      this.database('site_visits as sv')
        .join('leads as l', 'l.id', 'sv.lead_id')
        .where('sv.assigned_sales_executive', execId)
        .orderBy('sv.updated_at', 'desc')
        .limit(5)
        .select('sv.id', 'sv.site_visit_code', 'sv.status', 'l.lead_code', 'sv.updated_at'),
      this.database('bookings as b')
        .where('b.sales_exec_id', execId)
        .orderBy('b.updated_at', 'desc')
        .limit(5)
        .select('b.id', 'b.booking_code', 'b.status', 'b.updated_at'),
      this.database('lead_status_history as h')
        .join('leads as l', 'l.id', 'h.lead_id')
        .where('h.changed_by', execId)
        .orderBy('h.created_at', 'desc')
        .limit(5)
        .select('h.lead_id', 'l.lead_code', 'h.to_status', 'h.created_at'),
      this.database('lead_assignments as a')
        .join('leads as l', 'l.id', 'a.lead_id')
        .where('a.assigned_to', execId)
        .orderBy('a.created_at', 'desc')
        .limit(5)
        .select('a.lead_id', 'l.lead_code', 'a.created_at'),
      this.database('communications as c')
        .join('leads as l', 'l.id', 'c.entity_id')
        .where({ 'c.user_id': execId, 'c.entity_type': 'lead', 'c.channel': 'call' })
        .orderBy('c.created_at', 'desc')
        .limit(5)
        .select('c.entity_id as lead_id', 'l.lead_code', 'c.status', 'c.created_at'),
    ]);

    const events: Array<{
      type: string;
      icon: string;
      title: string;
      description: string;
      timestamp: string;
    }> = [];

    for (const v of visits) {
      events.push({
        type: 'site_visit',
        icon: 'calendar',
        title: `Site visit ${String(v.status).replace(/_/g, ' ')}: ${String(v.site_visit_code)}`,
        description: `Lead ${String(v.lead_code)}`,
        timestamp: toIso(v.updated_at) ?? new Date().toISOString(),
      });
    }
    for (const b of bookings) {
      events.push({
        type: 'booking',
        icon: 'building',
        title: `Booking ${String(b.status).replace(/_/g, ' ')}: ${String(b.booking_code)}`,
        description: SE_BOOKING_STATUS_DISPLAY[String(b.status)] ?? String(b.status),
        timestamp: toIso(b.updated_at) ?? new Date().toISOString(),
      });
    }
    for (const s of statuses) {
      events.push({
        type: 'status',
        icon: 'refresh',
        title: `Status changed: ${String(s.lead_code)}`,
        description: `Updated to ${String(s.to_status).replace(/_/g, ' ')}`,
        timestamp: toIso(s.created_at) ?? new Date().toISOString(),
      });
    }
    for (const a of assigns) {
      events.push({
        type: 'assignment',
        icon: 'user-plus',
        title: `Lead assigned: ${String(a.lead_code)}`,
        description: 'Added to your sales queue',
        timestamp: toIso(a.created_at) ?? new Date().toISOString(),
      });
    }
    for (const c of calls) {
      events.push({
        type: 'call',
        icon: 'phone',
        title: `Call logged: ${String(c.lead_code)}`,
        description: `Outcome: ${String(c.status ?? 'completed').replace(/_/g, ' ')}`,
        timestamp: toIso(c.created_at) ?? new Date().toISOString(),
      });
    }

    return {
      events: events
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0, 10),
    };
  }
}

export const salesExecutiveDashboardRepository = new SalesExecutiveDashboardRepository();
