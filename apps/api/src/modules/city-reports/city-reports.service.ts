import type { Knex } from 'knex';
import {
  DEFAULT_REPORT_PAGE_SIZE,
  MAX_EXPORT_ROWS,
  buildExportFileName,
  type ReportCode,
  type ReportDefinition,
} from '@real-estate/shared';
import type { ReportQueryInput } from '@real-estate/validation';
import { db } from '../../core/database/index.js';
import { ForbiddenError } from '../../core/errors/index.js';
import {
  recordReportExportTransactional,
  validateAndScopeReportQuery,
  type ScopedReportUser,
} from '../reports/reports.service.js';

export interface CityReportSummaryMetric {
  key: string;
  label: string;
  value: string | number;
  sublabel?: string;
}

export interface CityReportChartSpec {
  id: string;
  title: string;
  type: 'bar' | 'line' | 'pie' | 'funnel';
  x_key: string;
  series: Array<{ key: string; label: string; color?: string }>;
  data: Array<Record<string, string | number>>;
}

export interface CityReportColumnSpec {
  key: string;
  label: string;
  format?: 'text' | 'number' | 'currency' | 'percent' | 'date' | 'status';
  align?: 'left' | 'right';
}

export type CityReportRow = Record<string, string | number | null>;

export interface CityReportPayload {
  report_code: ReportCode;
  report_name: string;
  city: { id: number; name: string };
  summary: CityReportSummaryMetric[];
  charts: CityReportChartSpec[];
  columns: CityReportColumnSpec[];
  rows: CityReportRow[];
  total_rows: number;
  export_estimated_rows: number;
  page: number;
  per_page: number;
  total_pages: number;
  generated_at: string;
  cache: {
    source: ReportDefinition['cache_source'];
    ttl_seconds: number;
    hit: boolean;
  };
}

export interface CityAdminScope {
  user: ScopedReportUser;
  city: { id: number; name: string };
}

export async function resolveCityAdminReportScope(
  actorId: number,
  trx: Knex = db,
): Promise<CityAdminScope> {
  const row = await trx('users as u')
    .join('cities as c', 'c.id', 'u.city_id')
    .select('u.id', 'u.city_id', 'c.name as city_name')
    .where('u.id', actorId)
    .where('u.role_slug', 'city_admin')
    .where('u.status', 'active')
    .whereNull('u.deleted_at')
    .where('c.status', 'active')
    .whereNull('c.deleted_at')
    .first();

  if (!row || !row.city_id) {
    throw new ForbiddenError('City Admin must be assigned to an active city to access city reports.');
  }

  const cityId = Number(row.city_id);
  return {
    user: {
      id: Number(row.id),
      role: 'city_admin',
      city_id: cityId,
    },
    city: {
      id: cityId,
      name: String(row.city_name),
    },
  };
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function num(val: unknown): number {
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function paginateRows(rows: CityReportRow[], page: number, limit: number) {
  const totalRows = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / limit));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * limit;
  return {
    rows: rows.slice(start, start + limit),
    totalRows,
    totalPages,
    page: safePage,
  };
}

function sortRows(rows: CityReportRow[], sortBy: string, sortOrder: 'asc' | 'desc'): CityReportRow[] {
  const dir = sortOrder === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = a[sortBy] ?? '';
    const vb = b[sortBy] ?? '';
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
    return String(va).localeCompare(String(vb)) * dir;
  });
}

async function queryCityReportData(
  def: ReportDefinition,
  filters: ReportQueryInput & { sort_by: string },
  cityId: number,
  cityName: string,
): Promise<{
  summary: CityReportSummaryMetric[];
  charts: CityReportChartSpec[];
  columns: CityReportColumnSpec[];
  allRows: CityReportRow[];
}> {
  const fromTs = `${filters.from}T00:00:00Z`;
  const toTs = `${filters.to}T23:59:59Z`;

  switch (def.code) {
    case 'LEAD_FUNNEL': {
      const counts = await db('leads')
        .where({ city_id: cityId })
        .whereNull('deleted_at')
        .whereBetween('created_at', [fromTs, toTs])
        .select('status')
        .count('* as cnt')
        .groupBy('status');
      const map = new Map<string, number>(counts.map((r) => [String(r.status), num(r.cnt)]));
      const total = Array.from(map.values()).reduce((s, v) => s + v, 0);
      const stages = ['new', 'assigned', 'contacted', 'interested', 'site_visit_scheduled', 'site_visit_done', 'booked', 'lost'];
      const rows: CityReportRow[] = stages.map((st) => {
        const count = map.get(st) ?? 0;
        return {
          stage: st.replace(/_/g, ' ').toUpperCase(),
          leads_count: count,
          conversion_pct: total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0,
        };
      });
      const booked = map.get('booked') ?? 0;
      return {
        summary: [
          { key: 'total_leads', label: 'Total Leads', value: total },
          { key: 'booked', label: 'Booked', value: booked },
          { key: 'conversion_rate', label: 'Lead to Booking', value: `${total > 0 ? ((booked / total) * 100).toFixed(1) : '0.0'}%` },
        ],
        charts: [
          {
            id: 'lead-funnel-chart',
            title: 'Lead-to-Booking Funnel',
            type: 'funnel',
            x_key: 'stage',
            series: [{ key: 'leads_count', label: 'Leads' }],
            data: rows.map((r) => ({ stage: String(r.stage), leads_count: num(r.leads_count) })),
          },
        ],
        columns: [
          { key: 'stage', label: 'Stage', format: 'text' },
          { key: 'leads_count', label: 'Leads', format: 'number', align: 'right' },
          { key: 'conversion_pct', label: 'Share (%)', format: 'percent', align: 'right' },
        ],
        allRows: rows,
      };
    }

    case 'LEAD_SOURCE': {
      const grouped = await db('leads as l')
        .leftJoin('bookings as b', 'b.lead_id', 'l.id')
        .where('l.city_id', cityId)
        .whereNull('l.deleted_at')
        .whereBetween('l.created_at', [fromTs, toTs])
        .select('l.source')
        .countDistinct('l.id as leads_count')
        .countDistinct('b.id as bookings_count')
        .groupBy('l.source');
      const rows: CityReportRow[] = grouped.map((r) => {
        const leads = num(r.leads_count);
        const bookings = num(r.bookings_count);
        return {
          source: String(r.source),
          leads_count: leads,
          bookings_count: bookings,
          conversion_pct: leads > 0 ? Number(((bookings / leads) * 100).toFixed(1)) : 0,
        };
      });
      const totalLeads = rows.reduce((s, r) => s + num(r.leads_count), 0);
      return {
        summary: [
          { key: 'total_leads', label: 'Total Leads', value: totalLeads },
          { key: 'sources', label: 'Active Sources', value: rows.length },
        ],
        charts: [
          {
            id: 'lead-source-chart',
            title: 'Leads by Source',
            type: 'bar',
            x_key: 'source',
            series: [
              { key: 'leads_count', label: 'Leads' },
              { key: 'bookings_count', label: 'Bookings' },
            ],
            data: rows.map((r) => ({
              source: String(r.source),
              leads_count: num(r.leads_count),
              bookings_count: num(r.bookings_count),
            })),
          },
        ],
        columns: [
          { key: 'source', label: 'Source', format: 'text' },
          { key: 'leads_count', label: 'Leads', format: 'number', align: 'right' },
          { key: 'bookings_count', label: 'Bookings', format: 'number', align: 'right' },
          { key: 'conversion_pct', label: 'Conversion %', format: 'percent', align: 'right' },
        ],
        allRows: rows,
      };
    }

    case 'LEAD_DETAIL': {
      let q = db('leads as l')
        .join('customers as c', 'c.id', 'l.customer_id')
        .leftJoin('projects as p', 'p.id', 'l.project_id')
        .leftJoin('users as u', 'u.id', 'l.current_assigned_to')
        .where('l.city_id', cityId)
        .whereNull('l.deleted_at')
        .whereBetween('l.created_at', [fromTs, toTs])
        .select(
          'l.lead_code',
          'c.full_name as customer_name',
          'p.name as project_name',
          'l.source',
          'l.status',
          db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS assigned_to"),
          'l.created_at',
        );
      if (filters.source) q = q.where('l.source', filters.source);
      if (filters.status) q = q.where('l.status', filters.status);
      if (filters.project_id && Array.isArray(filters.project_id) && filters.project_id.length > 0) {
        q = q.whereIn('l.project_id', filters.project_id);
      } else if (typeof filters.project_id === 'number') {
        q = q.where('l.project_id', filters.project_id);
      }
      const raw = await q;
      const rows: CityReportRow[] = raw.map((r) => ({
        lead_code: String(r.lead_code),
        customer_name: String(r.customer_name ?? '—'),
        project_name: String(r.project_name ?? '—'),
        source: String(r.source),
        status: String(r.status),
        assigned_to: String(r.assigned_to ?? 'Unassigned'),
        created_at: r.created_at instanceof Date ? r.created_at.toISOString().slice(0, 10) : String(r.created_at).slice(0, 10),
      }));
      return {
        summary: [{ key: 'total_leads', label: 'Total Leads', value: rows.length }],
        charts: [],
        columns: [
          { key: 'lead_code', label: 'Lead Code', format: 'text' },
          { key: 'customer_name', label: 'Customer', format: 'text' },
          { key: 'project_name', label: 'Project', format: 'text' },
          { key: 'source', label: 'Source', format: 'text' },
          { key: 'status', label: 'Status', format: 'status' },
          { key: 'assigned_to', label: 'Assigned To', format: 'text' },
          { key: 'created_at', label: 'Created Date', format: 'date' },
        ],
        allRows: rows,
      };
    }

    case 'DUPLICATE_ANALYSIS': {
      const raw = await db('leads as l')
        .join('customers as c', 'c.id', 'l.customer_id')
        .where('l.city_id', cityId)
        .whereNull('l.deleted_at')
        .whereNot('l.duplicate_status', 'none')
        .whereBetween('l.created_at', [fromTs, toTs])
        .select('l.lead_code', 'c.full_name as customer_name', 'l.source', 'l.duplicate_status', 'l.created_at');
      const rows: CityReportRow[] = raw.map((r) => ({
        lead_code: String(r.lead_code),
        customer_name: String(r.customer_name ?? '—'),
        source: String(r.source),
        duplicate_status: String(r.duplicate_status),
        created_at: r.created_at instanceof Date ? r.created_at.toISOString().slice(0, 10) : String(r.created_at).slice(0, 10),
      }));
      return {
        summary: [{ key: 'duplicates', label: 'Flagged Duplicates', value: rows.length }],
        charts: [],
        columns: [
          { key: 'lead_code', label: 'Lead Code', format: 'text' },
          { key: 'customer_name', label: 'Customer', format: 'text' },
          { key: 'source', label: 'Source', format: 'text' },
          { key: 'duplicate_status', label: 'Duplicate Status', format: 'status' },
          { key: 'created_at', label: 'Created Date', format: 'date' },
        ],
        allRows: rows,
      };
    }

    case 'SLA_BREACH': {
      const raw = await db('lead_assignments as la')
        .join('leads as l', 'l.id', 'la.lead_id')
        .join('users as u', 'u.id', 'la.assigned_to')
        .where('l.city_id', cityId)
        .where('la.sla_breached', true)
        .whereBetween('la.created_at', [fromTs, toTs])
        .select(
          'l.lead_code',
          db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS employee_name"),
          'la.assignment_type',
          'la.action_deadline',
          'la.escalated_at',
        );
      const rows: CityReportRow[] = raw.map((r) => ({
        lead_code: String(r.lead_code),
        employee_name: String(r.employee_name ?? '—'),
        assignment_type: String(r.assignment_type),
        action_deadline: r.action_deadline ? String(r.action_deadline).slice(0, 10) : '—',
        escalated: r.escalated_at ? 'Yes' : 'No',
      }));
      return {
        summary: [{ key: 'breaches', label: 'SLA Breaches', value: rows.length }],
        charts: [],
        columns: [
          { key: 'lead_code', label: 'Lead Code', format: 'text' },
          { key: 'employee_name', label: 'Employee', format: 'text' },
          { key: 'assignment_type', label: 'Queue / Type', format: 'text' },
          { key: 'action_deadline', label: 'Deadline', format: 'date' },
          { key: 'escalated', label: 'Escalated', format: 'status' },
        ],
        allRows: rows,
      };
    }

    case 'SITE_VISIT': {
      const raw = await db('site_visits as sv')
        .join('leads as l', 'l.id', 'sv.lead_id')
        .join('projects as p', 'p.id', 'sv.project_id')
        .leftJoin('users as u', 'u.id', 'sv.assigned_sales_executive')
        .where('l.city_id', cityId)
        .whereBetween('sv.scheduled_date', [filters.from, filters.to])
        .select(
          'sv.site_visit_code',
          'l.lead_code',
          'p.name as project_name',
          'sv.scheduled_date',
          'sv.status',
          db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS sales_exec"),
        );
      const rows: CityReportRow[] = raw.map((r) => ({
        site_visit_code: String(r.site_visit_code),
        lead_code: String(r.lead_code),
        project_name: String(r.project_name),
        scheduled_date: r.scheduled_date instanceof Date ? r.scheduled_date.toISOString().slice(0, 10) : String(r.scheduled_date).slice(0, 10),
        status: String(r.status),
        sales_exec: String(r.sales_exec ?? 'Unassigned'),
      }));
      const completed = rows.filter((r) => r.status === 'completed').length;
      return {
        summary: [
          { key: 'total_visits', label: 'Total Visits', value: rows.length },
          { key: 'completed', label: 'Completed', value: completed },
        ],
        charts: [],
        columns: [
          { key: 'site_visit_code', label: 'Visit Code', format: 'text' },
          { key: 'lead_code', label: 'Lead Code', format: 'text' },
          { key: 'project_name', label: 'Project', format: 'text' },
          { key: 'scheduled_date', label: 'Scheduled Date', format: 'date' },
          { key: 'status', label: 'Status', format: 'status' },
          { key: 'sales_exec', label: 'Sales Executive', format: 'text' },
        ],
        allRows: rows,
      };
    }

    case 'BOOKING': {
      const raw = await db('bookings as b')
        .join('projects as p', 'p.id', 'b.project_id')
        .join('customers as c', 'c.id', 'b.customer_id')
        .where('p.city_id', cityId)
        .whereBetween('b.booking_date', [filters.from, filters.to])
        .select('b.booking_code', 'c.full_name as customer_name', 'p.name as project_name', 'b.booking_date', 'b.agreement_value', 'b.status');
      const rows: CityReportRow[] = raw.map((r) => ({
        booking_code: String(r.booking_code),
        customer_name: String(r.customer_name ?? '—'),
        project_name: String(r.project_name),
        booking_date: r.booking_date instanceof Date ? r.booking_date.toISOString().slice(0, 10) : String(r.booking_date).slice(0, 10),
        agreement_value: num(r.agreement_value),
        status: String(r.status),
      }));
      const totalVal = rows.reduce((s, r) => s + num(r.agreement_value), 0);
      return {
        summary: [
          { key: 'total_bookings', label: 'Total Bookings', value: rows.length },
          { key: 'total_value', label: 'Agreement Value', value: formatInr(totalVal) },
        ],
        charts: [],
        columns: [
          { key: 'booking_code', label: 'Booking Code', format: 'text' },
          { key: 'customer_name', label: 'Customer', format: 'text' },
          { key: 'project_name', label: 'Project', format: 'text' },
          { key: 'booking_date', label: 'Booking Date', format: 'date' },
          { key: 'agreement_value', label: 'Agreement Value', format: 'currency', align: 'right' },
          { key: 'status', label: 'Status', format: 'status' },
        ],
        allRows: rows,
      };
    }

    case 'BOOKING_CANCELLATION': {
      const raw = await db('bookings as b')
        .join('projects as p', 'p.id', 'b.project_id')
        .join('customers as c', 'c.id', 'b.customer_id')
        .where('p.city_id', cityId)
        .where('b.status', 'cancelled')
        .whereBetween('b.booking_date', [filters.from, filters.to])
        .select('b.booking_code', 'c.full_name as customer_name', 'p.name as project_name', 'b.cancellation_date', 'b.cancellation_reason', 'b.agreement_value');
      const rows: CityReportRow[] = raw.map((r) => ({
        booking_code: String(r.booking_code),
        customer_name: String(r.customer_name ?? '—'),
        project_name: String(r.project_name),
        cancellation_date: r.cancellation_date ? String(r.cancellation_date).slice(0, 10) : '—',
        cancellation_reason: String(r.cancellation_reason ?? '—'),
        agreement_value: num(r.agreement_value),
      }));
      return {
        summary: [{ key: 'cancellations', label: 'Cancelled Bookings', value: rows.length }],
        charts: [],
        columns: [
          { key: 'booking_code', label: 'Booking Code', format: 'text' },
          { key: 'customer_name', label: 'Customer', format: 'text' },
          { key: 'project_name', label: 'Project', format: 'text' },
          { key: 'cancellation_date', label: 'Cancellation Date', format: 'date' },
          { key: 'cancellation_reason', label: 'Reason', format: 'text' },
          { key: 'agreement_value', label: 'Value', format: 'currency', align: 'right' },
        ],
        allRows: rows,
      };
    }

    case 'PARTNER_PERFORMANCE': {
      const raw = await db('partners as pt')
        .leftJoin('leads as l', function joinLeads() {
          this.on('l.source_partner_id', '=', 'pt.id').andOnNull('l.deleted_at');
        })
        .leftJoin('bookings as b', 'b.partner_id', 'pt.id')
        .where('pt.city_id', cityId)
        .whereNull('pt.deleted_at')
        .select('pt.partner_code', 'pt.name', 'pt.status')
        .countDistinct('l.id as leads_count')
        .countDistinct('b.id as bookings_count')
        .groupBy('pt.id', 'pt.partner_code', 'pt.name', 'pt.status');
      const rows: CityReportRow[] = raw.map((r) => ({
        partner_code: String(r.partner_code),
        name: String(r.name),
        leads_count: num(r.leads_count),
        bookings_count: num(r.bookings_count),
        status: String(r.status),
      }));
      return {
        summary: [{ key: 'partners', label: 'City Partners', value: rows.length }],
        charts: [],
        columns: [
          { key: 'partner_code', label: 'Partner Code', format: 'text' },
          { key: 'name', label: 'Partner Name', format: 'text' },
          { key: 'leads_count', label: 'Leads', format: 'number', align: 'right' },
          { key: 'bookings_count', label: 'Bookings', format: 'number', align: 'right' },
          { key: 'status', label: 'Status', format: 'status' },
        ],
        allRows: rows,
      };
    }

    case 'PARTNER_COMMISSION': {
      const raw = await db('partner_commissions as pc')
        .join('partners as pt', 'pt.id', 'pc.partner_id')
        .join('bookings as b', 'b.id', 'pc.booking_id')
        .where('pt.city_id', cityId)
        .whereBetween('pc.created_at', [fromTs, toTs])
        .select('pt.name as partner_name', 'b.booking_code', 'pc.base_amount', 'pc.applicable_rate', 'pc.total_amount', 'pc.status');
      const rows: CityReportRow[] = raw.map((r) => ({
        partner_name: String(r.partner_name),
        booking_code: String(r.booking_code),
        base_amount: num(r.base_amount),
        applicable_rate: num(r.applicable_rate),
        total_amount: num(r.total_amount),
        status: String(r.status),
      }));
      const totalAmt = rows.reduce((s, r) => s + num(r.total_amount), 0);
      return {
        summary: [
          { key: 'records', label: 'Commission Entries', value: rows.length },
          { key: 'total_amount', label: 'Total Commission', value: formatInr(totalAmt) },
        ],
        charts: [],
        columns: [
          { key: 'partner_name', label: 'Partner', format: 'text' },
          { key: 'booking_code', label: 'Booking Code', format: 'text' },
          { key: 'base_amount', label: 'Base Value', format: 'currency', align: 'right' },
          { key: 'applicable_rate', label: 'Rate (%)', format: 'percent', align: 'right' },
          { key: 'total_amount', label: 'Total Commission', format: 'currency', align: 'right' },
          { key: 'status', label: 'Status', format: 'status' },
        ],
        allRows: rows,
      };
    }

    case 'PARTNER_PAYOUT': {
      const raw = await db('partner_payouts as pp')
        .join('partners as pt', 'pt.id', 'pp.partner_id')
        .where('pt.city_id', cityId)
        .whereBetween('pp.created_at', [fromTs, toTs])
        .select('pp.payout_code', 'pt.name as partner_name', 'pp.total_amount', 'pp.clawback_deduction', 'pp.net_amount', 'pp.status');
      const rows: CityReportRow[] = raw.map((r) => ({
        payout_code: String(r.payout_code),
        partner_name: String(r.partner_name),
        total_amount: num(r.total_amount),
        clawback_deduction: num(r.clawback_deduction),
        net_amount: num(r.net_amount),
        status: String(r.status),
      }));
      const totalNet = rows.reduce((s, r) => s + num(r.net_amount), 0);
      return {
        summary: [
          { key: 'payouts', label: 'Payout Batches', value: rows.length },
          { key: 'net_amount', label: 'Net Paid/Queued', value: formatInr(totalNet) },
        ],
        charts: [],
        columns: [
          { key: 'payout_code', label: 'Payout Code', format: 'text' },
          { key: 'partner_name', label: 'Partner', format: 'text' },
          { key: 'total_amount', label: 'Gross', format: 'currency', align: 'right' },
          { key: 'clawback_deduction', label: 'Clawback', format: 'currency', align: 'right' },
          { key: 'net_amount', label: 'Net Amount', format: 'currency', align: 'right' },
          { key: 'status', label: 'Status', format: 'status' },
        ],
        allRows: rows,
      };
    }

    case 'BUILDER_PERFORMANCE': {
      const raw = await db('builders as bl')
        .join('projects as p', function joinProjects() {
          this.on('p.builder_id', '=', 'bl.id').andOn('p.city_id', '=', db.raw('?', [cityId])).andOnNull('p.deleted_at');
        })
        .leftJoin('bookings as b', 'b.project_id', 'p.id')
        .whereNull('bl.deleted_at')
        .select('bl.name as builder_name', 'bl.status')
        .countDistinct('p.id as projects_count')
        .countDistinct('b.id as bookings_count')
        .sum('b.agreement_value as total_value')
        .groupBy('bl.id', 'bl.name', 'bl.status');
      const rows: CityReportRow[] = raw.map((r) => ({
        builder_name: String(r.builder_name),
        projects_count: num(r.projects_count),
        bookings_count: num(r.bookings_count),
        total_value: num(r.total_value),
        status: String(r.status),
      }));
      return {
        summary: [{ key: 'builders', label: 'Active City Builders', value: rows.length }],
        charts: [],
        columns: [
          { key: 'builder_name', label: 'Builder', format: 'text' },
          { key: 'projects_count', label: 'Projects', format: 'number', align: 'right' },
          { key: 'bookings_count', label: 'Bookings', format: 'number', align: 'right' },
          { key: 'total_value', label: 'Booking Value', format: 'currency', align: 'right' },
          { key: 'status', label: 'Status', format: 'status' },
        ],
        allRows: rows,
      };
    }

    case 'BUILDER_COMMISSION': {
      const raw = await db('builder_commissions as bc')
        .join('builders as bl', 'bl.id', 'bc.builder_id')
        .join('projects as p', 'p.id', 'bc.project_id')
        .join('bookings as b', 'b.id', 'bc.booking_id')
        .where('p.city_id', cityId)
        .whereBetween('bc.created_at', [fromTs, toTs])
        .select('bl.name as builder_name', 'p.name as project_name', 'b.booking_code', 'bc.expected_amount', 'bc.received_amount', 'bc.status');
      const rows: CityReportRow[] = raw.map((r) => ({
        builder_name: String(r.builder_name),
        project_name: String(r.project_name),
        booking_code: String(r.booking_code),
        expected_amount: num(r.expected_amount),
        received_amount: num(r.received_amount),
        status: String(r.status),
      }));
      const expected = rows.reduce((s, r) => s + num(r.expected_amount), 0);
      return {
        summary: [
          { key: 'entries', label: 'Receivables', value: rows.length },
          { key: 'expected_amount', label: 'Expected Total', value: formatInr(expected) },
        ],
        charts: [],
        columns: [
          { key: 'builder_name', label: 'Builder', format: 'text' },
          { key: 'project_name', label: 'Project', format: 'text' },
          { key: 'booking_code', label: 'Booking Code', format: 'text' },
          { key: 'expected_amount', label: 'Expected', format: 'currency', align: 'right' },
          { key: 'received_amount', label: 'Received', format: 'currency', align: 'right' },
          { key: 'status', label: 'Status', format: 'status' },
        ],
        allRows: rows,
      };
    }

    case 'PROJECT_PERFORMANCE': {
      const raw = await db('projects as p')
        .join('builders as bl', 'bl.id', 'p.builder_id')
        .leftJoin('leads as l', function joinLeads() {
          this.on('l.project_id', '=', 'p.id').andOnNull('l.deleted_at');
        })
        .leftJoin('bookings as b', 'b.project_id', 'p.id')
        .where('p.city_id', cityId)
        .whereNull('p.deleted_at')
        .select('p.name as project_name', 'bl.name as builder_name', 'p.approval_status')
        .countDistinct('l.id as leads_count')
        .countDistinct('b.id as bookings_count')
        .groupBy('p.id', 'p.name', 'bl.name', 'p.approval_status');
      const rows: CityReportRow[] = raw.map((r) => ({
        project_name: String(r.project_name),
        builder_name: String(r.builder_name),
        leads_count: num(r.leads_count),
        bookings_count: num(r.bookings_count),
        approval_status: String(r.approval_status),
      }));
      return {
        summary: [{ key: 'projects', label: 'City Projects', value: rows.length }],
        charts: [],
        columns: [
          { key: 'project_name', label: 'Project', format: 'text' },
          { key: 'builder_name', label: 'Builder', format: 'text' },
          { key: 'leads_count', label: 'Leads', format: 'number', align: 'right' },
          { key: 'bookings_count', label: 'Bookings', format: 'number', align: 'right' },
          { key: 'approval_status', label: 'Approval', format: 'status' },
        ],
        allRows: rows,
      };
    }

    case 'INVENTORY_STATUS': {
      const raw = await db('units as un')
        .join('projects as p', 'p.id', 'un.project_id')
        .where('p.city_id', cityId)
        .whereNull('p.deleted_at')
        .select('p.name as project_name', 'un.status')
        .count('* as units_count')
        .groupBy('p.name', 'un.status');
      const rows: CityReportRow[] = raw.map((r) => ({
        project_name: String(r.project_name),
        status: String(r.status),
        units_count: num(r.units_count),
      }));
      const totalUnits = rows.reduce((s, r) => s + num(r.units_count), 0);
      return {
        summary: [{ key: 'total_units', label: 'Total Units', value: totalUnits }],
        charts: [],
        columns: [
          { key: 'project_name', label: 'Project', format: 'text' },
          { key: 'status', label: 'Unit Status', format: 'status' },
          { key: 'units_count', label: 'Units', format: 'number', align: 'right' },
        ],
        allRows: rows,
      };
    }

    case 'EMPLOYEE_PERFORMANCE': {
      const raw = await db('users as u')
        .leftJoin('leads as l', function joinLeads() {
          this.on('l.current_assigned_to', '=', 'u.id').andOnNull('l.deleted_at');
        })
        .leftJoin('site_visits as sv', 'sv.assigned_sales_executive', 'u.id')
        .where('u.city_id', cityId)
        .whereIn('u.role_slug', ['call_center_exec', 'sales_exec'])
        .whereNull('u.deleted_at')
        .select(
          db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS employee_name"),
          'u.role_slug',
          'u.status',
        )
        .countDistinct('l.id as leads_count')
        .countDistinct('sv.id as visits_count')
        .groupBy('u.id', 'u.first_name', 'u.last_name', 'u.role_slug', 'u.status');
      const rows: CityReportRow[] = raw.map((r) => ({
        employee_name: String(r.employee_name ?? '—'),
        role_slug: String(r.role_slug),
        leads_count: num(r.leads_count),
        visits_count: num(r.visits_count),
        status: String(r.status),
      }));
      return {
        summary: [{ key: 'employees', label: 'City Team Members', value: rows.length }],
        charts: [],
        columns: [
          { key: 'employee_name', label: 'Employee', format: 'text' },
          { key: 'role_slug', label: 'Role', format: 'text' },
          { key: 'leads_count', label: 'Assigned Leads', format: 'number', align: 'right' },
          { key: 'visits_count', label: 'Site Visits', format: 'number', align: 'right' },
          { key: 'status', label: 'Status', format: 'status' },
        ],
        allRows: rows,
      };
    }

    case 'CITY_PERFORMANCE':
    default: {
      const [leadStats, bookingStats, projectStats] = await Promise.all([
        db('leads').where({ city_id: cityId }).whereNull('deleted_at').whereBetween('created_at', [fromTs, toTs]).count('* as cnt').first(),
        db('bookings as b').join('projects as p', 'p.id', 'b.project_id').where('p.city_id', cityId).whereBetween('b.booking_date', [filters.from, filters.to]).count('* as cnt').sum('b.agreement_value as val').first(),
        db('projects').where({ city_id: cityId }).whereNull('deleted_at').count('* as cnt').first(),
      ]);
      const leads = num(leadStats?.cnt);
      const bookings = num(bookingStats?.cnt);
      const projects = num(projectStats?.cnt);
      const val = num(bookingStats?.val);
      const rows: CityReportRow[] = [
        {
          city_name: cityName,
          projects_count: projects,
          leads_count: leads,
          bookings_count: bookings,
          agreement_value: val,
        },
      ];
      return {
        summary: [
          { key: 'city', label: 'City', value: cityName },
          { key: 'leads', label: 'Leads', value: leads },
          { key: 'bookings', label: 'Bookings', value: bookings },
          { key: 'value', label: 'Agreement Value', value: formatInr(val) },
        ],
        charts: [],
        columns: [
          { key: 'city_name', label: 'City', format: 'text' },
          { key: 'projects_count', label: 'Projects', format: 'number', align: 'right' },
          { key: 'leads_count', label: 'Leads', format: 'number', align: 'right' },
          { key: 'bookings_count', label: 'Bookings', format: 'number', align: 'right' },
          { key: 'agreement_value', label: 'Booking Value', format: 'currency', align: 'right' },
        ],
        allRows: rows,
      };
    }
  }
}

export async function executeCityReport(
  reportCodeRaw: string,
  rawQuery: ReportQueryInput,
  scope: CityAdminScope,
): Promise<CityReportPayload> {
  const { report, filters } = validateAndScopeReportQuery(reportCodeRaw, rawQuery, scope.user);
  const data = await queryCityReportData(report, filters, scope.city.id, scope.city.name);
  const sorted = sortRows(data.allRows, filters.sort_by, filters.sort_order ?? report.default_sort_order);
  const page = filters.page ?? 1;
  const limit = filters.limit ?? DEFAULT_REPORT_PAGE_SIZE;
  const paged = paginateRows(sorted, page, limit);

  return {
    report_code: report.code,
    report_name: report.name,
    city: scope.city,
    summary: data.summary,
    charts: data.charts,
    columns: data.columns,
    rows: paged.rows,
    total_rows: paged.totalRows,
    export_estimated_rows: paged.totalRows,
    page: paged.page,
    per_page: limit,
    total_pages: paged.totalPages,
    generated_at: new Date().toISOString(),
    cache: {
      source: report.cache_source,
      ttl_seconds: report.cache_ttl_seconds,
      hit: false,
    },
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function exportCityReportExcel(
  reportCodeRaw: string,
  rawQuery: ReportQueryInput,
  scope: CityAdminScope,
): Promise<{ fileName: string; contentType: string; buffer: Buffer; rowCount: number }> {
  const { report, filters } = validateAndScopeReportQuery(reportCodeRaw, rawQuery, scope.user);
  const data = await queryCityReportData(report, filters, scope.city.id, scope.city.name);
  const sorted = sortRows(data.allRows, filters.sort_by, filters.sort_order ?? report.default_sort_order).slice(
    0,
    MAX_EXPORT_ROWS,
  );

  const headerRow = `<Row>${data.columns
    .map((c) => `<Cell><Data ss:Type="String">${escapeXml(c.label)}</Data></Cell>`)
    .join('')}</Row>`;
  const bodyRows = sorted
    .map(
      (row) =>
        `<Row>${data.columns
          .map((c) => {
            const val = row[c.key];
            const isNum = typeof val === 'number' && Number.isFinite(val);
            return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(
              val === null || val === undefined ? '' : String(val),
            )}</Data></Cell>`;
          })
          .join('')}</Row>`,
    )
    .join('');

  const xml =
    `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>` +
    `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">` +
    `<Worksheet ss:Name="${escapeXml(report.name.slice(0, 31))}"><Table>${headerRow}${bodyRows}</Table></Worksheet></Workbook>`;

  const buffer = Buffer.from(xml, 'utf-8');
  const today = new Date().toISOString().slice(0, 10);
  const fileName = buildExportFileName(report.name, today, 'excel');

  await recordReportExportTransactional({
    user: scope.user,
    report_code: report.code,
    raw_query: {
      ...filters,
      format: 'excel',
    },
    row_count: sorted.length,
    file_size_bytes: buffer.byteLength,
    export_date: today,
  });

  return {
    fileName,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer,
    rowCount: sorted.length,
  };
}
