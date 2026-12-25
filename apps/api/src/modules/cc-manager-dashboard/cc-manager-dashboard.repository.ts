import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import {
  CCM_AT_RISK_WINDOW_MINUTES,
  CCM_CLOSED_CAPACITY_STATUSES,
  CCM_CONTACTED_STATUSES,
  CCM_CONVERTED_STATUSES,
  CCM_DEFAULT_MAX_PER_EXECUTIVE,
  CCM_DEFAULT_SLA_FIRST_CALL_MINUTES,
  CCM_DEFAULT_SLA_FOLLOWUP_HOURS,
  CCM_INTERESTED_STATUSES,
  CCM_TERMINAL_STATUSES,
} from './cc-manager-dashboard.constants.js';
import type {
  CcmActivityFeedItem,
  CcmLeadSettings,
  CcmOverdueFollowupItem,
  CcmTeamMemberRow,
  CcmUnassignedPreviewItem,
} from './cc-manager-dashboard.types.js';

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  return v ? String(v) : new Date().toISOString();
}

function fullName(first: unknown, last: unknown, fallback = 'Unknown'): string {
  const joined = `${String(first ?? '')} ${String(last ?? '')}`.trim();
  return joined || fallback;
}

export interface CcmDateBounds {
  startIso: string;
  endIso: string;
}

export function toDateBounds(from: string, to: string): CcmDateBounds {
  return {
    startIso: `${from}T00:00:00.000Z`,
    endIso: `${to}T23:59:59.999Z`,
  };
}

export class CcManagerDashboardRepository {
  constructor(private readonly database: Knex = db) {}

  async getManagerProfile(userId: number) {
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
        'u.status',
        'c.name as city_name',
        'c.status as city_status',
        's.code as state_code',
      )
      .first();
  }

  async getLeadSettings(): Promise<CcmLeadSettings> {
    const rows = await this.database('settings')
      .whereIn('key', [
        'lead.max_per_executive',
        'lead.sla_first_call_minutes',
        'lead.sla_followup_hours',
      ])
      .select('key', 'value');

    const map = new Map<string, number>();
    for (const row of rows) {
      const parsed = Number(row.value);
      if (Number.isFinite(parsed) && parsed > 0) {
        map.set(String(row.key), parsed);
      }
    }

    return {
      maxPerExecutive: map.get('lead.max_per_executive') ?? CCM_DEFAULT_MAX_PER_EXECUTIVE,
      slaFirstCallMinutes:
        map.get('lead.sla_first_call_minutes') ?? CCM_DEFAULT_SLA_FIRST_CALL_MINUTES,
      slaFollowupHours: map.get('lead.sla_followup_hours') ?? CCM_DEFAULT_SLA_FOLLOWUP_HOURS,
    };
  }

  async getTeamExecutives(managerId: number, cityId: number): Promise<CcmTeamMemberRow[]> {
    const rows = await this.database('users as u')
      .where('u.manager_id', managerId)
      .where('u.city_id', cityId)
      .where('u.role_slug', 'call_center_executive')
      .where('u.status', 'active')
      .whereNull('u.deleted_at')
      .orderBy('u.first_name', 'asc')
      .orderBy('u.id', 'asc')
      .select('u.id', 'u.employee_code', 'u.first_name', 'u.last_name');

    return rows.map((r) => ({
      id: num(r.id),
      employee_code: String(r.employee_code ?? ''),
      name: fullName(r.first_name, r.last_name, 'Executive'),
    }));
  }

  async getPeriodKpiCounts(
    cityId: number,
    teamIds: number[],
    bounds: CcmDateBounds,
  ): Promise<{
    leads_assigned: number;
    contacted: number;
    interested: number;
    converted_to_site_visit: number;
    sla_breach: number;
    overdue_followup: number;
  }> {
    if (teamIds.length === 0) {
      return {
        leads_assigned: 0,
        contacted: 0,
        interested: 0,
        converted_to_site_visit: 0,
        sla_breach: 0,
        overdue_followup: 0,
      };
    }

    const [leadRow, slaRow, overdueRow] = await Promise.all([
      this.database('leads')
        .where('city_id', cityId)
        .where('assignment_queue', 'call_center')
        .whereIn('current_assigned_to', teamIds)
        .whereNull('deleted_at')
        .whereBetween('created_at', [bounds.startIso, bounds.endIso])
        .select(
          this.database.raw('COUNT(*)::int as leads_assigned'),
          this.database.raw(
            `COUNT(*) FILTER (WHERE status = ANY(?))::int as contacted`,
            [[...CCM_CONTACTED_STATUSES]],
          ),
          this.database.raw(
            `COUNT(*) FILTER (WHERE status = ANY(?))::int as interested`,
            [[...CCM_INTERESTED_STATUSES]],
          ),
          this.database.raw(
            `COUNT(*) FILTER (WHERE status = ANY(?))::int as converted_to_site_visit`,
            [[...CCM_CONVERTED_STATUSES]],
          ),
        )
        .first(),
      this.database('lead_assignments as la')
        .join('leads as l', 'l.id', 'la.lead_id')
        .where('l.city_id', cityId)
        .where('l.assignment_queue', 'call_center')
        .whereIn('l.current_assigned_to', teamIds)
        .whereNull('l.deleted_at')
        .where('la.sla_breached', true)
        .whereBetween('la.created_at', [bounds.startIso, bounds.endIso])
        .count<{ count: string }[]>('la.id as count')
        .first(),
      this.database('lead_followups as lf')
        .join('leads as l', 'l.id', 'lf.lead_id')
        .where('l.city_id', cityId)
        .where('l.assignment_queue', 'call_center')
        .whereIn('l.current_assigned_to', teamIds)
        .whereNull('l.deleted_at')
        .whereNotIn('l.status', [...CCM_CLOSED_CAPACITY_STATUSES])
        .whereNull('lf.outcome')
        .whereRaw('lf.next_followup_at < NOW()')
        .whereBetween('lf.next_followup_at', [bounds.startIso, bounds.endIso])
        .count<{ count: string }[]>('lf.id as count')
        .first(),
    ]);

    return {
      leads_assigned: num(leadRow?.leads_assigned),
      contacted: num(leadRow?.contacted),
      interested: num(leadRow?.interested),
      converted_to_site_visit: num(leadRow?.converted_to_site_visit),
      sla_breach: num(slaRow?.count),
      overdue_followup: num(overdueRow?.count),
    };
  }

  async getPendingAndSlaSnapshot(cityId: number, teamIds: number[]) {
    const unassignedRow = await this.database('leads')
      .where('city_id', cityId)
      .where('assignment_queue', 'call_center')
      .whereNull('current_assigned_to')
      .where('status', 'new')
      .whereNull('deleted_at')
      .count<{ count: string }[]>('id as count')
      .first();

    if (teamIds.length === 0) {
      return {
        unassigned_leads: num(unassignedRow?.count),
        sla_breached: 0,
        overdue_followups: 0,
        at_risk_sla: 0,
        on_track_sla: 0,
      };
    }

    const [slaRow, overdueRow, onTrackRow] = await Promise.all([
      this.database('lead_assignments as la')
        .join('leads as l', 'l.id', 'la.lead_id')
        .where('l.city_id', cityId)
        .where('l.assignment_queue', 'call_center')
        .whereIn('l.current_assigned_to', teamIds)
        .whereNull('l.deleted_at')
        .whereNotIn('l.status', [...CCM_CLOSED_CAPACITY_STATUSES])
        .select(
          this.database.raw(
            'COUNT(*) FILTER (WHERE la.sla_breached = TRUE)::int as sla_breached',
          ),
          this.database.raw(
            `COUNT(*) FILTER (
              WHERE la.sla_breached = FALSE
                AND la.reassigned_at IS NULL
                AND la.action_deadline BETWEEN NOW() AND NOW() + (? * INTERVAL '1 minute')
            )::int as at_risk_sla`,
            [CCM_AT_RISK_WINDOW_MINUTES],
          ),
        )
        .first(),
      this.database('lead_followups as lf')
        .join('leads as l', 'l.id', 'lf.lead_id')
        .where('l.city_id', cityId)
        .where('l.assignment_queue', 'call_center')
        .whereIn('l.current_assigned_to', teamIds)
        .whereNull('l.deleted_at')
        .whereNotIn('l.status', [...CCM_CLOSED_CAPACITY_STATUSES])
        .whereNull('lf.outcome')
        .whereRaw('lf.next_followup_at < NOW()')
        .count<{ count: string }[]>('lf.id as count')
        .first(),
      this.database('lead_assignments as la')
        .join('leads as l', 'l.id', 'la.lead_id')
        .where('l.city_id', cityId)
        .where('l.assignment_queue', 'call_center')
        .whereIn('l.current_assigned_to', teamIds)
        .whereNull('l.deleted_at')
        .whereNull('la.reassigned_at')
        .whereNotIn('l.status', [...CCM_CLOSED_CAPACITY_STATUSES])
        .where('la.sla_breached', false)
        .whereRaw(`(la.action_deadline IS NULL OR la.action_deadline > NOW() + (? * INTERVAL '1 minute'))`, [
          CCM_AT_RISK_WINDOW_MINUTES,
        ])
        .count<{ count: string }[]>('la.id as count')
        .first(),
    ]);

    return {
      unassigned_leads: num(unassignedRow?.count),
      sla_breached: num(slaRow?.sla_breached),
      overdue_followups: num(overdueRow?.count),
      at_risk_sla: num(slaRow?.at_risk_sla),
      on_track_sla: num(onTrackRow?.count),
    };
  }

  async getLeadQueueBreakdown(cityId: number, teamIds: number[], bounds: CcmDateBounds) {
    const unassignedRow = await this.database('leads')
      .where('city_id', cityId)
      .where('assignment_queue', 'call_center')
      .whereNull('current_assigned_to')
      .where('status', 'new')
      .whereNull('deleted_at')
      .count<{ count: string }[]>('id as count')
      .first();

    const unassignedPreviewRows = await this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .where('l.city_id', cityId)
      .where('l.assignment_queue', 'call_center')
      .whereNull('l.current_assigned_to')
      .where('l.status', 'new')
      .whereNull('l.deleted_at')
      .orderBy('l.created_at', 'asc')
      .limit(10)
      .select(
        'l.id as lead_id',
        'l.lead_code',
        'l.created_at',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'p.name as project_name',
      );

    const unassignedPreview: CcmUnassignedPreviewItem[] = unassignedPreviewRows.map((r) => ({
      lead_id: num(r.lead_id),
      lead_code: String(r.lead_code),
      customer_name: fullName(r.cust_first, r.cust_last, 'Customer'),
      project_name: r.project_name ? String(r.project_name) : null,
      current_executive_name: null,
      created_at: toIso(r.created_at),
    }));

    if (teamIds.length === 0) {
      const unassigned = num(unassignedRow?.count);
      return {
        unassigned,
        assigned_in_progress: 0,
        first_call_pending: 0,
        awaiting_recontact: 0,
        interested: 0,
        site_visit: 0,
        terminal: 0,
        total: unassigned,
        unassigned_preview: unassignedPreview,
      };
    }

    const row = await this.database('leads')
      .where('city_id', cityId)
      .where('assignment_queue', 'call_center')
      .whereIn('current_assigned_to', teamIds)
      .whereNull('deleted_at')
      .whereBetween('created_at', [bounds.startIso, bounds.endIso])
      .select(
        this.database.raw(
          `COUNT(*) FILTER (WHERE status IN ('assigned', 'first_call_completed'))::int as assigned_in_progress`,
        ),
        this.database.raw(`COUNT(*) FILTER (WHERE status = 'assigned')::int as first_call_pending`),
        this.database.raw(`COUNT(*) FILTER (WHERE status = 'follow_up')::int as awaiting_recontact`),
        this.database.raw(`COUNT(*) FILTER (WHERE status = 'interested')::int as interested`),
        this.database.raw(
          `COUNT(*) FILTER (WHERE status IN ('site_visit_scheduled', 'site_visit_completed'))::int as site_visit`,
        ),
        this.database.raw(
          `COUNT(*) FILTER (WHERE status = ANY(?))::int as terminal`,
          [[...CCM_TERMINAL_STATUSES]],
        ),
      )
      .first();

    const unassigned = num(unassignedRow?.count);
    const assignedInProgress = num(row?.assigned_in_progress);
    const firstCallPending = num(row?.first_call_pending);
    const awaitingRecontact = num(row?.awaiting_recontact);
    const interested = num(row?.interested);
    const siteVisit = num(row?.site_visit);
    const terminal = num(row?.terminal);

    return {
      unassigned,
      assigned_in_progress: assignedInProgress,
      first_call_pending: firstCallPending,
      awaiting_recontact: awaitingRecontact,
      interested,
      site_visit: siteVisit,
      terminal,
      total: unassigned + assignedInProgress + awaitingRecontact + interested + siteVisit + terminal,
      unassigned_preview: unassignedPreview,
    };
  }

  async getTeamPerformanceRows(
    managerId: number,
    cityId: number,
    bounds: CcmDateBounds,
    maxPerExecutive: number,
  ) {
    const execs = await this.getTeamExecutives(managerId, cityId);
    if (execs.length === 0) return [];
    const teamIds = execs.map((e) => e.id);

    const [periodLeadRows, activeLeadRows, slaBreachRows] = await Promise.all([
      this.database('leads')
        .where('city_id', cityId)
        .where('assignment_queue', 'call_center')
        .whereIn('current_assigned_to', teamIds)
        .whereNull('deleted_at')
        .whereBetween('created_at', [bounds.startIso, bounds.endIso])
        .groupBy('current_assigned_to')
        .select(
          'current_assigned_to as exec_id',
          this.database.raw('COUNT(*)::int as leads_assigned'),
          this.database.raw(
            `COUNT(*) FILTER (WHERE status = ANY(?))::int as contacted`,
            [[...CCM_CONTACTED_STATUSES]],
          ),
          this.database.raw(
            `COUNT(*) FILTER (WHERE status = ANY(?))::int as converted_to_site_visit`,
            [[...CCM_CONVERTED_STATUSES]],
          ),
          this.database.raw(
            `COUNT(*) FILTER (WHERE status = ANY(?))::int as lost`,
            [[...CCM_TERMINAL_STATUSES]],
          ),
        ),
      this.database('leads')
        .where('city_id', cityId)
        .whereIn('current_assigned_to', teamIds)
        .whereNull('deleted_at')
        .whereNotIn('status', [...CCM_CLOSED_CAPACITY_STATUSES])
        .groupBy('current_assigned_to')
        .select(
          'current_assigned_to as exec_id',
          this.database.raw('COUNT(*)::int as active_leads'),
        ),
      this.database('lead_assignments as la')
        .join('leads as l', 'l.id', 'la.lead_id')
        .where('l.city_id', cityId)
        .where('l.assignment_queue', 'call_center')
        .whereIn('l.current_assigned_to', teamIds)
        .whereNull('l.deleted_at')
        .where('la.sla_breached', true)
        .whereBetween('la.created_at', [bounds.startIso, bounds.endIso])
        .groupBy('l.current_assigned_to')
        .select(
          'l.current_assigned_to as exec_id',
          this.database.raw('COUNT(*)::int as sla_breached_count'),
        ),
    ]);

    const periodMap = new Map<number, Record<string, unknown>>();
    for (const r of periodLeadRows) periodMap.set(num(r.exec_id), r);
    const activeMap = new Map<number, number>();
    for (const r of activeLeadRows) activeMap.set(num(r.exec_id), num(r.active_leads));
    const slaMap = new Map<number, number>();
    for (const r of slaBreachRows) slaMap.set(num(r.exec_id), num(r.sla_breached_count));

    return execs
      .map((exec) => {
        const pr = periodMap.get(exec.id);
        const leadsAssigned = num(pr?.leads_assigned);
        const contacted = num(pr?.contacted);
        const converted = num(pr?.converted_to_site_visit);
        const lost = num(pr?.lost);
        const activeLeads = activeMap.get(exec.id) ?? 0;
        const slaBreached = slaMap.get(exec.id) ?? 0;
        const conversionPercent =
          leadsAssigned > 0 ? Number(((converted / leadsAssigned) * 100).toFixed(2)) : 0;
        const capacityPercent =
          maxPerExecutive > 0 ? Math.min(100, Math.round((activeLeads / maxPerExecutive) * 100)) : 0;

        return {
          id: exec.id,
          employee_code: exec.employee_code,
          name: exec.name,
          leads_assigned: leadsAssigned,
          contacted,
          converted_to_site_visit: converted,
          conversion_percent: conversionPercent,
          sla_breached_count: slaBreached,
          lost,
          active_leads: activeLeads,
          max_capacity: maxPerExecutive,
          capacity_percent: capacityPercent,
        };
      })
      .sort((a, b) => b.converted_to_site_visit - a.converted_to_site_visit || b.leads_assigned - a.leads_assigned);
  }

  async getTeamCapacityRows(managerId: number, cityId: number, maxPerExecutive: number) {
    const execs = await this.getTeamExecutives(managerId, cityId);
    if (execs.length === 0) return [];
    const teamIds = execs.map((e) => e.id);

    const activeRows = await this.database('leads')
      .where('city_id', cityId)
      .whereIn('current_assigned_to', teamIds)
      .whereNull('deleted_at')
      .whereNotIn('status', [...CCM_CLOSED_CAPACITY_STATUSES])
      .groupBy('current_assigned_to')
      .select(
        'current_assigned_to as exec_id',
        this.database.raw('COUNT(*)::int as active_leads'),
      );

    const activeMap = new Map<number, number>();
    for (const r of activeRows) activeMap.set(num(r.exec_id), num(r.active_leads));

    return execs
      .map((exec) => {
        const activeLeads = activeMap.get(exec.id) ?? 0;
        const percent =
          maxPerExecutive > 0 ? Math.min(100, Math.round((activeLeads / maxPerExecutive) * 100)) : 0;
        return {
          id: exec.id,
          employee_code: exec.employee_code,
          name: exec.name,
          active_leads: activeLeads,
          max: maxPerExecutive,
          percent,
        };
      })
      .sort((a, b) => b.active_leads - a.active_leads || a.name.localeCompare(b.name));
  }

  async getConversionsByExecutive(cityId: number, teamIds: number[], bounds: CcmDateBounds) {
    if (teamIds.length === 0) return new Map<number, number>();
    const rows = await this.database('leads')
      .where('city_id', cityId)
      .where('assignment_queue', 'call_center')
      .whereIn('current_assigned_to', teamIds)
      .whereNull('deleted_at')
      .whereIn('status', [...CCM_CONVERTED_STATUSES])
      .whereBetween('created_at', [bounds.startIso, bounds.endIso])
      .groupBy('current_assigned_to')
      .select(
        'current_assigned_to as exec_id',
        this.database.raw('COUNT(*)::int as conversions'),
      );

    const map = new Map<number, number>();
    for (const r of rows) {
      map.set(num(r.exec_id), num(r.conversions));
    }
    return map;
  }

  async getFollowupStatusData(cityId: number, teamIds: number[]) {
    if (teamIds.length === 0) {
      return {
        overdue: 0,
        today: 0,
        tomorrow: 0,
        this_week: 0,
        overdue_list: [] as CcmOverdueFollowupItem[],
      };
    }

    const [bucketRow, overdueRows] = await Promise.all([
      this.database('lead_followups as lf')
        .join('leads as l', 'l.id', 'lf.lead_id')
        .where('l.city_id', cityId)
        .where('l.assignment_queue', 'call_center')
        .whereIn('l.current_assigned_to', teamIds)
        .whereNull('l.deleted_at')
        .whereNotIn('l.status', [...CCM_CLOSED_CAPACITY_STATUSES])
        .whereNotNull('lf.next_followup_at')
        .select(
          this.database.raw(
            `COUNT(*) FILTER (WHERE lf.next_followup_at < NOW() AND lf.outcome IS NULL)::int as overdue`,
          ),
          this.database.raw(
            `COUNT(*) FILTER (WHERE (lf.next_followup_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date)::int as today`,
          ),
          this.database.raw(
            `COUNT(*) FILTER (WHERE (lf.next_followup_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 1)::int as tomorrow`,
          ),
          this.database.raw(
            `COUNT(*) FILTER (WHERE lf.next_followup_at BETWEEN NOW() AND NOW() + INTERVAL '7 days' AND lf.outcome IS NULL)::int as this_week`,
          ),
        )
        .first(),
      this.database('lead_followups as lf')
        .join('leads as l', 'l.id', 'lf.lead_id')
        .join('customers as cu', 'cu.id', 'l.customer_id')
        .leftJoin('users as u', 'u.id', 'l.current_assigned_to')
        .where('l.city_id', cityId)
        .where('l.assignment_queue', 'call_center')
        .whereIn('l.current_assigned_to', teamIds)
        .whereNull('l.deleted_at')
        .whereNotIn('l.status', [...CCM_CLOSED_CAPACITY_STATUSES])
        .whereNull('lf.outcome')
        .whereRaw('lf.next_followup_at < NOW()')
        .orderBy('lf.next_followup_at', 'asc')
        .limit(10)
        .select(
          'l.id as lead_id',
          'l.lead_code',
          'cu.first_name as cust_first',
          'cu.last_name as cust_last',
          'u.first_name as exec_first',
          'u.last_name as exec_last',
          'lf.next_followup_at',
        ),
    ]);

    const nowMs = Date.now();
    const overdueList: CcmOverdueFollowupItem[] = overdueRows.map((r) => {
      const nextIso = toIso(r.next_followup_at);
      const overdueHours = Math.max(0, Math.round((nowMs - new Date(nextIso).getTime()) / 3_600_000));
      return {
        lead_id: num(r.lead_id),
        lead_code: String(r.lead_code),
        customer_name: fullName(r.cust_first, r.cust_last, 'Customer'),
        assigned_to: fullName(r.exec_first, r.exec_last, 'Unassigned'),
        next_followup_at: nextIso,
        overdue_hours: overdueHours,
      };
    });

    return {
      overdue: num(bucketRow?.overdue),
      today: num(bucketRow?.today),
      tomorrow: num(bucketRow?.tomorrow),
      this_week: num(bucketRow?.this_week),
      overdue_list: overdueList,
    };
  }

  async getActivityFeedEvents(cityId: number, teamIds: number[]): Promise<CcmActivityFeedItem[]> {
    const events: CcmActivityFeedItem[] = [];

    const unassignedRows = await this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .where('l.city_id', cityId)
      .where('l.assignment_queue', 'call_center')
      .whereNull('l.current_assigned_to')
      .where('l.status', 'new')
      .whereNull('l.deleted_at')
      .orderBy('l.created_at', 'desc')
      .limit(5)
      .select(
        'l.id as lead_id',
        'l.lead_code',
        'l.created_at',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'p.name as project_name',
      );

    for (const r of unassignedRows) {
      events.push({
        type: 'lead_unassigned',
        title: `Lead ${String(r.lead_code)} unassigned`,
        description: `${fullName(r.cust_first, r.cust_last, 'Customer')}${r.project_name ? ` · ${String(r.project_name)}` : ''}`,
        timestamp: toIso(r.created_at),
        link: `/crm/cc-manager/leads/${num(r.lead_id)}`,
        icon: 'user-plus',
      });
    }

    if (teamIds.length > 0) {
      const [assignRows, callRows, statusRows, breachRows, visitRows] = await Promise.all([
        this.database('lead_assignments as la')
          .join('leads as l', 'l.id', 'la.lead_id')
          .join('customers as cu', 'cu.id', 'l.customer_id')
          .leftJoin('projects as p', 'p.id', 'l.project_id')
          .join('users as u', 'u.id', 'la.assigned_to')
          .where('l.city_id', cityId)
          .whereIn('la.assigned_to', teamIds)
          .whereNull('l.deleted_at')
          .orderBy('la.created_at', 'desc')
          .limit(10)
          .select(
            'l.id as lead_id',
            'l.lead_code',
            'la.created_at',
            'cu.first_name as cust_first',
            'cu.last_name as cust_last',
            'p.name as project_name',
            'u.first_name as exec_first',
            'u.last_name as exec_last',
          ),
        this.database('lead_followups as lf')
          .join('leads as l', 'l.id', 'lf.lead_id')
          .join('customers as cu', 'cu.id', 'l.customer_id')
          .leftJoin('projects as p', 'p.id', 'l.project_id')
          .join('users as u', 'u.id', 'lf.user_id')
          .where('l.city_id', cityId)
          .whereIn('lf.user_id', teamIds)
          .whereNull('l.deleted_at')
          .orderBy('lf.created_at', 'desc')
          .limit(10)
          .select(
            'l.id as lead_id',
            'l.lead_code',
            'lf.type',
            'lf.outcome',
            'lf.next_followup_at',
            'lf.created_at',
            'cu.first_name as cust_first',
            'cu.last_name as cust_last',
            'p.name as project_name',
            'u.first_name as exec_first',
            'u.last_name as exec_last',
          ),
        this.database('lead_status_history as lsh')
          .join('leads as l', 'l.id', 'lsh.lead_id')
          .leftJoin('projects as p', 'p.id', 'l.project_id')
          .join('users as u', 'u.id', 'lsh.changed_by')
          .where('l.city_id', cityId)
          .whereIn('lsh.changed_by', teamIds)
          .whereNull('l.deleted_at')
          .orderBy('lsh.created_at', 'desc')
          .limit(10)
          .select(
            'l.id as lead_id',
            'l.lead_code',
            'lsh.from_status',
            'lsh.to_status',
            'lsh.created_at',
            'p.name as project_name',
            'u.first_name as exec_first',
            'u.last_name as exec_last',
          ),
        this.database('lead_assignments as la')
          .join('leads as l', 'l.id', 'la.lead_id')
          .leftJoin('projects as p', 'p.id', 'l.project_id')
          .join('users as u', 'u.id', 'l.current_assigned_to')
          .where('l.city_id', cityId)
          .where('l.assignment_queue', 'call_center')
          .whereIn('l.current_assigned_to', teamIds)
          .whereNull('l.deleted_at')
          .where('la.sla_breached', true)
          .orderBy('la.created_at', 'desc')
          .limit(5)
          .select(
            'l.id as lead_id',
            'l.lead_code',
            'la.created_at',
            'p.name as project_name',
            'u.first_name as exec_first',
            'u.last_name as exec_last',
          ),
        this.database('site_visits as sv')
          .join('leads as l', 'l.id', 'sv.lead_id')
          .leftJoin('projects as p', 'p.id', 'sv.project_id')
          .where('l.city_id', cityId)
          .whereIn('l.current_assigned_to', teamIds)
          .whereNull('l.deleted_at')
          .orderBy('sv.created_at', 'desc')
          .limit(5)
          .select(
            'l.id as lead_id',
            'l.lead_code',
            'sv.site_visit_code',
            'sv.created_at',
            'p.name as project_name',
          ),
      ]);

      for (const r of assignRows) {
        events.push({
          type: 'lead_assigned',
          title: `Lead ${String(r.lead_code)} assigned to ${fullName(r.exec_first, r.exec_last)}`,
          description: `${fullName(r.cust_first, r.cust_last, 'Customer')}${r.project_name ? ` · ${String(r.project_name)}` : ''}`,
          timestamp: toIso(r.created_at),
          link: `/crm/cc-manager/leads/${num(r.lead_id)}`,
          icon: 'user-plus',
        });
      }

      for (const r of callRows) {
        const execName = fullName(r.exec_first, r.exec_last);
        const custName = fullName(r.cust_first, r.cust_last, 'Customer');
        const createdIso = toIso(r.created_at);
        const nextIso = r.next_followup_at ? toIso(r.next_followup_at) : null;
        if (String(r.type) === 'call') {
          events.push({
            type: 'lead_called',
            title: `${execName} called ${custName}`,
            description: `${r.outcome ? `${String(r.outcome).replace(/_/g, ' ')} · ` : ''}${String(r.lead_code)}${r.project_name ? ` · ${String(r.project_name)}` : ''}`,
            timestamp: createdIso,
            link: `/crm/cc-manager/leads/${num(r.lead_id)}`,
            icon: 'phone',
          });
        } else if (nextIso && new Date(nextIso).getTime() > new Date(createdIso).getTime()) {
          events.push({
            type: 'followup_scheduled',
            title: `${execName} scheduled follow-up for ${String(r.lead_code)}`,
            description: `${custName}${r.project_name ? ` · ${String(r.project_name)}` : ''}`,
            timestamp: createdIso,
            link: `/crm/cc-manager/leads/${num(r.lead_id)}`,
            icon: 'clock',
          });
        }
      }

      for (const r of statusRows) {
        events.push({
          type: 'status_changed',
          title: `${fullName(r.exec_first, r.exec_last)} updated ${String(r.lead_code)}`,
          description: `${String(r.from_status ?? 'new').replace(/_/g, ' ')} → ${String(r.to_status).replace(/_/g, ' ')}${r.project_name ? ` · ${String(r.project_name)}` : ''}`,
          timestamp: toIso(r.created_at),
          link: `/crm/cc-manager/leads/${num(r.lead_id)}`,
          icon: 'refresh',
        });
      }

      for (const r of breachRows) {
        events.push({
          type: 'sla_breach',
          title: `SLA breach: ${String(r.lead_code)} (${fullName(r.exec_first, r.exec_last)})`,
          description: `First call SLA exceeded${r.project_name ? ` · ${String(r.project_name)}` : ''}`,
          timestamp: toIso(r.created_at),
          link: `/crm/cc-manager/leads/${num(r.lead_id)}`,
          icon: 'alert-triangle',
        });
      }

      for (const r of visitRows) {
        events.push({
          type: 'site_visit_scheduled',
          title: `Site visit scheduled for ${String(r.lead_code)}`,
          description: `${String(r.site_visit_code)}${r.project_name ? ` · ${String(r.project_name)}` : ''}`,
          timestamp: toIso(r.created_at),
          link: `/crm/cc-manager/leads/${num(r.lead_id)}`,
          icon: 'map-pin',
        });
      }
    }

    return events
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 10);
  }

  async findLeadForAssign(leadId: number, trx: Knex = this.database) {
    return trx('leads').where({ id: leadId }).whereNull('deleted_at').first();
  }

  async findTeamExecutiveForAssign(execId: number, trx: Knex = this.database) {
    return trx('users')
      .where({ id: execId })
      .whereNull('deleted_at')
      .select('id', 'first_name', 'last_name', 'city_id', 'manager_id', 'role_slug', 'status')
      .first();
  }

  async countExecutiveActiveLeads(execId: number, trx: Knex = this.database): Promise<number> {
    const row = await trx('leads')
      .where('current_assigned_to', execId)
      .whereNull('deleted_at')
      .whereNotIn('status', [...CCM_CLOSED_CAPACITY_STATUSES])
      .count<{ count: string }[]>('id as count')
      .first();
    return num(row?.count);
  }
}

export const ccManagerDashboardRepository = new CcManagerDashboardRepository();
