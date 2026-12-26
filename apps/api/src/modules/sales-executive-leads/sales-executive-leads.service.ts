import type { Knex } from 'knex';
import { db, withTransaction } from '../../core/database/index.js';
import { emailService } from '../../core/email/index.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { logAudit } from '../audit/audit.service.js';
import {
  computeFollowupDue,
  computeSlaStatus,
  formatCallDuration,
} from '../cc-manager-leads/cc-manager-leads.repository.js';
import type { SeScope } from '../sales-executive-dashboard/sales-executive-dashboard.service.js';
import {
  SE_ACTIVE_BOOKING_STATUSES,
  SE_ALLOWED_STATUS_SET,
  SE_ALLOWED_STATUSES,
  SE_BOOKING_STATUS_DISPLAY,
  SE_CALL_BLOCKED_TERMINAL_STATUSES,
  SE_LEADS_AT_RISK_MINUTES,
  SE_MAX_RESCHEDULE_COUNT,
  SE_SOURCE_DISPLAY,
  SE_STATUS_DISPLAY,
  SE_TERMINAL_REASON_STATUSES,
} from './sales-executive-leads.constants.js';
import type { SeLeadsListQuery } from './sales-executive-leads.schema.js';

interface AuditMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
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

function fullName(first: unknown, last: unknown, fallback = 'Customer'): string {
  return `${String(first ?? '')} ${String(last ?? '')}`.trim() || fallback;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function validateSiteVisitWindow(date: string, time: string) {
  const [hhStr, mmStr] = time.split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 9 || hh > 18 || (hh === 18 && mm > 0)) {
    throw new ValidationError('Site visit time must be within business hours (09:00 to 18:00).');
  }

  const todayIst = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const targetMs = new Date(`${date}T00:00:00Z`).getTime();
  const todayMs = new Date(`${todayIst}T00:00:00Z`).getTime();
  const diffDays = Math.round((targetMs - todayMs) / 86_400_000);
  if (diffDays < 1 || diffDays > 30) {
    throw new ValidationError('Site visit date must be between tomorrow and 30 days from today.');
  }
}

export function deriveSalesCallStatus(
  outcome: 'connected' | 'no_answer' | 'busy' | 'wrong_number',
  subOutcome: string | undefined,
  oldStatus: string,
): string {
  if (outcome === 'connected') {
    if (subOutcome === 'ready_for_booking') return 'ready_for_booking';
    if (subOutcome === 'interested') return 'interested';
    if (subOutcome === 'not_interested') return 'not_interested';
    if (subOutcome === 'follow_up_needed') return 'follow_up';
    return oldStatus;
  }
  if (outcome === 'wrong_number') return 'invalid';
  return 'follow_up';
}

export class SalesExecutiveLeadsService {
  constructor(private readonly database: Knex = db) {}

  private async invalidateCache(execId: number) {
    try {
      await cacheInvalidatePattern(`se:dash:${execId}:*`);
    } catch {
      // Non-fatal
    }
  }

  async assertOwnLead(leadId: number, scope: SeScope, trx: Knex = this.database) {
    const lead = await trx('leads').where({ id: leadId }).whereNull('deleted_at').first();
    if (!lead) throw new NotFoundError('Lead not found');
    if (
      Number(lead.city_id) !== scope.cityId ||
      Number(lead.current_assigned_to) !== scope.execId ||
      String(lead.assignment_queue) !== 'sales'
    ) {
      throw new ForbiddenError('You do not have access to this lead');
    }
    return lead;
  }

  async listLeads(scope: SeScope, query: SeLeadsListQuery, exportAll = false) {
    const latestAssign = this.database('lead_assignments as la1')
      .distinctOn('la1.lead_id')
      .select('la1.lead_id', 'la1.action_deadline', 'la1.sla_breached')
      .orderBy('la1.lead_id', 'asc')
      .orderBy('la1.created_at', 'desc')
      .as('la');
    const nextFu = this.database('lead_followups as lf1')
      .whereNull('lf1.outcome')
      .whereNotNull('lf1.next_followup_at')
      .groupBy('lf1.lead_id')
      .select('lf1.lead_id', this.database.raw('MIN(lf1.next_followup_at) as next_followup_at'))
      .as('nf');
    const nextSv = this.database('site_visits as sv1')
      .where('sv1.status', 'scheduled')
      .groupBy('sv1.lead_id')
      .select('sv1.lead_id', this.database.raw('MIN(sv1.scheduled_date) as next_site_visit_date'))
      .as('nsv');
    const latestSv = this.database('site_visits as sv2')
      .distinctOn('sv2.lead_id')
      .select('sv2.lead_id', 'sv2.status as latest_sv_status')
      .orderBy('sv2.lead_id', 'asc')
      .orderBy('sv2.created_at', 'desc')
      .as('lsv');
    const latestBk = this.database('bookings as bk1')
      .distinctOn('bk1.lead_id')
      .select('bk1.lead_id', 'bk1.status as latest_bk_status')
      .orderBy('bk1.lead_id', 'asc')
      .orderBy('bk1.created_at', 'desc')
      .as('lbk');

    const applyFilters = (qb: Knex.QueryBuilder) => {
      qb.where('l.current_assigned_to', scope.execId)
        .where('l.city_id', scope.cityId)
        .where('l.assignment_queue', 'sales')
        .whereNull('l.deleted_at');

      if (query.search?.trim()) {
        const term = `%${query.search.trim()}%`;
        qb.where((sub) => {
          sub
            .whereILike('l.lead_code', term)
            .orWhereILike('cu.first_name', term)
            .orWhereILike('cu.last_name', term)
            .orWhereILike('cu.mobile', term);
        });
      }
      if (query.status !== 'all') qb.where('l.status', query.status);
      if (query.source !== 'all') qb.where('l.source', query.source);
      if (query.project_id) qb.where('l.project_id', query.project_id);
      if (query.date_from) qb.where('l.created_at', '>=', `${query.date_from}T00:00:00.000Z`);
      if (query.date_to) qb.where('l.created_at', '<=', `${query.date_to}T23:59:59.999Z`);
      if (query.sla === 'breached') {
        qb.where((sub) => sub.where('la.sla_breached', true).orWhereRaw('la.action_deadline < NOW()'));
      } else if (query.sla === 'at_risk') {
        qb.whereRaw(
          `COALESCE(la.sla_breached, FALSE) = FALSE AND la.action_deadline BETWEEN NOW() AND NOW() + (? * INTERVAL '1 minute')`,
          [SE_LEADS_AT_RISK_MINUTES],
        );
      } else if (query.sla === 'on_track') {
        qb.whereRaw(
          `COALESCE(la.sla_breached, FALSE) = FALSE AND (la.action_deadline IS NULL OR la.action_deadline > NOW() + (? * INTERVAL '1 minute'))`,
          [SE_LEADS_AT_RISK_MINUTES],
        );
      }
      if (query.followup_due === 'overdue') qb.whereRaw('nf.next_followup_at < NOW()');
      else if (query.followup_due === 'today') {
        qb.whereRaw(
          `(nf.next_followup_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date AND nf.next_followup_at >= NOW()`,
        );
      } else if (query.followup_due === 'upcoming') qb.whereRaw('nf.next_followup_at >= NOW()');
      else if (query.followup_due === 'none') qb.whereNull('nf.next_followup_at');

      if (query.site_visit_status === 'scheduled') qb.where('lsv.latest_sv_status', 'scheduled');
      else if (query.site_visit_status === 'completed') qb.where('lsv.latest_sv_status', 'completed');
      else if (query.site_visit_status === 'none') qb.whereNull('lsv.latest_sv_status');

      if (query.booking_status === 'none') qb.whereNull('lbk.latest_bk_status');
      else if (query.booking_status !== 'all') qb.where('lbk.latest_bk_status', query.booking_status);
    };

    const kpiRow = await this.database('leads as l')
      .leftJoin(latestAssign, 'la.lead_id', 'l.id')
      .leftJoin(latestSv, 'lsv.lead_id', 'l.id')
      .leftJoin(latestBk, 'lbk.lead_id', 'l.id')
      .where('l.current_assigned_to', scope.execId)
      .where('l.city_id', scope.cityId)
      .where('l.assignment_queue', 'sales')
      .whereNull('l.deleted_at')
      .select(
        this.database.raw('COUNT(*)::int as total'),
        this.database.raw(`COUNT(*) FILTER (WHERE lsv.latest_sv_status = 'scheduled')::int as sv_scheduled`),
        this.database.raw(`COUNT(*) FILTER (WHERE lsv.latest_sv_status = 'completed')::int as sv_completed`),
        this.database.raw(`COUNT(*) FILTER (WHERE lbk.latest_bk_status IS NOT NULL)::int as bookings_created`),
        this.database.raw(`COUNT(*) FILTER (WHERE l.status = 'interested')::int as interested`),
        this.database.raw(
          `COUNT(*) FILTER (WHERE COALESCE(la.sla_breached, FALSE) = TRUE OR la.action_deadline < NOW())::int as sla_breached`,
        ),
      )
      .first();

    const countQb = this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin(latestAssign, 'la.lead_id', 'l.id')
      .leftJoin(nextFu, 'nf.lead_id', 'l.id')
      .leftJoin(latestSv, 'lsv.lead_id', 'l.id')
      .leftJoin(latestBk, 'lbk.lead_id', 'l.id');
    applyFilters(countQb);
    const countRow = await countQb.count<{ count: string }[]>('l.id as count').first();
    const total = num(countRow?.count);

    const sortCol =
      query.sort_by === 'action_deadline'
        ? 'la.action_deadline'
        : query.sort_by === 'next_followup_at'
          ? 'nf.next_followup_at'
          : query.sort_by === 'next_site_visit_date'
            ? 'nsv.next_site_visit_date'
            : query.sort_by === 'status'
              ? 'l.status'
              : 'l.created_at';
    const sortDir = query.sort_order === 'asc' ? 'asc' : 'desc';

    const listQb = this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .leftJoin(latestAssign, 'la.lead_id', 'l.id')
      .leftJoin(nextFu, 'nf.lead_id', 'l.id')
      .leftJoin(nextSv, 'nsv.lead_id', 'l.id')
      .leftJoin(latestSv, 'lsv.lead_id', 'l.id')
      .leftJoin(latestBk, 'lbk.lead_id', 'l.id');
    applyFilters(listQb);
    listQb
      .select(
        'l.id',
        'l.lead_code',
        'l.status',
        'l.source',
        'l.created_at',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'cu.mobile as cust_mobile',
        'p.id as project_id',
        'p.name as project_name',
        'la.action_deadline',
        'la.sla_breached',
        'nf.next_followup_at',
        'nsv.next_site_visit_date',
        'lsv.latest_sv_status',
        'lbk.latest_bk_status',
      )
      .orderByRaw(`${sortCol} ${sortDir} NULLS LAST`)
      .orderBy('l.id', 'desc');

    if (exportAll) listQb.limit(5000);
    else listQb.limit(query.limit).offset((query.page - 1) * query.limit);

    const rows = await listQb;
    const nowMs = Date.now();

    const data = rows.map((r) => {
      const source = String(r.source ?? 'customer_portal');
      const status = String(r.status);
      const deadlineIso = toIso(r.action_deadline);
      const nextIso = toIso(r.next_followup_at);
      return {
        id: num(r.id),
        lead_code: String(r.lead_code),
        customer: {
          name: fullName(r.cust_first, r.cust_last),
          mobile: String(r.cust_mobile ?? '').trim(),
        },
        project: r.project_id ? { id: num(r.project_id), name: String(r.project_name) } : null,
        source,
        source_display: SE_SOURCE_DISPLAY[source] ?? source.replace(/_/g, ' '),
        status,
        status_display: SE_STATUS_DISPLAY[status] ?? status,
        site_visit: {
          next_scheduled_date: r.next_site_visit_date ? toDateStr(r.next_site_visit_date) : null,
          latest_status: r.latest_sv_status ? String(r.latest_sv_status) : null,
        },
        booking: {
          latest_status: r.latest_bk_status ? String(r.latest_bk_status) : null,
        },
        sla: {
          status: computeSlaStatus(Boolean(r.sla_breached), deadlineIso, status, nowMs),
          deadline: deadlineIso,
          breached: Boolean(r.sla_breached),
        },
        next_followup_at: nextIso,
        followup_due: computeFollowupDue(nextIso, nowMs),
        created_at: toIso(r.created_at) ?? new Date().toISOString(),
      };
    });

    return {
      data,
      kpis: {
        total: num(kpiRow?.total),
        sv_scheduled: num(kpiRow?.sv_scheduled),
        sv_completed: num(kpiRow?.sv_completed),
        bookings_created: num(kpiRow?.bookings_created),
        interested: num(kpiRow?.interested),
        sla_breached: num(kpiRow?.sla_breached),
      },
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getFilters(scope: SeScope) {
    const projectRows = await this.database('leads as l')
      .join('projects as p', 'p.id', 'l.project_id')
      .where('l.current_assigned_to', scope.execId)
      .where('l.city_id', scope.cityId)
      .where('l.assignment_queue', 'sales')
      .whereNull('l.deleted_at')
      .distinct('p.id', 'p.name')
      .orderBy('p.name', 'asc');

    return {
      statuses: ['assigned', 'first_call_completed', ...SE_ALLOWED_STATUSES, 'booking_verified'].map(
        (v) => ({ value: v, label: SE_STATUS_DISPLAY[v] ?? v }),
      ),
      update_statuses: SE_ALLOWED_STATUSES.map((v) => ({
        value: v,
        label: SE_STATUS_DISPLAY[v] ?? v,
      })),
      sources: Object.entries(SE_SOURCE_DISPLAY).map(([value, label]) => ({ value, label })),
      sla_options: [
        { value: 'breached', label: 'SLA Breached' },
        { value: 'at_risk', label: 'At Risk' },
        { value: 'on_track', label: 'On Track' },
      ],
      followup_options: [
        { value: 'overdue', label: 'Overdue' },
        { value: 'today', label: 'Today' },
        { value: 'upcoming', label: 'Upcoming' },
        { value: 'none', label: 'No Follow-up' },
      ],
      site_visit_options: [
        { value: 'scheduled', label: 'Scheduled' },
        { value: 'completed', label: 'Completed' },
        { value: 'none', label: 'No Site Visit' },
      ],
      booking_options: [
        { value: 'pending', label: 'Pending Builder Confirmation' },
        { value: 'builder_confirmed', label: 'Pending CRM Verification' },
        { value: 'crm_verified', label: 'Under Verification' },
        { value: 'confirmed', label: 'Confirmed' },
        { value: 'none', label: 'No Booking' },
      ],
      projects: projectRows.map((p) => ({ id: num(p.id), name: String(p.name) })),
    };
  }

  async getAvailableUnits(projectId: number, scope: SeScope) {
    const project = await this.database('projects')
      .where({ id: projectId, city_id: scope.cityId })
      .whereNull('deleted_at')
      .select('id', 'name')
      .first();
    if (!project) throw new NotFoundError('Project not found in your city');

    const rows = await this.database('units')
      .where({ project_id: projectId, status: 'available' })
      .whereNull('deleted_at')
      .orderBy('unit_number', 'asc')
      .select('id', 'unit_number', 'floor', 'unit_type', 'area_sqft', 'price', 'status');

    return {
      project_id: num(project.id),
      project_name: String(project.name),
      total: rows.length,
      units: rows.map((u) => ({
        id: num(u.id),
        unit_number: String(u.unit_number),
        floor: u.floor ? String(u.floor) : null,
        unit_type: u.unit_type ? String(u.unit_type) : null,
        area_sqft: u.area_sqft !== null ? num(u.area_sqft) : null,
        price: num(u.price),
        status: String(u.status),
      })),
    };
  }

  async getLeadDetail(leadId: number, scope: SeScope) {
    await this.assertOwnLead(leadId, scope);
    // Privacy: NEVER select source_partner_id, commission, or builder commission
    const r = await this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .leftJoin('builders as b', 'b.id', 'p.builder_id')
      .where('l.id', leadId)
      .select(
        'l.id',
        'l.lead_code',
        'l.status',
        'l.source',
        'l.notes',
        'l.assignment_queue',
        'l.created_at',
        'l.updated_at',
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
    if (!r) throw new NotFoundError('Lead not found');

    const [latestAssign, nextFu, callsCount, fusCount, visitsCount, bookingsCount] =
      await Promise.all([
        this.database('lead_assignments')
          .where({ lead_id: leadId })
          .orderBy('created_at', 'desc')
          .select('action_deadline', 'sla_breached', 'escalated_at')
          .first(),
        this.database('lead_followups')
          .where({ lead_id: leadId, user_id: scope.execId })
          .whereNull('outcome')
          .whereNotNull('next_followup_at')
          .orderBy('next_followup_at', 'asc')
          .select('next_followup_at')
          .first(),
        this.database('communications')
          .where({ entity_type: 'lead', entity_id: leadId, channel: 'call', user_id: scope.execId })
          .count<{ count: string }[]>('id as count')
          .first(),
        this.database('lead_followups')
          .where({ lead_id: leadId, user_id: scope.execId })
          .count<{ count: string }[]>('id as count')
          .first(),
        this.database('site_visits')
          .where({ lead_id: leadId, assigned_sales_executive: scope.execId })
          .count<{ count: string }[]>('id as count')
          .first(),
        this.database('bookings')
          .where({ lead_id: leadId, sales_exec_id: scope.execId })
          .count<{ count: string }[]>('id as count')
          .first(),
      ]);

    const status = String(r.status);
    const source = String(r.source ?? 'customer_portal');
    const dlIso = toIso(latestAssign?.action_deadline);
    const nfIso = toIso(nextFu?.next_followup_at);
    const isTerminal = SE_CALL_BLOCKED_TERMINAL_STATUSES.has(status);
    const nowMs = Date.now();

    return {
      id: num(r.id),
      lead_code: String(r.lead_code),
      status,
      status_display: SE_STATUS_DISPLAY[status] ?? status,
      source,
      source_display: SE_SOURCE_DISPLAY[source] ?? source.replace(/_/g, ' '),
      notes: r.notes ? String(r.notes) : null,
      assignment_queue: r.assignment_queue ? String(r.assignment_queue) : null,
      customer: {
        id: num(r.cust_id),
        name: fullName(r.cust_first, r.cust_last),
        mobile: String(r.cust_mobile ?? ''),
        email: r.cust_email ? String(r.cust_email) : null,
      },
      project: r.project_id
        ? {
            id: num(r.project_id),
            name: String(r.project_name),
            location: r.project_location ? String(r.project_location) : null,
            builder: r.builder_id ? { id: num(r.builder_id), name: String(r.builder_name) } : null,
          }
        : null,
      assigned_to: { id: scope.execId, employee_code: scope.employeeCode, name: scope.name },
      sla: {
        status: computeSlaStatus(Boolean(latestAssign?.sla_breached), dlIso, status, nowMs),
        deadline: dlIso,
        breached: Boolean(latestAssign?.sla_breached),
        escalated_at: toIso(latestAssign?.escalated_at),
      },
      next_followup: { due_at: nfIso, due_status: computeFollowupDue(nfIso, nowMs) },
      calls_count: num(callsCount?.count),
      followups_count: num(fusCount?.count),
      site_visits_count: num(visitsCount?.count),
      bookings_count: num(bookingsCount?.count),
      actions_available: {
        can_call: !isTerminal,
        can_change_status: !isTerminal,
        can_schedule_followup: !isTerminal,
        can_schedule_site_visit: !isTerminal,
        can_create_booking: !isTerminal && Boolean(r.project_id),
        can_escalate: true,
        can_reassign: false,
        can_crm_verify: false,
      },
      created_at: toIso(r.created_at) ?? new Date().toISOString(),
      updated_at: toIso(r.updated_at) ?? new Date().toISOString(),
    };
  }

  async logCall(
    leadId: number,
    input: {
      outcome: 'connected' | 'no_answer' | 'busy' | 'wrong_number';
      sub_outcome?: string;
      notes: string;
      duration_seconds?: number;
      next_followup_at?: string;
      followup_type?: string;
    },
    scope: SeScope,
    meta: AuditMeta,
  ) {
    if (input.outcome === 'connected') {
      if (!input.sub_outcome) throw new ValidationError('Outcome detail is required for connected calls.');
      if (input.notes.trim().length < 10) {
        throw new ValidationError('Notes (min 10 characters) are required for connected calls.');
      }
    }
    let parsedNext: Date | null = null;
    if (input.next_followup_at) {
      parsedNext = new Date(input.next_followup_at);
      if (Number.isNaN(parsedNext.getTime()) || parsedNext.getTime() <= Date.now()) {
        throw new ValidationError('Next follow-up must be a future date and time.');
      }
      if (!input.followup_type) throw new ValidationError('Follow-up type is required.');
    }

    const res = await withTransaction(async (trx) => {
      const lead = await this.assertOwnLead(leadId, scope, trx);
      const oldStatus = String(lead.status);
      if (SE_CALL_BLOCKED_TERMINAL_STATUSES.has(oldStatus)) {
        throw new ConflictError(`Cannot log call for lead in terminal status "${oldStatus}".`);
      }

      const content =
        input.notes.trim() ||
        `Call ${input.outcome.replace(/_/g, ' ')}${input.sub_outcome ? ` — ${input.sub_outcome.replace(/_/g, ' ')}` : ''}`;

      const [commRow] = await trx('communications')
        .insert({
          entity_type: 'lead',
          entity_id: leadId,
          channel: 'call',
          direction: 'outbound',
          content,
          duration: input.duration_seconds ?? null,
          status: input.outcome === 'connected' ? 'completed' : input.outcome,
          user_id: scope.execId,
        })
        .returning('id');

      const newStatus = deriveSalesCallStatus(input.outcome, input.sub_outcome, oldStatus);
      await trx('leads').where({ id: leadId }).update({ status: newStatus, updated_at: trx.fn.now() });
      if (newStatus !== oldStatus) {
        await trx('lead_status_history').insert({
          lead_id: leadId,
          from_status: oldStatus,
          to_status: newStatus,
          changed_by: scope.execId,
          notes: content,
        });
      }

      await trx('lead_followups')
        .where({ lead_id: leadId, user_id: scope.execId })
        .whereNull('outcome')
        .update({ outcome: input.sub_outcome ?? input.outcome });

      let scheduledFollowup: { id: number; next_followup_at: string; type: string } | null = null;
      if (parsedNext) {
        const [fuRow] = await trx('lead_followups')
          .insert({
            lead_id: leadId,
            user_id: scope.execId,
            type: input.followup_type ?? 'call',
            notes: content,
            next_followup_at: parsedNext,
          })
          .returning('id');
        scheduledFollowup = {
          id: num(fuRow?.id),
          next_followup_at: parsedNext.toISOString(),
          type: input.followup_type ?? 'call',
        };
      }

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: scope.cityId,
          action: 'call_logged',
          old_value: { status: oldStatus },
          new_value: { outcome: input.outcome, sub_outcome: input.sub_outcome ?? null, status: newStatus },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        call_id: num(commRow?.id),
        lead_id: leadId,
        outcome: input.outcome,
        sub_outcome: input.sub_outcome ?? null,
        status_updated_to: newStatus,
        status_changed: newStatus !== oldStatus,
        follow_up_scheduled: scheduledFollowup,
        message: scheduledFollowup
          ? 'Call logged. Status updated. Follow-up scheduled.'
          : 'Call logged. Status updated.',
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async updateStatus(
    leadId: number,
    input: { status: string; reason?: string },
    scope: SeScope,
    meta: AuditMeta,
  ) {
    if (!SE_ALLOWED_STATUS_SET.has(input.status)) {
      throw new BadRequestError('Sales Executive cannot set this status.');
    }
    if (SE_TERMINAL_REASON_STATUSES.has(input.status) && (!input.reason || input.reason.trim().length < 10)) {
      throw new ValidationError('Reason (10–500 characters) is required for terminal statuses.');
    }

    const res = await withTransaction(async (trx) => {
      const lead = await this.assertOwnLead(leadId, scope, trx);
      const fromStatus = String(lead.status);
      const reasonText = input.reason?.trim() || `Status updated to ${input.status}`;
      const changedAt = new Date();

      await trx('leads').where({ id: leadId }).update({ status: input.status, updated_at: changedAt });
      await trx('lead_status_history').insert({
        lead_id: leadId,
        from_status: fromStatus,
        to_status: input.status,
        changed_by: scope.execId,
        notes: reasonText,
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: scope.cityId,
          action: 'status_change',
          old_value: { status: fromStatus },
          new_value: { status: input.status, reason: reasonText },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        id: leadId,
        from_status: fromStatus,
        to_status: input.status,
        reason: reasonText,
        changed_at: changedAt.toISOString(),
        message: 'Status updated',
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async scheduleFollowup(
    leadId: number,
    input: { date: string; time: string; type: string; notes?: string },
    scope: SeScope,
    meta: AuditMeta,
  ) {
    const dt = new Date(`${input.date}T${input.time}:00+05:30`);
    if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
      throw new ValidationError('Follow-up date and time must be in the future.');
    }

    const res = await withTransaction(async (trx) => {
      const lead = await this.assertOwnLead(leadId, scope, trx);
      if (SE_CALL_BLOCKED_TERMINAL_STATUSES.has(String(lead.status))) {
        throw new ConflictError('Cannot schedule follow-up for a closed/terminal lead.');
      }

      const [row] = await trx('lead_followups')
        .insert({
          lead_id: leadId,
          user_id: scope.execId,
          type: input.type,
          notes: input.notes?.trim() || null,
          next_followup_at: dt,
        })
        .returning('id');

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: scope.cityId,
          action: 'followup_scheduled',
          old_value: null,
          new_value: { type: input.type, next_followup_at: dt.toISOString() },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return { id: num(row?.id), lead_id: leadId, type: input.type, next_followup_at: dt.toISOString(), message: 'Follow-up scheduled' };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async scheduleSiteVisit(
    leadId: number,
    input: { project_id?: number; date: string; time: string; notes?: string },
    scope: SeScope,
    meta: AuditMeta,
  ) {
    validateSiteVisitWindow(input.date, input.time);

    const res = await withTransaction(async (trx) => {
      const lead = await this.assertOwnLead(leadId, scope, trx);
      if (SE_CALL_BLOCKED_TERMINAL_STATUSES.has(String(lead.status))) {
        throw new ConflictError('Cannot schedule a site visit for a terminal lead.');
      }

      const targetProjectId = input.project_id ?? num(lead.project_id);
      if (!targetProjectId) throw new ValidationError('Project is required for scheduling a site visit.');
      const project = await trx('projects')
        .where({ id: targetProjectId, city_id: scope.cityId })
        .whereNull('deleted_at')
        .select('id', 'name')
        .first();
      if (!project) throw new NotFoundError('Project not found in your city.');

      const dup = await trx('site_visits')
        .where({ lead_id: leadId, scheduled_date: input.date, status: 'scheduled' })
        .first();
      if (dup) throw new ConflictError('A site visit is already scheduled for this lead on the selected date.');

      const year = input.date.slice(0, 4);
      const countRow = await trx('site_visits').count<{ count: string }[]>('id as count').first();
      const svCode = `SV-${year}-${String(num(countRow?.count) + 1).padStart(4, '0')}`;

      const [svRow] = await trx('site_visits')
        .insert({
          site_visit_code: svCode,
          lead_id: leadId,
          project_id: targetProjectId,
          scheduled_date: input.date,
          scheduled_time: input.time,
          assigned_sales_executive: scope.execId,
          status: 'scheduled',
          customer_notes: input.notes?.trim() || null,
          created_by: scope.execId,
        })
        .returning('id');

      const oldStatus = String(lead.status);
      if (oldStatus !== 'site_visit_scheduled') {
        await trx('leads').where({ id: leadId }).update({ status: 'site_visit_scheduled', updated_at: trx.fn.now() });
        await trx('lead_status_history').insert({
          lead_id: leadId,
          from_status: oldStatus,
          to_status: 'site_visit_scheduled',
          changed_by: scope.execId,
          notes: `Site visit ${svCode} scheduled for ${input.date} at ${input.time}`,
        });
      }

      const cust = await trx('customers').where({ id: lead.customer_id }).select('email', 'first_name').first();
      if (cust?.email) {
        await emailService
          .queueEmailSafe({
            to: String(cust.email),
            subject: `Site visit scheduled: ${String(project.name)}`,
            text: `Hi ${String(cust.first_name ?? '')}, your site visit (${svCode}) for ${String(project.name)} is scheduled on ${input.date} at ${input.time}.`,
            html: `<p>Hi ${String(cust.first_name ?? '')},</p><p>Your site visit (<strong>${svCode}</strong>) for <strong>${String(project.name)}</strong> is scheduled on ${input.date} at ${input.time}.</p>`,
          })
          .catch(() => undefined);
      }

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'site_visit',
          entity_id: num(svRow?.id),
          entity_label: svCode,
          city_id: scope.cityId,
          action: 'create',
          old_value: null,
          new_value: { lead_id: leadId, project_id: targetProjectId, scheduled_date: input.date, scheduled_time: input.time },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        site_visit_id: num(svRow?.id),
        site_visit_code: svCode,
        lead_id: leadId,
        project: { id: num(project.id), name: String(project.name) },
        scheduled_date: input.date,
        scheduled_time: input.time,
        status: 'scheduled',
        lead_status_updated_to: 'site_visit_scheduled',
        message: 'Site visit scheduled. Customer notified.',
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async completeSiteVisit(
    leadId: number,
    svId: number,
    input: { outcome: string; feedback: string; next_step: string },
    scope: SeScope,
    meta: AuditMeta,
  ) {
    const res = await withTransaction(async (trx) => {
      const lead = await this.assertOwnLead(leadId, scope, trx);
      const sv = await trx('site_visits').where({ id: svId, lead_id: leadId }).first();
      if (!sv) throw new NotFoundError('Site visit not found.');
      if (Number(sv.assigned_sales_executive) !== scope.execId) {
        throw new ForbiddenError('You can only complete your own site visits.');
      }
      if (String(sv.status) !== 'scheduled') {
        throw new ConflictError(`Cannot complete site visit in status "${String(sv.status)}".`);
      }

      const fullFeedback = `[${input.outcome.replace(/_/g, ' ')}] ${input.feedback}`;
      await trx('site_visits').where({ id: svId }).update({
        status: 'completed',
        feedback: fullFeedback,
        updated_at: trx.fn.now(),
      });

      const oldStatus = String(lead.status);
      let newStatus = oldStatus;
      if (input.outcome === 'liked_property' || input.outcome === 'interested') {
        newStatus = 'site_visit_completed';
      } else if (input.outcome === 'not_interested') {
        newStatus = 'not_interested';
      }

      if (newStatus !== oldStatus) {
        await trx('leads').where({ id: leadId }).update({ status: newStatus, updated_at: trx.fn.now() });
        await trx('lead_status_history').insert({
          lead_id: leadId,
          from_status: oldStatus,
          to_status: newStatus,
          changed_by: scope.execId,
          notes: fullFeedback,
        });
      }

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'site_visit',
          entity_id: svId,
          entity_label: String(sv.site_visit_code),
          city_id: scope.cityId,
          action: 'complete',
          old_value: { status: 'scheduled' },
          new_value: { status: 'completed', outcome: input.outcome, next_step: input.next_step },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        site_visit_id: svId,
        status: 'completed',
        lead_status_updated_to: newStatus,
        next_step: input.next_step,
        message: 'Site visit completed.',
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async rescheduleSiteVisit(
    leadId: number,
    svId: number,
    input: { date: string; time: string; reason: string },
    scope: SeScope,
    meta: AuditMeta,
  ) {
    validateSiteVisitWindow(input.date, input.time);

    const res = await withTransaction(async (trx) => {
      const lead = await this.assertOwnLead(leadId, scope, trx);
      const sv = await trx('site_visits').where({ id: svId, lead_id: leadId }).first();
      if (!sv) throw new NotFoundError('Site visit not found.');
      if (Number(sv.assigned_sales_executive) !== scope.execId) {
        throw new ForbiddenError('You can only reschedule your own site visits.');
      }
      if (String(sv.status) !== 'scheduled') {
        throw new ConflictError(`Cannot reschedule site visit in status "${String(sv.status)}".`);
      }
      const nextCount = num(sv.reschedule_count) + 1;
      if (nextCount > SE_MAX_RESCHEDULE_COUNT) {
        throw new ConflictError(`Maximum reschedule limit (${SE_MAX_RESCHEDULE_COUNT}) reached.`);
      }

      const fromDate = toDateStr(sv.scheduled_date);
      const fromTime = sv.scheduled_time ? String(sv.scheduled_time).slice(0, 5) : '';

      await trx('site_visits').where({ id: svId }).update({
        scheduled_date: input.date,
        scheduled_time: input.time,
        rescheduled_at: trx.fn.now(),
        rescheduled_by: scope.execId,
        reschedule_reason: input.reason,
        reschedule_count: nextCount,
        updated_at: trx.fn.now(),
      });

      const cust = await trx('customers').where({ id: lead.customer_id }).select('email', 'first_name').first();
      if (cust?.email) {
        await emailService
          .queueEmailSafe({
            to: String(cust.email),
            subject: `Site visit rescheduled: ${String(sv.site_visit_code)}`,
            text: `Hi ${String(cust.first_name ?? '')}, your site visit (${String(sv.site_visit_code)}) has been rescheduled to ${input.date} at ${input.time}.`,
            html: `<p>Hi ${String(cust.first_name ?? '')},</p><p>Your site visit (<strong>${String(sv.site_visit_code)}</strong>) has been rescheduled to <strong>${input.date} at ${input.time}</strong>.</p>`,
          })
          .catch(() => undefined);
      }

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'site_visit',
          entity_id: svId,
          entity_label: String(sv.site_visit_code),
          city_id: scope.cityId,
          action: 'reschedule',
          old_value: { date: fromDate, time: fromTime },
          new_value: { date: input.date, time: input.time, reason: input.reason },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        site_visit_id: svId,
        from_date: fromDate,
        to_date: input.date,
        from_time: fromTime,
        to_time: input.time,
        reschedule_count: nextCount,
        message: 'Site visit rescheduled. Customer notified.',
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async createBooking(
    leadId: number,
    input: {
      unit_id: number;
      booking_date: string;
      booking_amount: number;
      total_value: number;
      agreement_value?: number;
      notes?: string;
    },
    scope: SeScope,
    meta: AuditMeta,
  ) {
    if (input.agreement_value !== undefined && input.agreement_value > input.total_value) {
      throw new ValidationError('Agreement value cannot exceed total value.');
    }
    const todayIst = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
    if (input.booking_date > todayIst) {
      throw new ValidationError('Booking date cannot be in the future.');
    }

    const res = await withTransaction(async (trx) => {
      const lead = await this.assertOwnLead(leadId, scope, trx);
      if (SE_CALL_BLOCKED_TERMINAL_STATUSES.has(String(lead.status))) {
        throw new ConflictError('Cannot create booking for a terminal lead.');
      }

      const unit = await trx('units').where({ id: input.unit_id }).whereNull('deleted_at').forUpdate().first();
      if (!unit) throw new NotFoundError('Unit not found.');
      if (lead.project_id && num(unit.project_id) !== num(lead.project_id)) {
        throw new ValidationError('Selected unit must belong to the lead project.');
      }
      if (!['available', 'on_hold'].includes(String(unit.status))) {
        throw new ConflictError('Unit is not available for booking.');
      }

      const activeBooking = await trx('bookings')
        .where({ unit_id: input.unit_id })
        .whereIn('status', [...SE_ACTIVE_BOOKING_STATUSES])
        .first();
      if (activeBooking) {
        throw new ConflictError('Unit already has an active booking.');
      }

      const year = input.booking_date.slice(0, 4);
      const countRow = await trx('bookings').count<{ count: string }[]>('id as count').first();
      const seq = num(countRow?.count) + 1;
      const bookingCode = `BOOK-${year}-${String(seq).padStart(4, '0')}`;
      const deadline = new Date(Date.now() + 7 * 86_400_000);

      const [bk] = await trx('bookings')
        .insert({
          booking_code: bookingCode,
          booking_sequence: seq,
          lead_id: leadId,
          customer_id: lead.customer_id,
          project_id: unit.project_id,
          unit_id: input.unit_id,
          partner_id: lead.source_partner_id ?? null,
          sales_exec_id: scope.execId,
          booking_date: input.booking_date,
          booking_amount: input.booking_amount,
          total_value: input.total_value,
          agreement_value: input.agreement_value ?? null,
          status: 'pending',
          builder_action_deadline: deadline,
          notes: input.notes?.trim() || null,
          created_by: scope.execId,
        })
        .returning('id');

      await trx('units').where({ id: input.unit_id }).update({
        status: 'on_hold',
        last_verified_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      });

      const oldStatus = String(lead.status);
      await trx('leads').where({ id: leadId }).update({ status: 'booking_completed', updated_at: trx.fn.now() });
      if (oldStatus !== 'booking_completed') {
        await trx('lead_status_history').insert({
          lead_id: leadId,
          from_status: oldStatus,
          to_status: 'booking_completed',
          changed_by: scope.execId,
          notes: `Booking created: ${bookingCode}`,
        });
      }

      const proj = await trx('projects as p')
        .join('builders as b', 'b.id', 'p.builder_id')
        .where('p.id', unit.project_id)
        .select('p.name as project_name', 'b.contact_email', 'b.login_email')
        .first();
      const builderEmail = proj?.login_email ?? proj?.contact_email;
      if (builderEmail) {
        await emailService
          .queueEmailSafe({
            to: String(builderEmail),
            subject: `New booking pending confirmation: ${bookingCode}`,
            text: `A new booking (${bookingCode}) for unit ${String(unit.unit_number)} in ${String(proj?.project_name ?? '')} requires confirmation within 7 days.`,
            html: `<p>A new booking (<strong>${bookingCode}</strong>) for unit <strong>${String(unit.unit_number)}</strong> requires your confirmation within 7 days.</p>`,
          })
          .catch(() => undefined);
      }

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'booking',
          entity_id: num(bk?.id),
          entity_label: bookingCode,
          city_id: scope.cityId,
          action: 'create',
          old_value: null,
          new_value: { lead_id: leadId, unit_id: input.unit_id, booking_amount: input.booking_amount, total_value: input.total_value },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        id: num(bk?.id),
        booking_code: bookingCode,
        status: 'pending',
        unit: { id: input.unit_id, unit_number: String(unit.unit_number), status: 'on_hold' },
        builder_action_deadline: deadline.toISOString(),
        lead_status_updated_to: 'booking_completed',
        message: 'Booking created. Builder notified to confirm.',
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async editBooking(
    leadId: number,
    bookingId: number,
    input: { booking_amount?: number; agreement_value?: number; notes?: string },
    scope: SeScope,
    meta: AuditMeta,
  ) {
    const res = await withTransaction(async (trx) => {
      await this.assertOwnLead(leadId, scope, trx);
      const bk = await trx('bookings')
        .where({ id: bookingId, lead_id: leadId, sales_exec_id: scope.execId })
        .first();
      if (!bk) throw new NotFoundError('Booking not found.');
      if (String(bk.status) !== 'pending') {
        throw new ConflictError(`Booking can only be edited while pending. Current status: ${String(bk.status)}`);
      }

      const nextAgreement = input.agreement_value ?? (bk.agreement_value !== null ? num(bk.agreement_value) : undefined);
      if (nextAgreement !== undefined && nextAgreement > num(bk.total_value)) {
        throw new ValidationError('Agreement value cannot exceed total value.');
      }

      const updates: Record<string, unknown> = { updated_at: trx.fn.now() };
      if (input.booking_amount !== undefined) updates.booking_amount = input.booking_amount;
      if (input.agreement_value !== undefined) updates.agreement_value = input.agreement_value;
      if (input.notes !== undefined) updates.notes = input.notes.trim() || null;

      await trx('bookings').where({ id: bookingId }).update(updates);

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'booking',
          entity_id: bookingId,
          entity_label: String(bk.booking_code),
          city_id: scope.cityId,
          action: 'update',
          old_value: { booking_amount: num(bk.booking_amount), agreement_value: bk.agreement_value !== null ? num(bk.agreement_value) : null },
          new_value: updates,
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        id: bookingId,
        booking_amount: input.booking_amount ?? num(bk.booking_amount),
        agreement_value: nextAgreement ?? null,
        notes: input.notes !== undefined ? input.notes.trim() || null : bk.notes ? String(bk.notes) : null,
        message: 'Booking updated. Builder notified to re-confirm.',
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async escalateLead(leadId: number, input: { reason: string }, scope: SeScope, meta: AuditMeta) {
    const res = await withTransaction(async (trx) => {
      const lead = await this.assertOwnLead(leadId, scope, trx);
      const mgr = scope.managerId
        ? await trx('users').where({ id: scope.managerId, status: 'active' }).whereNull('deleted_at').first()
        : await trx('users')
            .where({ city_id: scope.cityId, role_slug: 'sales_manager', status: 'active' })
            .whereNull('deleted_at')
            .first();

      const mgrId = mgr ? num(mgr.id) : null;
      const mgrName = mgr ? fullName(mgr.first_name, mgr.last_name, 'Sales Manager') : 'Sales Manager';
      const escalatedAt = new Date();

      const latest = await trx('lead_assignments').where({ lead_id: leadId }).orderBy('created_at', 'desc').select('id').first();
      if (latest) {
        await trx('lead_assignments').where({ id: latest.id }).update({ escalated_at: escalatedAt, escalated_to: mgrId });
      }

      if (mgrId) {
        await trx('notifications').insert({
          user_id: mgrId,
          recipient_type: 'user',
          recipient_id: mgrId,
          channel: 'in_app',
          type: 'lead_escalated',
          title: `Lead ${String(lead.lead_code)} escalated by ${scope.name}`,
          message: input.reason,
          reference_type: 'lead',
          reference_id: leadId,
          is_read: false,
        });
        if (mgr?.email) {
          await emailService
            .queueEmailSafe({
              to: String(mgr.email),
              subject: `Lead escalated: ${String(lead.lead_code)}`,
              text: `${scope.name} escalated lead ${String(lead.lead_code)}. Reason: ${input.reason}`,
              html: `<p><strong>${scope.name}</strong> escalated lead <strong>${String(lead.lead_code)}</strong>.</p><p>Reason: ${input.reason}</p>`,
            })
            .catch(() => undefined);
        }
      }

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: scope.cityId,
          action: 'escalate',
          old_value: null,
          new_value: { escalated_to: mgrId, reason: input.reason },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        id: leadId,
        escalated_to: mgrId ? { id: mgrId, name: mgrName, role: 'Sales Manager' } : null,
        escalated_at: escalatedAt.toISOString(),
        message: 'Lead escalated to Sales Manager',
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async getLeadCalls(leadId: number, scope: SeScope) {
    await this.assertOwnLead(leadId, scope);
    const rows = await this.database('communications')
      .where({ entity_type: 'lead', entity_id: leadId, channel: 'call', user_id: scope.execId })
      .orderBy('created_at', 'desc');
    return {
      lead_id: leadId,
      total: rows.length,
      calls: rows.map((r) => ({
        id: num(r.id),
        channel: String(r.channel),
        direction: String(r.direction),
        content: r.content ? String(r.content) : null,
        duration: r.duration !== null ? num(r.duration) : null,
        duration_formatted: formatCallDuration(r.duration !== null ? num(r.duration) : null),
        status: r.status ? String(r.status) : null,
        created_at: toIso(r.created_at) ?? new Date().toISOString(),
      })),
    };
  }

  async getLeadFollowups(leadId: number, scope: SeScope) {
    await this.assertOwnLead(leadId, scope);
    const rows = await this.database('lead_followups')
      .where({ lead_id: leadId, user_id: scope.execId })
      .orderBy('created_at', 'desc');
    return {
      lead_id: leadId,
      total: rows.length,
      followups: rows.map((r) => ({
        id: num(r.id),
        type: String(r.type),
        outcome: r.outcome ? String(r.outcome) : null,
        notes: r.notes ? String(r.notes) : null,
        next_followup_at: toIso(r.next_followup_at),
        created_at: toIso(r.created_at) ?? new Date().toISOString(),
      })),
    };
  }

  async getLeadSiteVisits(leadId: number, scope: SeScope) {
    await this.assertOwnLead(leadId, scope);
    const rows = await this.database('site_visits as sv')
      .join('projects as p', 'p.id', 'sv.project_id')
      .where({ 'sv.lead_id': leadId, 'sv.assigned_sales_executive': scope.execId })
      .orderBy('sv.created_at', 'desc')
      .select('sv.id', 'sv.site_visit_code', 'sv.scheduled_date', 'sv.scheduled_time', 'sv.status', 'sv.feedback', 'sv.reschedule_count', 'p.id as project_id', 'p.name as project_name');

    return {
      lead_id: leadId,
      total: rows.length,
      site_visits: rows.map((sv) => {
        const status = String(sv.status);
        const canAct = status === 'scheduled';
        return {
          id: num(sv.id),
          site_visit_code: String(sv.site_visit_code),
          project: { id: num(sv.project_id), name: String(sv.project_name) },
          scheduled_date: toDateStr(sv.scheduled_date),
          scheduled_time: sv.scheduled_time ? String(sv.scheduled_time).slice(0, 5) : null,
          status,
          status_display: status.replace(/_/g, ' '),
          feedback: sv.feedback ? String(sv.feedback) : null,
          reschedule_count: num(sv.reschedule_count),
          can_mark_complete: canAct,
          can_reschedule: canAct && num(sv.reschedule_count) < SE_MAX_RESCHEDULE_COUNT,
        };
      }),
    };
  }

  async getLeadBookings(leadId: number, scope: SeScope) {
    await this.assertOwnLead(leadId, scope);
    // Privacy: NEVER select partner_id, commission_amount, commission_status
    const rows = await this.database('bookings as b')
      .join('units as u', 'u.id', 'b.unit_id')
      .where({ 'b.lead_id': leadId, 'b.sales_exec_id': scope.execId })
      .orderBy('b.created_at', 'desc')
      .select('b.id', 'b.booking_code', 'b.status', 'b.booking_date', 'b.booking_amount', 'b.total_value', 'b.agreement_value', 'b.notes', 'b.builder_action_deadline', 'u.id as unit_id', 'u.unit_number', 'u.unit_type');

    return {
      lead_id: leadId,
      total: rows.length,
      bookings: rows.map((b) => {
        const status = String(b.status);
        return {
          id: num(b.id),
          booking_code: String(b.booking_code),
          status,
          status_display: SE_BOOKING_STATUS_DISPLAY[status] ?? status.replace(/_/g, ' '),
          unit: { id: num(b.unit_id), unit_number: String(b.unit_number), unit_type: b.unit_type ? String(b.unit_type) : null },
          booking_date: toDateStr(b.booking_date),
          booking_amount: num(b.booking_amount),
          total_value: num(b.total_value),
          agreement_value: b.agreement_value !== null ? num(b.agreement_value) : null,
          notes: b.notes ? String(b.notes) : null,
          builder_action_deadline: toIso(b.builder_action_deadline),
          can_edit: status === 'pending',
        };
      }),
    };
  }

  async getLeadTimeline(leadId: number, scope: SeScope) {
    const lead = await this.assertOwnLead(leadId, scope);
    const [assigns, statuses, followups, visits, bookings] = await Promise.all([
      this.database('lead_assignments').where({ lead_id: leadId, assigned_to: scope.execId }).select('created_at'),
      this.database('lead_status_history').where({ lead_id: leadId, changed_by: scope.execId }).select('from_status', 'to_status', 'created_at'),
      this.database('lead_followups').where({ lead_id: leadId, user_id: scope.execId }).select('type', 'outcome', 'created_at'),
      this.database('site_visits').where({ lead_id: leadId, assigned_sales_executive: scope.execId }).select('site_visit_code', 'status', 'updated_at'),
      this.database('bookings').where({ lead_id: leadId, sales_exec_id: scope.execId }).select('booking_code', 'status', 'created_at'),
    ]);

    const events: Array<{ date: string; timestamp: string; event: string }> = [];
    const createdIso = toIso(lead.created_at) ?? new Date().toISOString();
    events.push({ date: createdIso.slice(0, 10), timestamp: createdIso, event: `Lead created (${SE_SOURCE_DISPLAY[String(lead.source)] ?? String(lead.source)})` });
    for (const a of assigns) {
      const ts = toIso(a.created_at) ?? createdIso;
      events.push({ date: ts.slice(0, 10), timestamp: ts, event: `Assigned to you (${scope.name})` });
    }
    for (const s of statuses) {
      const ts = toIso(s.created_at) ?? createdIso;
      events.push({ date: ts.slice(0, 10), timestamp: ts, event: `Status: ${SE_STATUS_DISPLAY[String(s.from_status ?? '')] ?? s.from_status ?? '—'} → ${SE_STATUS_DISPLAY[String(s.to_status)] ?? s.to_status}` });
    }
    for (const f of followups) {
      const ts = toIso(f.created_at) ?? createdIso;
      events.push({ date: ts.slice(0, 10), timestamp: ts, event: `${String(f.type)} follow-up${f.outcome ? ` — ${String(f.outcome).replace(/_/g, ' ')}` : ''}` });
    }
    for (const v of visits) {
      const ts = toIso(v.updated_at) ?? createdIso;
      events.push({ date: ts.slice(0, 10), timestamp: ts, event: `Site visit ${String(v.site_visit_code)} (${String(v.status)})` });
    }
    for (const b of bookings) {
      const ts = toIso(b.created_at) ?? createdIso;
      events.push({ date: ts.slice(0, 10), timestamp: ts, event: `Booking ${String(b.booking_code)} (${String(b.status)})` });
    }

    return {
      lead_id: leadId,
      events: events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    };
  }

  async exportLeadsExcel(scope: SeScope, query: SeLeadsListQuery, meta: AuditMeta) {
    const { data } = await this.listLeads(scope, query, true);
    const headers = ['Lead Code', 'Customer', 'Mobile', 'Project', 'Source', 'Status', 'Site Visit Status', 'Booking Status', 'SLA', 'Follow-up Due', 'Created At'];
    const headerRow = `<Row>${headers.map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`).join('')}</Row>`;
    const bodyRows = data
      .map((item) => {
        const vals = [
          item.lead_code,
          item.customer.name,
          item.customer.mobile,
          item.project?.name ?? '',
          item.source_display,
          item.status_display,
          item.site_visit.latest_status ?? '—',
          item.booking.latest_status ?? '—',
          item.sla.status,
          item.next_followup_at ? item.next_followup_at.slice(0, 16).replace('T', ' ') : '—',
          item.created_at.slice(0, 16).replace('T', ' '),
        ];
        return `<Row>${vals.map((v) => `<Cell><Data ss:Type="String">${escapeXml(v)}</Data></Cell>`).join('')}</Row>`;
      })
      .join('');

    const xml =
      `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>` +
      `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">` +
      `<Worksheet ss:Name="My Leads"><Table>${headerRow}${bodyRows}</Table></Worksheet></Workbook>`;
    const buffer = Buffer.from(xml, 'utf-8');
    const safeCity = scope.cityName.replace(/[^A-Za-z0-9_-]/g, '_');
    const fileName = `MyLeads_Sales_${safeCity}_${new Date().toISOString().slice(0, 10)}.xlsx`;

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

export const salesExecutiveLeadsService = new SalesExecutiveLeadsService();
