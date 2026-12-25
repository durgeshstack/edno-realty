import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import {
  CCM_LEAD_STATUS_DISPLAY,
  CCM_LEADS_AT_RISK_MINUTES,
  CCM_LEADS_CLOSED_CAPACITY_STATUSES,
  CCM_LEADS_TRANSFERABLE_STATUSES,
} from './cc-manager-leads.constants.js';
import type { CcmLeadsListQuery } from './cc-manager-leads.schema.js';
import type {
  CcmCallHistoryItem,
  CcmFollowupHistoryItem,
  CcmLeadDetailResponse,
  CcmLeadFollowupDue,
  CcmLeadListItem,
  CcmLeadSlaStatus,
  CcmLeadsListKpis,
  CcmTeamExecutiveOption,
  CcmTimelineEvent,
} from './cc-manager-leads.types.js';

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function fullName(first: unknown, last: unknown, fallback = 'Unknown'): string {
  const s = `${String(first ?? '')} ${String(last ?? '')}`.trim();
  return s || fallback;
}

export function maskMobileNumber(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (s.length <= 5) return '•••••';
  return `${s.slice(0, 5)}${'*'.repeat(Math.max(1, s.length - 6))}${s.slice(-1)}`;
}

export function formatCallDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return '0s';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
}

export function computeSlaStatus(
  breached: boolean,
  deadlineIso: string | null,
  status: string,
  nowMs = Date.now(),
): CcmLeadSlaStatus {
  if (CCM_LEADS_CLOSED_CAPACITY_STATUSES.includes(status as (typeof CCM_LEADS_CLOSED_CAPACITY_STATUSES)[number])) {
    return breached ? 'breached' : 'on_track';
  }
  if (breached) return 'breached';
  if (deadlineIso) {
    const deadlineMs = new Date(deadlineIso).getTime();
    if (Number.isFinite(deadlineMs)) {
      if (deadlineMs < nowMs) return 'breached';
      if (deadlineMs <= nowMs + CCM_LEADS_AT_RISK_MINUTES * 60_000) return 'at_risk';
    }
  }
  return 'on_track';
}

function istDateKey(ms: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));
}

export function computeFollowupDue(nextFollowupIso: string | null, nowMs = Date.now()): CcmLeadFollowupDue {
  if (!nextFollowupIso) return 'none';
  const dueMs = new Date(nextFollowupIso).getTime();
  if (!Number.isFinite(dueMs)) return 'none';
  if (dueMs < nowMs) return 'overdue';
  const todayKey = istDateKey(nowMs);
  const tomorrowKey = istDateKey(nowMs + 86_400_000);
  const dueKey = istDateKey(dueMs);
  if (dueKey === todayKey) return 'today';
  if (dueKey === tomorrowKey) return 'tomorrow';
  return 'upcoming';
}

export class CcManagerLeadsRepository {
  constructor(private readonly database: Knex = db) {}

  async getLeadSettings() {
    const rows = await this.database('settings')
      .whereIn('key', ['lead.max_per_executive', 'lead.sla_first_call_minutes'])
      .select('key', 'value');
    const map = new Map<string, number>();
    for (const r of rows) {
      const parsed = Number(r.value);
      if (Number.isFinite(parsed) && parsed > 0) map.set(String(r.key), parsed);
    }
    return {
      maxPerExecutive: map.get('lead.max_per_executive') ?? 50,
      slaFirstCallMinutes: map.get('lead.sla_first_call_minutes') ?? 15,
    };
  }

  async getTeamExecutiveIds(managerId: number, cityId: number): Promise<number[]> {
    const rows = await this.database('users')
      .where({
        manager_id: managerId,
        city_id: cityId,
        role_slug: 'call_center_executive',
        status: 'active',
      })
      .whereNull('deleted_at')
      .select('id');
    return rows.map((r) => num(r.id));
  }

  async getTeamExecutivesWithCapacity(
    managerId: number,
    cityId: number,
    maxPerExecutive: number,
  ): Promise<CcmTeamExecutiveOption[]> {
    const users = await this.database('users')
      .where({
        manager_id: managerId,
        city_id: cityId,
        role_slug: 'call_center_executive',
        status: 'active',
      })
      .whereNull('deleted_at')
      .orderBy('first_name', 'asc')
      .orderBy('id', 'asc')
      .select('id', 'employee_code', 'first_name', 'last_name');

    if (users.length === 0) return [];
    const ids = users.map((u) => num(u.id));

    const activeRows = await this.database('leads')
      .where('city_id', cityId)
      .whereIn('current_assigned_to', ids)
      .whereNull('deleted_at')
      .whereNotIn('status', [...CCM_LEADS_CLOSED_CAPACITY_STATUSES])
      .groupBy('current_assigned_to')
      .select(
        'current_assigned_to as exec_id',
        this.database.raw('COUNT(*)::int as active_leads'),
      );

    const activeMap = new Map<number, number>();
    for (const r of activeRows) activeMap.set(num(r.exec_id), num(r.active_leads));

    return users.map((u) => {
      const uid = num(u.id);
      const activeLeads = activeMap.get(uid) ?? 0;
      const pct = maxPerExecutive > 0 ? Math.min(100, Math.round((activeLeads / maxPerExecutive) * 100)) : 0;
      return {
        id: uid,
        employee_code: String(u.employee_code ?? ''),
        name: fullName(u.first_name, u.last_name, 'Executive'),
        active_leads: activeLeads,
        max_capacity: maxPerExecutive,
        capacity_percent: pct,
        available_capacity: Math.max(0, maxPerExecutive - activeLeads),
      };
    });
  }

  async getFilterProjects(cityId: number): Promise<Array<{ id: number; name: string }>> {
    const rows = await this.database('projects')
      .where('city_id', cityId)
      .whereNull('deleted_at')
      .orderBy('name', 'asc')
      .select('id', 'name');
    return rows.map((r) => ({ id: num(r.id), name: String(r.name) }));
  }

  async listScopedLeads(params: {
    cityId: number;
    managerId: number;
    teamIds: number[];
    query: CcmLeadsListQuery;
    exportAll?: boolean;
    maxExportRows?: number;
  }): Promise<{ items: CcmLeadListItem[]; total: number; kpis: CcmLeadsListKpis }> {
    const { cityId, managerId, teamIds, query, exportAll, maxExportRows } = params;

    const latestAssignmentSub = this.database('lead_assignments as la1')
      .distinctOn('la1.lead_id')
      .select('la1.lead_id', 'la1.action_deadline', 'la1.sla_breached', 'la1.created_at')
      .orderBy('la1.lead_id', 'asc')
      .orderBy('la1.created_at', 'desc')
      .as('la');

    const nextFollowupSub = this.database('lead_followups as lf1')
      .whereNull('lf1.outcome')
      .whereNotNull('lf1.next_followup_at')
      .groupBy('lf1.lead_id')
      .select('lf1.lead_id', this.database.raw('MIN(lf1.next_followup_at) as next_followup_at'))
      .as('nf');

    const baseScope = (qb: Knex.QueryBuilder) => {
      qb.where('l.city_id', cityId).whereNull('l.deleted_at');

      if (query.assignment === 'transferred') {
        qb.where('l.assignment_queue', 'sales').whereExists((sub) => {
          sub
            .select(this.database.raw('1'))
            .from('lead_assignments as lat')
            .whereRaw('lat.lead_id = l.id')
            .where('lat.assignment_type', 'transfer_to_sales')
            .where('lat.assigned_by', managerId);
        });
      } else {
        qb.where('l.assignment_queue', 'call_center').where((sub) => {
          sub.whereNull('l.current_assigned_to');
          if (teamIds.length > 0) {
            sub.orWhereIn('l.current_assigned_to', teamIds);
          }
        });
      }
    };

    const applyFilters = (qb: Knex.QueryBuilder) => {
      if (query.search && query.search.trim()) {
        const term = `%${query.search.trim()}%`;
        qb.where((sub) => {
          sub
            .whereILike('l.lead_code', term)
            .orWhereILike('cu.first_name', term)
            .orWhereILike('cu.last_name', term)
            .orWhereILike('cu.mobile', term)
            .orWhereRaw(
              `TRIM(COALESCE(cu.first_name, '') || ' ' || COALESCE(cu.last_name, '')) ILIKE ?`,
              [term],
            );
        });
      }
      if (query.status && query.status !== 'all') {
        if (query.status === 'unassigned') {
          qb.whereNull('l.current_assigned_to');
        } else {
          qb.where('l.status', query.status);
        }
      }
      if (query.assignment === 'unassigned') {
        qb.whereNull('l.current_assigned_to');
      } else if (query.assignment === 'assigned_to_team') {
        qb.whereNotNull('l.current_assigned_to');
      }
      if (query.assigned_to) {
        if (teamIds.includes(query.assigned_to)) {
          qb.where('l.current_assigned_to', query.assigned_to);
        } else {
          qb.whereRaw('1 = 0');
        }
      }
      if (query.source && query.source !== 'all') {
        qb.where('l.source', query.source);
      }
      if (query.project_id) {
        qb.where('l.project_id', query.project_id);
      }
      if (query.date_from) {
        qb.where('l.created_at', '>=', `${query.date_from}T00:00:00.000Z`);
      }
      if (query.date_to) {
        qb.where('l.created_at', '<=', `${query.date_to}T23:59:59.999Z`);
      }
      if (query.sla && query.sla !== 'all') {
        if (query.sla === 'breached') {
          qb.where((sub) => {
            sub.where('la.sla_breached', true).orWhereRaw('la.action_deadline < NOW()');
          });
        } else if (query.sla === 'at_risk') {
          qb.whereRaw(
            `COALESCE(la.sla_breached, FALSE) = FALSE AND la.action_deadline BETWEEN NOW() AND NOW() + (? * INTERVAL '1 minute')`,
            [CCM_LEADS_AT_RISK_MINUTES],
          );
        } else if (query.sla === 'on_track') {
          qb.whereRaw(
            `COALESCE(la.sla_breached, FALSE) = FALSE AND (la.action_deadline IS NULL OR la.action_deadline > NOW() + (? * INTERVAL '1 minute'))`,
            [CCM_LEADS_AT_RISK_MINUTES],
          );
        }
      }
      if (query.followup_due && query.followup_due !== 'all') {
        if (query.followup_due === 'overdue') {
          qb.whereRaw('nf.next_followup_at < NOW()');
        } else if (query.followup_due === 'today') {
          qb.whereRaw(
            `(nf.next_followup_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date AND nf.next_followup_at >= NOW()`,
          );
        } else if (query.followup_due === 'tomorrow') {
          qb.whereRaw(
            `(nf.next_followup_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 1`,
          );
        } else if (query.followup_due === 'upcoming') {
          qb.whereRaw('nf.next_followup_at >= NOW()');
        } else if (query.followup_due === 'none') {
          qb.whereNull('nf.next_followup_at');
        }
      }
    };

    // Unfiltered queue KPIs (own city + call center queue + own team)
    const kpiRow = await this.database('leads as l')
      .leftJoin(latestAssignmentSub, 'la.lead_id', 'l.id')
      .leftJoin(nextFollowupSub, 'nf.lead_id', 'l.id')
      .where('l.city_id', cityId)
      .where('l.assignment_queue', 'call_center')
      .whereNull('l.deleted_at')
      .where((sub) => {
        sub.whereNull('l.current_assigned_to');
        if (teamIds.length > 0) sub.orWhereIn('l.current_assigned_to', teamIds);
      })
      .select(
        this.database.raw('COUNT(*)::int as total'),
        this.database.raw('COUNT(*) FILTER (WHERE l.current_assigned_to IS NULL)::int as unassigned'),
        this.database.raw('COUNT(*) FILTER (WHERE l.current_assigned_to IS NOT NULL)::int as assigned'),
        this.database.raw(
          `COUNT(*) FILTER (WHERE COALESCE(la.sla_breached, FALSE) = TRUE OR la.action_deadline < NOW())::int as sla_breached`,
        ),
        this.database.raw(
          `COUNT(*) FILTER (WHERE nf.next_followup_at < NOW())::int as overdue_followups`,
        ),
        this.database.raw(
          `COUNT(*) FILTER (WHERE nf.next_followup_at >= NOW())::int as upcoming_followups`,
        ),
      )
      .first();

    const kpis: CcmLeadsListKpis = {
      total: num(kpiRow?.total),
      unassigned: num(kpiRow?.unassigned),
      assigned: num(kpiRow?.assigned),
      sla_breached: num(kpiRow?.sla_breached),
      overdue_followups: num(kpiRow?.overdue_followups),
      upcoming_followups: num(kpiRow?.upcoming_followups),
    };

    const countQb = this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin(latestAssignmentSub, 'la.lead_id', 'l.id')
      .leftJoin(nextFollowupSub, 'nf.lead_id', 'l.id');
    baseScope(countQb);
    applyFilters(countQb);
    const countRow = await countQb.count<{ count: string }[]>('l.id as count').first();
    const total = num(countRow?.count);

    const sortColumn =
      query.sort_by === 'action_deadline'
        ? 'la.action_deadline'
        : query.sort_by === 'next_followup_at'
          ? 'nf.next_followup_at'
          : query.sort_by === 'status'
            ? 'l.status'
            : 'l.created_at';
    const sortDir = query.sort_order === 'asc' ? 'asc' : 'desc';

    const listQb = this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .leftJoin('users as u', 'u.id', 'l.current_assigned_to')
      .leftJoin(latestAssignmentSub, 'la.lead_id', 'l.id')
      .leftJoin(nextFollowupSub, 'nf.lead_id', 'l.id');
    baseScope(listQb);
    applyFilters(listQb);

    listQb
      .select(
        'l.id',
        'l.lead_code',
        'l.status',
        'l.source',
        'l.assignment_queue',
        'l.current_assigned_to',
        'l.created_at',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'cu.mobile as cust_mobile',
        'p.id as project_id',
        'p.name as project_name',
        'u.employee_code as exec_code',
        'u.first_name as exec_first',
        'u.last_name as exec_last',
        'la.action_deadline',
        'la.sla_breached',
        'nf.next_followup_at',
      )
      .orderByRaw(`${sortColumn} ${sortDir} NULLS LAST`)
      .orderBy('l.id', 'desc');

    if (exportAll) {
      listQb.limit(maxExportRows ?? 5000);
    } else {
      listQb.limit(query.limit).offset((query.page - 1) * query.limit);
    }

    const rows = await listQb;
    const nowMs = Date.now();
    const items: CcmLeadListItem[] = rows.map((r) => {
      const deadlineIso = toIso(r.action_deadline);
      const nextFollowupIso = toIso(r.next_followup_at);
      const status = String(r.status);
      const breached = Boolean(r.sla_breached);
      return {
        id: num(r.id),
        lead_code: String(r.lead_code),
        customer: {
          name: fullName(r.cust_first, r.cust_last, 'Customer'),
          mobile: maskMobileNumber(r.cust_mobile),
        },
        project: r.project_id
          ? { id: num(r.project_id), name: String(r.project_name ?? 'Project') }
          : null,
        source: String(r.source ?? 'customer_portal'),
        status,
        status_display: CCM_LEAD_STATUS_DISPLAY[status] ?? status,
        assignment_queue: r.assignment_queue ? String(r.assignment_queue) : null,
        assigned_to: r.current_assigned_to
          ? {
              id: num(r.current_assigned_to),
              name: fullName(r.exec_first, r.exec_last, 'Executive'),
              employee_code: String(r.exec_code ?? ''),
            }
          : null,
        sla: {
          status: computeSlaStatus(breached, deadlineIso, status, nowMs),
          deadline: deadlineIso,
          breached,
        },
        next_followup_at: nextFollowupIso,
        followup_due: computeFollowupDue(nextFollowupIso, nowMs),
        created_at: toIso(r.created_at) ?? new Date().toISOString(),
      };
    });

    return { items, total, kpis };
  }

  async findLeadRaw(leadId: number, trx: Knex = this.database) {
    return trx('leads').where({ id: leadId }).whereNull('deleted_at').first();
  }

  async hasManagerTransferredLead(leadId: number, managerId: number): Promise<boolean> {
    const row = await this.database('lead_assignments')
      .where({
        lead_id: leadId,
        assignment_type: 'transfer_to_sales',
        assigned_by: managerId,
      })
      .select('id')
      .first();
    return Boolean(row);
  }

  async getLeadDetail(leadId: number): Promise<CcmLeadDetailResponse | null> {
    const r = await this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .leftJoin('builders as b', 'b.id', 'p.builder_id')
      .leftJoin('users as u', 'u.id', 'l.current_assigned_to')
      .leftJoin('roles as ro', 'ro.id', 'u.role_id')
      .leftJoin('partners as pa', 'pa.id', 'l.source_partner_id')
      .where('l.id', leadId)
      .whereNull('l.deleted_at')
      .select(
        'l.id',
        'l.lead_code',
        'l.status',
        'l.source',
        'l.source_partner_id',
        'l.source_referral_code',
        'l.attribution_type',
        'l.attribution_locked_until',
        'l.notes',
        'l.assignment_queue',
        'l.current_assigned_to',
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
        'u.employee_code as exec_code',
        'u.first_name as exec_first',
        'u.last_name as exec_last',
        'ro.name as exec_role_name',
        'pa.partner_code',
        'pa.name as partner_name',
      )
      .first();

    if (!r) return null;

    const [latestAssignment, nextFollowupRow, callsCountRow, followupsCountRow, siteVisitRows] =
      await Promise.all([
        this.database('lead_assignments')
          .where('lead_id', leadId)
          .orderBy('created_at', 'desc')
          .select('action_deadline', 'sla_breached', 'escalated_at')
          .first(),
        this.database('lead_followups')
          .where('lead_id', leadId)
          .whereNull('outcome')
          .whereNotNull('next_followup_at')
          .orderBy('next_followup_at', 'asc')
          .select('next_followup_at')
          .first(),
        this.database('communications')
          .where({ entity_type: 'lead', entity_id: leadId, channel: 'call' })
          .count<{ count: string }[]>('id as count')
          .first(),
        this.database('lead_followups')
          .where('lead_id', leadId)
          .count<{ count: string }[]>('id as count')
          .first(),
        this.database('site_visits as sv')
          .leftJoin('users as su', 'su.id', 'sv.assigned_sales_executive')
          .where('sv.lead_id', leadId)
          .orderBy('sv.scheduled_date', 'desc')
          .select(
            'sv.id',
            'sv.site_visit_code',
            'sv.scheduled_date',
            'sv.scheduled_time',
            'sv.status',
            'sv.visit_mode',
            'sv.feedback',
            'su.first_name as exec_first',
            'su.last_name as exec_last',
          ),
      ]);

    const status = String(r.status);
    const queue = r.assignment_queue ? String(r.assignment_queue) : null;
    const isInCcQueue = queue === 'call_center';
    const deadlineIso = toIso(latestAssignment?.action_deadline);
    const breached = Boolean(latestAssignment?.sla_breached);
    const nextDueIso = toIso(nextFollowupRow?.next_followup_at);
    const nowMs = Date.now();

    return {
      id: num(r.id),
      lead_code: String(r.lead_code),
      status,
      status_display: CCM_LEAD_STATUS_DISPLAY[status] ?? status,
      source: String(r.source ?? 'customer_portal'),
      source_partner: r.source_partner_id
        ? {
            id: num(r.source_partner_id),
            partner_code: String(r.partner_code ?? ''),
            name: String(r.partner_name ?? 'Partner'),
            referral_code: r.source_referral_code ? String(r.source_referral_code) : null,
          }
        : null,
      attribution_type: r.attribution_type ? String(r.attribution_type) : null,
      attribution_locked_until: toIso(r.attribution_locked_until),
      notes: r.notes ? String(r.notes) : null,
      assignment_queue: queue,
      customer: {
        id: num(r.cust_id),
        name: fullName(r.cust_first, r.cust_last, 'Customer'),
        mobile: String(r.cust_mobile ?? ''),
        email: r.cust_email ? String(r.cust_email) : null,
      },
      project: r.project_id
        ? {
            id: num(r.project_id),
            name: String(r.project_name ?? 'Project'),
            location: r.project_location ? String(r.project_location) : null,
            builder: r.builder_id
              ? { id: num(r.builder_id), name: String(r.builder_name ?? '') }
              : null,
          }
        : null,
      assigned_to: r.current_assigned_to
        ? {
            id: num(r.current_assigned_to),
            employee_code: String(r.exec_code ?? ''),
            name: fullName(r.exec_first, r.exec_last, 'Executive'),
            role: String(r.exec_role_name ?? 'Call Center Executive'),
          }
        : null,
      sla: {
        status: computeSlaStatus(breached, deadlineIso, status, nowMs),
        deadline: deadlineIso,
        breached,
        escalated_at: toIso(latestAssignment?.escalated_at),
      },
      next_followup: {
        due_at: nextDueIso,
        due_status: computeFollowupDue(nextDueIso, nowMs),
      },
      calls_count: num(callsCountRow?.count),
      followups_count: num(followupsCountRow?.count),
      site_visits_count: siteVisitRows.length,
      site_visits: siteVisitRows.map((sv) => ({
        id: num(sv.id),
        site_visit_code: String(sv.site_visit_code),
        scheduled_date:
          sv.scheduled_date instanceof Date
            ? sv.scheduled_date.toISOString().slice(0, 10)
            : String(sv.scheduled_date).slice(0, 10),
        scheduled_time: sv.scheduled_time ? String(sv.scheduled_time).slice(0, 5) : null,
        status: String(sv.status),
        visit_mode: sv.visit_mode ? String(sv.visit_mode) : null,
        feedback: sv.feedback ? String(sv.feedback) : null,
        assigned_exec_name: sv.exec_first
          ? fullName(sv.exec_first, sv.exec_last, 'Sales Executive')
          : null,
      })),
      actions_available: {
        can_assign: isInCcQueue && !r.current_assigned_to,
        can_reassign: isInCcQueue && Boolean(r.current_assigned_to),
        can_change_status: isInCcQueue,
        can_transfer_to_sales: isInCcQueue && CCM_LEADS_TRANSFERABLE_STATUSES.has(status),
        can_escalate: isInCcQueue,
      },
      created_at: toIso(r.created_at) ?? new Date().toISOString(),
      updated_at: toIso(r.updated_at) ?? new Date().toISOString(),
    };
  }

  async getLeadCalls(leadId: number): Promise<CcmCallHistoryItem[]> {
    const rows = await this.database('communications as c')
      .leftJoin('users as u', 'u.id', 'c.user_id')
      .where('c.entity_type', 'lead')
      .where('c.entity_id', leadId)
      .where('c.channel', 'call')
      .orderBy('c.created_at', 'desc')
      .select(
        'c.id',
        'c.channel',
        'c.direction',
        'c.content',
        'c.duration',
        'c.recording_url',
        'c.status',
        'c.created_at',
        'u.id as user_id',
        'u.first_name as user_first',
        'u.last_name as user_last',
      );

    return rows.map((r) => {
      const duration = r.duration !== null && r.duration !== undefined ? num(r.duration) : null;
      return {
        id: num(r.id),
        channel: String(r.channel),
        direction: String(r.direction),
        content: r.content ? String(r.content) : null,
        duration,
        duration_formatted: formatCallDuration(duration),
        recording_url: r.recording_url ? String(r.recording_url) : null,
        status: r.status ? String(r.status) : null,
        user: r.user_id
          ? { id: num(r.user_id), name: fullName(r.user_first, r.user_last, 'Executive') }
          : null,
        created_at: toIso(r.created_at) ?? new Date().toISOString(),
      };
    });
  }

  async getLeadFollowups(leadId: number): Promise<CcmFollowupHistoryItem[]> {
    const rows = await this.database('lead_followups as lf')
      .leftJoin('users as u', 'u.id', 'lf.user_id')
      .where('lf.lead_id', leadId)
      .orderBy('lf.created_at', 'desc')
      .select(
        'lf.id',
        'lf.type',
        'lf.outcome',
        'lf.notes',
        'lf.next_followup_at',
        'lf.created_at',
        'u.id as user_id',
        'u.first_name as user_first',
        'u.last_name as user_last',
      );

    const nowMs = Date.now();
    return rows.map((r) => {
      const nextIso = toIso(r.next_followup_at);
      const isOverdue = Boolean(
        nextIso && !r.outcome && new Date(nextIso).getTime() < nowMs,
      );
      return {
        id: num(r.id),
        type: String(r.type),
        outcome: r.outcome ? String(r.outcome) : null,
        notes: r.notes ? String(r.notes) : null,
        next_followup_at: nextIso,
        is_overdue: isOverdue,
        user: r.user_id
          ? { id: num(r.user_id), name: fullName(r.user_first, r.user_last, 'Executive') }
          : null,
        created_at: toIso(r.created_at) ?? new Date().toISOString(),
      };
    });
  }

  async getLeadTimeline(leadId: number): Promise<CcmTimelineEvent[]> {
    const [leadRow, assignRows, statusRows, followupRows, visitRows] = await Promise.all([
      this.database('leads as l')
        .leftJoin('partners as pa', 'pa.id', 'l.source_partner_id')
        .where('l.id', leadId)
        .select('l.created_at', 'l.source', 'pa.name as partner_name')
        .first(),
      this.database('lead_assignments as la')
        .leftJoin('users as u', 'u.id', 'la.assigned_to')
        .where('la.lead_id', leadId)
        .select('la.assignment_type', 'la.reassign_reason', 'la.escalated_at', 'la.created_at', 'u.first_name', 'u.last_name'),
      this.database('lead_status_history as lsh')
        .leftJoin('users as u', 'u.id', 'lsh.changed_by')
        .where('lsh.lead_id', leadId)
        .select('lsh.from_status', 'lsh.to_status', 'lsh.notes', 'lsh.created_at', 'u.first_name', 'u.last_name'),
      this.database('lead_followups as lf')
        .leftJoin('users as u', 'u.id', 'lf.user_id')
        .where('lf.lead_id', leadId)
        .select('lf.type', 'lf.outcome', 'lf.notes', 'lf.created_at', 'u.first_name', 'u.last_name'),
      this.database('site_visits')
        .where('lead_id', leadId)
        .select('site_visit_code', 'status', 'scheduled_date', 'created_at'),
    ]);

    const events: CcmTimelineEvent[] = [];
    if (leadRow) {
      const ts = toIso(leadRow.created_at) ?? new Date().toISOString();
      const sourceText = leadRow.partner_name
        ? `Partner: ${String(leadRow.partner_name)}`
        : String(leadRow.source ?? 'direct').replace(/_/g, ' ');
      events.push({
        date: ts.slice(0, 10),
        timestamp: ts,
        event: `Lead created (${sourceText})`,
        type: 'created',
      });
    }

    for (const a of assignRows) {
      const ts = toIso(a.created_at) ?? new Date().toISOString();
      const aType = String(a.assignment_type ?? 'manual');
      const label =
        aType === 'transfer_to_sales'
          ? `Transferred to Sales team${a.reassign_reason ? ` — ${String(a.reassign_reason)}` : ''}`
          : `${aType === 'reassignment' ? 'Reassigned' : 'Assigned'} to ${fullName(a.first_name, a.last_name, 'Executive')}${a.reassign_reason ? ` (${String(a.reassign_reason)})` : ''}`;
      events.push({ date: ts.slice(0, 10), timestamp: ts, event: label, type: 'assignment' });
      if (a.escalated_at) {
        const ets = toIso(a.escalated_at) ?? ts;
        events.push({
          date: ets.slice(0, 10),
          timestamp: ets,
          event: 'Lead escalated to City Admin',
          type: 'assignment',
        });
      }
    }

    for (const s of statusRows) {
      const ts = toIso(s.created_at) ?? new Date().toISOString();
      const fromLabel = s.from_status ? CCM_LEAD_STATUS_DISPLAY[String(s.from_status)] ?? String(s.from_status) : '—';
      const toLabel = CCM_LEAD_STATUS_DISPLAY[String(s.to_status)] ?? String(s.to_status);
      events.push({
        date: ts.slice(0, 10),
        timestamp: ts,
        event: `Status changed: ${fromLabel} → ${toLabel}${s.first_name ? ` by ${fullName(s.first_name, s.last_name)}` : ''}${s.notes ? ` · ${String(s.notes)}` : ''}`,
        type: 'status',
      });
    }

    for (const f of followupRows) {
      const ts = toIso(f.created_at) ?? new Date().toISOString();
      const fType = String(f.type ?? 'call');
      events.push({
        date: ts.slice(0, 10),
        timestamp: ts,
        event: `${fType === 'call' ? 'Call logged' : 'Follow-up'}${f.outcome ? ` (${String(f.outcome).replace(/_/g, ' ')})` : ''}${f.first_name ? ` by ${fullName(f.first_name, f.last_name)}` : ''}${f.notes ? ` — ${String(f.notes)}` : ''}`,
        type: fType === 'call' ? 'call' : 'followup',
      });
    }

    for (const sv of visitRows) {
      const ts = toIso(sv.created_at) ?? new Date().toISOString();
      events.push({
        date: ts.slice(0, 10),
        timestamp: ts,
        event: `Site visit ${String(sv.site_visit_code)} (${String(sv.status)})`,
        type: 'site_visit',
      });
    }

    return events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }

  async findExecutive(userId: number, trx: Knex = this.database) {
    return trx('users')
      .where({ id: userId })
      .whereNull('deleted_at')
      .select('id', 'first_name', 'last_name', 'city_id', 'manager_id', 'role_slug', 'status')
      .first();
  }

  async countExecutiveActiveLeads(execId: number, trx: Knex = this.database): Promise<number> {
    const row = await trx('leads')
      .where('current_assigned_to', execId)
      .whereNull('deleted_at')
      .whereNotIn('status', [...CCM_LEADS_CLOSED_CAPACITY_STATUSES])
      .count<{ count: string }[]>('id as count')
      .first();
    return num(row?.count);
  }

  async findCityUsersByRole(cityId: number, roles: string[], trx: Knex = this.database) {
    const rows = await trx('users')
      .where({ city_id: cityId, status: 'active' })
      .whereIn('role_slug', roles)
      .whereNull('deleted_at')
      .select('id', 'first_name', 'last_name', 'role_slug');
    return rows.map((r) => ({
      id: num(r.id),
      name: fullName(r.first_name, r.last_name, 'Admin'),
      role_slug: String(r.role_slug),
    }));
  }
}

export const ccManagerLeadsRepository = new CcManagerLeadsRepository();
