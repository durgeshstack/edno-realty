import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import { formatCallDuration } from '../cc-manager-leads/cc-manager-leads.repository.js';
import {
  CCM_TEAM_ACTIVITY_DAYS,
  CCM_TEAM_AT_RISK_MINUTES,
  CCM_TEAM_CONTACTED_STATUSES,
  CCM_TEAM_CONVERTED_STATUSES,
  CCM_TEAM_TERMINAL_STATUSES,
} from './cc-manager-team.constants.js';
import type {
  CcmExecutiveCallsQuery,
  CcmExecutiveFollowupsQuery,
  CcmTeamListQuery,
} from './cc-manager-team.schema.js';
import type {
  CcmExecutiveActivityItem,
  CcmExecutiveCallItem,
  CcmExecutiveDropdownItem,
  CcmExecutiveFollowupItem,
  CcmTeamListItem,
} from './cc-manager-team.types.js';

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function fullName(first: unknown, last: unknown, fallback = 'Executive'): string {
  const s = `${String(first ?? '')} ${String(last ?? '')}`.trim();
  return s || fallback;
}

export class CcManagerTeamRepository {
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

  async listTeamMetrics(params: {
    managerId: number;
    cityId: number;
    from: string;
    to: string;
    maxPerExecutive: number;
    query?: Partial<CcmTeamListQuery>;
    exportAll?: boolean;
  }): Promise<{ items: CcmTeamListItem[]; total: number }> {
    const { managerId, cityId, from, to, maxPerExecutive, query, exportAll } = params;
    const startIso = `${from}T00:00:00.000Z`;
    const endIso = `${to}T23:59:59.999Z`;

    const qb = this.database('users as u')
      .where('u.manager_id', managerId)
      .where('u.city_id', cityId)
      .where('u.role_slug', 'call_center_executive')
      .whereNull('u.deleted_at');

    if (query?.status && query.status !== 'all') {
      qb.where('u.status', query.status);
    }
    if (query?.search && query.search.trim()) {
      const term = `%${query.search.trim()}%`;
      qb.where((sub) => {
        sub
          .whereILike('u.first_name', term)
          .orWhereILike('u.last_name', term)
          .orWhereILike('u.employee_code', term)
          .orWhereILike('u.email', term)
          .orWhereRaw(
            `TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')) ILIKE ?`,
            [term],
          );
      });
    }

    const users = await qb
      .select(
        'u.id',
        'u.employee_code',
        'u.first_name',
        'u.last_name',
        'u.email',
        'u.status',
        'u.last_login_at',
        'u.created_at',
      )
      .orderBy('u.first_name', 'asc')
      .orderBy('u.id', 'asc');

    const total = users.length;
    if (total === 0) return { items: [], total: 0 };

    const ids = users.map((u) => num(u.id));

    const [activeRows, periodRows, slaRows] = await Promise.all([
      this.database('leads')
        .where('city_id', cityId)
        .whereIn('current_assigned_to', ids)
        .whereNull('deleted_at')
        .whereNotIn('status', [...CCM_TEAM_TERMINAL_STATUSES])
        .groupBy('current_assigned_to')
        .select('current_assigned_to as exec_id', this.database.raw('COUNT(*)::int as active_leads')),
      this.database('leads')
        .where('city_id', cityId)
        .whereIn('current_assigned_to', ids)
        .whereNull('deleted_at')
        .whereBetween('created_at', [startIso, endIso])
        .groupBy('current_assigned_to')
        .select(
          'current_assigned_to as exec_id',
          this.database.raw('COUNT(*)::int as leads_assigned_period'),
          this.database.raw(
            `COUNT(*) FILTER (WHERE status = ANY(?))::int as contacted_period`,
            [[...CCM_TEAM_CONTACTED_STATUSES]],
          ),
          this.database.raw(
            `COUNT(*) FILTER (WHERE status = ANY(?))::int as converted_period`,
            [[...CCM_TEAM_CONVERTED_STATUSES]],
          ),
        ),
      this.database('lead_assignments as la')
        .join('leads as l', 'l.id', 'la.lead_id')
        .where('l.city_id', cityId)
        .whereIn('l.current_assigned_to', ids)
        .whereNull('l.deleted_at')
        .where('la.sla_breached', true)
        .whereBetween('la.created_at', [startIso, endIso])
        .groupBy('l.current_assigned_to')
        .select(
          'l.current_assigned_to as exec_id',
          this.database.raw('COUNT(DISTINCT la.id)::int as sla_breached_period'),
        ),
    ]);

    const activeMap = new Map<number, number>();
    for (const r of activeRows) activeMap.set(num(r.exec_id), num(r.active_leads));
    const periodMap = new Map<number, Record<string, unknown>>();
    for (const r of periodRows) periodMap.set(num(r.exec_id), r);
    const slaMap = new Map<number, number>();
    for (const r of slaRows) slaMap.set(num(r.exec_id), num(r.sla_breached_period));

    const mapped: CcmTeamListItem[] = users.map((u) => {
      const uid = num(u.id);
      const pr = periodMap.get(uid);
      const activeLeads = activeMap.get(uid) ?? 0;
      const assigned = num(pr?.leads_assigned_period);
      const contacted = num(pr?.contacted_period);
      const converted = num(pr?.converted_period);
      const slaBreached = slaMap.get(uid) ?? 0;
      return {
        id: uid,
        employee_code: String(u.employee_code ?? ''),
        name: fullName(u.first_name, u.last_name),
        email: String(u.email ?? ''),
        status: String(u.status ?? 'active'),
        active_leads: activeLeads,
        max_capacity: maxPerExecutive,
        capacity_percent:
          maxPerExecutive > 0 ? Math.min(100, Math.round((activeLeads / maxPerExecutive) * 100)) : 0,
        leads_assigned_period: assigned,
        contacted_period: contacted,
        converted_period: converted,
        conversion_percent: assigned > 0 ? Number(((converted / assigned) * 100).toFixed(2)) : 0,
        sla_breached_period: slaBreached,
        last_login_at: toIso(u.last_login_at),
        joined_at: toIso(u.created_at) ?? new Date().toISOString(),
      };
    });

    const sortBy = query?.sort_by ?? 'name';
    const dir = query?.sort_order === 'desc' ? -1 : 1;
    mapped.sort((a, b) => {
      if (sortBy === 'active_leads') return (a.active_leads - b.active_leads) * dir;
      if (sortBy === 'conversions') return (a.converted_period - b.converted_period) * dir;
      if (sortBy === 'sla_breaches') return (a.sla_breached_period - b.sla_breached_period) * dir;
      return a.name.localeCompare(b.name) * dir;
    });

    if (exportAll) {
      return { items: mapped, total };
    }
    const page = query?.page ?? 1;
    const limit = query?.limit ?? 20;
    const start = (page - 1) * limit;
    return { items: mapped.slice(start, start + limit), total };
  }

  async findExecutiveRaw(executiveId: number, trx: Knex = this.database) {
    return trx('users as u')
      .leftJoin('roles as r', 'r.id', 'u.role_id')
      .where('u.id', executiveId)
      .whereNull('u.deleted_at')
      .select(
        'u.id',
        'u.employee_code',
        'u.first_name',
        'u.last_name',
        'u.email',
        'u.role_slug',
        'u.city_id',
        'u.manager_id',
        'u.status',
        'u.last_login_at',
        'u.last_login_ip',
        'u.created_at',
        'r.name as role_name',
      )
      .first();
  }

  async countExecutiveActiveLeads(executiveId: number, cityId: number, trx: Knex = this.database) {
    const row = await trx('leads')
      .where({ current_assigned_to: executiveId, city_id: cityId })
      .whereNull('deleted_at')
      .whereNotIn('status', [...CCM_TEAM_TERMINAL_STATUSES])
      .count<{ count: string }[]>('id as count')
      .first();
    return num(row?.count);
  }

  async getExecutivePerformanceData(
    executiveId: number,
    cityId: number,
    from: string,
    to: string,
    maxPerExecutive: number,
  ) {
    const startIso = `${from}T00:00:00.000Z`;
    const endIso = `${to}T23:59:59.999Z`;

    const [leadRow, activeLeads, slaRow] = await Promise.all([
      this.database('leads')
        .where({ current_assigned_to: executiveId, city_id: cityId })
        .whereNull('deleted_at')
        .whereBetween('created_at', [startIso, endIso])
        .select(
          this.database.raw('COUNT(*)::int as leads_assigned'),
          this.database.raw(
            `COUNT(*) FILTER (WHERE status = ANY(?))::int as contacted`,
            [[...CCM_TEAM_CONTACTED_STATUSES]],
          ),
          this.database.raw(
            `COUNT(*) FILTER (WHERE status = ANY(?))::int as converted`,
            [[...CCM_TEAM_CONVERTED_STATUSES]],
          ),
          this.database.raw(
            `COUNT(*) FILTER (WHERE status = ANY(?))::int as lost`,
            [['lost', 'not_interested', 'cancelled', 'invalid']],
          ),
        )
        .first(),
      this.countExecutiveActiveLeads(executiveId, cityId),
      this.database('lead_assignments as la')
        .join('leads as l', 'l.id', 'la.lead_id')
        .where('l.current_assigned_to', executiveId)
        .where('l.city_id', cityId)
        .whereNull('l.deleted_at')
        .whereBetween('la.created_at', [startIso, endIso])
        .select(
          this.database.raw('COUNT(DISTINCT la.id) FILTER (WHERE la.sla_breached = TRUE)::int as sla_breached'),
          this.database.raw(
            `COUNT(DISTINCT la.id) FILTER (
              WHERE la.sla_breached = FALSE
                AND la.reassigned_at IS NULL
                AND la.action_deadline BETWEEN NOW() AND NOW() + (? * INTERVAL '1 minute')
            )::int as at_risk`,
            [CCM_TEAM_AT_RISK_MINUTES],
          ),
          this.database.raw(
            `COUNT(DISTINCT la.id) FILTER (
              WHERE la.sla_breached = FALSE
                AND (la.action_deadline IS NULL OR la.action_deadline > NOW() + (? * INTERVAL '1 minute'))
            )::int as on_track`,
            [CCM_TEAM_AT_RISK_MINUTES],
          ),
        )
        .first(),
    ]);

    const leadsAssigned = num(leadRow?.leads_assigned);
    const converted = num(leadRow?.converted);
    const breached = num(slaRow?.sla_breached);
    const atRisk = num(slaRow?.at_risk);
    const onTrack = num(slaRow?.on_track);
    const totalSla = breached + atRisk + onTrack;
    const slaCompliancePct = totalSla > 0 ? Number(((onTrack / totalSla) * 100).toFixed(2)) : 100;

    return {
      executive_id: executiveId,
      period: { from, to },
      kpi: {
        leads_assigned: leadsAssigned,
        contacted: num(leadRow?.contacted),
        converted_to_site_visit: converted,
        conversion_percent: leadsAssigned > 0 ? Number(((converted / leadsAssigned) * 100).toFixed(2)) : 0,
        sla_breached: breached,
        at_risk: atRisk,
        on_track: onTrack,
        sla_compliance_percent: slaCompliancePct,
        lost: num(leadRow?.lost),
      },
      workload: {
        active_leads: activeLeads,
        max_capacity: maxPerExecutive,
        capacity_percent:
          maxPerExecutive > 0 ? Math.min(100, Math.round((activeLeads / maxPerExecutive) * 100)) : 0,
      },
    };
  }

  async getExecutiveActivity(executiveId: number, cityId: number): Promise<CcmExecutiveActivityItem[]> {
    const since = new Date(Date.now() - CCM_TEAM_ACTIVITY_DAYS * 86_400_000).toISOString();
    const [callRows, followupRows, statusRows] = await Promise.all([
      this.database('communications as c')
        .join('leads as l', 'l.id', 'c.entity_id')
        .where('c.user_id', executiveId)
        .where('c.entity_type', 'lead')
        .where('c.channel', 'call')
        .where('l.city_id', cityId)
        .whereNull('l.deleted_at')
        .where('c.created_at', '>=', since)
        .orderBy('c.created_at', 'desc')
        .limit(5)
        .select('c.created_at', 'c.content', 'c.entity_id as lead_id', 'l.lead_code'),
      this.database('lead_followups as lf')
        .join('leads as l', 'l.id', 'lf.lead_id')
        .where('lf.user_id', executiveId)
        .where('l.city_id', cityId)
        .whereNull('l.deleted_at')
        .where('lf.created_at', '>=', since)
        .orderBy('lf.created_at', 'desc')
        .limit(5)
        .select('lf.created_at', 'lf.type', 'lf.outcome', 'lf.lead_id', 'l.lead_code'),
      this.database('lead_status_history as lsh')
        .join('leads as l', 'l.id', 'lsh.lead_id')
        .where('lsh.changed_by', executiveId)
        .where('l.city_id', cityId)
        .whereNull('l.deleted_at')
        .where('lsh.created_at', '>=', since)
        .orderBy('lsh.created_at', 'desc')
        .limit(5)
        .select('lsh.created_at', 'lsh.from_status', 'lsh.to_status', 'lsh.lead_id', 'l.lead_code'),
    ]);

    const events: CcmExecutiveActivityItem[] = [];
    for (const r of callRows) {
      events.push({
        type: 'call',
        description: r.content ? `Called on ${String(r.lead_code)} — ${String(r.content)}` : `Called on ${String(r.lead_code)}`,
        lead_id: num(r.lead_id),
        lead_code: String(r.lead_code),
        timestamp: toIso(r.created_at) ?? new Date().toISOString(),
      });
    }
    for (const r of followupRows) {
      events.push({
        type: 'follow_up',
        description: `${String(r.type)} follow-up on ${String(r.lead_code)}: ${r.outcome ? String(r.outcome).replace(/_/g, ' ') : 'pending'}`,
        lead_id: num(r.lead_id),
        lead_code: String(r.lead_code),
        timestamp: toIso(r.created_at) ?? new Date().toISOString(),
      });
    }
    for (const r of statusRows) {
      events.push({
        type: 'status_change',
        description: `Status on ${String(r.lead_code)}: ${String(r.from_status ?? 'new')} → ${String(r.to_status)}`,
        lead_id: num(r.lead_id),
        lead_code: String(r.lead_code),
        timestamp: toIso(r.created_at) ?? new Date().toISOString(),
      });
    }

    return events
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 10);
  }

  async listExecutiveCalls(
    executiveId: number,
    cityId: number,
    query: CcmExecutiveCallsQuery,
  ): Promise<{ items: CcmExecutiveCallItem[]; total: number }> {
    const applyFilters = (qb: Knex.QueryBuilder) => {
      qb.where('c.user_id', executiveId)
        .where('c.entity_type', 'lead')
        .where('c.channel', 'call')
        .where('l.city_id', cityId)
        .whereNull('l.deleted_at');
      if (query.date_from) qb.where('c.created_at', '>=', `${query.date_from}T00:00:00.000Z`);
      if (query.date_to) qb.where('c.created_at', '<=', `${query.date_to}T23:59:59.999Z`);
      if (query.lead_id) qb.where('l.id', query.lead_id);
      if (query.outcome && query.outcome !== 'all') qb.where('c.status', query.outcome);
      if (query.search && query.search.trim()) {
        const term = `%${query.search.trim()}%`;
        qb.where((sub) => {
          sub
            .whereILike('l.lead_code', term)
            .orWhereILike('cu.first_name', term)
            .orWhereILike('cu.last_name', term);
        });
      }
    };

    const countQb = this.database('communications as c')
      .join('leads as l', 'l.id', 'c.entity_id')
      .join('customers as cu', 'cu.id', 'l.customer_id');
    applyFilters(countQb);
    const countRow = await countQb.count<{ count: string }[]>('c.id as count').first();
    const total = num(countRow?.count);

    const listQb = this.database('communications as c')
      .join('leads as l', 'l.id', 'c.entity_id')
      .join('customers as cu', 'cu.id', 'l.customer_id');
    applyFilters(listQb);
    const rows = await listQb
      .orderBy('c.created_at', 'desc')
      .limit(query.limit)
      .offset((query.page - 1) * query.limit)
      .select(
        'c.id',
        'c.direction',
        'c.content',
        'c.duration',
        'c.recording_url',
        'c.status',
        'c.created_at',
        'l.id as lead_id',
        'l.lead_code',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
      );

    return {
      total,
      items: rows.map((r) => {
        const dur = r.duration !== null && r.duration !== undefined ? num(r.duration) : null;
        return {
          id: num(r.id),
          lead: { id: num(r.lead_id), lead_code: String(r.lead_code) },
          customer: { name: fullName(r.cust_first, r.cust_last, 'Customer') },
          direction: String(r.direction),
          content: r.content ? String(r.content) : null,
          duration: dur,
          duration_formatted: formatCallDuration(dur),
          recording_url: r.recording_url ? String(r.recording_url) : null,
          status: r.status ? String(r.status) : null,
          created_at: toIso(r.created_at) ?? new Date().toISOString(),
        };
      }),
    };
  }

  async listExecutiveFollowups(
    executiveId: number,
    cityId: number,
    query: CcmExecutiveFollowupsQuery,
  ): Promise<{ items: CcmExecutiveFollowupItem[]; total: number }> {
    const applyFilters = (qb: Knex.QueryBuilder) => {
      qb.where('lf.user_id', executiveId)
        .where('l.city_id', cityId)
        .whereNull('l.deleted_at');
      if (query.date_from) qb.where('lf.created_at', '>=', `${query.date_from}T00:00:00.000Z`);
      if (query.date_to) qb.where('lf.created_at', '<=', `${query.date_to}T23:59:59.999Z`);
      if (query.search && query.search.trim()) {
        const term = `%${query.search.trim()}%`;
        qb.where((sub) => {
          sub
            .whereILike('l.lead_code', term)
            .orWhereILike('cu.first_name', term)
            .orWhereILike('cu.last_name', term);
        });
      }
      if (query.status === 'completed') {
        qb.whereNotNull('lf.outcome');
      } else if (query.status === 'pending') {
        qb.whereNull('lf.outcome').where((sub) => {
          sub.whereNull('lf.next_followup_at').orWhereRaw('lf.next_followup_at >= NOW()');
        });
      } else if (query.status === 'overdue') {
        qb.whereNull('lf.outcome').whereRaw('lf.next_followup_at < NOW()');
      }
    };

    const countQb = this.database('lead_followups as lf')
      .join('leads as l', 'l.id', 'lf.lead_id')
      .join('customers as cu', 'cu.id', 'l.customer_id');
    applyFilters(countQb);
    const countRow = await countQb.count<{ count: string }[]>('lf.id as count').first();
    const total = num(countRow?.count);

    const listQb = this.database('lead_followups as lf')
      .join('leads as l', 'l.id', 'lf.lead_id')
      .join('customers as cu', 'cu.id', 'l.customer_id');
    applyFilters(listQb);
    const rows = await listQb
      .orderBy('lf.created_at', 'desc')
      .limit(query.limit)
      .offset((query.page - 1) * query.limit)
      .select(
        'lf.id',
        'lf.type',
        'lf.outcome',
        'lf.notes',
        'lf.next_followup_at',
        'lf.created_at',
        'l.id as lead_id',
        'l.lead_code',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
      );

    const nowMs = Date.now();
    return {
      total,
      items: rows.map((r) => {
        const nextIso = toIso(r.next_followup_at);
        const isOverdue = Boolean(nextIso && !r.outcome && new Date(nextIso).getTime() < nowMs);
        return {
          id: num(r.id),
          lead: { id: num(r.lead_id), lead_code: String(r.lead_code) },
          customer: { name: fullName(r.cust_first, r.cust_last, 'Customer') },
          type: String(r.type),
          outcome: r.outcome ? String(r.outcome) : null,
          notes: r.notes ? String(r.notes) : null,
          next_followup_at: nextIso,
          is_overdue: isOverdue,
          created_at: toIso(r.created_at) ?? new Date().toISOString(),
        };
      }),
    };
  }

  async getExecutivesDropdown(
    managerId: number,
    cityId: number,
    maxPerExecutive: number,
    excludeId?: number,
  ): Promise<CcmExecutiveDropdownItem[]> {
    const qb = this.database('users')
      .where({
        manager_id: managerId,
        city_id: cityId,
        role_slug: 'call_center_executive',
        status: 'active',
      })
      .whereNull('deleted_at')
      .orderBy('first_name', 'asc')
      .select('id', 'employee_code', 'first_name', 'last_name');

    if (excludeId) qb.whereNot('id', excludeId);
    const users = await qb;
    if (users.length === 0) return [];

    const ids = users.map((u) => num(u.id));
    const activeRows = await this.database('leads')
      .where('city_id', cityId)
      .whereIn('current_assigned_to', ids)
      .whereNull('deleted_at')
      .whereNotIn('status', [...CCM_TEAM_TERMINAL_STATUSES])
      .groupBy('current_assigned_to')
      .select('current_assigned_to as exec_id', this.database.raw('COUNT(*)::int as active_leads'));

    const activeMap = new Map<number, number>();
    for (const r of activeRows) activeMap.set(num(r.exec_id), num(r.active_leads));

    return users.map((u) => {
      const uid = num(u.id);
      const active = activeMap.get(uid) ?? 0;
      return {
        id: uid,
        employee_code: String(u.employee_code ?? ''),
        name: fullName(u.first_name, u.last_name),
        active_leads: active,
        max_capacity: maxPerExecutive,
        capacity_percent:
          maxPerExecutive > 0 ? Math.min(100, Math.round((active / maxPerExecutive) * 100)) : 0,
        available_capacity: Math.max(0, maxPerExecutive - active),
      };
    });
  }
}

export const ccManagerTeamRepository = new CcManagerTeamRepository();
