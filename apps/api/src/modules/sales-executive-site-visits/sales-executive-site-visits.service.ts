import type { Knex } from 'knex';
import { db, withTransaction } from '../../core/database/index.js';
import { emailService } from '../../core/email/index.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';
import { cacheInvalidatePattern, getRedisClient } from '../../core/redis/index.js';
import { logAudit } from '../audit/audit.service.js';
import { maskMobileNumber } from '../cc-manager-leads/cc-manager-leads.repository.js';
import type { SeScope } from '../sales-executive-dashboard/sales-executive-dashboard.service.js';
import { SE_CALL_BLOCKED_TERMINAL_STATUSES, SE_MAX_RESCHEDULE_COUNT } from '../sales-executive-leads/sales-executive-leads.constants.js';
import { salesExecutiveLeadsService } from '../sales-executive-leads/sales-executive-leads.service.js';
import { triggerSiteVisitReviewInvite } from '../reviews/reviews.service.js';
import {
  SE_SOURCE_DISPLAY,
  SE_SV_CACHE_TTL,
  SE_SV_STATUS_DISPLAY,
} from './sales-executive-site-visits.constants.js';
import type { SeSvListQuery } from './sales-executive-site-visits.schema.js';

interface AuditMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toDateStr(v: unknown): string {
  if (!v) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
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

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function withCache<T>(key: string, ttl: number, loader: () => Promise<T>): Promise<T> {
  try {
    const cached = await getRedisClient().get(key);
    if (cached) return JSON.parse(cached) as T;
  } catch {
    // Fallback to DB
  }
  const data = await loader();
  try {
    await getRedisClient().set(key, JSON.stringify(data), 'EX', ttl);
  } catch {
    // Non-fatal
  }
  return data;
}

export class SalesExecutiveSiteVisitsService {
  constructor(private readonly database: Knex = db) {}

  private async invalidateCache(execId: number) {
    try {
      await Promise.all([
        cacheInvalidatePattern(`se:sv:${execId}:*`),
        cacheInvalidatePattern(`se:dash:${execId}:*`),
      ]);
    } catch {
      // Non-fatal
    }
  }

  async assertOwnSiteVisit(svId: number, scope: SeScope, trx: Knex = this.database) {
    const sv = await trx('site_visits as sv')
      .join('leads as l', 'l.id', 'sv.lead_id')
      .where('sv.id', svId)
      .select('sv.*', 'l.city_id as lead_city_id')
      .first();
    if (!sv) throw new NotFoundError('Site visit not found');
    if (
      Number(sv.assigned_sales_executive) !== scope.execId ||
      Number(sv.lead_city_id) !== scope.cityId
    ) {
      throw new ForbiddenError('You do not have access to this site visit');
    }
    return sv;
  }

  async listSiteVisits(scope: SeScope, query: SeSvListQuery, exportAll = false) {
    if (query.date_from && query.date_to) {
      const fromMs = new Date(`${query.date_from}T00:00:00Z`).getTime();
      const toMs = new Date(`${query.date_to}T00:00:00Z`).getTime();
      if (toMs < fromMs) throw new ValidationError('End date cannot be before start date.');
      if ((toMs - fromMs) / 86_400_000 > 731) {
        throw new ValidationError('Date range cannot exceed 2 years.');
      }
    }

    const loader = async () => {
      const applyFilters = (qb: Knex.QueryBuilder) => {
        qb.where('sv.assigned_sales_executive', scope.execId)
          .where('l.city_id', scope.cityId)
          .whereNull('l.deleted_at');

        if (query.search?.trim()) {
          const term = `%${query.search.trim()}%`;
          qb.where((sub) => {
            sub
              .whereILike('sv.site_visit_code', term)
              .orWhereILike('l.lead_code', term)
              .orWhereILike('cu.first_name', term)
              .orWhereILike('cu.last_name', term)
              .orWhereILike('cu.mobile', term)
              .orWhereILike('p.name', term);
          });
        }
        if (query.preset === 'today') {
          qb.whereRaw(`sv.scheduled_date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date`);
        } else if (query.preset === 'upcoming_7_days') {
          qb.whereRaw(
            `sv.scheduled_date BETWEEN (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 1 AND (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 7`,
          );
        } else if (query.preset === 'completed') {
          qb.where('sv.status', 'completed');
        } else if (query.preset === 'cancelled') {
          qb.where('sv.status', 'cancelled');
        }

        if (query.status !== 'all') qb.where('sv.status', query.status);
        if (query.project_id) qb.where('sv.project_id', query.project_id);
        if (query.date_from) qb.where('sv.scheduled_date', '>=', query.date_from);
        if (query.date_to) qb.where('sv.scheduled_date', '<=', query.date_to);
        if (query.reschedule_count === '0') qb.where('sv.reschedule_count', 0);
        else if (query.reschedule_count === '1-2') qb.whereBetween('sv.reschedule_count', [1, 2]);
        else if (query.reschedule_count === '3-5') qb.whereBetween('sv.reschedule_count', [3, 5]);
      };

      const kpiRow = await this.database('site_visits as sv')
        .join('leads as l', 'l.id', 'sv.lead_id')
        .where('sv.assigned_sales_executive', scope.execId)
        .where('l.city_id', scope.cityId)
        .whereNull('l.deleted_at')
        .select(
          this.database.raw('COUNT(*)::int as total'),
          this.database.raw(`COUNT(*) FILTER (WHERE sv.status = 'scheduled')::int as scheduled`),
          this.database.raw(`COUNT(*) FILTER (WHERE sv.status = 'completed')::int as completed`),
          this.database.raw(`COUNT(*) FILTER (WHERE sv.status = 'cancelled')::int as cancelled`),
          this.database.raw(`COUNT(*) FILTER (WHERE sv.status = 'no_show')::int as no_show`),
          this.database.raw(`COUNT(*) FILTER (WHERE COALESCE(sv.reschedule_count, 0) > 0)::int as rescheduled`),
          this.database.raw(
            `COUNT(*) FILTER (WHERE sv.scheduled_date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date)::int as today_count`,
          ),
          this.database.raw(
            `COUNT(*) FILTER (WHERE sv.scheduled_date BETWEEN (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 1 AND (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 7)::int as upcoming_7_days_count`,
          ),
        )
        .first();

      const countQb = this.database('site_visits as sv')
        .join('leads as l', 'l.id', 'sv.lead_id')
        .join('customers as cu', 'cu.id', 'l.customer_id')
        .join('projects as p', 'p.id', 'sv.project_id');
      applyFilters(countQb);
      const countRow = await countQb.count<{ count: string }[]>('sv.id as count').first();
      const total = num(countRow?.count);

      const sortCol =
        query.sort_by === 'scheduled_date'
          ? 'sv.scheduled_date'
          : query.sort_by === 'scheduled_time'
            ? 'sv.scheduled_time'
            : 'sv.created_at';
      const sortDir = query.sort_order === 'asc' ? 'asc' : 'desc';

      const listQb = this.database('site_visits as sv')
        .join('leads as l', 'l.id', 'sv.lead_id')
        .join('customers as cu', 'cu.id', 'l.customer_id')
        .join('projects as p', 'p.id', 'sv.project_id');
      applyFilters(listQb);
      listQb
        .select(
          'sv.id',
          'sv.site_visit_code',
          'sv.status',
          'sv.scheduled_date',
          'sv.scheduled_time',
          'sv.reschedule_count',
          'sv.feedback',
          'l.id as lead_id',
          'l.lead_code',
          'l.status as lead_status',
          'l.source as lead_source',
          'cu.first_name as cust_first',
          'cu.last_name as cust_last',
          'cu.mobile as cust_mobile',
          'p.id as project_id',
          'p.name as project_name',
        )
        .orderByRaw(`${sortCol} ${sortDir} NULLS LAST`)
        .orderBy('sv.id', 'desc');

      if (exportAll) listQb.limit(5000);
      else listQb.limit(query.limit).offset((query.page - 1) * query.limit);

      const rows = await listQb;

      return {
        data: rows.map((r) => {
          const status = String(r.status);
          const scheduledDate = toDateStr(r.scheduled_date);
          const scheduledTime = r.scheduled_time ? String(r.scheduled_time).slice(0, 5) : null;
          const src = String(r.lead_source ?? 'customer_portal');
          const resCount = num(r.reschedule_count);
          const canAct = status === 'scheduled';
          return {
            id: num(r.id),
            site_visit_code: String(r.site_visit_code),
            status,
            status_display: SE_SV_STATUS_DISPLAY[status] ?? status.replace(/_/g, ' '),
            scheduled_date: scheduledDate,
            scheduled_time: scheduledTime,
            hours_until_visit: computeHoursUntil(scheduledDate, scheduledTime),
            reschedule_count: resCount,
            feedback: r.feedback ? String(r.feedback) : null,
            lead: {
              id: num(r.lead_id),
              lead_code: String(r.lead_code),
              status: String(r.lead_status),
              source_display: SE_SOURCE_DISPLAY[src] ?? src.replace(/_/g, ' '),
            },
            customer: {
              name: fullName(r.cust_first, r.cust_last),
              mobile: maskMobileNumber(r.cust_mobile),
            },
            project: {
              id: num(r.project_id),
              name: String(r.project_name),
            },
            actions_available: {
              can_call: canAct,
              can_mark_complete: canAct,
              can_reschedule: canAct && resCount < SE_MAX_RESCHEDULE_COUNT,
              can_cancel: canAct,
            },
          };
        }),
        kpis: {
          total: num(kpiRow?.total),
          scheduled: num(kpiRow?.scheduled),
          completed: num(kpiRow?.completed),
          cancelled: num(kpiRow?.cancelled),
          no_show: num(kpiRow?.no_show),
          rescheduled: num(kpiRow?.rescheduled),
          today_count: num(kpiRow?.today_count),
          upcoming_7_days_count: num(kpiRow?.upcoming_7_days_count),
        },
        pagination: {
          current_page: query.page,
          per_page: query.limit,
          total,
          total_pages: Math.max(1, Math.ceil(total / query.limit)),
        },
      };
    };

    if (exportAll) return loader();
    return withCache(
      `se:sv:${scope.execId}:list:${JSON.stringify(query)}`,
      SE_SV_CACHE_TTL.LIST,
      loader,
    );
  }

  async getFilters(scope: SeScope) {
    const projects = await this.database('site_visits as sv')
      .join('projects as p', 'p.id', 'sv.project_id')
      .join('leads as l', 'l.id', 'sv.lead_id')
      .where('sv.assigned_sales_executive', scope.execId)
      .where('l.city_id', scope.cityId)
      .distinct('p.id', 'p.name')
      .orderBy('p.name', 'asc');

    return {
      statuses: [
        { value: 'scheduled', label: 'Scheduled' },
        { value: 'completed', label: 'Completed' },
        { value: 'cancelled', label: 'Cancelled' },
        { value: 'no_show', label: 'No-show' },
      ],
      projects: projects.map((p) => ({ id: num(p.id), name: String(p.name) })),
      reschedule_options: [
        { value: '0', label: '0 reschedules' },
        { value: '1-2', label: '1–2 reschedules' },
        { value: '3-5', label: '3–5 reschedules' },
      ],
      presets: [
        { value: 'today', label: 'Today' },
        { value: 'upcoming_7_days', label: 'Upcoming 7 Days' },
        { value: 'all', label: 'All' },
        { value: 'completed', label: 'Completed' },
        { value: 'cancelled', label: 'Cancelled' },
      ],
    };
  }

  async getCalendar(scope: SeScope, monthInput?: string) {
    const month = monthInput ?? new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 7);
    const [yearStr, monStr] = month.split('-');
    const year = Number(yearStr);
    const mon = Number(monStr);
    const lastDay = new Date(Date.UTC(year, mon, 0)).getUTCDate();
    const fromDate = `${month}-01`;
    const toDate = `${month}-${String(lastDay).padStart(2, '0')}`;

    return withCache(`se:sv:${scope.execId}:cal:${month}`, SE_SV_CACHE_TTL.CALENDAR, async () => {
      const rows = await this.database('site_visits as sv')
        .join('leads as l', 'l.id', 'sv.lead_id')
        .join('customers as cu', 'cu.id', 'l.customer_id')
        .join('projects as p', 'p.id', 'sv.project_id')
        .where('sv.assigned_sales_executive', scope.execId)
        .where('l.city_id', scope.cityId)
        .whereBetween('sv.scheduled_date', [fromDate, toDate])
        .orderBy('sv.scheduled_date', 'asc')
        .orderBy('sv.scheduled_time', 'asc')
        .select(
          'sv.id',
          'sv.site_visit_code',
          'sv.scheduled_date',
          'sv.scheduled_time',
          'sv.status',
          'cu.first_name as cust_first',
          'cu.last_name as cust_last',
          'p.name as project_name',
        );

      const byDay = new Map<string, Array<Record<string, unknown>>>();
      for (const r of rows) {
        const d = toDateStr(r.scheduled_date);
        const list = byDay.get(d) ?? [];
        list.push({
          id: num(r.id),
          site_visit_code: String(r.site_visit_code),
          scheduled_time: r.scheduled_time ? String(r.scheduled_time).slice(0, 5) : null,
          status: String(r.status),
          customer_name: fullName(r.cust_first, r.cust_last),
          project_name: String(r.project_name),
        });
        byDay.set(d, list);
      }

      return {
        month,
        days: Array.from(byDay.entries()).map(([date, site_visits]) => ({ date, site_visits })),
      };
    });
  }

  async searchLeads(scope: SeScope, q: string, limit: number) {
    const qb = this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .where({
        'l.current_assigned_to': scope.execId,
        'l.city_id': scope.cityId,
        'l.assignment_queue': 'sales',
      })
      .whereNotIn('l.status', [...SE_CALL_BLOCKED_TERMINAL_STATUSES])
      .whereNull('l.deleted_at');

    if (q.trim()) {
      const term = `%${q.trim()}%`;
      qb.where((sub) => {
        sub
          .whereILike('l.lead_code', term)
          .orWhereILike('cu.first_name', term)
          .orWhereILike('cu.last_name', term)
          .orWhereILike('cu.mobile', term);
      });
    }

    const rows = await qb
      .orderBy('l.created_at', 'desc')
      .limit(limit)
      .select(
        'l.id',
        'l.lead_code',
        'l.status',
        'l.project_id',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'cu.mobile as cust_mobile',
        'p.name as project_name',
      );

    return {
      leads: rows.map((r) => ({
        id: num(r.id),
        lead_code: String(r.lead_code),
        customer_name: fullName(r.cust_first, r.cust_last),
        customer_mobile: maskMobileNumber(r.cust_mobile),
        project_id: r.project_id ? num(r.project_id) : null,
        project_name: r.project_name ? String(r.project_name) : null,
        status: String(r.status),
      })),
    };
  }

  async getSiteVisitDetail(svId: number, scope: SeScope) {
    await this.assertOwnSiteVisit(svId, scope);
    return withCache(`se:sv:${scope.execId}:detail:${svId}`, SE_SV_CACHE_TTL.DETAIL, async () => {
      const r = await this.database('site_visits as sv')
        .join('leads as l', 'l.id', 'sv.lead_id')
        .join('customers as cu', 'cu.id', 'l.customer_id')
        .join('projects as p', 'p.id', 'sv.project_id')
        .leftJoin('builders as b', 'b.id', 'p.builder_id')
        .where('sv.id', svId)
        .select(
          'sv.id',
          'sv.site_visit_code',
          'sv.status',
          'sv.scheduled_date',
          'sv.scheduled_time',
          'sv.reschedule_count',
          'sv.feedback',
          'sv.cancellation_reason',
          'sv.cancelled_at',
          'sv.customer_notes',
          'sv.created_at',
          'l.id as lead_id',
          'l.lead_code',
          'l.status as lead_status',
          'l.source as lead_source',
          'cu.id as cust_id',
          'cu.first_name as cust_first',
          'cu.last_name as cust_last',
          'cu.mobile as cust_mobile',
          'cu.email as cust_email',
          'p.id as project_id',
          'p.name as project_name',
          'p.location as project_location',
          'b.id as builder_id',
          'b.name as builder_name',
        )
        .first();

      if (!r) throw new NotFoundError('Site visit not found');
      const status = String(r.status);
      const scheduledDate = toDateStr(r.scheduled_date);
      const scheduledTime = r.scheduled_time ? String(r.scheduled_time).slice(0, 5) : null;
      const src = String(r.lead_source ?? 'customer_portal');
      const resCount = num(r.reschedule_count);
      const canAct = status === 'scheduled';

      return {
        id: num(r.id),
        site_visit_code: String(r.site_visit_code),
        status,
        status_display: SE_SV_STATUS_DISPLAY[status] ?? status.replace(/_/g, ' '),
        scheduled_date: scheduledDate,
        scheduled_time: scheduledTime,
        hours_until_visit: computeHoursUntil(scheduledDate, scheduledTime),
        reschedule_count: resCount,
        feedback: r.feedback ? String(r.feedback) : null,
        cancellation_reason: r.cancellation_reason ? String(r.cancellation_reason) : null,
        cancelled_at: toIso(r.cancelled_at),
        notes: r.customer_notes ? String(r.customer_notes) : null,
        created_at: toIso(r.created_at) ?? new Date().toISOString(),
        lead: {
          id: num(r.lead_id),
          lead_code: String(r.lead_code),
          status: String(r.lead_status),
          status_display: String(r.lead_status).replace(/_/g, ' '),
          source: src,
          source_display: SE_SOURCE_DISPLAY[src] ?? src.replace(/_/g, ' '),
        },
        customer: {
          id: num(r.cust_id),
          name: fullName(r.cust_first, r.cust_last),
          mobile: String(r.cust_mobile ?? ''),
          email: r.cust_email ? String(r.cust_email) : null,
        },
        project: {
          id: num(r.project_id),
          name: String(r.project_name),
          location: r.project_location ? String(r.project_location) : null,
          builder: r.builder_id ? { id: num(r.builder_id), name: String(r.builder_name) } : null,
        },
        assigned_to: {
          id: scope.execId,
          employee_code: scope.employeeCode,
          name: scope.name,
        },
        actions_available: {
          can_call: canAct,
          can_mark_complete: canAct,
          can_reschedule: canAct && resCount < SE_MAX_RESCHEDULE_COUNT,
          can_cancel: canAct,
          can_create_booking: false,
        },
      };
    });
  }

  async scheduleSiteVisit(
    input: { lead_id: number; project_id?: number; date: string; time: string; notes?: string },
    scope: SeScope,
    meta: AuditMeta,
  ) {
    const res = await salesExecutiveLeadsService.scheduleSiteVisit(
      input.lead_id,
      { project_id: input.project_id, date: input.date, time: input.time, notes: input.notes },
      scope,
      meta,
    );
    await this.invalidateCache(scope.execId);
    return { id: res.site_visit_id, ...res };
  }

  async completeSiteVisit(
    svId: number,
    input: { outcome: string; feedback: string; next_step: string },
    scope: SeScope,
    meta: AuditMeta,
  ) {
    const sv = await this.assertOwnSiteVisit(svId, scope);
    const leadId = num(sv.lead_id);
    const res = await salesExecutiveLeadsService.completeSiteVisit(leadId, svId, input, scope, meta);

    // If outcome is no_show, also transition lead to follow_up per SE-03 §9.2
    if (input.outcome === 'no_show') {
      await withTransaction(async (trx) => {
        const lead = await trx('leads').where({ id: leadId }).whereNull('deleted_at').first();
        if (lead && String(lead.status) !== 'follow_up') {
          await trx('leads').where({ id: leadId }).update({ status: 'follow_up', updated_at: trx.fn.now() });
          await trx('lead_status_history').insert({
            lead_id: leadId,
            from_status: String(lead.status),
            to_status: 'follow_up',
            changed_by: scope.execId,
            notes: `Site visit no-show: ${input.feedback}`,
          });
        }
      });
    }

    await this.invalidateCache(scope.execId);

    // Send verified review invitation for completed visits (skip no-shows)
    if (input.outcome !== 'no_show') {
      void triggerSiteVisitReviewInvite(svId);
    }

    return {
      ...res,
      lead_status_updated_to: input.outcome === 'no_show' ? 'follow_up' : res.lead_status_updated_to,
      redirect_url:
        input.next_step === 'create_booking'
          ? `/crm/sales-executive/leads/${leadId}?open_booking=true`
          : undefined,
    };
  }

  async rescheduleSiteVisit(
    svId: number,
    input: { date: string; time: string; reason: string },
    scope: SeScope,
    meta: AuditMeta,
  ) {
    const sv = await this.assertOwnSiteVisit(svId, scope);
    const res = await salesExecutiveLeadsService.rescheduleSiteVisit(
      num(sv.lead_id),
      svId,
      input,
      scope,
      meta,
    );
    await this.invalidateCache(scope.execId);
    return res;
  }

  async cancelSiteVisit(
    svId: number,
    input: { reason: string },
    scope: SeScope,
    meta: AuditMeta,
  ) {
    const res = await withTransaction(async (trx) => {
      const sv = await this.assertOwnSiteVisit(svId, scope, trx);
      if (String(sv.status) !== 'scheduled') {
        throw new ConflictError(`Cannot cancel site visit in status "${String(sv.status)}".`);
      }

      const cancelledAt = new Date();
      await trx('site_visits').where({ id: svId }).update({
        status: 'cancelled',
        cancelled_at: cancelledAt,
        cancelled_by: scope.execId,
        cancellation_reason: input.reason,
        updated_at: cancelledAt,
      });

      const lead = await trx('leads').where({ id: sv.lead_id }).select('customer_id').first();
      if (lead?.customer_id) {
        const cust = await trx('customers').where({ id: lead.customer_id }).select('email', 'first_name').first();
        if (cust?.email) {
          await emailService
            .queueEmailSafe({
              to: String(cust.email),
              subject: `Site visit cancelled: ${String(sv.site_visit_code)}`,
              text: `Hi ${String(cust.first_name ?? '')}, your site visit (${String(sv.site_visit_code)}) has been cancelled. Reason: ${input.reason}`,
              html: `<p>Hi ${String(cust.first_name ?? '')},</p><p>Your site visit (<strong>${String(sv.site_visit_code)}</strong>) has been cancelled.</p><p>Reason: ${input.reason}</p>`,
            })
            .catch(() => undefined);
        }
      }

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'site_visit',
          entity_id: svId,
          entity_label: String(sv.site_visit_code),
          city_id: scope.cityId,
          action: 'cancel',
          old_value: { status: 'scheduled' },
          new_value: { status: 'cancelled', reason: input.reason },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        site_visit_id: svId,
        status: 'cancelled',
        cancelled_at: cancelledAt.toISOString(),
        message: 'Site visit cancelled. Customer notified.',
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async exportExcel(scope: SeScope, query: SeSvListQuery, meta: AuditMeta) {
    const { data } = await this.listSiteVisits(scope, query, true);
    const headers = [
      'Site Visit Code',
      'Customer',
      'Mobile',
      'Lead Code',
      'Project',
      'Scheduled Date',
      'Scheduled Time',
      'Status',
      'Reschedule Count',
      'Feedback',
    ];
    const headerRow = `<Row>${headers.map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`).join('')}</Row>`;
    const bodyRows = data
      .map((item) => {
        const vals = [
          item.site_visit_code,
          item.customer.name,
          item.customer.mobile,
          item.lead.lead_code,
          item.project.name,
          item.scheduled_date,
          item.scheduled_time ?? '',
          item.status_display,
          String(item.reschedule_count),
          item.feedback ?? '',
        ];
        return `<Row>${vals.map((v) => `<Cell><Data ss:Type="String">${escapeXml(v)}</Data></Cell>`).join('')}</Row>`;
      })
      .join('');

    const xml =
      `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>` +
      `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">` +
      `<Worksheet ss:Name="My Site Visits"><Table>${headerRow}${bodyRows}</Table></Worksheet></Workbook>`;
    const buffer = Buffer.from(xml, 'utf-8');
    const safeCity = scope.cityName.replace(/[^A-Za-z0-9_-]/g, '_');
    const fileName = `MySiteVisits_Sales_${safeCity}_${new Date().toISOString().slice(0, 10)}.xlsx`;

    await logAudit({
      user_type: 'user',
      user_id: scope.execId,
      entity_type: 'report_export',
      entity_id: scope.execId,
      entity_label: fileName,
      city_id: scope.cityId,
      action: 'export',
      old_value: null,
      new_value: { file_name: fileName, row_count: data.length },
      ip_address: meta.ipAddress,
      user_agent: meta.userAgent,
    });

    return {
      fileName,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer,
    };
  }
}

export const salesExecutiveSiteVisitsService = new SalesExecutiveSiteVisitsService();
