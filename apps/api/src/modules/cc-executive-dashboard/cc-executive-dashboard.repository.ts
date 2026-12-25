import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import { maskMobileNumber } from '../cc-manager-leads/cc-manager-leads.repository.js';
import {
  CCE_AT_RISK_MINUTES,
  CCE_CONTACTED_STATUSES,
  CCE_CONVERTED_STATUSES,
  CCE_INTERESTED_STATUSES,
  CCE_TERMINAL_STATUSES,
} from './cc-executive-dashboard.constants.js';

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  return v ? String(v) : new Date().toISOString();
}

function fullName(first: unknown, last: unknown, fallback = 'Customer'): string {
  const s = `${String(first ?? '')} ${String(last ?? '')}`.trim();
  return s || fallback;
}

export class CcExecutiveDashboardRepository {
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
        'u.status',
        'c.name as city_name',
        'c.status as city_status',
        's.code as state_code',
      )
      .first();
  }

  async getPeriodKpis(execId: number, cityId: number, from: string, to: string) {
    const startIso = `${from}T00:00:00.000Z`;
    const endIso = `${to}T23:59:59.999Z`;

    const [leadRow, slaRow, followupRow] = await Promise.all([
      this.database('leads')
        .where({ current_assigned_to: execId, city_id: cityId, assignment_queue: 'call_center' })
        .whereNull('deleted_at')
        .whereBetween('created_at', [startIso, endIso])
        .select(
          this.database.raw('COUNT(*)::int as my_leads'),
          this.database.raw(`COUNT(*) FILTER (WHERE status = ANY(?))::int as contacted`, [
            [...CCE_CONTACTED_STATUSES],
          ]),
          this.database.raw(`COUNT(*) FILTER (WHERE status = ANY(?))::int as interested`, [
            [...CCE_INTERESTED_STATUSES],
          ]),
          this.database.raw(`COUNT(*) FILTER (WHERE status = ANY(?))::int as converted`, [
            [...CCE_CONVERTED_STATUSES],
          ]),
        )
        .first(),
      this.database('lead_assignments')
        .where({ assigned_to: execId, sla_breached: true })
        .whereBetween('created_at', [startIso, endIso])
        .count<{ count: string }[]>('id as count')
        .first(),
      this.database('lead_followups as lf')
        .join('leads as l', 'l.id', 'lf.lead_id')
        .where('l.current_assigned_to', execId)
        .where('l.city_id', cityId)
        .whereNull('l.deleted_at')
        .whereNull('lf.outcome')
        .whereBetween('lf.next_followup_at', [startIso, endIso])
        .count<{ count: string }[]>('lf.id as count')
        .first(),
    ]);

    return {
      my_leads: num(leadRow?.my_leads),
      contacted: num(leadRow?.contacted),
      interested: num(leadRow?.interested),
      converted_to_site_visit: num(leadRow?.converted),
      sla_breach: num(slaRow?.count),
      followup_due: num(followupRow?.count),
    };
  }

  async getPendingActions(execId: number, cityId: number) {
    const [fuRow, slaRow, newRow] = await Promise.all([
      this.database('lead_followups as lf')
        .join('leads as l', 'l.id', 'lf.lead_id')
        .where('l.current_assigned_to', execId)
        .where('l.city_id', cityId)
        .whereNull('l.deleted_at')
        .whereNotIn('l.status', [...CCE_TERMINAL_STATUSES])
        .whereNull('lf.outcome')
        .whereNotNull('lf.next_followup_at')
        .select(
          this.database.raw(`COUNT(*) FILTER (WHERE lf.next_followup_at < NOW())::int as overdue`),
          this.database.raw(
            `COUNT(*) FILTER (WHERE (lf.next_followup_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date)::int as today`,
          ),
        )
        .first(),
      this.database('lead_assignments as la')
        .join('leads as l', 'l.id', 'la.lead_id')
        .where('la.assigned_to', execId)
        .where('l.city_id', cityId)
        .whereNull('l.deleted_at')
        .whereNotIn('l.status', [...CCE_TERMINAL_STATUSES])
        .select(
          this.database.raw(`COUNT(*) FILTER (WHERE la.sla_breached = TRUE)::int as breached`),
          this.database.raw(
            `COUNT(*) FILTER (
              WHERE la.sla_breached = FALSE
                AND la.reassigned_at IS NULL
                AND la.action_deadline BETWEEN NOW() AND NOW() + (? * INTERVAL '1 minute')
            )::int as at_risk`,
            [CCE_AT_RISK_MINUTES],
          ),
        )
        .first(),
      this.database('leads')
        .where({ current_assigned_to: execId, city_id: cityId, status: 'assigned' })
        .whereNull('deleted_at')
        .count<{ count: string }[]>('id as count')
        .first(),
    ]);

    return {
      overdue_followups: num(fuRow?.overdue),
      today_followups: num(fuRow?.today),
      sla_breached: num(slaRow?.breached),
      at_risk_sla: num(slaRow?.at_risk),
      new_leads_first_call: num(newRow?.count),
    };
  }

  async getTodayFollowups(execId: number, cityId: number) {
    const rows = await this.database('lead_followups as lf')
      .join('leads as l', 'l.id', 'lf.lead_id')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .where('l.current_assigned_to', execId)
      .where('l.city_id', cityId)
      .whereNull('l.deleted_at')
      .whereNull('lf.outcome')
      .whereNotNull('lf.next_followup_at')
      .whereRaw(`lf.next_followup_at < NOW() + INTERVAL '1 day'`)
      .whereNotIn('l.status', [...CCE_TERMINAL_STATUSES])
      .orderBy('lf.next_followup_at', 'asc')
      .limit(10)
      .select(
        'l.id as lead_id',
        'l.lead_code',
        'l.status',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'cu.mobile as cust_mobile',
        'p.id as project_id',
        'p.name as project_name',
        'lf.next_followup_at',
      );

    const leadIds = rows.map((r) => num(r.lead_id));
    const lastCalls =
      leadIds.length > 0
        ? await this.database('lead_followups')
            .whereIn('lead_id', leadIds)
            .whereNotNull('outcome')
            .groupBy('lead_id')
            .select('lead_id', this.database.raw('MAX(created_at) as last_call_at'))
        : [];
    const lastCallMap = new Map(lastCalls.map((r) => [num(r.lead_id), toIso(r.last_call_at)]));

    const nowMs = Date.now();
    let overdueCount = 0;
    let todayCount = 0;

    const followups = rows.map((r) => {
      const nextIso = toIso(r.next_followup_at);
      const nextMs = new Date(nextIso).getTime();
      const isOverdue = nextMs < nowMs;
      if (isOverdue) overdueCount += 1;
      else todayCount += 1;
      return {
        lead_id: num(r.lead_id),
        lead_code: String(r.lead_code),
        customer: {
          name: fullName(r.cust_first, r.cust_last),
          mobile: maskMobileNumber(r.cust_mobile),
        },
        project: r.project_id ? { id: num(r.project_id), name: String(r.project_name) } : null,
        status: String(r.status),
        next_followup_at: nextIso,
        followup_status: isOverdue ? ('overdue' as const) : ('today' as const),
        overdue_minutes: isOverdue ? Math.max(1, Math.round((nowMs - nextMs) / 60_000)) : 0,
        last_call_at: lastCallMap.get(num(r.lead_id)) ?? null,
      };
    });

    return {
      total: followups.length,
      overdue_count: overdueCount,
      today_count: todayCount,
      followups,
    };
  }

  async getNewLeadsFirstCall(execId: number, cityId: number) {
    const latestAssign = this.database('lead_assignments as la1')
      .distinctOn('la1.lead_id')
      .select('la1.lead_id', 'la1.created_at as assigned_at', 'la1.action_deadline')
      .orderBy('la1.lead_id', 'asc')
      .orderBy('la1.created_at', 'desc')
      .as('la');

    const rows = await this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .leftJoin(latestAssign, 'la.lead_id', 'l.id')
      .where({ 'l.current_assigned_to': execId, 'l.status': 'assigned', 'l.city_id': cityId })
      .whereNull('l.deleted_at')
      .orderByRaw('la.action_deadline ASC NULLS LAST')
      .limit(5)
      .select(
        'l.id as lead_id',
        'l.lead_code',
        'l.created_at',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'cu.mobile as cust_mobile',
        'p.id as project_id',
        'p.name as project_name',
        'la.assigned_at',
        'la.action_deadline',
      );

    const nowMs = Date.now();
    const leads = rows.map((r) => {
      const deadlineIso = r.action_deadline ? toIso(r.action_deadline) : null;
      const minsRem = deadlineIso
        ? Math.round((new Date(deadlineIso).getTime() - nowMs) / 60_000)
        : null;
      return {
        lead_id: num(r.lead_id),
        lead_code: String(r.lead_code),
        customer: {
          name: fullName(r.cust_first, r.cust_last),
          mobile: maskMobileNumber(r.cust_mobile),
        },
        project: r.project_id ? { id: num(r.project_id), name: String(r.project_name) } : null,
        assigned_at: toIso(r.assigned_at ?? r.created_at),
        action_deadline: deadlineIso,
        minutes_remaining: minsRem,
        urgency: minsRem !== null && minsRem <= 5 ? ('urgent' as const) : ('normal' as const),
      };
    });

    return { total: leads.length, leads };
  }

  async getStatusBreakdown(execId: number, cityId: number) {
    const row = await this.database('leads')
      .where({ current_assigned_to: execId, city_id: cityId })
      .whereNull('deleted_at')
      .select(
        this.database.raw('COUNT(*)::int as total'),
        this.database.raw(`COUNT(*) FILTER (WHERE status = 'new')::int as new_count`),
        this.database.raw(`COUNT(*) FILTER (WHERE status = 'assigned')::int as assigned_count`),
        this.database.raw(
          `COUNT(*) FILTER (WHERE status = 'first_call_completed')::int as first_call_completed`,
        ),
        this.database.raw(`COUNT(*) FILTER (WHERE status = 'interested')::int as interested`),
        this.database.raw(`COUNT(*) FILTER (WHERE status = 'follow_up')::int as follow_up`),
        this.database.raw(
          `COUNT(*) FILTER (WHERE status = 'site_visit_scheduled')::int as site_visit_scheduled`,
        ),
        this.database.raw(
          `COUNT(*) FILTER (WHERE status = 'site_visit_completed')::int as site_visit_completed`,
        ),
        this.database.raw(`COUNT(*) FILTER (WHERE status = 'lost')::int as lost`),
        this.database.raw(
          `COUNT(*) FILTER (WHERE status = 'not_interested')::int as not_interested`,
        ),
        this.database.raw(`COUNT(*) FILTER (WHERE status = 'invalid')::int as invalid`),
      )
      .first();

    return {
      total: num(row?.total),
      breakdown: {
        new: num(row?.new_count),
        assigned: num(row?.assigned_count),
        first_call_completed: num(row?.first_call_completed),
        interested: num(row?.interested),
        follow_up: num(row?.follow_up),
        site_visit_scheduled: num(row?.site_visit_scheduled),
        site_visit_completed: num(row?.site_visit_completed),
        lost: num(row?.lost),
        not_interested: num(row?.not_interested),
        invalid: num(row?.invalid),
      },
    };
  }

  async getSlaMonitor(execId: number, cityId: number) {
    const latestAssign = this.database('lead_assignments as la1')
      .distinctOn('la1.lead_id')
      .select('la1.lead_id', 'la1.action_deadline', 'la1.sla_breached')
      .orderBy('la1.lead_id', 'asc')
      .orderBy('la1.created_at', 'desc')
      .as('la');

    const rows = await this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin(latestAssign, 'la.lead_id', 'l.id')
      .where({ 'l.current_assigned_to': execId, 'l.city_id': cityId })
      .whereNull('l.deleted_at')
      .whereNotIn('l.status', [...CCE_TERMINAL_STATUSES])
      .select(
        'l.id as lead_id',
        'l.lead_code',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'la.action_deadline',
        'la.sla_breached',
      );

    const nowMs = Date.now();
    let breached = 0;
    let atRisk = 0;
    let onTrack = 0;
    const breachedLeads: Array<{
      lead_id: number;
      lead_code: string;
      customer_name: string;
      action_deadline: string | null;
      overdue_minutes: number;
    }> = [];
    const atRiskLeads: Array<{
      lead_id: number;
      lead_code: string;
      customer_name: string;
      action_deadline: string | null;
      minutes_remaining: number;
    }> = [];

    for (const r of rows) {
      const dlIso = r.action_deadline ? toIso(r.action_deadline) : null;
      const dlMs = dlIso ? new Date(dlIso).getTime() : null;
      const isBreached = Boolean(r.sla_breached || (dlMs !== null && dlMs < nowMs));
      const isAtRisk =
        !isBreached && dlMs !== null && dlMs <= nowMs + CCE_AT_RISK_MINUTES * 60_000;
      const item = {
        lead_id: num(r.lead_id),
        lead_code: String(r.lead_code),
        customer_name: fullName(r.cust_first, r.cust_last),
        action_deadline: dlIso,
      };
      if (isBreached) {
        breached += 1;
        if (breachedLeads.length < 5) {
          breachedLeads.push({
            ...item,
            overdue_minutes: dlMs !== null ? Math.max(1, Math.round((nowMs - dlMs) / 60_000)) : 0,
          });
        }
      } else if (isAtRisk) {
        atRisk += 1;
        if (atRiskLeads.length < 5) {
          atRiskLeads.push({
            ...item,
            minutes_remaining: dlMs !== null ? Math.max(0, Math.round((dlMs - nowMs) / 60_000)) : 0,
          });
        }
      } else {
        onTrack += 1;
      }
    }

    const totalActive = rows.length;
    const compliance = totalActive > 0 ? Number(((onTrack / totalActive) * 100).toFixed(2)) : 100;

    return {
      breached,
      at_risk: atRisk,
      on_track: onTrack,
      total_active: totalActive,
      sla_compliance_percent: compliance,
      breached_leads: breachedLeads,
      at_risk_leads: atRiskLeads,
    };
  }

  async getPerformance(execId: number, cityId: number, from: string, to: string) {
    const startIso = `${from}T00:00:00.000Z`;
    const endIso = `${to}T23:59:59.999Z`;

    const [leadRow, callRow] = await Promise.all([
      this.database('leads')
        .where({ current_assigned_to: execId, city_id: cityId })
        .whereNull('deleted_at')
        .whereBetween('created_at', [startIso, endIso])
        .select(
          this.database.raw('COUNT(*)::int as leads_assigned'),
          this.database.raw(`COUNT(*) FILTER (WHERE status = ANY(?))::int as contacted`, [
            [...CCE_CONTACTED_STATUSES],
          ]),
          this.database.raw(`COUNT(*) FILTER (WHERE status = ANY(?))::int as interested`, [
            [...CCE_INTERESTED_STATUSES],
          ]),
          this.database.raw(`COUNT(*) FILTER (WHERE status = ANY(?))::int as converted`, [
            [...CCE_CONVERTED_STATUSES],
          ]),
        )
        .first(),
      this.database('communications as c')
        .join('leads as l', 'l.id', 'c.entity_id')
        .where('c.entity_type', 'lead')
        .where('c.channel', 'call')
        .where('c.user_id', execId)
        .where('l.city_id', cityId)
        .whereBetween('c.created_at', [startIso, endIso])
        .count<{ count: string }[]>('c.id as count')
        .first(),
    ]);

    const assigned = num(leadRow?.leads_assigned);
    const contacted = num(leadRow?.contacted);
    const interested = num(leadRow?.interested);
    const converted = num(leadRow?.converted);
    const calls = num(callRow?.count);

    return {
      period: { from, to },
      leads_assigned: assigned,
      contacted,
      interested,
      converted_to_site_visit: converted,
      contact_rate_percent: assigned > 0 ? Number(((contacted / assigned) * 100).toFixed(2)) : 0,
      interested_rate_percent: assigned > 0 ? Number(((interested / assigned) * 100).toFixed(2)) : 0,
      conversion_percent: assigned > 0 ? Number(((converted / assigned) * 100).toFixed(2)) : 0,
      avg_calls_per_lead: assigned > 0 ? Number((calls / assigned).toFixed(1)) : 0,
    };
  }

  async getActivityFeed(execId: number, cityId: number) {
    const [callRows, fuRows, statusRows, assignRows] = await Promise.all([
      this.database('communications as c')
        .join('leads as l', 'l.id', 'c.entity_id')
        .join('customers as cu', 'cu.id', 'l.customer_id')
        .leftJoin('projects as p', 'p.id', 'l.project_id')
        .where('c.entity_type', 'lead')
        .where('c.channel', 'call')
        .where('c.user_id', execId)
        .where('l.city_id', cityId)
        .orderBy('c.created_at', 'desc')
        .limit(5)
        .select('l.id as lead_id', 'l.lead_code', 'c.status', 'c.created_at', 'cu.first_name', 'cu.last_name', 'p.name as project_name'),
      this.database('lead_followups as lf')
        .join('leads as l', 'l.id', 'lf.lead_id')
        .where('lf.user_id', execId)
        .where('l.city_id', cityId)
        .whereNotNull('lf.next_followup_at')
        .orderBy('lf.created_at', 'desc')
        .limit(5)
        .select('l.id as lead_id', 'l.lead_code', 'lf.next_followup_at', 'lf.created_at'),
      this.database('lead_status_history as lsh')
        .join('leads as l', 'l.id', 'lsh.lead_id')
        .where('lsh.changed_by', execId)
        .where('l.city_id', cityId)
        .orderBy('lsh.created_at', 'desc')
        .limit(5)
        .select('l.id as lead_id', 'l.lead_code', 'lsh.to_status', 'lsh.created_at'),
      this.database('lead_assignments as la')
        .join('leads as l', 'l.id', 'la.lead_id')
        .leftJoin('projects as p', 'p.id', 'l.project_id')
        .where('la.assigned_to', execId)
        .where('l.city_id', cityId)
        .orderBy('la.created_at', 'desc')
        .limit(5)
        .select('l.id as lead_id', 'l.lead_code', 'la.sla_breached', 'la.created_at', 'p.name as project_name'),
    ]);

    const events: Array<{
      type: string;
      title: string;
      description: string;
      timestamp: string;
      link: string;
      icon: 'phone' | 'clock' | 'refresh' | 'user-plus' | 'alert-triangle';
    }> = [];

    for (const r of callRows) {
      events.push({
        type: 'lead_called',
        title: `Called ${fullName(r.first_name, r.last_name)}`,
        description: `${String(r.lead_code)}${r.project_name ? ` · ${String(r.project_name)}` : ''}${r.status ? ` · ${String(r.status).replace(/_/g, ' ')}` : ''}`,
        timestamp: toIso(r.created_at),
        link: `/crm/cc-executive/leads/${num(r.lead_id)}`,
        icon: 'phone',
      });
    }
    for (const r of fuRows) {
      events.push({
        type: 'follow_up_scheduled',
        title: `Follow-up scheduled for ${String(r.lead_code)}`,
        description: toIso(r.next_followup_at).slice(0, 16).replace('T', ' '),
        timestamp: toIso(r.created_at),
        link: `/crm/cc-executive/leads/${num(r.lead_id)}`,
        icon: 'clock',
      });
    }
    for (const r of statusRows) {
      events.push({
        type: 'status_changed',
        title: `Status changed: ${String(r.lead_code)} → ${String(r.to_status).replace(/_/g, ' ')}`,
        description: 'Lead updated',
        timestamp: toIso(r.created_at),
        link: `/crm/cc-executive/leads/${num(r.lead_id)}`,
        icon: 'refresh',
      });
    }
    for (const r of assignRows) {
      events.push({
        type: r.sla_breached ? 'sla_breach' : 'lead_assigned',
        title: r.sla_breached
          ? `SLA breach: ${String(r.lead_code)}`
          : `Lead assigned: ${String(r.lead_code)}`,
        description: r.project_name ? String(r.project_name) : 'Call center queue',
        timestamp: toIso(r.created_at),
        link: `/crm/cc-executive/leads/${num(r.lead_id)}`,
        icon: r.sla_breached ? 'alert-triangle' : 'user-plus',
      });
    }

    const sorted = events
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 10);
    return { events: sorted, total: sorted.length };
  }
}

export const ccExecutiveDashboardRepository = new CcExecutiveDashboardRepository();
