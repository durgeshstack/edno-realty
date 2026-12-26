import type { Knex } from 'knex';
import {
  calcDashboardPercent,
  type CityAdminDashboardCityInfo,
  type CityAdminPendingActions,
  type CityAdminProjectPerformanceItem,
  type DashboardActivityFeedItem,
  type DashboardActivityType,
  type DashboardAlerts,
  type DashboardCityPerformanceRow,
  type DashboardEmployeePerformanceItem,
  type DashboardEmployeeRoleLabel,
  type DashboardLeadSource,
  type DashboardProjectFilterOption,
  type DashboardTopPartnerItem,
  type DropdownOption,
} from '@real-estate/shared';
import { db } from '../../core/database/index.js';

export interface ResolvedDashboardFilters {
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  cityIds: number[];
  builderIds: number[];
  projectIds: number[];
  sources: DashboardLeadSource[];
}

export interface RawFunnelCounts {
  total_leads: number;
  assigned: number;
  interested: number;
  site_visit: number;
  booking: number;
  verified: number;
}

export interface RawKpiCounts {
  buildersTotal: number;
  buildersActive: number;
  buildersNewCurr: number;
  buildersNewPrev: number;
  projectsTotal: number;
  projectsPublished: number;
  projectsDraft: number;
  projectsNewCurr: number;
  projectsNewPrev: number;
  partnersTotal: number;
  partnersApproved: number;
  partnersPending: number;
  partnersNewCurr: number;
  partnersNewPrev: number;
  employeesTotal: number;
  employeesActive: number;
  employeesNewCurr: number;
  employeesNewPrev: number;
  customersTotal: number;
  customersNewCurr: number;
  customersNewPrev: number;
}

export interface RawCommissionCounts {
  builderReceivedCurr: number;
  builderReceivedPrev: number;
  builderPending: number;
  partnerPayableCurr: number;
  partnerPayablePrev: number;
  partnerPaid: number;
}

export interface RawFinanceCounts {
  incomeCurr: number;
  expensesCurr: number;
  incomePrev: number;
  expensesPrev: number;
}

export interface DashboardFilterOptionsData {
  cities: DropdownOption<string>[];
  builders: DropdownOption<string>[];
  projects: DashboardProjectFilterOption[];
}

const ASSIGNED_STATUSES = [
  'assigned',
  'first_call_completed',
  'interested',
  'follow_up',
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'booking_verified',
  'commission_received',
  'partner_paid',
] as const;

const INTERESTED_STATUSES = [
  'interested',
  'follow_up',
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'booking_verified',
  'commission_received',
  'partner_paid',
] as const;

const SITE_VISIT_STATUSES = [
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'booking_verified',
  'commission_received',
  'partner_paid',
] as const;

const BOOKING_STATUSES = [
  'booking_completed',
  'booking_verified',
  'commission_received',
  'partner_paid',
] as const;

const VERIFIED_STATUSES = ['booking_verified', 'commission_received', 'partner_paid'] as const;

const SLA_EXCLUDED_LEAD_STATUSES = [
  'lost',
  'not_interested',
  'cancelled',
  'invalid',
  'booking_verified',
  'commission_received',
  'partner_paid',
] as const;

function startTs(date: string): string {
  return `${date}T00:00:00.000Z`;
}

function endTs(date: string): string {
  return `${date}T23:59:59.999Z`;
}

function toNum(val: unknown): number {
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function mapRoleLabel(roleSlug: string | null | undefined): DashboardEmployeeRoleLabel | null {
  switch (roleSlug) {
    case 'sales_executive':
      return 'Sales Executive';
    case 'sales_manager':
      return 'Sales Manager';
    case 'call_center_executive':
      return 'Call Center Executive';
    case 'call_center_manager':
      return 'Call Center Manager';
    default:
      return null;
  }
}

export class DashboardRepository {
  constructor(private readonly database: Knex = db) {}

  async getFilterOptions(): Promise<DashboardFilterOptionsData> {
    const [cityRows, builderRows, projectRows] = await Promise.all([
      this.database('cities')
        .select<{ id: number; name: string }[]>('id', 'name')
        .where({ status: 'active' })
        .orderBy('name', 'asc'),
      this.database('builders')
        .select<{ id: number; name: string }[]>('id', 'name')
        .whereNull('deleted_at')
        .andWhere({ status: 'active' })
        .orderBy('name', 'asc'),
      this.database('projects')
        .select<{ id: number; name: string; builder_id: number; city_id: number }[]>(
          'id',
          'name',
          'builder_id',
          'city_id',
        )
        .whereNull('deleted_at')
        .orderBy('name', 'asc'),
    ]);

    return {
      cities: cityRows.map((c) => ({ value: String(c.id), label: c.name })),
      builders: builderRows.map((b) => ({ value: String(b.id), label: b.name })),
      projects: projectRows.map((p) => ({
        value: String(p.id),
        label: p.name,
        builderId: String(p.builder_id),
        cityId: String(p.city_id),
      })),
    };
  }

  async filterValidProjectIds(
    projectIds: number[],
    cityIds: number[],
    builderIds: number[],
  ): Promise<number[]> {
    if (projectIds.length === 0) return [];
    const query = this.database('projects')
      .select<{ id: number }[]>('id')
      .whereNull('deleted_at')
      .whereIn('id', projectIds);

    if (cityIds.length > 0) query.whereIn('city_id', cityIds);
    if (builderIds.length > 0) query.whereIn('builder_id', builderIds);

    const rows = await query;
    return rows.map((r) => Number(r.id));
  }

  async getKpiCounts(f: ResolvedDashboardFilters): Promise<RawKpiCounts> {
    const currStart = startTs(f.from);
    const currEnd = endTs(f.to);
    const prevStart = startTs(f.prevFrom);
    const prevEnd = endTs(f.prevTo);

    const buildersQ = this.database('builders as b').whereNull('b.deleted_at');
    if (f.builderIds.length > 0) buildersQ.whereIn('b.id', f.builderIds);
    if (f.cityIds.length > 0) {
      buildersQ.whereExists(function () {
        this.select(1)
          .from('builder_city_mappings as bcm')
          .whereRaw('bcm.builder_id = b.id')
          .whereIn('bcm.city_id', f.cityIds);
      });
    }

    const projectsQ = this.database('projects as p').whereNull('p.deleted_at');
    if (f.cityIds.length > 0) projectsQ.whereIn('p.city_id', f.cityIds);
    if (f.builderIds.length > 0) projectsQ.whereIn('p.builder_id', f.builderIds);
    if (f.projectIds.length > 0) projectsQ.whereIn('p.id', f.projectIds);

    const partnersQ = this.database('partners as pt')
      .whereNull('pt.deleted_at')
      .whereNotIn('pt.status', ['rejected', 'deactivated']);
    if (f.cityIds.length > 0) {
      partnersQ.whereExists(function () {
        this.select(1)
          .from('partner_city_mappings as pcm')
          .whereRaw('pcm.partner_id = pt.id')
          .andWhere('pcm.status', 'active')
          .whereIn('pcm.city_id', f.cityIds);
      });
    }

    const employeesQ = this.database('users as u')
      .whereNull('u.deleted_at')
      .andWhere('u.role_category', 'internal');
    if (f.cityIds.length > 0) employeesQ.whereIn('u.city_id', f.cityIds);

    const customersQ = this.database('customers as c').whereNull('c.deleted_at');
    if (f.cityIds.length > 0) customersQ.whereIn('c.city_id', f.cityIds);
    if (f.sources.length > 0) customersQ.whereIn('c.source', f.sources);

    const [bRes, pRes, ptRes, eRes, cRes] = await Promise.all([
      buildersQ
        .select(
          this.database.raw('COUNT(*)::int AS total'),
          this.database.raw("COUNT(*) FILTER (WHERE b.status = 'active')::int AS active"),
          this.database.raw(
            'COUNT(*) FILTER (WHERE b.created_at BETWEEN ? AND ?)::int AS new_curr',
            [currStart, currEnd],
          ),
          this.database.raw(
            'COUNT(*) FILTER (WHERE b.created_at BETWEEN ? AND ?)::int AS new_prev',
            [prevStart, prevEnd],
          ),
        )
        .first(),
      projectsQ
        .select(
          this.database.raw('COUNT(*)::int AS total'),
          this.database.raw("COUNT(*) FILTER (WHERE p.status = 'published')::int AS published"),
          this.database.raw("COUNT(*) FILTER (WHERE p.status = 'draft')::int AS draft"),
          this.database.raw(
            'COUNT(*) FILTER (WHERE p.created_at BETWEEN ? AND ?)::int AS new_curr',
            [currStart, currEnd],
          ),
          this.database.raw(
            'COUNT(*) FILTER (WHERE p.created_at BETWEEN ? AND ?)::int AS new_prev',
            [prevStart, prevEnd],
          ),
        )
        .first(),
      partnersQ
        .select(
          this.database.raw('COUNT(*)::int AS total'),
          this.database.raw("COUNT(*) FILTER (WHERE pt.status = 'approved')::int AS approved"),
          this.database.raw("COUNT(*) FILTER (WHERE pt.status = 'pending')::int AS pending"),
          this.database.raw(
            'COUNT(*) FILTER (WHERE pt.created_at BETWEEN ? AND ?)::int AS new_curr',
            [currStart, currEnd],
          ),
          this.database.raw(
            'COUNT(*) FILTER (WHERE pt.created_at BETWEEN ? AND ?)::int AS new_prev',
            [prevStart, prevEnd],
          ),
        )
        .first(),
      employeesQ
        .select(
          this.database.raw('COUNT(*)::int AS total'),
          this.database.raw("COUNT(*) FILTER (WHERE u.status = 'active')::int AS active"),
          this.database.raw(
            'COUNT(*) FILTER (WHERE u.created_at BETWEEN ? AND ?)::int AS new_curr',
            [currStart, currEnd],
          ),
          this.database.raw(
            'COUNT(*) FILTER (WHERE u.created_at BETWEEN ? AND ?)::int AS new_prev',
            [prevStart, prevEnd],
          ),
        )
        .first(),
      customersQ
        .select(
          this.database.raw('COUNT(*)::int AS total'),
          this.database.raw(
            'COUNT(*) FILTER (WHERE c.created_at BETWEEN ? AND ?)::int AS new_curr',
            [currStart, currEnd],
          ),
          this.database.raw(
            'COUNT(*) FILTER (WHERE c.created_at BETWEEN ? AND ?)::int AS new_prev',
            [prevStart, prevEnd],
          ),
        )
        .first(),
    ]);

    return {
      buildersTotal: toNum(bRes?.total),
      buildersActive: toNum(bRes?.active),
      buildersNewCurr: toNum(bRes?.new_curr),
      buildersNewPrev: toNum(bRes?.new_prev),
      projectsTotal: toNum(pRes?.total),
      projectsPublished: toNum(pRes?.published),
      projectsDraft: toNum(pRes?.draft),
      projectsNewCurr: toNum(pRes?.new_curr),
      projectsNewPrev: toNum(pRes?.new_prev),
      partnersTotal: toNum(ptRes?.total),
      partnersApproved: toNum(ptRes?.approved),
      partnersPending: toNum(ptRes?.pending),
      partnersNewCurr: toNum(ptRes?.new_curr),
      partnersNewPrev: toNum(ptRes?.new_prev),
      employeesTotal: toNum(eRes?.total),
      employeesActive: toNum(eRes?.active),
      employeesNewCurr: toNum(eRes?.new_curr),
      employeesNewPrev: toNum(eRes?.new_prev),
      customersTotal: toNum(cRes?.total),
      customersNewCurr: toNum(cRes?.new_curr),
      customersNewPrev: toNum(cRes?.new_prev),
    };
  }

  private async queryLeadFunnelWindow(
    from: string,
    to: string,
    f: ResolvedDashboardFilters,
  ): Promise<RawFunnelCounts> {
    const q = this.database('leads as l')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .whereNull('l.deleted_at')
      .whereBetween('l.created_at', [startTs(from), endTs(to)]);

    if (f.cityIds.length > 0) q.whereIn('l.city_id', f.cityIds);
    if (f.builderIds.length > 0) q.whereIn('p.builder_id', f.builderIds);
    if (f.projectIds.length > 0) q.whereIn('l.project_id', f.projectIds);
    if (f.sources.length > 0) q.whereIn('l.source', f.sources);

    const row = await q
      .select(
        this.database.raw('COUNT(*)::int AS total_leads'),
        this.database.raw('COUNT(*) FILTER (WHERE l.status = ANY(?))::int AS assigned', [
          [...ASSIGNED_STATUSES],
        ]),
        this.database.raw('COUNT(*) FILTER (WHERE l.status = ANY(?))::int AS interested', [
          [...INTERESTED_STATUSES],
        ]),
        this.database.raw('COUNT(*) FILTER (WHERE l.status = ANY(?))::int AS site_visit', [
          [...SITE_VISIT_STATUSES],
        ]),
        this.database.raw('COUNT(*) FILTER (WHERE l.status = ANY(?))::int AS booking', [
          [...BOOKING_STATUSES],
        ]),
        this.database.raw('COUNT(*) FILTER (WHERE l.status = ANY(?))::int AS verified', [
          [...VERIFIED_STATUSES],
        ]),
      )
      .first();

    return {
      total_leads: toNum(row?.total_leads),
      assigned: toNum(row?.assigned),
      interested: toNum(row?.interested),
      site_visit: toNum(row?.site_visit),
      booking: toNum(row?.booking),
      verified: toNum(row?.verified),
    };
  }

  async getLeadFunnelCounts(
    f: ResolvedDashboardFilters,
  ): Promise<{ current: RawFunnelCounts; previous: RawFunnelCounts }> {
    const [current, previous] = await Promise.all([
      this.queryLeadFunnelWindow(f.from, f.to, f),
      this.queryLeadFunnelWindow(f.prevFrom, f.prevTo, f),
    ]);
    return { current, previous };
  }

  async getCommissionCounts(f: ResolvedDashboardFilters): Promise<RawCommissionCounts> {
    const applyBookingScope = (q: Knex.QueryBuilder, aliasPrefix: string) => {
      if (f.cityIds.length > 0) q.whereIn(`${aliasPrefix}.city_id`, f.cityIds);
      if (f.builderIds.length > 0) q.whereIn(`${aliasPrefix}.builder_id`, f.builderIds);
      if (f.projectIds.length > 0) q.whereIn(`${aliasPrefix}.id`, f.projectIds);
    };

    const bcCurrQ = this.database('builder_commissions as bc')
      .leftJoin('projects as p', 'p.id', 'bc.project_id')
      .where('bc.status', 'received')
      .whereBetween('bc.received_date', [f.from, f.to]);
    applyBookingScope(bcCurrQ, 'p');

    const bcPrevQ = this.database('builder_commissions as bc')
      .leftJoin('projects as p', 'p.id', 'bc.project_id')
      .where('bc.status', 'received')
      .whereBetween('bc.received_date', [f.prevFrom, f.prevTo]);
    applyBookingScope(bcPrevQ, 'p');

    const bcPendQ = this.database('builder_commissions as bc')
      .leftJoin('projects as p', 'p.id', 'bc.project_id')
      .whereIn('bc.status', ['pending', 'partial']);
    applyBookingScope(bcPendQ, 'p');

    const pcPayableCurrQ = this.database('partner_commissions as pc')
      .leftJoin('bookings as b', 'b.id', 'pc.booking_id')
      .leftJoin('projects as p', 'p.id', 'b.project_id')
      .leftJoin('leads as l', 'l.id', 'b.lead_id')
      .where('pc.status', 'payable')
      .whereBetween('pc.created_at', [startTs(f.from), endTs(f.to)]);
    applyBookingScope(pcPayableCurrQ, 'p');
    if (f.sources.length > 0) pcPayableCurrQ.whereIn('l.source', f.sources);

    const pcPayablePrevQ = this.database('partner_commissions as pc')
      .leftJoin('bookings as b', 'b.id', 'pc.booking_id')
      .leftJoin('projects as p', 'p.id', 'b.project_id')
      .leftJoin('leads as l', 'l.id', 'b.lead_id')
      .where('pc.status', 'payable')
      .whereBetween('pc.created_at', [startTs(f.prevFrom), endTs(f.prevTo)]);
    applyBookingScope(pcPayablePrevQ, 'p');
    if (f.sources.length > 0) pcPayablePrevQ.whereIn('l.source', f.sources);

    const pcPaidQ = this.database('partner_commissions as pc')
      .leftJoin('bookings as b', 'b.id', 'pc.booking_id')
      .leftJoin('projects as p', 'p.id', 'b.project_id')
      .leftJoin('leads as l', 'l.id', 'b.lead_id')
      .where('pc.status', 'paid');
    applyBookingScope(pcPaidQ, 'p');
    if (f.sources.length > 0) pcPaidQ.whereIn('l.source', f.sources);

    const [bcCurr, bcPrev, bcPend, pcPayCurr, pcPayPrev, pcPaid] = await Promise.all([
      bcCurrQ.select(this.database.raw('COALESCE(SUM(bc.received_amount), 0) AS total')).first(),
      bcPrevQ.select(this.database.raw('COALESCE(SUM(bc.received_amount), 0) AS total')).first(),
      bcPendQ
        .select(
          this.database.raw('COALESCE(SUM(bc.expected_amount - bc.received_amount), 0) AS total'),
        )
        .first(),
      pcPayableCurrQ.select(this.database.raw('COALESCE(SUM(pc.total_amount), 0) AS total')).first(),
      pcPayablePrevQ.select(this.database.raw('COALESCE(SUM(pc.total_amount), 0) AS total')).first(),
      pcPaidQ.select(this.database.raw('COALESCE(SUM(pc.total_amount), 0) AS total')).first(),
    ]);

    return {
      builderReceivedCurr: toNum(bcCurr?.total),
      builderReceivedPrev: toNum(bcPrev?.total),
      builderPending: toNum(bcPend?.total),
      partnerPayableCurr: toNum(pcPayCurr?.total),
      partnerPayablePrev: toNum(pcPayPrev?.total),
      partnerPaid: toNum(pcPaid?.total),
    };
  }

  private async queryFinanceWindow(
    from: string,
    to: string,
    f: ResolvedDashboardFilters,
  ): Promise<{ income: number; expenses: number }> {
    const bcQ = this.database('builder_commissions as bc')
      .leftJoin('projects as p', 'p.id', 'bc.project_id')
      .where('bc.status', 'received')
      .whereBetween('bc.received_date', [from, to]);
    if (f.cityIds.length > 0) bcQ.whereIn('p.city_id', f.cityIds);
    if (f.builderIds.length > 0) bcQ.whereIn('p.builder_id', f.builderIds);
    if (f.projectIds.length > 0) bcQ.whereIn('p.id', f.projectIds);

    const otherIncomeQ = this.database('journal_entry_lines as jel')
      .join('journal_entries as je', 'je.id', 'jel.journal_entry_id')
      .join('chart_of_accounts as coa', 'coa.id', 'jel.account_id')
      .where('je.status', 'posted')
      .andWhere('coa.account_type', 'income')
      .whereBetween('je.entry_date', [from, to]);

    const expQ = this.database('expenses').whereBetween('expense_date', [from, to]);

    const [bcRow, otherRow, expRow] = await Promise.all([
      bcQ.select(this.database.raw('COALESCE(SUM(bc.received_amount), 0) AS total')).first(),
      otherIncomeQ
        .select(this.database.raw('COALESCE(SUM(jel.credit - jel.debit), 0) AS total'))
        .first(),
      expQ.select(this.database.raw('COALESCE(SUM(amount), 0) AS total')).first(),
    ]);

    return {
      income: toNum(bcRow?.total) + Math.max(0, toNum(otherRow?.total)),
      expenses: toNum(expRow?.total),
    };
  }

  async getFinanceCounts(f: ResolvedDashboardFilters): Promise<RawFinanceCounts> {
    const [curr, prev] = await Promise.all([
      this.queryFinanceWindow(f.from, f.to, f),
      this.queryFinanceWindow(f.prevFrom, f.prevTo, f),
    ]);
    return {
      incomeCurr: curr.income,
      expensesCurr: curr.expenses,
      incomePrev: prev.income,
      expensesPrev: prev.expenses,
    };
  }

  async getCityPerformance(
    f: ResolvedDashboardFilters,
    limit: number,
  ): Promise<{ cities: DashboardCityPerformanceRow[]; total_cities: number }> {
    const params: unknown[] = [];
    const leadConds: string[] = ['l.deleted_at IS NULL', 'l.created_at BETWEEN ? AND ?'];
    params.push(startTs(f.from), endTs(f.to));
    if (f.builderIds.length > 0) {
      leadConds.push('p.builder_id = ANY(?)');
      params.push(f.builderIds);
    }
    if (f.projectIds.length > 0) {
      leadConds.push('l.project_id = ANY(?)');
      params.push(f.projectIds);
    }
    if (f.sources.length > 0) {
      leadConds.push('l.source = ANY(?)');
      params.push(f.sources);
    }

    const svConds: string[] = ['sv.scheduled_date BETWEEN ? AND ?'];
    params.push(f.from, f.to);
    if (f.builderIds.length > 0) {
      svConds.push('p.builder_id = ANY(?)');
      params.push(f.builderIds);
    }
    if (f.projectIds.length > 0) {
      svConds.push('sv.project_id = ANY(?)');
      params.push(f.projectIds);
    }

    const bkConds: string[] = ['b.booking_date BETWEEN ? AND ?'];
    params.push(f.from, f.to);
    if (f.builderIds.length > 0) {
      bkConds.push('p.builder_id = ANY(?)');
      params.push(f.builderIds);
    }
    if (f.projectIds.length > 0) {
      bkConds.push('b.project_id = ANY(?)');
      params.push(f.projectIds);
    }
    if (f.sources.length > 0) {
      bkConds.push('l.source = ANY(?)');
      params.push(f.sources);
    }

    const bcConds: string[] = ["bc.status = 'received'", 'bc.received_date BETWEEN ? AND ?'];
    params.push(f.from, f.to);
    if (f.builderIds.length > 0) {
      bcConds.push('p.builder_id = ANY(?)');
      params.push(f.builderIds);
    }
    if (f.projectIds.length > 0) {
      bcConds.push('bc.project_id = ANY(?)');
      params.push(f.projectIds);
    }

    const pcConds: string[] = ["pc.status = 'payable'"];
    if (f.builderIds.length > 0) {
      pcConds.push('p.builder_id = ANY(?)');
      params.push(f.builderIds);
    }
    if (f.projectIds.length > 0) {
      pcConds.push('b.project_id = ANY(?)');
      params.push(f.projectIds);
    }
    if (f.sources.length > 0) {
      pcConds.push('l.source = ANY(?)');
      params.push(f.sources);
    }

    const cityFilterSql = f.cityIds.length > 0 ? 'AND c.id = ANY(?)' : '';
    if (f.cityIds.length > 0) params.push(f.cityIds);

    params.push(limit);

    const sql = `
      WITH lead_agg AS (
        SELECT l.city_id, COUNT(*)::int AS leads
        FROM leads l
        LEFT JOIN projects p ON p.id = l.project_id
        WHERE ${leadConds.join(' AND ')}
        GROUP BY l.city_id
      ),
      sv_agg AS (
        SELECT p.city_id, COUNT(*)::int AS site_visits
        FROM site_visits sv
        JOIN projects p ON p.id = sv.project_id
        WHERE ${svConds.join(' AND ')}
        GROUP BY p.city_id
      ),
      bk_agg AS (
        SELECT p.city_id, COUNT(*)::int AS bookings
        FROM bookings b
        JOIN projects p ON p.id = b.project_id
        LEFT JOIN leads l ON l.id = b.lead_id
        WHERE ${bkConds.join(' AND ')}
        GROUP BY p.city_id
      ),
      bc_agg AS (
        SELECT p.city_id, COALESCE(SUM(bc.received_amount), 0) AS commission_received
        FROM builder_commissions bc
        JOIN projects p ON p.id = bc.project_id
        WHERE ${bcConds.join(' AND ')}
        GROUP BY p.city_id
      ),
      pc_agg AS (
        SELECT p.city_id, COALESCE(SUM(pc.total_amount), 0) AS partner_payable
        FROM partner_commissions pc
        JOIN bookings b ON b.id = pc.booking_id
        JOIN projects p ON p.id = b.project_id
        LEFT JOIN leads l ON l.id = b.lead_id
        WHERE ${pcConds.join(' AND ')}
        GROUP BY p.city_id
      ),
      combined AS (
        SELECT
          c.id,
          c.name AS city,
          COALESCE(la.leads, 0)::int AS leads,
          COALESCE(sv.site_visits, 0)::int AS site_visits,
          COALESCE(bk.bookings, 0)::int AS bookings,
          COALESCE(bc.commission_received, 0) AS commission_received,
          COALESCE(pc.partner_payable, 0) AS partner_payable
        FROM cities c
        LEFT JOIN lead_agg la ON la.city_id = c.id
        LEFT JOIN sv_agg sv ON sv.city_id = c.id
        LEFT JOIN bk_agg bk ON bk.city_id = c.id
        LEFT JOIN bc_agg bc ON bc.city_id = c.id
        LEFT JOIN pc_agg pc ON pc.city_id = c.id
        WHERE c.status = 'active' ${cityFilterSql}
      )
      SELECT *, COUNT(*) OVER()::int AS total_cities
      FROM combined
      ORDER BY leads DESC, bookings DESC, city ASC
      LIMIT ?
    `;

    const result = await this.database.raw<{
      rows: Array<{
        id: number;
        city: string;
        leads: number;
        site_visits: number;
        bookings: number;
        commission_received: string | number;
        partner_payable: string | number;
        total_cities: number;
      }>;
    }>(sql, params as Knex.RawBinding[]);

    const rows = result.rows ?? [];
    return {
      cities: rows.map((row) => ({
        id: String(row.id),
        city: row.city,
        leads: toNum(row.leads),
        site_visits: toNum(row.site_visits),
        bookings: toNum(row.bookings),
        conversion: calcDashboardPercent(toNum(row.bookings), toNum(row.leads)),
        commission_received: toNum(row.commission_received),
        partner_payable: toNum(row.partner_payable),
      })),
      total_cities: rows[0] ? toNum(rows[0].total_cities) : 0,
    };
  }

  async getTopPartners(f: ResolvedDashboardFilters, limit: number): Promise<DashboardTopPartnerItem[]> {
    const whereConds = ["pt.status = 'approved'", 'pt.deleted_at IS NULL'];
    if (f.cityIds.length > 0) {
      whereConds.push(
        'EXISTS (SELECT 1 FROM partner_city_mappings pcm WHERE pcm.partner_id = pt.id AND pcm.city_id = ANY(?))',
      );
    }

    const sql = `
      WITH bk AS (
        SELECT b.partner_id, COUNT(*)::int AS bookings
        FROM bookings b
        JOIN projects p ON p.id = b.project_id
        LEFT JOIN leads l ON l.id = b.lead_id
        WHERE b.partner_id IS NOT NULL
          AND b.booking_date BETWEEN ? AND ?
          ${f.cityIds.length > 0 ? 'AND p.city_id = ANY(?)' : ''}
          ${f.builderIds.length > 0 ? 'AND p.builder_id = ANY(?)' : ''}
          ${f.projectIds.length > 0 ? 'AND b.project_id = ANY(?)' : ''}
          ${f.sources.length > 0 ? 'AND l.source = ANY(?)' : ''}
        GROUP BY b.partner_id
      ),
      comm AS (
        SELECT pc.partner_id, COALESCE(SUM(pc.total_amount), 0) AS commission
        FROM partner_commissions pc
        JOIN bookings b ON b.id = pc.booking_id
        JOIN projects p ON p.id = b.project_id
        LEFT JOIN leads l ON l.id = b.lead_id
        WHERE pc.created_at BETWEEN ? AND ?
          ${f.cityIds.length > 0 ? 'AND p.city_id = ANY(?)' : ''}
          ${f.builderIds.length > 0 ? 'AND p.builder_id = ANY(?)' : ''}
          ${f.projectIds.length > 0 ? 'AND b.project_id = ANY(?)' : ''}
          ${f.sources.length > 0 ? 'AND l.source = ANY(?)' : ''}
        GROUP BY pc.partner_id
      ),
      pcity AS (
        SELECT DISTINCT ON (pcm.partner_id) pcm.partner_id, c.name AS city_name
        FROM partner_city_mappings pcm
        JOIN cities c ON c.id = pcm.city_id
        ORDER BY pcm.partner_id, pcm.city_id
      )
      SELECT
        pt.id,
        pt.name,
        COALESCE(pcity.city_name, 'All Cities') AS city,
        COALESCE(bk.bookings, 0)::int AS bookings,
        COALESCE(comm.commission, 0) AS commission
      FROM partners pt
      LEFT JOIN bk ON bk.partner_id = pt.id
      LEFT JOIN comm ON comm.partner_id = pt.id
      LEFT JOIN pcity ON pcity.partner_id = pt.id
      WHERE ${whereConds.join(' AND ')}
      ORDER BY bookings DESC, commission DESC, pt.name ASC
      LIMIT ?
    `;

    const cteParams: unknown[] = [f.from, f.to];
    if (f.cityIds.length > 0) cteParams.push(f.cityIds);
    if (f.builderIds.length > 0) cteParams.push(f.builderIds);
    if (f.projectIds.length > 0) cteParams.push(f.projectIds);
    if (f.sources.length > 0) cteParams.push(f.sources);

    cteParams.push(startTs(f.from), endTs(f.to));
    if (f.cityIds.length > 0) cteParams.push(f.cityIds);
    if (f.builderIds.length > 0) cteParams.push(f.builderIds);
    if (f.projectIds.length > 0) cteParams.push(f.projectIds);
    if (f.sources.length > 0) cteParams.push(f.sources);

    if (f.cityIds.length > 0) cteParams.push(f.cityIds);
    cteParams.push(limit);

    const result = await this.database.raw<{
      rows: Array<{
        id: number;
        name: string;
        city: string;
        bookings: number;
        commission: string | number;
      }>;
    }>(sql, cteParams as Knex.RawBinding[]);

    return (result.rows ?? []).map((row) => ({
      id: String(row.id),
      name: row.name,
      city: row.city,
      bookings: toNum(row.bookings),
      commission: toNum(row.commission),
    }));
  }

  async getEmployeePerformance(
    f: ResolvedDashboardFilters,
    limit: number,
  ): Promise<DashboardEmployeePerformanceItem[]> {
    const cteParams: unknown[] = [f.from, f.to];
    if (f.cityIds.length > 0) cteParams.push(f.cityIds);
    if (f.builderIds.length > 0) cteParams.push(f.builderIds);
    if (f.projectIds.length > 0) cteParams.push(f.projectIds);

    cteParams.push(f.from, f.to);
    if (f.cityIds.length > 0) cteParams.push(f.cityIds);
    if (f.builderIds.length > 0) cteParams.push(f.builderIds);
    if (f.projectIds.length > 0) cteParams.push(f.projectIds);

    cteParams.push(startTs(f.from), endTs(f.to));
    if (f.cityIds.length > 0) cteParams.push(f.cityIds);
    if (f.builderIds.length > 0) cteParams.push(f.builderIds);
    if (f.projectIds.length > 0) cteParams.push(f.projectIds);
    if (f.sources.length > 0) cteParams.push(f.sources);

    const userWhere = [
      "u.role_category = 'internal'",
      "u.status = 'active'",
      'u.deleted_at IS NULL',
      "u.role_slug IN ('sales_executive', 'sales_manager', 'call_center_executive', 'call_center_manager')",
    ];
    if (f.cityIds.length > 0) {
      userWhere.push('u.city_id = ANY(?)');
      cteParams.push(f.cityIds);
    }
    cteParams.push(limit);

    const sql = `
      WITH bk AS (
        SELECT b.sales_exec_id AS user_id, COUNT(*)::int AS bookings
        FROM bookings b
        JOIN projects p ON p.id = b.project_id
        WHERE b.sales_exec_id IS NOT NULL
          AND b.booking_date BETWEEN ? AND ?
          ${f.cityIds.length > 0 ? 'AND p.city_id = ANY(?)' : ''}
          ${f.builderIds.length > 0 ? 'AND p.builder_id = ANY(?)' : ''}
          ${f.projectIds.length > 0 ? 'AND b.project_id = ANY(?)' : ''}
        GROUP BY b.sales_exec_id
      ),
      sv AS (
        SELECT sv.assigned_sales_executive AS user_id, COUNT(*)::int AS site_visits
        FROM site_visits sv
        JOIN projects p ON p.id = sv.project_id
        WHERE sv.assigned_sales_executive IS NOT NULL
          AND sv.scheduled_date BETWEEN ? AND ?
          ${f.cityIds.length > 0 ? 'AND p.city_id = ANY(?)' : ''}
          ${f.builderIds.length > 0 ? 'AND p.builder_id = ANY(?)' : ''}
          ${f.projectIds.length > 0 ? 'AND sv.project_id = ANY(?)' : ''}
        GROUP BY sv.assigned_sales_executive
      ),
      ld AS (
        SELECT
          l.current_assigned_to AS user_id,
          COUNT(*)::int AS leads_handled,
          COUNT(*) FILTER (WHERE l.status IN ('interested', 'follow_up', 'site_visit_scheduled', 'site_visit_completed', 'booking_completed', 'booking_verified', 'commission_received', 'partner_paid'))::int AS conversions
        FROM leads l
        LEFT JOIN projects p ON p.id = l.project_id
        WHERE l.deleted_at IS NULL
          AND l.current_assigned_to IS NOT NULL
          AND l.created_at BETWEEN ? AND ?
          ${f.cityIds.length > 0 ? 'AND l.city_id = ANY(?)' : ''}
          ${f.builderIds.length > 0 ? 'AND p.builder_id = ANY(?)' : ''}
          ${f.projectIds.length > 0 ? 'AND l.project_id = ANY(?)' : ''}
          ${f.sources.length > 0 ? 'AND l.source = ANY(?)' : ''}
        GROUP BY l.current_assigned_to
      )
      SELECT
        u.id,
        TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')) AS name,
        u.role_slug,
        COALESCE(c.name, 'All Cities') AS city,
        COALESCE(bk.bookings, 0)::int AS bookings,
        COALESCE(sv.site_visits, 0)::int AS site_visits,
        COALESCE(ld.leads_handled, 0)::int AS leads_handled,
        COALESCE(ld.conversions, 0)::int AS conversions
      FROM users u
      LEFT JOIN cities c ON c.id = u.city_id
      LEFT JOIN bk ON bk.user_id = u.id
      LEFT JOIN sv ON sv.user_id = u.id
      LEFT JOIN ld ON ld.user_id = u.id
      WHERE ${userWhere.join(' AND ')}
      ORDER BY (COALESCE(bk.bookings, 0) + COALESCE(ld.conversions, 0)) DESC, COALESCE(ld.leads_handled, 0) DESC, name ASC
      LIMIT ?
    `;

    const result = await this.database.raw<{
      rows: Array<{
        id: number;
        name: string;
        role_slug: string;
        city: string;
        bookings: number;
        site_visits: number;
        leads_handled: number;
        conversions: number;
      }>;
    }>(sql, cteParams as Knex.RawBinding[]);

    return (result.rows ?? [])
      .map((row): DashboardEmployeePerformanceItem | null => {
        const role = mapRoleLabel(row.role_slug);
        if (!role) return null;
        const isCallCenter =
          role === 'Call Center Executive' || role === 'Call Center Manager';
        if (isCallCenter) {
          return {
            id: String(row.id),
            name: row.name || 'Unnamed User',
            role,
            city: row.city,
            leads_handled: toNum(row.leads_handled),
            conversions: toNum(row.conversions),
          };
        }
        return {
          id: String(row.id),
          name: row.name || 'Unnamed User',
          role,
          city: row.city,
          bookings: toNum(row.bookings),
          site_visits: toNum(row.site_visits),
        };
      })
      .filter((item): item is DashboardEmployeePerformanceItem => item !== null);
  }

  async getActivityFeed(f: ResolvedDashboardFilters): Promise<DashboardActivityFeedItem[]> {
    const start = startTs(f.from);
    const end = endTs(f.to);

    const sql = `
      (
        SELECT
          'partner-' || id AS id,
          'partner_registered' AS type,
          'New partner registered: ' || name AS title,
          COALESCE(approved_at, created_at) AS timestamp,
          '/super-admin/partners' AS link
        FROM partners
        WHERE deleted_at IS NULL
          AND COALESCE(approved_at, created_at) BETWEEN ? AND ?
        ORDER BY COALESCE(approved_at, created_at) DESC
        LIMIT 5
      )
      UNION ALL
      (
        SELECT
          'builder-' || id AS id,
          'builder_onboarded' AS type,
          'New builder onboarded: ' || name AS title,
          created_at AS timestamp,
          '/super-admin/builders' AS link
        FROM builders
        WHERE status = 'active'
          AND deleted_at IS NULL
          AND created_at BETWEEN ? AND ?
        ORDER BY created_at DESC
        LIMIT 5
      )
      UNION ALL
      (
        SELECT
          'project-' || id AS id,
          'project_approved' AS type,
          'Project approved: ' || name AS title,
          COALESCE(approved_at, updated_at) AS timestamp,
          '/super-admin/projects' AS link
        FROM projects
        WHERE status = 'published'
          AND deleted_at IS NULL
          AND COALESCE(approved_at, updated_at) BETWEEN ? AND ?
        ORDER BY COALESCE(approved_at, updated_at) DESC
        LIMIT 5
      )
      UNION ALL
      (
        SELECT
          'booking-' || b.id AS id,
          'booking_confirmed' AS type,
          'Booking confirmed: ' || b.booking_code || COALESCE(', ' || p.name, '') AS title,
          COALESCE(b.crm_verified_at, b.updated_at, b.created_at) AS timestamp,
          '/super-admin/bookings' AS link
        FROM bookings b
        LEFT JOIN projects p ON p.id = b.project_id
        WHERE b.status IN ('builder_confirmed', 'crm_verified', 'confirmed')
          AND COALESCE(b.crm_verified_at, b.updated_at, b.created_at) BETWEEN ? AND ?
        ORDER BY COALESCE(b.crm_verified_at, b.updated_at, b.created_at) DESC
        LIMIT 5
      )
      UNION ALL
      (
        SELECT
          'bc-' || bc.id AS id,
          'commission_received' AS type,
          'Builder commission received: ₹' || TO_CHAR(bc.received_amount, 'FM99,99,99,990') AS title,
          COALESCE(bc.received_date::timestamptz, bc.updated_at, bc.created_at) AS timestamp,
          '/super-admin/finance/builder-commissions' AS link
        FROM builder_commissions bc
        WHERE bc.status = 'received'
          AND COALESCE(bc.received_date::timestamptz, bc.updated_at, bc.created_at) BETWEEN ? AND ?
        ORDER BY COALESCE(bc.received_date::timestamptz, bc.updated_at, bc.created_at) DESC
        LIMIT 5
      )
      UNION ALL
      (
        SELECT
          'payout-' || pp.id AS id,
          'payout_approved' AS type,
          'Partner payout paid: ' || pp.payout_code AS title,
          COALESCE(pp.payout_date::timestamptz, pp.updated_at, pp.created_at) AS timestamp,
          '/super-admin/finance/payouts' AS link
        FROM partner_payouts pp
        WHERE pp.status = 'paid'
          AND COALESCE(pp.payout_date::timestamptz, pp.updated_at, pp.created_at) BETWEEN ? AND ?
        ORDER BY COALESCE(pp.payout_date::timestamptz, pp.updated_at, pp.created_at) DESC
        LIMIT 5
      )
      ORDER BY timestamp DESC
      LIMIT 20
    `;

    const bindings: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      bindings.push(start, end);
    }

    const result = await this.database.raw<{
      rows: Array<{
        id: string;
        type: DashboardActivityType;
        title: string;
        timestamp: Date | string;
        link: string;
      }>;
    }>(sql, bindings);

    return (result.rows ?? []).map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      timestamp:
        row.timestamp instanceof Date ? row.timestamp.toISOString() : String(row.timestamp),
      link: row.link,
    }));
  }

  async getAlerts(f: ResolvedDashboardFilters): Promise<DashboardAlerts> {
    const projectsQ = this.database('projects')
      .whereNull('deleted_at')
      .andWhere('status', 'pending_approval');
    if (f.cityIds.length > 0) projectsQ.whereIn('city_id', f.cityIds);
    if (f.builderIds.length > 0) projectsQ.whereIn('builder_id', f.builderIds);
    if (f.projectIds.length > 0) projectsQ.whereIn('id', f.projectIds);

    const partnersQ = this.database('partners as pt')
      .whereNull('pt.deleted_at')
      .andWhere('pt.status', 'pending');
    if (f.cityIds.length > 0) {
      partnersQ.whereExists(function () {
        this.select(1)
          .from('partner_city_mappings as pcm')
          .whereRaw('pcm.partner_id = pt.id')
          .whereIn('pcm.city_id', f.cityIds);
      });
    }

    const bcQ = this.database('builder_commissions as bc')
      .leftJoin('projects as p', 'p.id', 'bc.project_id')
      .where('bc.status', 'pending');
    if (f.cityIds.length > 0) bcQ.whereIn('p.city_id', f.cityIds);
    if (f.builderIds.length > 0) bcQ.whereIn('p.builder_id', f.builderIds);
    if (f.projectIds.length > 0) bcQ.whereIn('p.id', f.projectIds);

    const payoutsQ = this.database('partner_payouts').where('status', 'pending');

    const slaQ = this.database('lead_assignments as la')
      .join('leads as l', 'l.id', 'la.lead_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .where('la.sla_breached', true)
      .whereNull('la.reassigned_at')
      .whereNull('l.deleted_at')
      .whereNotIn('l.status', [...SLA_EXCLUDED_LEAD_STATUSES]);
    if (f.cityIds.length > 0) slaQ.whereIn('l.city_id', f.cityIds);
    if (f.builderIds.length > 0) slaQ.whereIn('p.builder_id', f.builderIds);
    if (f.projectIds.length > 0) slaQ.whereIn('l.project_id', f.projectIds);
    if (f.sources.length > 0) slaQ.whereIn('l.source', f.sources);

    const [projRes, partRes, bcRes, payRes, slaRes] = await Promise.all([
      projectsQ.count<{ count: string }>('* as count').first(),
      partnersQ.count<{ count: string }>('* as count').first(),
      bcQ.count<{ count: string }>('* as count').first(),
      payoutsQ.count<{ count: string }>('* as count').first(),
      slaQ.count<{ count: string }>('* as count').first(),
    ]);

    return {
      projects_pending_approval: toNum(projRes?.count),
      partners_pending_approval: toNum(partRes?.count),
      builder_commission_pending: toNum(bcRes?.count),
      payouts_pending: toNum(payRes?.count),
      sla_breached_leads: toNum(slaRes?.count),
    };
  }

  async getCityAdminUserScope(userId: number): Promise<CityAdminDashboardCityInfo | null> {
    const row = await this.database('users as u')
      .join('cities as c', 'c.id', 'u.city_id')
      .join('states as s', 's.id', 'c.state_id')
      .where('u.id', userId)
      .whereNull('u.deleted_at')
      .whereNull('c.deleted_at')
      .select('c.id', 'c.name', 's.code as state_code')
      .first<{ id: string | number; name: string; state_code: string } | undefined>();

    if (!row) return null;
    return {
      id: toNum(row.id),
      name: String(row.name),
      state_code: String(row.state_code),
    };
  }

  async getCityAdminKpiCounts(
    cityId: number,
    from: string,
    to: string,
    prevFrom: string,
    prevTo: string,
  ): Promise<{
    leadsCurr: number;
    leadsPrev: number;
    siteVisitsCurr: number;
    siteVisitsPrev: number;
    bookingsCurr: number;
    bookingsPrev: number;
    partnersCurr: number;
    partnersPrev: number;
    customersCurr: number;
    customersPrev: number;
  }> {
    const fromTs = `${from}T00:00:00.000Z`;
    const toTs = `${to}T23:59:59.999Z`;
    const prevFromTs = `${prevFrom}T00:00:00.000Z`;
    const prevToTs = `${prevTo}T23:59:59.999Z`;

    const [
      leadsCurrRes,
      leadsPrevRes,
      svCurrRes,
      svPrevRes,
      bookingsCurrRes,
      bookingsPrevRes,
      partnersCurrRes,
      partnersPrevRes,
      customersCurrRes,
      customersPrevRes,
    ] = await Promise.all([
      this.database('leads')
        .where({ city_id: cityId })
        .whereNull('deleted_at')
        .whereBetween('created_at', [fromTs, toTs])
        .count<{ count: string }>('* as count')
        .first(),
      this.database('leads')
        .where({ city_id: cityId })
        .whereNull('deleted_at')
        .whereBetween('created_at', [prevFromTs, prevToTs])
        .count<{ count: string }>('* as count')
        .first(),
      this.database('site_visits as sv')
        .join('leads as l', 'l.id', 'sv.lead_id')
        .where('l.city_id', cityId)
        .whereNull('l.deleted_at')
        .whereBetween('sv.scheduled_date', [from, to])
        .count<{ count: string }>('* as count')
        .first(),
      this.database('site_visits as sv')
        .join('leads as l', 'l.id', 'sv.lead_id')
        .where('l.city_id', cityId)
        .whereNull('l.deleted_at')
        .whereBetween('sv.scheduled_date', [prevFrom, prevTo])
        .count<{ count: string }>('* as count')
        .first(),
      this.database('bookings as b')
        .join('projects as p', 'p.id', 'b.project_id')
        .where('p.city_id', cityId)
        .whereNull('p.deleted_at')
        .andWhere('b.status', 'confirmed')
        .whereBetween('b.booking_date', [from, to])
        .count<{ count: string }>('* as count')
        .first(),
      this.database('bookings as b')
        .join('projects as p', 'p.id', 'b.project_id')
        .where('p.city_id', cityId)
        .whereNull('p.deleted_at')
        .andWhere('b.status', 'confirmed')
        .whereBetween('b.booking_date', [prevFrom, prevTo])
        .count<{ count: string }>('* as count')
        .first(),
      this.database('partner_city_mappings as pcm')
        .join('partners as pt', 'pt.id', 'pcm.partner_id')
        .where('pcm.city_id', cityId)
        .andWhere('pcm.status', 'active')
        .whereNull('pt.deleted_at')
        .andWhere('pt.status', 'approved')
        .where('pcm.created_at', '<=', toTs)
        .count<{ count: string }>('* as count')
        .first(),
      this.database('partner_city_mappings as pcm')
        .join('partners as pt', 'pt.id', 'pcm.partner_id')
        .where('pcm.city_id', cityId)
        .andWhere('pcm.status', 'active')
        .whereNull('pt.deleted_at')
        .andWhere('pt.status', 'approved')
        .where('pcm.created_at', '<=', prevToTs)
        .count<{ count: string }>('* as count')
        .first(),
      this.database('customers')
        .where({ city_id: cityId })
        .whereNull('deleted_at')
        .whereBetween('created_at', [fromTs, toTs])
        .count<{ count: string }>('* as count')
        .first(),
      this.database('customers')
        .where({ city_id: cityId })
        .whereNull('deleted_at')
        .whereBetween('created_at', [prevFromTs, prevToTs])
        .count<{ count: string }>('* as count')
        .first(),
    ]);

    return {
      leadsCurr: toNum(leadsCurrRes?.count),
      leadsPrev: toNum(leadsPrevRes?.count),
      siteVisitsCurr: toNum(svCurrRes?.count),
      siteVisitsPrev: toNum(svPrevRes?.count),
      bookingsCurr: toNum(bookingsCurrRes?.count),
      bookingsPrev: toNum(bookingsPrevRes?.count),
      partnersCurr: toNum(partnersCurrRes?.count),
      partnersPrev: toNum(partnersPrevRes?.count),
      customersCurr: toNum(customersCurrRes?.count),
      customersPrev: toNum(customersPrevRes?.count),
    };
  }

  async getCityAdminProjectPerformance(
    cityId: number,
    from: string,
    to: string,
    limit = 5,
  ): Promise<{ projects: CityAdminProjectPerformanceItem[]; total_count: number }> {
    const fromTs = `${from}T00:00:00.000Z`;
    const toTs = `${to}T23:59:59.999Z`;

    const [rowsResult, countRow] = await Promise.all([
      this.database.raw<{
        rows: Array<{ id: string | number; name: string; leads: number; bookings: number }>;
      }>(
        `
        WITH lead_agg AS (
          SELECT l.project_id, COUNT(*)::int AS leads
          FROM leads l
          WHERE l.city_id = ?
            AND l.deleted_at IS NULL
            AND l.created_at BETWEEN ? AND ?
          GROUP BY l.project_id
        ),
        booking_agg AS (
          SELECT b.project_id, COUNT(*)::int AS bookings
          FROM bookings b
          JOIN projects p ON p.id = b.project_id
          WHERE p.city_id = ?
            AND p.deleted_at IS NULL
            AND b.status = 'confirmed'
            AND b.booking_date BETWEEN ? AND ?
          GROUP BY b.project_id
        )
        SELECT
          p.id,
          p.name,
          COALESCE(la.leads, 0)::int AS leads,
          COALESCE(ba.bookings, 0)::int AS bookings
        FROM projects p
        LEFT JOIN lead_agg la ON la.project_id = p.id
        LEFT JOIN booking_agg ba ON ba.project_id = p.id
        WHERE p.city_id = ?
          AND p.status = 'published'
          AND p.deleted_at IS NULL
        ORDER BY leads DESC, bookings DESC, p.name ASC
        LIMIT ?
        `,
        [cityId, fromTs, toTs, cityId, from, to, cityId, limit],
      ),
      this.database('projects')
        .where({ city_id: cityId, status: 'published' })
        .whereNull('deleted_at')
        .count<{ count: string }>('* as count')
        .first(),
    ]);

    return {
      projects: rowsResult.rows.map((row) => {
        const leads = toNum(row.leads);
        const bookings = toNum(row.bookings);
        return {
          id: String(row.id),
          name: row.name,
          leads,
          bookings,
          conversion_percent: calcDashboardPercent(bookings, leads),
        };
      }),
      total_count: toNum(countRow?.count),
    };
  }

  async getCityAdminPendingActions(cityId: number): Promise<CityAdminPendingActions> {
    const [projRes, invRes, bookRes, dupRes, slaRes] = await Promise.all([
      this.database('projects')
        .where({ city_id: cityId, status: 'pending_approval' })
        .whereNull('deleted_at')
        .count<{ count: string }>('* as count')
        .first(),
      this.database('unit_change_requests as ucr')
        .join('projects as p', 'p.id', 'ucr.project_id')
        .where('p.city_id', cityId)
        .whereNull('p.deleted_at')
        .andWhere('ucr.status', 'pending')
        .count<{ count: string }>('* as count')
        .first(),
      this.database('bookings as b')
        .join('projects as p', 'p.id', 'b.project_id')
        .where('p.city_id', cityId)
        .whereNull('p.deleted_at')
        .andWhere('b.status', 'builder_confirmed')
        .count<{ count: string }>('* as count')
        .first(),
      this.database('leads')
        .where({ city_id: cityId, duplicate_status: 'pending_review' })
        .whereNull('deleted_at')
        .count<{ count: string }>('* as count')
        .first(),
      this.database('lead_assignments as la')
        .join('leads as l', 'l.id', 'la.lead_id')
        .where('l.city_id', cityId)
        .andWhere('la.sla_breached', true)
        .whereNull('la.reassigned_at')
        .whereNull('l.deleted_at')
        .whereNotIn('l.status', [...SLA_EXCLUDED_LEAD_STATUSES])
        .count<{ count: string }>('* as count')
        .first(),
    ]);

    return {
      projects_pending_approval: toNum(projRes?.count),
      inventory_pending_verification: toNum(invRes?.count),
      bookings_pending_verification: toNum(bookRes?.count),
      duplicate_leads_pending: toNum(dupRes?.count),
      sla_breached_leads: toNum(slaRes?.count),
    };
  }
}

export const dashboardRepository = new DashboardRepository();
