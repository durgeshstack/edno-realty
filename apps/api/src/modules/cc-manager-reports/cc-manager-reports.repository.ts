import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import { formatCallDuration } from '../cc-manager-leads/cc-manager-leads.repository.js';
import {
  CCM_BOOKING_STATUSES,
  CCM_CONTACTED_STATUSES,
  CCM_INTERESTED_STATUSES,
  CCM_REPORTS_AT_RISK_MINUTES,
  CCM_SITE_VISIT_STATUSES,
  CCM_TERMINAL_STATUSES,
} from './cc-manager-reports.constants.js';
import type { CcmReportQuery } from './cc-manager-reports.schema.js';
import type { CcmReportChart, CcmReportColumn, CcmReportRow } from './cc-manager-reports.types.js';

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Number(((part / whole) * 100).toFixed(2));
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  return v ? String(v) : '';
}

function fullName(first: unknown, last: unknown, fallback = 'Unknown'): string {
  const s = `${String(first ?? '')} ${String(last ?? '')}`.trim();
  return s || fallback;
}

export interface ReportDataBundle {
  summary: Array<{ key: string; label: string; value: string | number }>;
  chart: CcmReportChart | null;
  columns: CcmReportColumn[];
  rows: CcmReportRow[];
}

export class CcManagerReportsRepository {
  constructor(private readonly database: Knex = db) {}

  async getLeadMaxCapacity(): Promise<number> {
    const row = await this.database('settings').where('key', 'lead.max_per_executive').select('value').first();
    const val = Number(row?.value);
    return Number.isFinite(val) && val > 0 ? val : 50;
  }

  async getTeamExecutives(managerId: number, cityId: number) {
    const rows = await this.database('users')
      .where({
        manager_id: managerId,
        city_id: cityId,
        role_slug: 'call_center_executive',
        status: 'active',
      })
      .whereNull('deleted_at')
      .orderBy('first_name', 'asc')
      .select('id', 'employee_code', 'first_name', 'last_name');
    return rows.map((r) => ({
      id: num(r.id),
      employee_code: String(r.employee_code ?? ''),
      name: fullName(r.first_name, r.last_name, 'Executive'),
    }));
  }

  async getCityProjects(cityId: number) {
    const rows = await this.database('projects')
      .where('city_id', cityId)
      .whereNull('deleted_at')
      .orderBy('name', 'asc')
      .select('id', 'name');
    return rows.map((r) => ({ id: num(r.id), name: String(r.name) }));
  }

  private applyCommonLeadFilters(
    qb: Knex.QueryBuilder,
    cityId: number,
    teamIds: number[],
    from: string,
    to: string,
    query: CcmReportQuery,
  ) {
    qb.where('l.city_id', cityId)
      .where('l.assignment_queue', 'call_center')
      .whereNull('l.deleted_at')
      .whereBetween('l.created_at', [`${from}T00:00:00.000Z`, `${to}T23:59:59.999Z`]);

    if (query.executive_id) {
      qb.where('l.current_assigned_to', query.executive_id);
    } else {
      qb.where((sub) => {
        sub.whereNull('l.current_assigned_to');
        if (teamIds.length > 0) sub.orWhereIn('l.current_assigned_to', teamIds);
      });
    }
    if (query.project_id) qb.where('l.project_id', query.project_id);
    if (query.status && query.status !== 'all') qb.where('l.status', query.status);
    if (query.source && query.source !== 'all') qb.where('l.source', query.source);
  }

  async buildLeadFunnel(
    cityId: number,
    teamIds: number[],
    from: string,
    to: string,
    query: CcmReportQuery,
  ): Promise<ReportDataBundle> {
    const qb = this.database('leads as l');
    this.applyCommonLeadFilters(qb, cityId, teamIds, from, to, query);
    const row = await qb
      .select(
        this.database.raw('COUNT(*)::int as total_leads'),
        this.database.raw(
          `COUNT(*) FILTER (WHERE l.current_assigned_to IS NOT NULL)::int as assigned`,
        ),
        this.database.raw(
          `COUNT(*) FILTER (WHERE l.status = ANY(?))::int as contacted`,
          [[...CCM_CONTACTED_STATUSES]],
        ),
        this.database.raw(
          `COUNT(*) FILTER (WHERE l.status = ANY(?))::int as interested`,
          [[...CCM_INTERESTED_STATUSES]],
        ),
        this.database.raw(
          `COUNT(*) FILTER (WHERE l.status = ANY(?))::int as site_visit`,
          [[...CCM_SITE_VISIT_STATUSES]],
        ),
        this.database.raw(
          `COUNT(*) FILTER (WHERE l.status = ANY(?))::int as booking`,
          [[...CCM_BOOKING_STATUSES]],
        ),
        this.database.raw(
          `COUNT(*) FILTER (WHERE l.status = 'booking_verified')::int as verified`,
        ),
      )
      .first();

    const total = num(row?.total_leads);
    const assigned = num(row?.assigned);
    const contacted = num(row?.contacted);
    const interested = num(row?.interested);
    const siteVisit = num(row?.site_visit);
    const booking = num(row?.booking);
    const verified = num(row?.verified);

    const stages = [
      { stage: 'Total Leads', count: total },
      { stage: 'Assigned', count: assigned },
      { stage: 'Contacted', count: contacted },
      { stage: 'Interested', count: interested },
      { stage: 'Site Visit', count: siteVisit },
      { stage: 'Booking', count: booking },
    ];

    return {
      summary: [
        { key: 'total_leads', label: 'Total Leads', value: total },
        { key: 'contacted', label: 'Contacted', value: contacted },
        { key: 'site_visit', label: 'Site Visits', value: siteVisit },
        { key: 'booking', label: 'Bookings', value: booking },
        { key: 'verified', label: 'Verified', value: verified },
        { key: 'conv_pct', label: 'Lead → Booking %', value: `${pct(booking, total)}%` },
      ],
      chart: {
        type: 'funnel',
        label: 'Leads',
        data: stages.map((s) => ({ label: s.stage, value: s.count })),
      },
      columns: [
        { key: 'stage', label: 'Stage', sortable: false },
        { key: 'count', label: 'Count', sortable: true, align: 'right' },
        { key: 'percent', label: '% of Total', sortable: true, align: 'right' },
      ],
      rows: stages.map((s) => ({
        stage: s.stage,
        count: s.count,
        percent: `${pct(s.count, total)}%`,
      })),
    };
  }

  async buildLeadSource(
    cityId: number,
    teamIds: number[],
    from: string,
    to: string,
    query: CcmReportQuery,
  ): Promise<ReportDataBundle> {
    const qb = this.database('leads as l');
    this.applyCommonLeadFilters(qb, cityId, teamIds, from, to, query);
    const rows = await qb
      .groupBy('l.source')
      .select(
        'l.source',
        this.database.raw('COUNT(*)::int as leads'),
        this.database.raw(
          `COUNT(*) FILTER (WHERE l.status = ANY(?))::int as contacted`,
          [[...CCM_CONTACTED_STATUSES]],
        ),
        this.database.raw(
          `COUNT(*) FILTER (WHERE l.status = ANY(?))::int as converted`,
          [[...CCM_SITE_VISIT_STATUSES]],
        ),
      )
      .orderBy('leads', 'desc');

    const total = rows.reduce((s, r) => s + num(r.leads), 0);
    const topSource = rows[0] ? String(rows[0].source).replace(/_/g, ' ') : '—';
    const totalConv = rows.reduce((s, r) => s + num(r.converted), 0);

    return {
      summary: [
        { key: 'total', label: 'Total Leads', value: total },
        { key: 'top_source', label: 'Top Source', value: topSource },
        { key: 'converted', label: 'Converted', value: totalConv },
        { key: 'conv_pct', label: 'Conversion %', value: `${pct(totalConv, total)}%` },
      ],
      chart: {
        type: 'pie',
        label: 'Leads by Source',
        data: rows.map((r) => ({
          label: String(r.source ?? 'direct').replace(/_/g, ' '),
          value: num(r.leads),
        })),
      },
      columns: [
        { key: 'source', label: 'Source', sortable: true },
        { key: 'leads', label: 'Leads', sortable: true, align: 'right' },
        { key: 'contacted', label: 'Contacted', sortable: true, align: 'right' },
        { key: 'converted', label: 'Converted', sortable: true, align: 'right' },
        { key: 'conversion_percent', label: 'Conversion %', sortable: true, align: 'right' },
      ],
      rows: rows.map((r) => ({
        source: String(r.source ?? 'direct').replace(/_/g, ' '),
        leads: num(r.leads),
        contacted: num(r.contacted),
        converted: num(r.converted),
        conversion_percent: `${pct(num(r.converted), num(r.leads))}%`,
      })),
    };
  }

  async buildLeadDetail(
    cityId: number,
    teamIds: number[],
    from: string,
    to: string,
    query: CcmReportQuery,
  ): Promise<ReportDataBundle> {
    const latestAssignment = this.database('lead_assignments as la1')
      .distinctOn('la1.lead_id')
      .select('la1.lead_id', 'la1.action_deadline', 'la1.sla_breached')
      .orderBy('la1.lead_id', 'asc')
      .orderBy('la1.created_at', 'desc')
      .as('la');
    const nextFollowup = this.database('lead_followups as lf1')
      .whereNull('lf1.outcome')
      .whereNotNull('lf1.next_followup_at')
      .groupBy('lf1.lead_id')
      .select('lf1.lead_id', this.database.raw('MIN(lf1.next_followup_at) as next_followup_at'))
      .as('nf');

    const qb = this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .leftJoin('users as u', 'u.id', 'l.current_assigned_to')
      .leftJoin(latestAssignment, 'la.lead_id', 'l.id')
      .leftJoin(nextFollowup, 'nf.lead_id', 'l.id');

    this.applyCommonLeadFilters(qb, cityId, teamIds, from, to, query);
    if (query.search && query.search.trim()) {
      const term = `%${query.search.trim()}%`;
      qb.where((sub) => {
        sub
          .whereILike('l.lead_code', term)
          .orWhereILike('cu.first_name', term)
          .orWhereILike('cu.last_name', term);
      });
    }
    if (query.sla === 'breached') {
      qb.where((sub) => sub.where('la.sla_breached', true).orWhereRaw('la.action_deadline < NOW()'));
    } else if (query.sla === 'at_risk') {
      qb.whereRaw(
        `COALESCE(la.sla_breached, FALSE) = FALSE AND la.action_deadline BETWEEN NOW() AND NOW() + (? * INTERVAL '1 minute')`,
        [CCM_REPORTS_AT_RISK_MINUTES],
      );
    } else if (query.sla === 'on_track') {
      qb.whereRaw(
        `COALESCE(la.sla_breached, FALSE) = FALSE AND (la.action_deadline IS NULL OR la.action_deadline > NOW() + (? * INTERVAL '1 minute'))`,
        [CCM_REPORTS_AT_RISK_MINUTES],
      );
    }

    const rows = await qb
      .orderBy('l.created_at', 'desc')
      .select(
        'l.id',
        'l.lead_code',
        'l.source',
        'l.status',
        'l.created_at',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'p.name as project_name',
        'u.first_name as exec_first',
        'u.last_name as exec_last',
        'la.action_deadline',
        'la.sla_breached',
        'nf.next_followup_at',
      );

    const nowMs = Date.now();
    let breachedCount = 0;
    let overdueCount = 0;
    let activeCount = 0;
    const mapped: CcmReportRow[] = rows.map((r) => {
      const isTerminal = CCM_TERMINAL_STATUSES.includes(
        String(r.status) as (typeof CCM_TERMINAL_STATUSES)[number],
      );
      if (!isTerminal) activeCount += 1;
      const deadlineMs = r.action_deadline ? new Date(toIso(r.action_deadline)).getTime() : null;
      const isBreached = Boolean(r.sla_breached || (deadlineMs !== null && deadlineMs < nowMs));
      const isAtRisk =
        !isBreached && deadlineMs !== null && deadlineMs <= nowMs + CCM_REPORTS_AT_RISK_MINUTES * 60_000;
      if (isBreached) breachedCount += 1;
      const nfIso = r.next_followup_at ? toIso(r.next_followup_at) : null;
      if (nfIso && new Date(nfIso).getTime() < nowMs) overdueCount += 1;

      return {
        lead_id: num(r.id),
        lead_code: String(r.lead_code),
        customer: fullName(r.cust_first, r.cust_last, 'Customer'),
        project: r.project_name ? String(r.project_name) : '—',
        source: String(r.source ?? '').replace(/_/g, ' '),
        status: String(r.status).replace(/_/g, ' '),
        assigned_to: r.exec_first ? fullName(r.exec_first, r.exec_last) : 'Unassigned',
        sla: isBreached ? 'Breached' : isAtRisk ? 'At Risk' : 'On Track',
        followup_due: nfIso ? nfIso.slice(0, 10) : '—',
        created_at: toIso(r.created_at).slice(0, 10),
      };
    });

    return {
      summary: [
        { key: 'total', label: 'Total Leads', value: mapped.length },
        { key: 'active', label: 'Active', value: activeCount },
        { key: 'breached', label: 'SLA Breached', value: breachedCount },
        { key: 'overdue', label: 'Follow-up Overdue', value: overdueCount },
      ],
      chart: null,
      columns: [
        { key: 'lead_code', label: 'Lead Code', sortable: true },
        { key: 'customer', label: 'Customer', sortable: true },
        { key: 'project', label: 'Project', sortable: true },
        { key: 'source', label: 'Source', sortable: true },
        { key: 'status', label: 'Status', sortable: true },
        { key: 'assigned_to', label: 'Assigned To', sortable: true },
        { key: 'sla', label: 'SLA', sortable: true },
        { key: 'followup_due', label: 'Follow-up Due', sortable: true },
        { key: 'created_at', label: 'Created At', sortable: true },
      ],
      rows: mapped,
    };
  }

  async buildTeamPerformance(
    managerId: number,
    cityId: number,
    from: string,
    to: string,
    maxPerExecutive: number,
  ): Promise<ReportDataBundle> {
    const execs = await this.getTeamExecutives(managerId, cityId);
    if (execs.length === 0) {
      return {
        summary: [{ key: 'team_size', label: 'Team Size', value: 0 }],
        chart: { type: 'bar', label: 'Conversions', data: [] },
        columns: [
          { key: 'executive', label: 'Executive', sortable: true },
          { key: 'leads_assigned', label: 'Leads Assigned', sortable: true, align: 'right' },
          { key: 'contacted', label: 'Contacted', sortable: true, align: 'right' },
          { key: 'converted', label: 'Converted', sortable: true, align: 'right' },
          { key: 'conversion_percent', label: 'Conversion %', sortable: true, align: 'right' },
          { key: 'sla_breached', label: 'SLA Breached', sortable: true, align: 'right' },
          { key: 'capacity', label: 'Capacity', sortable: false, align: 'right' },
        ],
        rows: [],
      };
    }

    const ids = execs.map((e) => e.id);
    const startIso = `${from}T00:00:00.000Z`;
    const endIso = `${to}T23:59:59.999Z`;

    const [periodRows, activeRows, slaRows] = await Promise.all([
      this.database('leads')
        .where({ city_id: cityId, assignment_queue: 'call_center' })
        .whereIn('current_assigned_to', ids)
        .whereNull('deleted_at')
        .whereBetween('created_at', [startIso, endIso])
        .groupBy('current_assigned_to')
        .select(
          'current_assigned_to as exec_id',
          this.database.raw('COUNT(*)::int as leads_assigned'),
          this.database.raw(`COUNT(*) FILTER (WHERE status = ANY(?))::int as contacted`, [
            [...CCM_CONTACTED_STATUSES],
          ]),
          this.database.raw(`COUNT(*) FILTER (WHERE status = ANY(?))::int as converted`, [
            [...CCM_SITE_VISIT_STATUSES],
          ]),
        ),
      this.database('leads')
        .where('city_id', cityId)
        .whereIn('current_assigned_to', ids)
        .whereNull('deleted_at')
        .whereNotIn('status', [...CCM_TERMINAL_STATUSES])
        .groupBy('current_assigned_to')
        .select('current_assigned_to as exec_id', this.database.raw('COUNT(*)::int as active_leads')),
      this.database('lead_assignments as la')
        .join('leads as l', 'l.id', 'la.lead_id')
        .where('l.city_id', cityId)
        .whereIn('l.current_assigned_to', ids)
        .where('la.sla_breached', true)
        .whereBetween('la.created_at', [startIso, endIso])
        .groupBy('l.current_assigned_to')
        .select(
          'l.current_assigned_to as exec_id',
          this.database.raw('COUNT(DISTINCT la.id)::int as sla_breached'),
        ),
    ]);

    const pMap = new Map(periodRows.map((r) => [num(r.exec_id), r]));
    const aMap = new Map(activeRows.map((r) => [num(r.exec_id), num(r.active_leads)]));
    const sMap = new Map(slaRows.map((r) => [num(r.exec_id), num(r.sla_breached)]));

    let totalAssigned = 0;
    let totalContacted = 0;
    let totalConverted = 0;
    let totalBreached = 0;

    const rows: CcmReportRow[] = execs.map((ex) => {
      const pr = pMap.get(ex.id);
      const assigned = num(pr?.leads_assigned);
      const contacted = num(pr?.contacted);
      const converted = num(pr?.converted);
      const breached = sMap.get(ex.id) ?? 0;
      const active = aMap.get(ex.id) ?? 0;
      totalAssigned += assigned;
      totalContacted += contacted;
      totalConverted += converted;
      totalBreached += breached;
      return {
        executive_id: ex.id,
        executive: ex.name,
        leads_assigned: assigned,
        contacted,
        converted,
        conversion_percent: `${pct(converted, assigned)}%`,
        sla_breached: breached,
        active_leads: active,
        capacity: `${active}/${maxPerExecutive} (${pct(active, maxPerExecutive)}%)`,
      };
    });

    return {
      summary: [
        { key: 'team_size', label: 'Team Size', value: execs.length },
        { key: 'assigned', label: 'Leads Assigned', value: totalAssigned },
        { key: 'contacted', label: 'Contacted', value: totalContacted },
        { key: 'converted', label: 'Converted', value: totalConverted },
        { key: 'conv_pct', label: 'Avg Conversion %', value: `${pct(totalConverted, totalAssigned)}%` },
        { key: 'breached', label: 'SLA Breaches', value: totalBreached },
      ],
      chart: {
        type: 'bar',
        label: 'Conversions',
        secondaryLabel: 'Assigned',
        data: rows.map((r) => ({
          label: String(r.executive),
          value: num(r.converted),
          secondaryValue: num(r.leads_assigned),
        })),
      },
      columns: [
        { key: 'executive', label: 'Executive', sortable: true },
        { key: 'leads_assigned', label: 'Leads Assigned', sortable: true, align: 'right' },
        { key: 'contacted', label: 'Contacted', sortable: true, align: 'right' },
        { key: 'converted', label: 'Converted', sortable: true, align: 'right' },
        { key: 'conversion_percent', label: 'Conversion %', sortable: true, align: 'right' },
        { key: 'sla_breached', label: 'SLA Breached', sortable: true, align: 'right' },
        { key: 'capacity', label: 'Capacity', sortable: false, align: 'right' },
      ],
      rows,
    };
  }

  async buildExecutivePerformance(
    cityId: number,
    exec: { id: number; name: string; employee_code: string },
    from: string,
    to: string,
    maxPerExecutive: number,
  ): Promise<ReportDataBundle> {
    const startIso = `${from}T00:00:00.000Z`;
    const endIso = `${to}T23:59:59.999Z`;
    const [dailyRows, activeRow] = await Promise.all([
      this.database('leads')
        .where({ city_id: cityId, current_assigned_to: exec.id })
        .whereNull('deleted_at')
        .whereBetween('created_at', [startIso, endIso])
        .groupByRaw(`(created_at AT TIME ZONE 'Asia/Kolkata')::date`)
        .orderByRaw(`(created_at AT TIME ZONE 'Asia/Kolkata')::date ASC`)
        .select(
          this.database.raw(`(created_at AT TIME ZONE 'Asia/Kolkata')::date as period_date`),
          this.database.raw('COUNT(*)::int as leads_assigned'),
          this.database.raw(`COUNT(*) FILTER (WHERE status = ANY(?))::int as contacted`, [
            [...CCM_CONTACTED_STATUSES],
          ]),
          this.database.raw(`COUNT(*) FILTER (WHERE status = ANY(?))::int as converted`, [
            [...CCM_SITE_VISIT_STATUSES],
          ]),
        ),
      this.database('leads')
        .where({ city_id: cityId, current_assigned_to: exec.id })
        .whereNull('deleted_at')
        .whereNotIn('status', [...CCM_TERMINAL_STATUSES])
        .count<{ count: string }[]>('id as count')
        .first(),
    ]);

    const totalAssigned = dailyRows.reduce((s, r) => s + num(r.leads_assigned), 0);
    const totalContacted = dailyRows.reduce((s, r) => s + num(r.contacted), 0);
    const totalConverted = dailyRows.reduce((s, r) => s + num(r.converted), 0);
    const active = num(activeRow?.count);

    return {
      summary: [
        { key: 'exec', label: 'Executive', value: `${exec.name} (${exec.employee_code})` },
        { key: 'assigned', label: 'Leads Assigned', value: totalAssigned },
        { key: 'contacted', label: 'Contacted', value: totalContacted },
        { key: 'converted', label: 'Converted', value: totalConverted },
        { key: 'conv_pct', label: 'Conversion %', value: `${pct(totalConverted, totalAssigned)}%` },
        { key: 'capacity', label: 'Active / Capacity', value: `${active}/${maxPerExecutive}` },
      ],
      chart: {
        type: 'line',
        label: 'Leads Assigned',
        secondaryLabel: 'Converted',
        data: dailyRows.map((r) => ({
          label: toIso(r.period_date).slice(0, 10),
          value: num(r.leads_assigned),
          secondaryValue: num(r.converted),
        })),
      },
      columns: [
        { key: 'period', label: 'Date', sortable: true },
        { key: 'leads_assigned', label: 'Leads Assigned', sortable: true, align: 'right' },
        { key: 'contacted', label: 'Contacted', sortable: true, align: 'right' },
        { key: 'converted', label: 'Converted', sortable: true, align: 'right' },
      ],
      rows: dailyRows.map((r) => ({
        period: toIso(r.period_date).slice(0, 10),
        leads_assigned: num(r.leads_assigned),
        contacted: num(r.contacted),
        converted: num(r.converted),
      })),
    };
  }

  async buildDailyActivity(
    cityId: number,
    teamIds: number[],
    from: string,
    to: string,
    execId?: number,
  ): Promise<ReportDataBundle> {
    const scopeIds = execId ? [execId] : teamIds;
    if (scopeIds.length === 0) {
      return {
        summary: [{ key: 'days', label: 'Active Days', value: 0 }],
        chart: { type: 'line', label: 'Leads', data: [] },
        columns: [
          { key: 'date', label: 'Date', sortable: true },
          { key: 'leads_assigned', label: 'Leads Assigned', sortable: true, align: 'right' },
          { key: 'calls_made', label: 'Calls Made', sortable: true, align: 'right' },
          { key: 'followups', label: 'Follow-ups', sortable: true, align: 'right' },
          { key: 'conversions', label: 'Conversions', sortable: true, align: 'right' },
        ],
        rows: [],
      };
    }

    const startIso = `${from}T00:00:00.000Z`;
    const endIso = `${to}T23:59:59.999Z`;
    const [leadDays, callDays, fuDays] = await Promise.all([
      this.database('leads')
        .where({ city_id: cityId, assignment_queue: 'call_center' })
        .whereIn('current_assigned_to', scopeIds)
        .whereNull('deleted_at')
        .whereBetween('created_at', [startIso, endIso])
        .groupByRaw(`(created_at AT TIME ZONE 'Asia/Kolkata')::date`)
        .select(
          this.database.raw(`(created_at AT TIME ZONE 'Asia/Kolkata')::date as d`),
          this.database.raw('COUNT(*)::int as leads'),
          this.database.raw(`COUNT(*) FILTER (WHERE status = ANY(?))::int as conv`, [
            [...CCM_SITE_VISIT_STATUSES],
          ]),
        ),
      this.database('communications as c')
        .join('leads as l', 'l.id', 'c.entity_id')
        .where('c.entity_type', 'lead')
        .where('c.channel', 'call')
        .where('l.city_id', cityId)
        .whereIn('c.user_id', scopeIds)
        .whereBetween('c.created_at', [startIso, endIso])
        .groupByRaw(`(c.created_at AT TIME ZONE 'Asia/Kolkata')::date`)
        .select(
          this.database.raw(`(c.created_at AT TIME ZONE 'Asia/Kolkata')::date as d`),
          this.database.raw('COUNT(*)::int as calls'),
        ),
      this.database('lead_followups as lf')
        .join('leads as l', 'l.id', 'lf.lead_id')
        .where('l.city_id', cityId)
        .whereIn('lf.user_id', scopeIds)
        .whereBetween('lf.created_at', [startIso, endIso])
        .groupByRaw(`(lf.created_at AT TIME ZONE 'Asia/Kolkata')::date`)
        .select(
          this.database.raw(`(lf.created_at AT TIME ZONE 'Asia/Kolkata')::date as d`),
          this.database.raw('COUNT(*)::int as fus'),
        ),
    ]);

    const dayMap = new Map<string, { leads: number; calls: number; fus: number; conv: number }>();
    const ensure = (key: string) => {
      let cur = dayMap.get(key);
      if (!cur) {
        cur = { leads: 0, calls: 0, fus: 0, conv: 0 };
        dayMap.set(key, cur);
      }
      return cur;
    };
    for (const r of leadDays) {
      const c = ensure(toIso(r.d).slice(0, 10));
      c.leads += num(r.leads);
      c.conv += num(r.conv);
    }
    for (const r of callDays) ensure(toIso(r.d).slice(0, 10)).calls += num(r.calls);
    for (const r of fuDays) ensure(toIso(r.d).slice(0, 10)).fus += num(r.fus);

    const rows: CcmReportRow[] = Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, v]) => ({
        date,
        leads_assigned: v.leads,
        calls_made: v.calls,
        followups: v.fus,
        conversions: v.conv,
      }));

    const days = Math.max(1, rows.length);
    const totalLeads = rows.reduce((s, r) => s + num(r.leads_assigned), 0);
    const totalCalls = rows.reduce((s, r) => s + num(r.calls_made), 0);
    const totalFus = rows.reduce((s, r) => s + num(r.followups), 0);
    const totalConv = rows.reduce((s, r) => s + num(r.conversions), 0);

    return {
      summary: [
        { key: 'days', label: 'Active Days', value: rows.length },
        { key: 'avg_leads', label: 'Avg Leads/Day', value: (totalLeads / days).toFixed(1) },
        { key: 'avg_calls', label: 'Avg Calls/Day', value: (totalCalls / days).toFixed(1) },
        { key: 'avg_fus', label: 'Avg Follow-ups/Day', value: (totalFus / days).toFixed(1) },
        { key: 'avg_conv', label: 'Avg Conversions/Day', value: (totalConv / days).toFixed(1) },
      ],
      chart: {
        type: 'line',
        label: 'Leads Assigned',
        secondaryLabel: 'Calls Made',
        data: rows.map((r) => ({
          label: String(r.date),
          value: num(r.leads_assigned),
          secondaryValue: num(r.calls_made),
        })),
      },
      columns: [
        { key: 'date', label: 'Date', sortable: true },
        { key: 'leads_assigned', label: 'Leads Assigned', sortable: true, align: 'right' },
        { key: 'calls_made', label: 'Calls Made', sortable: true, align: 'right' },
        { key: 'followups', label: 'Follow-ups', sortable: true, align: 'right' },
        { key: 'conversions', label: 'Conversions', sortable: true, align: 'right' },
      ],
      rows,
    };
  }

  async buildSlaBreach(
    cityId: number,
    teamIds: number[],
    from: string,
    to: string,
    query: CcmReportQuery,
  ): Promise<ReportDataBundle> {
    const latestAssignment = this.database('lead_assignments as la1')
      .distinctOn('la1.lead_id')
      .select('la1.lead_id', 'la1.action_deadline', 'la1.sla_breached', 'la1.created_at')
      .orderBy('la1.lead_id', 'asc')
      .orderBy('la1.created_at', 'desc')
      .as('la');

    const qb = this.database('leads as l')
      .join(latestAssignment, 'la.lead_id', 'l.id')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .leftJoin('users as u', 'u.id', 'l.current_assigned_to')
      .where('l.city_id', cityId)
      .where('l.assignment_queue', 'call_center')
      .whereNull('l.deleted_at')
      .whereBetween('la.created_at', [`${from}T00:00:00.000Z`, `${to}T23:59:59.999Z`]);

    if (query.executive_id) {
      qb.where('l.current_assigned_to', query.executive_id);
    } else {
      qb.where((sub) => {
        sub.whereNull('l.current_assigned_to');
        if (teamIds.length > 0) sub.orWhereIn('l.current_assigned_to', teamIds);
      });
    }

    const rawRows = await qb.select(
      'l.id',
      'l.lead_code',
      'cu.first_name as cust_first',
      'cu.last_name as cust_last',
      'p.name as project_name',
      'u.first_name as exec_first',
      'u.last_name as exec_last',
      'la.action_deadline',
      'la.sla_breached',
    );

    const nowMs = Date.now();
    let breached = 0;
    let atRisk = 0;
    let onTrack = 0;
    const byExec = new Map<string, number>();

    const allRows: CcmReportRow[] = rawRows
      .map((r) => {
        const execName = r.exec_first ? fullName(r.exec_first, r.exec_last) : 'Unassigned';
        const deadlineIso = r.action_deadline ? toIso(r.action_deadline) : null;
        const deadlineMs = deadlineIso ? new Date(deadlineIso).getTime() : null;
        const isBreached = Boolean(r.sla_breached || (deadlineMs !== null && deadlineMs < nowMs));
        const isAtRisk =
          !isBreached &&
          deadlineMs !== null &&
          deadlineMs <= nowMs + CCM_REPORTS_AT_RISK_MINUTES * 60_000;
        const status = isBreached ? 'breached' : isAtRisk ? 'at_risk' : 'on_track';
        if (isBreached) {
          breached += 1;
          byExec.set(execName, (byExec.get(execName) ?? 0) + 1);
        } else if (isAtRisk) {
          atRisk += 1;
        } else {
          onTrack += 1;
        }
        const delayMin =
          isBreached && deadlineMs !== null ? Math.max(0, Math.round((nowMs - deadlineMs) / 60_000)) : 0;

        return {
          lead_id: num(r.id),
          lead_code: String(r.lead_code),
          customer: fullName(r.cust_first, r.cust_last, 'Customer'),
          project: r.project_name ? String(r.project_name) : '—',
          executive: execName,
          deadline: deadlineIso ? deadlineIso.slice(0, 16).replace('T', ' ') : '—',
          breach_delay_min: delayMin,
          status,
        };
      })
      .filter((r) => query.sla === 'all' || r.status === query.sla);

    const total = breached + atRisk + onTrack;
    return {
      summary: [
        { key: 'breached', label: 'Breached', value: breached },
        { key: 'at_risk', label: 'At-Risk', value: atRisk },
        { key: 'on_track', label: 'On-Track', value: onTrack },
        { key: 'compliance', label: 'SLA Compliance %', value: `${pct(onTrack, total)}%` },
      ],
      chart: {
        type: 'bar',
        label: 'Breaches',
        data: Array.from(byExec.entries()).map(([label, value]) => ({ label, value })),
      },
      columns: [
        { key: 'lead_code', label: 'Lead Code', sortable: true },
        { key: 'customer', label: 'Customer', sortable: true },
        { key: 'project', label: 'Project', sortable: true },
        { key: 'executive', label: 'Executive', sortable: true },
        { key: 'deadline', label: 'Deadline', sortable: true },
        { key: 'breach_delay_min', label: 'Delay (min)', sortable: true, align: 'right' },
        { key: 'status', label: 'Status', sortable: true },
      ],
      rows: allRows,
    };
  }

  async buildFollowupCompliance(
    cityId: number,
    teamIds: number[],
    from: string,
    to: string,
    query: CcmReportQuery,
  ): Promise<ReportDataBundle> {
    const scopeIds = query.executive_id ? [query.executive_id] : teamIds;
    if (scopeIds.length === 0) {
      return {
        summary: [{ key: 'total', label: 'Scheduled', value: 0 }],
        chart: { type: 'bar', label: 'Compliance %', data: [] },
        columns: [
          { key: 'lead_code', label: 'Lead Code', sortable: true },
          { key: 'customer', label: 'Customer', sortable: true },
          { key: 'executive', label: 'Executive', sortable: true },
          { key: 'type', label: 'Type', sortable: true },
          { key: 'next_followup', label: 'Next Follow-up', sortable: true },
          { key: 'outcome', label: 'Outcome', sortable: true },
          { key: 'status', label: 'Status', sortable: true },
        ],
        rows: [],
      };
    }

    const rawRows = await this.database('lead_followups as lf')
      .join('leads as l', 'l.id', 'lf.lead_id')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('users as u', 'u.id', 'lf.user_id')
      .where('l.city_id', cityId)
      .where('l.assignment_queue', 'call_center')
      .whereIn('lf.user_id', scopeIds)
      .whereNull('l.deleted_at')
      .whereBetween('lf.created_at', [`${from}T00:00:00.000Z`, `${to}T23:59:59.999Z`])
      .orderBy('lf.created_at', 'desc')
      .select(
        'l.id as lead_id',
        'l.lead_code',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'u.first_name as exec_first',
        'u.last_name as exec_last',
        'lf.type',
        'lf.outcome',
        'lf.next_followup_at',
      );

    const nowMs = Date.now();
    let completed = 0;
    let overdue = 0;
    let upcoming = 0;
    const execStats = new Map<string, { done: number; total: number }>();

    const rows: CcmReportRow[] = rawRows.map((r) => {
      const execName = r.exec_first ? fullName(r.exec_first, r.exec_last) : 'Executive';
      const nfIso = r.next_followup_at ? toIso(r.next_followup_at) : null;
      const isDone = Boolean(r.outcome);
      const isOverdue = !isDone && nfIso !== null && new Date(nfIso).getTime() < nowMs;
      const st = isDone ? 'completed' : isOverdue ? 'overdue' : 'upcoming';
      if (isDone) completed += 1;
      else if (isOverdue) overdue += 1;
      else upcoming += 1;

      const cur = execStats.get(execName) ?? { done: 0, total: 0 };
      cur.total += 1;
      if (isDone) cur.done += 1;
      execStats.set(execName, cur);

      return {
        lead_id: num(r.lead_id),
        lead_code: String(r.lead_code),
        customer: fullName(r.cust_first, r.cust_last, 'Customer'),
        executive: execName,
        type: String(r.type ?? 'call'),
        next_followup: nfIso ? nfIso.slice(0, 16).replace('T', ' ') : '—',
        outcome: r.outcome ? String(r.outcome).replace(/_/g, ' ') : 'Pending',
        status: st,
      };
    });

    const filtered = rows.filter(
      (r) =>
        query.followup_due === 'all' ||
        (query.followup_due === 'overdue' && r.status === 'overdue') ||
        (query.followup_due === 'upcoming' && r.status === 'upcoming') ||
        (query.followup_due === 'none' && r.next_followup === '—'),
    );

    return {
      summary: [
        { key: 'total', label: 'Scheduled', value: rows.length },
        { key: 'completed', label: 'Completed', value: completed },
        { key: 'overdue', label: 'Overdue', value: overdue },
        { key: 'upcoming', label: 'Upcoming', value: upcoming },
        { key: 'compliance', label: 'Compliance %', value: `${pct(completed, rows.length)}%` },
      ],
      chart: {
        type: 'bar',
        label: 'Compliance %',
        data: Array.from(execStats.entries()).map(([label, v]) => ({
          label,
          value: pct(v.done, v.total),
        })),
      },
      columns: [
        { key: 'lead_code', label: 'Lead Code', sortable: true },
        { key: 'customer', label: 'Customer', sortable: true },
        { key: 'executive', label: 'Executive', sortable: true },
        { key: 'type', label: 'Type', sortable: true },
        { key: 'next_followup', label: 'Next Follow-up', sortable: true },
        { key: 'outcome', label: 'Outcome', sortable: true },
        { key: 'status', label: 'Status', sortable: true },
      ],
      rows: filtered,
    };
  }

  async buildCallActivity(
    cityId: number,
    teamIds: number[],
    from: string,
    to: string,
    query: CcmReportQuery,
  ): Promise<ReportDataBundle> {
    const scopeIds = query.executive_id ? [query.executive_id] : teamIds;
    if (scopeIds.length === 0) {
      return {
        summary: [{ key: 'total', label: 'Total Calls', value: 0 }],
        chart: { type: 'bar', label: 'Calls', data: [] },
        columns: [
          { key: 'date', label: 'Date', sortable: true },
          { key: 'executive', label: 'Executive', sortable: true },
          { key: 'lead_code', label: 'Lead Code', sortable: true },
          { key: 'customer', label: 'Customer', sortable: true },
          { key: 'duration', label: 'Duration', sortable: true, align: 'right' },
          { key: 'status', label: 'Status', sortable: true },
        ],
        rows: [],
      };
    }

    const rawRows = await this.database('communications as c')
      .join('leads as l', 'l.id', 'c.entity_id')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('users as u', 'u.id', 'c.user_id')
      .where('c.entity_type', 'lead')
      .where('c.channel', 'call')
      .where('l.city_id', cityId)
      .where('l.assignment_queue', 'call_center')
      .whereIn('c.user_id', scopeIds)
      .whereBetween('c.created_at', [`${from}T00:00:00.000Z`, `${to}T23:59:59.999Z`])
      .orderBy('c.created_at', 'desc')
      .select(
        'l.id as lead_id',
        'l.lead_code',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'u.first_name as exec_first',
        'u.last_name as exec_last',
        'c.direction',
        'c.duration',
        'c.status',
        'c.created_at',
      );

    let totalDur = 0;
    let outbound = 0;
    let inbound = 0;
    const byExec = new Map<string, number>();

    const rows: CcmReportRow[] = rawRows.map((r) => {
      const execName = r.exec_first ? fullName(r.exec_first, r.exec_last) : 'Executive';
      const dur = num(r.duration);
      totalDur += dur;
      if (String(r.direction) === 'inbound') inbound += 1;
      else outbound += 1;
      byExec.set(execName, (byExec.get(execName) ?? 0) + 1);
      return {
        lead_id: num(r.lead_id),
        date: toIso(r.created_at).slice(0, 16).replace('T', ' '),
        executive: execName,
        lead_code: String(r.lead_code),
        customer: fullName(r.cust_first, r.cust_last, 'Customer'),
        duration: formatCallDuration(dur),
        status: String(r.status ?? 'logged').replace(/_/g, ' '),
      };
    });

    const avgDur = rows.length > 0 ? Math.round(totalDur / rows.length) : 0;
    return {
      summary: [
        { key: 'total', label: 'Total Calls', value: rows.length },
        { key: 'outbound', label: 'Outbound', value: outbound },
        { key: 'inbound', label: 'Inbound', value: inbound },
        { key: 'avg_duration', label: 'Avg Duration', value: formatCallDuration(avgDur) },
      ],
      chart: {
        type: 'bar',
        label: 'Calls',
        data: Array.from(byExec.entries()).map(([label, value]) => ({ label, value })),
      },
      columns: [
        { key: 'date', label: 'Date', sortable: true },
        { key: 'executive', label: 'Executive', sortable: true },
        { key: 'lead_code', label: 'Lead Code', sortable: true },
        { key: 'customer', label: 'Customer', sortable: true },
        { key: 'duration', label: 'Duration', sortable: true, align: 'right' },
        { key: 'status', label: 'Status', sortable: true },
      ],
      rows,
    };
  }

  async buildConversionAnalysis(
    managerId: number,
    cityId: number,
    from: string,
    to: string,
    execId?: number,
  ): Promise<ReportDataBundle> {
    const execs = (await this.getTeamExecutives(managerId, cityId)).filter(
      (e) => !execId || e.id === execId,
    );
    const ids = execs.map((e) => e.id);
    const rawRows =
      ids.length === 0
        ? []
        : await this.database('leads')
            .where({ city_id: cityId, assignment_queue: 'call_center' })
            .whereIn('current_assigned_to', ids)
            .whereNull('deleted_at')
            .whereBetween('created_at', [`${from}T00:00:00.000Z`, `${to}T23:59:59.999Z`])
            .groupBy('current_assigned_to')
            .select(
              'current_assigned_to as exec_id',
              this.database.raw('COUNT(*)::int as leads'),
              this.database.raw(`COUNT(*) FILTER (WHERE status = ANY(?))::int as contacted`, [
                [...CCM_CONTACTED_STATUSES],
              ]),
              this.database.raw(`COUNT(*) FILTER (WHERE status = ANY(?))::int as interested`, [
                [...CCM_INTERESTED_STATUSES],
              ]),
              this.database.raw(`COUNT(*) FILTER (WHERE status = ANY(?))::int as site_visit`, [
                [...CCM_SITE_VISIT_STATUSES],
              ]),
              this.database.raw(`COUNT(*) FILTER (WHERE status = ANY(?))::int as booking`, [
                [...CCM_BOOKING_STATUSES],
              ]),
            );

    const map = new Map(rawRows.map((r) => [num(r.exec_id), r]));
    let tLeads = 0;
    let tContacted = 0;
    let tInterested = 0;
    let tVisit = 0;
    let tBooking = 0;

    const rows: CcmReportRow[] = execs.map((ex) => {
      const r = map.get(ex.id);
      const leads = num(r?.leads);
      const contacted = num(r?.contacted);
      const interested = num(r?.interested);
      const visit = num(r?.site_visit);
      const booking = num(r?.booking);
      tLeads += leads;
      tContacted += contacted;
      tInterested += interested;
      tVisit += visit;
      tBooking += booking;
      return {
        executive_id: ex.id,
        executive: ex.name,
        leads,
        contacted,
        interested,
        site_visit: visit,
        booking,
        overall_conversion: `${pct(booking, leads)}%`,
      };
    });

    return {
      summary: [
        { key: 'l_to_c', label: 'Lead → Contacted', value: `${pct(tContacted, tLeads)}%` },
        { key: 'c_to_i', label: 'Contacted → Interested', value: `${pct(tInterested, tContacted)}%` },
        { key: 'i_to_v', label: 'Interested → Visit', value: `${pct(tVisit, tInterested)}%` },
        { key: 'v_to_b', label: 'Visit → Booking', value: `${pct(tBooking, tVisit)}%` },
        { key: 'overall', label: 'Overall Conversion', value: `${pct(tBooking, tLeads)}%` },
      ],
      chart: {
        type: 'funnel',
        label: 'Leads',
        data: [
          { label: 'Leads', value: tLeads },
          { label: 'Contacted', value: tContacted },
          { label: 'Interested', value: tInterested },
          { label: 'Site Visit', value: tVisit },
          { label: 'Booking', value: tBooking },
        ],
      },
      columns: [
        { key: 'executive', label: 'Executive', sortable: true },
        { key: 'leads', label: 'Leads', sortable: true, align: 'right' },
        { key: 'contacted', label: 'Contacted', sortable: true, align: 'right' },
        { key: 'interested', label: 'Interested', sortable: true, align: 'right' },
        { key: 'site_visit', label: 'Site Visit', sortable: true, align: 'right' },
        { key: 'booking', label: 'Booking', sortable: true, align: 'right' },
        { key: 'overall_conversion', label: 'Overall %', sortable: true, align: 'right' },
      ],
      rows,
    };
  }
}

export const ccManagerReportsRepository = new CcManagerReportsRepository();
