import type { Knex } from 'knex';
import type {
  SiteVisitCityRef,
  SiteVisitStatusHistoryItem,
} from '@real-estate/shared';
import type {
  SiteVisitCalendarQueryInput,
  SiteVisitListQueryInput,
} from '@real-estate/validation';
import { db } from '../../core/database/index.js';
import { SITE_VISIT_ASSIGNABLE_ROLES } from './site-visits.constants.js';
import type { SiteVisitExecutiveTargetRow, SiteVisitRowRaw } from './site-visits.types.js';

function toNum(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export class SiteVisitsRepository {
  constructor(private readonly database: Knex = db) {}

  async getCityAdminScope(userId: number): Promise<SiteVisitCityRef | null> {
    const row = await this.database('users as u')
      .join('cities as c', 'c.id', 'u.city_id')
      .leftJoin('states as s', 's.id', 'c.state_id')
      .where('u.id', userId)
      .where('u.role_slug', 'city_admin')
      .where('u.status', 'active')
      .whereNull('u.deleted_at')
      .where('c.status', 'active')
      .whereNull('c.deleted_at')
      .select('c.id', 'c.name', 's.code as state_code')
      .first();

    if (!row) return null;
    return {
      id: Number(row.id),
      name: String(row.name),
      state_code: row.state_code ? String(row.state_code) : undefined,
    };
  }

  async getFilterOptions(cityId: number): Promise<{
    projects: Array<{ id: number; name: string }>;
    executives: Array<{ id: number; name: string; role: string; role_slug: string }>;
  }> {
    const [projectRows, execRows] = await Promise.all([
      this.database('projects')
        .where({ city_id: cityId })
        .whereNull('deleted_at')
        .orderBy('name', 'asc')
        .select('id', 'name'),
      this.database('users as u')
        .join('roles as r', 'r.slug', 'u.role_slug')
        .where('u.city_id', cityId)
        .where('u.role_category', 'internal')
        .whereIn('u.role_slug', [...SITE_VISIT_ASSIGNABLE_ROLES])
        .where('u.status', 'active')
        .whereNull('u.deleted_at')
        .orderBy('u.first_name', 'asc')
        .select('u.id', 'u.first_name', 'u.last_name', 'r.name as role_name', 'u.role_slug'),
    ]);

    return {
      projects: projectRows.map((p) => ({ id: Number(p.id), name: String(p.name) })),
      executives: execRows.map((e) => ({
        id: Number(e.id),
        name: `${String(e.first_name)} ${String(e.last_name ?? '')}`.trim(),
        role: String(e.role_name),
        role_slug: String(e.role_slug),
      })),
    };
  }

  private applyListFilters(
    qb: Knex.QueryBuilder,
    cityId: number,
    query: SiteVisitListQueryInput,
  ): Knex.QueryBuilder {
    qb.where('pr.city_id', cityId).whereNull('l.deleted_at');

    if (query.status !== 'all') {
      qb.where('sv.status', query.status);
    }
    if (query.project_id) {
      qb.where('sv.project_id', query.project_id);
    }
    if (query.assigned_to) {
      qb.where('sv.assigned_sales_executive', query.assigned_to);
    }
    if (query.date_from) {
      qb.where('sv.scheduled_date', '>=', query.date_from);
    }
    if (query.date_to) {
      qb.where('sv.scheduled_date', '<=', query.date_to);
    }
    if (query.feedback_present === 'true') {
      qb.whereNotNull('sv.feedback').whereRaw("TRIM(sv.feedback) <> ''");
    } else if (query.feedback_present === 'false') {
      qb.where((sub) => {
        sub.whereNull('sv.feedback').orWhereRaw("TRIM(sv.feedback) = ''");
      });
    }
    if (query.search) {
      const term = `%${query.search}%`;
      qb.where((sub) => {
        sub
          .whereILike('sv.site_visit_code', term)
          .orWhereILike('l.lead_code', term)
          .orWhereILike('cu.first_name', term)
          .orWhereILike('cu.last_name', term)
          .orWhereILike('cu.mobile', term);
      });
    }

    return qb;
  }

  async listSiteVisits(
    cityId: number,
    query: SiteVisitListQueryInput,
  ): Promise<{ rows: SiteVisitRowRaw[]; total: number }> {
    const countQuery = this.database('site_visits as sv')
      .join('projects as pr', 'pr.id', 'sv.project_id')
      .join('leads as l', 'l.id', 'sv.lead_id')
      .join('customers as cu', 'cu.id', 'l.customer_id');

    this.applyListFilters(countQuery, cityId, query);
    const countRes = await countQuery.count('* as total').first();
    const total = toNum(countRes?.total);

    const sortColumnMap: Record<SiteVisitListQueryInput['sort_by'], string> = {
      scheduled_date: 'sv.scheduled_date',
      created_at: 'sv.created_at',
      status: 'sv.status',
    };
    const sortCol = sortColumnMap[query.sort_by] ?? 'sv.scheduled_date';
    const sortDir = query.sort_order === 'desc' ? 'desc' : 'asc';
    const offset = (query.page - 1) * query.limit;

    const dataQuery = this.database('site_visits as sv')
      .join('projects as pr', 'pr.id', 'sv.project_id')
      .leftJoin('builders as bu', 'bu.id', 'pr.builder_id')
      .join('leads as l', 'l.id', 'sv.lead_id')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('users as u', 'u.id', 'sv.assigned_sales_executive');

    this.applyListFilters(dataQuery, cityId, query);

    const rows = await dataQuery
      .orderBy(sortCol, sortDir)
      .orderBy('sv.scheduled_time', 'asc')
      .orderBy('sv.id', 'desc')
      .limit(query.limit)
      .offset(offset)
      .select(
        'sv.id',
        'sv.site_visit_code',
        'sv.lead_id',
        'l.lead_code',
        'l.status as lead_status',
        'cu.id as customer_id',
        this.database.raw("NULLIF(TRIM(COALESCE(cu.first_name, '') || ' ' || COALESCE(cu.last_name, '')), '') as customer_name"),
        'cu.mobile as customer_mobile',
        'sv.project_id',
        'pr.name as project_name',
        'pr.builder_id',
        'bu.name as builder_name',
        'sv.scheduled_date',
        'sv.scheduled_time',
        'sv.assigned_sales_executive',
        'u.employee_code as exec_employee_code',
        'u.first_name as exec_first_name',
        'u.last_name as exec_last_name',
        'u.mobile as exec_mobile',
        'sv.status',
        'sv.feedback',
        'sv.reschedule_count',
        'sv.created_at',
        'sv.updated_at',
      );

    return { rows: rows as SiteVisitRowRaw[], total };
  }

  async getSiteVisitDetailRaw(cityId: number, siteVisitId: number): Promise<SiteVisitRowRaw | null> {
    const row = await this.database('site_visits as sv')
      .join('projects as pr', 'pr.id', 'sv.project_id')
      .leftJoin('builders as bu', 'bu.id', 'pr.builder_id')
      .join('leads as l', 'l.id', 'sv.lead_id')
      .leftJoin('partners as pa', 'pa.id', 'l.source_partner_id')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('users as u', 'u.id', 'sv.assigned_sales_executive')
      .leftJoin('users as cr', 'cr.id', 'sv.created_by')
      .leftJoin('users as cb', 'cb.id', 'sv.cancelled_by')
      .leftJoin('users as rb', 'rb.id', 'sv.reassigned_by')
      .leftJoin('users as rsb', 'rsb.id', 'sv.rescheduled_by')
      .where('sv.id', siteVisitId)
      .where('pr.city_id', cityId)
      .whereNull('l.deleted_at')
      .select(
        'sv.id',
        'sv.site_visit_code',
        'sv.lead_id',
        'l.lead_code',
        'l.status as lead_status',
        'l.source as lead_source',
        'l.attribution_type as lead_attribution_type',
        'l.attribution_locked_until as lead_attribution_locked_until',
        'l.source_partner_id',
        'pa.name as partner_name',
        'pa.partner_code',
        'cu.id as customer_id',
        'cu.customer_code',
        this.database.raw("NULLIF(TRIM(COALESCE(cu.first_name, '') || ' ' || COALESCE(cu.last_name, '')), '') as customer_name"),
        'cu.mobile as customer_mobile',
        'cu.email as customer_email',
        'sv.project_id',
        'pr.project_code',
        'pr.name as project_name',
        'pr.address as project_location',
        'pr.builder_id',
        'bu.name as builder_name',
        'sv.scheduled_date',
        'sv.scheduled_time',
        'sv.assigned_sales_executive',
        'u.employee_code as exec_employee_code',
        'u.first_name as exec_first_name',
        'u.last_name as exec_last_name',
        'u.mobile as exec_mobile',
        'u.email as exec_email',
        'sv.status',
        'sv.feedback',
        'sv.created_by',
        'cr.first_name as creator_first_name',
        'cr.last_name as creator_last_name',
        'sv.cancelled_by',
        'cb.first_name as cancelled_by_first',
        'cb.last_name as cancelled_by_last',
        'sv.cancelled_at',
        'sv.cancellation_reason',
        'sv.reassigned_by',
        'rb.first_name as reassigned_by_first',
        'rb.last_name as reassigned_by_last',
        'sv.reassigned_at',
        'sv.reassignment_reason',
        'sv.rescheduled_by',
        'rsb.first_name as rescheduled_by_first',
        'rsb.last_name as rescheduled_by_last',
        'sv.rescheduled_at',
        'sv.reschedule_reason',
        'sv.reschedule_count',
        'sv.created_at',
        'sv.updated_at',
      )
      .first();

    return (row as SiteVisitRowRaw | undefined) ?? null;
  }

  async getBookingForLead(leadId: number) {
    const row = await this.database('bookings')
      .where({ lead_id: leadId })
      .orderBy('created_at', 'desc')
      .select('id', 'booking_code', 'status', 'booking_date', 'total_value')
      .first();
    if (!row) return null;
    return {
      id: Number(row.id),
      booking_code: String(row.booking_code),
      status: String(row.status),
      booking_date: String(row.booking_date).slice(0, 10),
      total_value: row.total_value !== null ? Number(row.total_value) : null,
    };
  }

  async getStatusHistory(siteVisitId: number): Promise<SiteVisitStatusHistoryItem[]> {
    const rows = await this.database('site_visit_status_history as h')
      .leftJoin('users as u', 'u.id', 'h.changed_by')
      .where('h.site_visit_id', siteVisitId)
      .orderBy('h.created_at', 'asc')
      .orderBy('h.id', 'asc')
      .select(
        'h.id',
        'h.from_status',
        'h.to_status',
        'h.notes',
        'h.created_at',
        'u.id as user_id',
        'u.first_name',
        'u.last_name',
      );

    return rows.map((r) => ({
      id: Number(r.id),
      from_status: r.from_status ? String(r.from_status) : null,
      to_status: String(r.to_status),
      changed_by: r.user_id
        ? {
            id: Number(r.user_id),
            name: `${String(r.first_name)} ${String(r.last_name ?? '')}`.trim(),
          }
        : null,
      notes: r.notes ? String(r.notes) : null,
      created_at: new Date(String(r.created_at)).toISOString(),
    }));
  }

  async getCalendarRows(cityId: number, query: SiteVisitCalendarQueryInput): Promise<SiteVisitRowRaw[]> {
    const monthStr = String(query.month).padStart(2, '0');
    const startDate = `${query.year}-${monthStr}-01`;
    const lastDay = new Date(Date.UTC(query.year, query.month, 0)).getUTCDate();
    const endDate = `${query.year}-${monthStr}-${String(lastDay).padStart(2, '0')}`;

    const qb = this.database('site_visits as sv')
      .join('projects as pr', 'pr.id', 'sv.project_id')
      .join('leads as l', 'l.id', 'sv.lead_id')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('users as u', 'u.id', 'sv.assigned_sales_executive')
      .where('pr.city_id', cityId)
      .whereNull('l.deleted_at')
      .whereBetween('sv.scheduled_date', [startDate, endDate]);

    if (query.project_id) {
      qb.where('sv.project_id', query.project_id);
    }
    if (query.assigned_to) {
      qb.where('sv.assigned_sales_executive', query.assigned_to);
    }

    const rows = await qb
      .orderBy('sv.scheduled_date', 'asc')
      .orderBy('sv.scheduled_time', 'asc')
      .select(
        'sv.id',
        'sv.site_visit_code',
        'sv.scheduled_date',
        'sv.scheduled_time',
        'sv.status',
        this.database.raw("NULLIF(TRIM(COALESCE(cu.first_name, '') || ' ' || COALESCE(cu.last_name, '')), '') as customer_name"),
        'pr.name as project_name',
        'u.first_name as exec_first_name',
        'u.last_name as exec_last_name',
      );

    return rows as SiteVisitRowRaw[];
  }

  async getExecutiveTarget(employeeId: number): Promise<SiteVisitExecutiveTargetRow | null> {
    const row = await this.database('users as u')
      .leftJoin('roles as r', 'r.slug', 'u.role_slug')
      .where('u.id', employeeId)
      .whereNull('u.deleted_at')
      .select(
        'u.id',
        'u.first_name',
        'u.last_name',
        'u.city_id',
        'u.role_category',
        'u.role_slug',
        'r.name as role_name',
        'u.status',
      )
      .first();

    if (!row) return null;
    return {
      id: Number(row.id),
      first_name: String(row.first_name),
      last_name: row.last_name ? String(row.last_name) : null,
      city_id: row.city_id !== null && row.city_id !== undefined ? Number(row.city_id) : null,
      role_category: String(row.role_category),
      role_slug: String(row.role_slug),
      role_name: String(row.role_name ?? row.role_slug),
      status: String(row.status),
    };
  }

  async getStats(cityId: number) {
    const [todayRows, weekRows, monthRows, execRows] = await Promise.all([
      this.database('site_visits as sv')
        .join('projects as pr', 'pr.id', 'sv.project_id')
        .where('pr.city_id', cityId)
        .whereRaw('sv.scheduled_date = CURRENT_DATE')
        .groupBy('sv.status')
        .select('sv.status', this.database.raw('COUNT(*)::int as cnt')),
      this.database('site_visits as sv')
        .join('projects as pr', 'pr.id', 'sv.project_id')
        .where('pr.city_id', cityId)
        .whereRaw("sv.scheduled_date >= date_trunc('week', CURRENT_DATE)::date")
        .whereRaw("sv.scheduled_date < (date_trunc('week', CURRENT_DATE) + INTERVAL '7 days')::date")
        .groupBy('sv.status')
        .select('sv.status', this.database.raw('COUNT(*)::int as cnt')),
      this.database('site_visits as sv')
        .join('projects as pr', 'pr.id', 'sv.project_id')
        .where('pr.city_id', cityId)
        .whereRaw("sv.scheduled_date >= date_trunc('month', CURRENT_DATE)::date")
        .whereRaw("sv.scheduled_date < (date_trunc('month', CURRENT_DATE) + INTERVAL '1 month')::date")
        .groupBy('sv.status')
        .select('sv.status', this.database.raw('COUNT(*)::int as cnt')),
      this.database('site_visits as sv')
        .join('projects as pr', 'pr.id', 'sv.project_id')
        .join('users as u', 'u.id', 'sv.assigned_sales_executive')
        .where('pr.city_id', cityId)
        .whereRaw("sv.scheduled_date >= date_trunc('month', CURRENT_DATE)::date")
        .groupBy('u.id', 'u.first_name', 'u.last_name')
        .select(
          'u.id',
          'u.first_name',
          'u.last_name',
          this.database.raw("COUNT(*) FILTER (WHERE sv.status = 'scheduled')::int as scheduled"),
          this.database.raw("COUNT(*) FILTER (WHERE sv.status = 'completed')::int as completed"),
        ),
    ]);

    const toStatusMap = (rows: Array<{ status: unknown; cnt: unknown }>) => {
      const m = { scheduled: 0, completed: 0, cancelled: 0, no_show: 0 };
      for (const r of rows) {
        const s = String(r.status);
        if (s in m) {
          m[s as keyof typeof m] = toNum(r.cnt);
        }
      }
      return m;
    };

    const today = toStatusMap(todayRows as Array<{ status: unknown; cnt: unknown }>);
    const week = toStatusMap(weekRows as Array<{ status: unknown; cnt: unknown }>);
    const month = toStatusMap(monthRows as Array<{ status: unknown; cnt: unknown }>);

    const weekTotal = week.scheduled + week.completed + week.cancelled + week.no_show;
    const weekFinished = week.completed + week.no_show;
    const weekRate = weekFinished > 0 ? Number(((week.completed / weekFinished) * 100).toFixed(2)) : 0;

    const monthTotal = month.scheduled + month.completed + month.cancelled + month.no_show;
    const monthRate = monthTotal > 0 ? Number(((month.completed / monthTotal) * 100).toFixed(2)) : 0;
    const noShowRate = monthTotal > 0 ? Number(((month.no_show / monthTotal) * 100).toFixed(2)) : 0;

    return {
      today,
      this_week: {
        total: weekTotal,
        ...week,
        completion_rate_percent: weekRate,
      },
      this_month: {
        total: monthTotal,
        ...month,
        completion_rate_percent: monthRate,
        no_show_rate_percent: noShowRate,
      },
      by_executive: execRows.map((e) => {
        const sched = toNum(e.scheduled);
        const comp = toNum(e.completed);
        const denom = sched + comp;
        return {
          id: Number(e.id),
          name: `${String(e.first_name)} ${String(e.last_name ?? '')}`.trim(),
          scheduled: sched,
          completed: comp,
          completion_rate: denom > 0 ? Number(((comp / denom) * 100).toFixed(1)) : 0,
        };
      }),
    };
  }
}

export const siteVisitsRepository = new SiteVisitsRepository();
