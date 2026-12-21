import {
  DEFAULT_REPORT_PAGE_SIZE,
  getReportByCode,
  type DropdownOption,
  type ReportCode,
} from '@real-estate/shared';
import type {
  DemoRolePersona,
  ReportChartConfig,
  ReportColumnDef,
  ReportDataPayload,
  ReportExportHistoryItem,
  ReportFilterState,
  ReportRow,
  ReportSummaryCard,
  SavedReportFilterItem,
} from '../../types';
import { formatINR } from '../../lib/report-export';

export const REPORT_CITY_OPTIONS: DropdownOption<string>[] = [
  { value: '1', label: 'Jaipur' },
  { value: '2', label: 'Delhi' },
  { value: '3', label: 'Mumbai' },
  { value: '4', label: 'Pune' },
  { value: '5', label: 'Ahmedabad' },
];

export const REPORT_BUILDER_OPTIONS: DropdownOption<string>[] = [
  { value: '1', label: 'ABC Developers' },
  { value: '2', label: 'XYZ Builders' },
  { value: '3', label: 'Crown Estates' },
];

export const REPORT_PROJECT_OPTIONS: DropdownOption<string>[] = [
  { value: '1', label: 'Green Valley Residency' },
  { value: '2', label: 'Skyline Heights' },
  { value: '3', label: 'Royal Enclave' },
];

export const REPORT_PARTNER_OPTIONS: DropdownOption<string>[] = [
  { value: '10', label: 'Sharma Properties' },
  { value: '11', label: 'Royal Realty' },
  { value: '12', label: 'Apex Brokers' },
];

export const REPORT_EMPLOYEE_OPTIONS: DropdownOption<string>[] = [
  { value: '50', label: 'Neha Desai (CC Mgr)' },
  { value: '60', label: 'Priya Singh (CC Exec)' },
  { value: '70', label: 'Rohan Patel (Sales Mgr)' },
  { value: '80', label: 'Amit Kumar (Sales Exec)' },
];

export const REPORT_SOURCE_OPTIONS: DropdownOption<string>[] = [
  { value: 'partner', label: 'Partner' },
  { value: 'portal', label: 'Portal' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'walk_in', label: 'Walk-in' },
];

export const DEMO_ROLE_PERSONAS: DemoRolePersona[] = [
  { id: 1, role: 'super_admin', label: 'Super Admin (All Reports & Cities)', name: 'Super Admin', city_id: null, partner_id: null, builder_id: null },
  { id: 2, role: 'city_admin', label: 'City Admin (Jaipur Only)', name: 'Vikram Rathore', city_id: 1, partner_id: null, builder_id: null },
  { id: 20, role: 'accountant', label: 'Accountant (Commissions & Finance)', name: 'Rajesh Kumar', city_id: null, partner_id: null, builder_id: null },
  { id: 30, role: 'marketing', label: 'Marketing (Leads & City)', name: 'Karan Malhotra', city_id: null, partner_id: null, builder_id: null },
  { id: 10, role: 'partner', label: 'Partner (Own Data Only)', name: 'Sharma Properties', city_id: null, partner_id: 10, builder_id: null },
  { id: 101, role: 'builder', label: 'Builder (Own Projects Only)', name: 'ABC Developers', city_id: null, partner_id: null, builder_id: 1 },
];

export function getDefaultReportFilters(): ReportFilterState {
  return {
    from: '2026-12-01',
    to: '2026-12-31',
    preset: 'month',
    city_id: null,
    builder_id: null,
    project_id: null,
    partner_id: null,
    employee_id: null,
    cities: [1, 2, 3],
    source: null,
    status: null,
    category: null,
    role: null,
    severity: null,
    type: null,
  };
}

export const INITIAL_SAVED_FILTERS: SavedReportFilterItem[] = [
  {
    id: 1,
    user_id: 1,
    report_code: 'LEAD_FUNNEL',
    filter_name: 'December Partner Funnel',
    filter_config: { from: '2026-12-01', to: '2026-12-31', preset: 'month', source: 'partner' },
    is_default: false,
    created_at: '2026-12-10T10:00:00Z',
  },
  {
    id: 2,
    user_id: 1,
    report_code: 'CITY_COMPARISON',
    filter_name: 'Top 3 Metro Comparison',
    filter_config: { from: '2026-10-01', to: '2026-12-31', preset: 'quarter', cities: [1, 2, 3] },
    is_default: true,
    created_at: '2026-12-12T08:30:00Z',
  },
];

export const INITIAL_EXPORT_HISTORY: ReportExportHistoryItem[] = [
  {
    id: 50,
    report_code: 'LEAD_DETAIL',
    report_name: 'Lead Detail Report',
    user_id: 80,
    user_name: 'Amit Kumar',
    user_city_id: 1,
    export_format: 'excel',
    filters: { from: '2026-12-01', to: '2026-12-21' },
    row_count: 15400,
    file_name: 'LeadDetailReport_2026-12-21.xlsx',
    file_size_bytes: 942180,
    status: 'completed',
    created_at: '2026-12-21T04:30:00Z',
  },
  {
    id: 49,
    report_code: 'LEAD_FUNNEL',
    report_name: 'Lead Funnel Report',
    user_id: 1,
    user_name: 'Super Admin',
    user_city_id: null,
    export_format: 'pdf',
    filters: { from: '2026-12-01', to: '2026-12-20' },
    row_count: 6,
    file_name: 'LeadFunnelReport_2026-12-20.pdf',
    file_size_bytes: 184320,
    status: 'completed',
    created_at: '2026-12-20T10:15:00Z',
  },
  {
    id: 48,
    report_code: 'PARTNER_COMMISSION',
    report_name: 'Partner Commission',
    user_id: 20,
    user_name: 'Rajesh Kumar',
    user_city_id: null,
    export_format: 'excel',
    filters: { from: '2026-10-01', to: '2026-12-20' },
    row_count: 42,
    file_name: 'PartnerCommission_2026-12-20.xlsx',
    file_size_bytes: 68400,
    status: 'completed',
    created_at: '2026-12-19T14:20:00Z',
  },
];

function applySorting(
  rows: ReportRow[],
  sortBy: string,
  sortOrder: 'asc' | 'desc',
): ReportRow[] {
  return [...rows].sort((a, b) => {
    const va = a[sortBy] ?? '';
    const vb = b[sortBy] ?? '';
    const cmp =
      typeof va === 'number' && typeof vb === 'number'
        ? va - vb
        : String(va).localeCompare(String(vb));
    return sortOrder === 'asc' ? cmp : -cmp;
  });
}

function getCityFactor(filters: ReportFilterState, persona: DemoRolePersona): number {
  const effectiveCity = persona.role === 'city_admin' ? persona.city_id : filters.city_id;
  if (!effectiveCity) return 1;
  return [0.32, 0.28, 0.22, 0.12, 0.06][effectiveCity - 1] ?? 0.2;
}

export function buildReportDataPayload(params: {
  reportCode: ReportCode;
  filters: ReportFilterState;
  persona: DemoRolePersona;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  cacheHit?: boolean;
}): ReportDataPayload {
  const def = getReportByCode(params.reportCode)!;
  const page = Math.max(1, params.page ?? 1);
  const perPage = params.limit ?? DEFAULT_REPORT_PAGE_SIZE;
  const sortBy =
    params.sortBy && def.sortable_columns.includes(params.sortBy)
      ? params.sortBy
      : def.default_sort_by;
  const sortOrder = params.sortOrder ?? def.default_sort_order;
  const factor = getCityFactor(params.filters, params.persona);
  const scale = (n: number) => Math.max(0, Math.round(n * factor));

  let summary: ReportSummaryCard[] = [];
  let charts: ReportChartConfig[] = [];
  let columns: ReportColumnDef[] = [];
  let allRows: ReportRow[] = [];
  let exportEstimatedRows = 0;

  switch (params.reportCode) {
    case 'LEAD_FUNNEL': {
      const total = scale(5400);
      const assigned = scale(4800);
      const interested = scale(2100);
      const visit = scale(800);
      const booking = scale(320);
      const verified = scale(280);
      const pct = (v: number) => (total > 0 ? Number(((v / total) * 100).toFixed(2)) : 0);
      summary = [
        { label: 'Total Leads', value: total.toLocaleString('en-IN') },
        { label: 'Assigned', value: assigned.toLocaleString('en-IN'), sublabel: `${pct(assigned)}%` },
        { label: 'Bookings', value: booking.toLocaleString('en-IN'), sublabel: `${pct(booking)}%` },
        { label: 'Verified', value: verified.toLocaleString('en-IN'), sublabel: `${pct(verified)}%` },
      ];
      columns = [
        { key: 'stage', label: 'Stage', sortable: false },
        { key: 'count', label: 'Count', sortable: true, align: 'right', format: 'number' },
        { key: 'percent', label: 'Conversion %', sortable: true, align: 'right', format: 'percent' },
      ];
      allRows = [
        { id: '1', stage: 'Total Leads', count: total, percent: 100 },
        { id: '2', stage: 'Assigned', count: assigned, percent: pct(assigned) },
        { id: '3', stage: 'Interested', count: interested, percent: pct(interested) },
        { id: '4', stage: 'Site Visit', count: visit, percent: pct(visit) },
        { id: '5', stage: 'Booking', count: booking, percent: pct(booking) },
        { id: '6', stage: 'Verified', count: verified, percent: pct(verified) },
      ];
      charts = [
        {
          type: 'funnel',
          title: 'Lead-to-Verified Funnel',
          value_label: 'Leads',
          data: allRows.map((r) => ({ label: String(r.stage), value: Number(r.count) })),
        },
        {
          type: 'bar',
          title: 'Stage Volume Comparison',
          value_label: 'Count',
          data: allRows.map((r) => ({ label: String(r.stage), value: Number(r.count) })),
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    case 'LEAD_SOURCE': {
      const base = [
        { id: 'partner', source: 'Partner', leads: scale(2100), conversions: scale(152) },
        { id: 'portal', source: 'Portal', leads: scale(1500), conversions: scale(78) },
        { id: 'marketing', source: 'Marketing', leads: scale(1250), conversions: scale(62) },
        { id: 'walk_in', source: 'Walk-in', leads: scale(550), conversions: scale(28) },
      ]
        .filter((r) => !params.filters.source || r.id === params.filters.source)
        .map((r) => ({
          ...r,
          conversion_percent: r.leads > 0 ? Number(((r.conversions / r.leads) * 100).toFixed(2)) : 0,
        }));
      const totalLeads = base.reduce((s, r) => s + r.leads, 0);
      const totalConv = base.reduce((s, r) => s + r.conversions, 0);
      summary = [
        { label: 'Total Leads', value: totalLeads.toLocaleString('en-IN') },
        { label: 'Conversions', value: totalConv.toLocaleString('en-IN') },
        { label: 'Top Source', value: base[0]?.source ?? '—' },
        {
          label: 'Overall Conv %',
          value: `${totalLeads > 0 ? ((totalConv / totalLeads) * 100).toFixed(2) : '0.00'}%`,
        },
      ];
      columns = [
        { key: 'source', label: 'Source', sortable: false },
        { key: 'leads', label: 'Leads', sortable: true, align: 'right', format: 'number' },
        { key: 'conversions', label: 'Conversions', sortable: true, align: 'right', format: 'number' },
        { key: 'conversion_percent', label: 'Conv %', sortable: true, align: 'right', format: 'percent' },
      ];
      allRows = base;
      charts = [
        {
          type: 'pie',
          title: 'Lead Share by Source',
          value_label: 'Leads',
          data: base.map((r) => ({ label: r.source, value: r.leads })),
        },
        {
          type: 'bar',
          title: 'Conversion Rate by Source (%)',
          value_label: 'Conversion %',
          data: base.map((r) => ({ label: r.source, value: r.conversion_percent })),
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    case 'LEAD_DETAIL': {
      const cities = ['Jaipur', 'Delhi', 'Mumbai', 'Pune', 'Ahmedabad'];
      const sources = ['partner', 'portal', 'marketing', 'walk_in'];
      const statuses = ['new', 'assigned', 'interested', 'site_visit_scheduled', 'booking_verified', 'lost'];
      const rows: ReportRow[] = Array.from({ length: 48 }, (_, i) => ({
        id: String(1000 + i),
        lead_code: `LEAD-2026-${String(1000 + i)}`,
        customer: `Buyer ${i + 1}`,
        city: cities[i % cities.length]!,
        city_id: (i % cities.length) + 1,
        project: ['Green Valley Residency', 'Skyline Heights', 'Royal Enclave'][i % 3]!,
        source: sources[i % sources.length]!,
        status: statuses[i % statuses.length]!,
        assigned_to: ['Priya Singh', 'Amit Kumar', 'Rohan Patel'][i % 3]!,
        created_at: `2026-12-${String((i % 20) + 1).padStart(2, '0')}`,
      })).filter((r) => {
        if (params.persona.role === 'city_admin' && params.persona.city_id && r.city_id !== params.persona.city_id) return false;
        if (params.filters.city_id && r.city_id !== params.filters.city_id) return false;
        if (params.filters.source && r.source !== params.filters.source) return false;
        if (params.filters.status && r.status !== params.filters.status) return false;
        return true;
      });
      summary = [
        { label: 'Matched Leads', value: rows.length.toLocaleString('en-IN') },
        { label: 'Active', value: rows.filter((r) => r.status !== 'lost').length.toLocaleString('en-IN') },
        { label: 'Converted', value: rows.filter((r) => r.status === 'booking_verified').length.toLocaleString('en-IN') },
        { label: 'Lost', value: rows.filter((r) => r.status === 'lost').length.toLocaleString('en-IN') },
      ];
      columns = [
        { key: 'lead_code', label: 'Lead Code', sortable: true },
        { key: 'customer', label: 'Customer' },
        { key: 'city', label: 'City' },
        { key: 'project', label: 'Project' },
        { key: 'source', label: 'Source', format: 'status' },
        { key: 'status', label: 'Status', sortable: true, format: 'status' },
        { key: 'assigned_to', label: 'Owner' },
        { key: 'created_at', label: 'Created', sortable: true, format: 'date' },
      ];
      allRows = rows;
      // Simulated realistic export count to demonstrate large-export confirm dialog (> 1,000 rows)
      exportEstimatedRows = rows.length > 0 ? Math.max(rows.length, scale(5400)) : 0;
      break;
    }

    case 'DUPLICATE_ANALYSIS': {
      allRows = [
        { id: '1', duplicate_pair: 'LEAD-1012 ↔ LEAD-1088', city: 'Jaipur', project: 'Green Valley', status: 'pending_review', detected_at: '2026-12-20' },
        { id: '2', duplicate_pair: 'LEAD-1004 ↔ LEAD-1041', city: 'Delhi', project: 'Skyline Heights', status: 'merged', detected_at: '2026-12-19' },
        { id: '3', duplicate_pair: 'LEAD-0991 ↔ LEAD-1019', city: 'Mumbai', project: 'Royal Enclave', status: 'approved', detected_at: '2026-12-18' },
        { id: '4', duplicate_pair: 'LEAD-0950 ↔ LEAD-0975', city: 'Jaipur', project: 'Green Valley', status: 'rejected', detected_at: '2026-12-15' },
      ];
      summary = [
        { label: 'Total Duplicates', value: String(scale(142)) },
        { label: 'Pending Review', value: String(scale(28)) },
        { label: 'Merged', value: String(scale(74)) },
        { label: 'Rejected', value: String(scale(40)) },
      ];
      columns = [
        { key: 'duplicate_pair', label: 'Duplicate Pair' },
        { key: 'city', label: 'City' },
        { key: 'project', label: 'Project' },
        { key: 'status', label: 'Resolution', sortable: true, format: 'status' },
        { key: 'detected_at', label: 'Detected', sortable: true, format: 'date' },
      ];
      charts = [
        {
          type: 'pie',
          title: 'Duplicate Resolution Breakdown',
          value_label: 'Count',
          data: [
            { label: 'Merged', value: scale(74) },
            { label: 'Rejected', value: scale(40) },
            { label: 'Pending Review', value: scale(28) },
          ],
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    case 'SLA_BREACH': {
      allRows = [
        { id: '1', lead_code: 'LEAD-2026-1021', city: 'Jaipur', employee: 'Priya Singh', severity: 'critical', delay_hours: 18.5, breached_at: '2026-12-20' },
        { id: '2', lead_code: 'LEAD-2026-1035', city: 'Delhi', employee: 'Amit Kumar', severity: 'high', delay_hours: 10.2, breached_at: '2026-12-19' },
        { id: '3', lead_code: 'LEAD-2026-1042', city: 'Pune', employee: 'Rohan Patel', severity: 'medium', delay_hours: 4.8, breached_at: '2026-12-18' },
        { id: '4', lead_code: 'LEAD-2026-1050', city: 'Jaipur', employee: 'Neha Desai', severity: 'low', delay_hours: 1.4, breached_at: '2026-12-17' },
      ].filter((r) => !params.filters.severity || r.severity === params.filters.severity);
      summary = [
        { label: 'Total Breaches', value: String(scale(64)) },
        { label: 'Avg Delay', value: '8.7 hrs' },
        { label: 'Critical / High', value: String(scale(26)) },
        { label: 'Within Resolution', value: '71%' },
      ];
      columns = [
        { key: 'lead_code', label: 'Lead' },
        { key: 'city', label: 'City' },
        { key: 'employee', label: 'Assigned Employee' },
        { key: 'severity', label: 'Severity', sortable: true, format: 'status' },
        { key: 'delay_hours', label: 'Delay (hrs)', sortable: true, align: 'right', format: 'number' },
        { key: 'breached_at', label: 'Breached At', sortable: true, format: 'date' },
      ];
      charts = [
        {
          type: 'bar',
          title: 'Breaches by Severity',
          value_label: 'Leads',
          data: [
            { label: 'Critical', value: scale(10) },
            { label: 'High', value: scale(16) },
            { label: 'Medium', value: scale(22) },
            { label: 'Low', value: scale(16) },
          ],
        },
        {
          type: 'line',
          title: 'Weekly SLA Breach Trend',
          value_label: 'Breaches',
          data: [
            { label: 'W1', value: scale(20) },
            { label: 'W2', value: scale(18) },
            { label: 'W3', value: scale(14) },
            { label: 'W4', value: scale(12) },
          ],
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    case 'SITE_VISIT': {
      allRows = [
        { id: '1', project: 'Green Valley Residency', city: 'Jaipur', executive: 'Amit Kumar', status: 'completed', feedback_score: 4.7, visit_date: '2026-12-20' },
        { id: '2', project: 'Skyline Heights', city: 'Delhi', executive: 'Rohan Patel', status: 'scheduled', feedback_score: 0, visit_date: '2026-12-22' },
        { id: '3', project: 'Royal Enclave', city: 'Mumbai', executive: 'Amit Kumar', status: 'no_show', feedback_score: 0, visit_date: '2026-12-18' },
        { id: '4', project: 'Green Valley Residency', city: 'Jaipur', executive: 'Rohan Patel', status: 'cancelled', feedback_score: 0, visit_date: '2026-12-16' },
      ];
      summary = [
        { label: 'Scheduled', value: String(scale(800)) },
        { label: 'Completed', value: String(scale(620)) },
        { label: 'No-Show', value: String(scale(95)) },
        { label: 'Avg Feedback', value: '4.6 / 5' },
      ];
      columns = [
        { key: 'project', label: 'Project' },
        { key: 'city', label: 'City' },
        { key: 'executive', label: 'Executive' },
        { key: 'status', label: 'Status', sortable: true, format: 'status' },
        { key: 'feedback_score', label: 'Feedback', sortable: true, align: 'right', format: 'number' },
        { key: 'visit_date', label: 'Visit Date', sortable: true, format: 'date' },
      ];
      charts = [
        {
          type: 'bar',
          title: 'Visits by Status',
          value_label: 'Visits',
          data: [
            { label: 'Completed', value: scale(620) },
            { label: 'Scheduled', value: scale(85) },
            { label: 'No-Show', value: scale(95) },
          ],
        },
        {
          type: 'line',
          title: 'Monthly Completed Visits',
          value_label: 'Visits',
          data: [
            { label: 'Sep', value: scale(140) },
            { label: 'Oct', value: scale(160) },
            { label: 'Nov', value: scale(152) },
            { label: 'Dec', value: scale(168) },
          ],
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    case 'BOOKING': {
      allRows = [
        { id: '100', booking_code: 'BOOK-2026-0001', project: 'Green Valley Residency', builder: 'ABC Developers', builder_id: 1, partner: 'Sharma Properties', partner_id: 10, agreement_value: 4450000, status: 'confirmed', booking_date: '2026-12-14' },
        { id: '102', booking_code: 'BOOK-2026-0003', project: 'Green Valley Residency', builder: 'ABC Developers', builder_id: 1, partner: 'Royal Realty', partner_id: 11, agreement_value: 6400000, status: 'confirmed', booking_date: '2026-12-15' },
        { id: '105', booking_code: 'BOOK-2026-0006', project: 'Skyline Heights', builder: 'XYZ Builders', builder_id: 2, partner: 'Apex Brokers', partner_id: 12, agreement_value: 5200000, status: 'pending_verification', booking_date: '2026-12-19' },
        { id: '106', booking_code: 'BOOK-2026-0007', project: 'Royal Enclave', builder: 'Crown Estates', builder_id: 3, partner: 'Sharma Properties', partner_id: 10, agreement_value: 7800000, status: 'cancelled', booking_date: '2026-12-11' },
      ].filter((r) => {
        if (params.persona.role === 'partner' && params.persona.partner_id && r.partner_id !== params.persona.partner_id) return false;
        if (params.persona.role === 'builder' && params.persona.builder_id && r.builder_id !== params.persona.builder_id) return false;
        return true;
      });
      const totalVal = allRows.reduce((s, r) => s + Number(r.agreement_value), 0);
      summary = [
        { label: 'Total Bookings', value: String(allRows.length) },
        { label: 'Confirmed', value: String(allRows.filter((r) => r.status === 'confirmed').length) },
        { label: 'Cancelled', value: String(allRows.filter((r) => r.status === 'cancelled').length) },
        { label: 'Agreement Value', value: formatINR(totalVal) },
      ];
      columns = [
        { key: 'booking_code', label: 'Booking Code' },
        { key: 'project', label: 'Project' },
        { key: 'builder', label: 'Builder' },
        { key: 'partner', label: 'Partner' },
        { key: 'agreement_value', label: 'Agreement Value', sortable: true, align: 'right', format: 'currency' },
        { key: 'status', label: 'Status', sortable: true, format: 'status' },
        { key: 'booking_date', label: 'Date', sortable: true, format: 'date' },
      ];
      charts = [
        {
          type: 'bar',
          title: 'Bookings by Status',
          value_label: 'Bookings',
          data: [
            { label: 'Confirmed', value: scale(280) },
            { label: 'Pending', value: scale(40) },
            { label: 'Cancelled', value: scale(18) },
          ],
        },
        {
          type: 'line',
          title: 'Monthly Booking Trend',
          value_label: 'Bookings',
          data: [
            { label: 'Sep', value: scale(58) },
            { label: 'Oct', value: scale(72) },
            { label: 'Nov', value: scale(84) },
            { label: 'Dec', value: scale(106) },
          ],
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    case 'BOOKING_CANCELLATION': {
      allRows = [
        { id: '1', booking_code: 'BOOK-2026-0007', project: 'Royal Enclave', category: 'loan_rejected', agreement_value: 7800000, cancelled_at: '2026-12-18' },
        { id: '2', booking_code: 'BOOK-2026-0011', project: 'Skyline Heights', category: 'buyer_changed_mind', agreement_value: 4100000, cancelled_at: '2026-12-14' },
        { id: '3', booking_code: 'BOOK-2026-0014', project: 'Green Valley', category: 'documentation_issue', agreement_value: 3900000, cancelled_at: '2026-12-10' },
      ];
      const lostVal = allRows.reduce((s, r) => s + Number(r.agreement_value), 0);
      summary = [
        { label: 'Cancellations', value: String(scale(18)) },
        { label: 'Value Lost', value: formatINR(lostVal) },
        { label: 'Top Reason', value: 'Loan Rejected' },
        { label: 'Cancel Rate', value: '5.6%' },
      ];
      columns = [
        { key: 'booking_code', label: 'Booking' },
        { key: 'project', label: 'Project' },
        { key: 'category', label: 'Reason Category', sortable: true, format: 'status' },
        { key: 'agreement_value', label: 'Value Lost', sortable: true, align: 'right', format: 'currency' },
        { key: 'cancelled_at', label: 'Cancelled Date', sortable: true, format: 'date' },
      ];
      charts = [
        {
          type: 'pie',
          title: 'Cancellations by Category',
          value_label: 'Count',
          data: [
            { label: 'Loan Rejected', value: scale(8) },
            { label: 'Changed Mind', value: scale(6) },
            { label: 'Documentation', value: scale(4) },
          ],
        },
        {
          type: 'bar',
          title: 'Monthly Cancellations',
          value_label: 'Count',
          data: [
            { label: 'Sep', value: scale(5) },
            { label: 'Oct', value: scale(4) },
            { label: 'Nov', value: scale(6) },
            { label: 'Dec', value: scale(3) },
          ],
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    case 'PARTNER_PERFORMANCE': {
      allRows = [
        { id: '10', partner_name: 'Sharma Properties', category: 'professional', leads: scale(420), bookings: scale(45), revenue: scale(540000), conversion_percent: 10.71 },
        { id: '11', partner_name: 'Royal Realty', category: 'professional', leads: scale(390), bookings: scale(38), revenue: scale(456000), conversion_percent: 9.74 },
        { id: '12', partner_name: 'Apex Brokers', category: 'individual', leads: scale(210), bookings: scale(19), revenue: scale(228000), conversion_percent: 9.05 },
      ].filter((r) => !params.filters.category || r.category === params.filters.category);
      summary = [
        { label: 'Active Partners', value: String(allRows.length) },
        { label: 'Top Partner', value: String(allRows[0]?.partner_name ?? '—') },
        { label: 'Total Bookings', value: String(allRows.reduce((s, r) => s + Number(r.bookings), 0)) },
        { label: 'Avg Conversion', value: '9.83%' },
      ];
      columns = [
        { key: 'partner_name', label: 'Partner', link_prefix: '/super-admin/partners', link_id_key: 'id' },
        { key: 'category', label: 'Category', format: 'status' },
        { key: 'leads', label: 'Leads', sortable: true, align: 'right', format: 'number' },
        { key: 'bookings', label: 'Bookings', sortable: true, align: 'right', format: 'number' },
        { key: 'conversion_percent', label: 'Conv %', sortable: true, align: 'right', format: 'percent' },
        { key: 'revenue', label: 'Commission', sortable: true, align: 'right', format: 'currency' },
      ];
      charts = [
        {
          type: 'bar',
          title: 'Top Partners by Bookings',
          value_label: 'Bookings',
          data: allRows.map((r) => ({ label: String(r.partner_name), value: Number(r.bookings) })),
        },
        {
          type: 'pie',
          title: 'Partner Category Mix',
          value_label: 'Bookings',
          data: [
            { label: 'Professional', value: scale(83) },
            { label: 'Individual', value: scale(19) },
          ],
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    case 'PARTNER_COMMISSION': {
      allRows = [
        { id: '10', partner_name: 'Sharma Properties', earned_amount: 130000, payable_amount: 130000, paid_amount: 0, clawback_amount: 0, status: 'payable' },
        { id: '11', partner_name: 'Royal Realty', earned_amount: 64000, payable_amount: 64000, paid_amount: 0, clawback_amount: 0, status: 'payable' },
        { id: '12', partner_name: 'Apex Brokers', earned_amount: 215000, payable_amount: 0, paid_amount: 215000, clawback_amount: 12000, status: 'paid' },
      ].filter((r) =>
        params.persona.role === 'partner' && params.persona.partner_id
          ? Number(r.id) === params.persona.partner_id
          : true,
      );
      summary = [
        { label: 'Total Earned', value: formatINR(allRows.reduce((s, r) => s + Number(r.earned_amount), 0)) },
        { label: 'Payable', value: formatINR(allRows.reduce((s, r) => s + Number(r.payable_amount), 0)) },
        { label: 'Paid', value: formatINR(allRows.reduce((s, r) => s + Number(r.paid_amount), 0)) },
        { label: 'Clawback', value: formatINR(allRows.reduce((s, r) => s + Number(r.clawback_amount), 0)) },
      ];
      columns = [
        { key: 'partner_name', label: 'Partner' },
        { key: 'earned_amount', label: 'Earned', sortable: true, align: 'right', format: 'currency' },
        { key: 'payable_amount', label: 'Payable', sortable: true, align: 'right', format: 'currency' },
        { key: 'paid_amount', label: 'Paid', sortable: true, align: 'right', format: 'currency' },
        { key: 'clawback_amount', label: 'Clawback', align: 'right', format: 'currency' },
        { key: 'status', label: 'Status', format: 'status' },
      ];
      charts = [
        {
          type: 'bar',
          title: 'Commission Earned by Partner',
          value_label: 'Earned (₹)',
          data: allRows.map((r) => ({ label: String(r.partner_name), value: Number(r.earned_amount) })),
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    case 'PARTNER_PAYOUT': {
      allRows = [
        { id: '1', payout_code: 'PAYOUT-2026-001', partner_name: 'Apex Brokers', total_payable: 215000, tds_deduction: 4300, net_amount: 210700, status: 'paid', payout_date: '2026-12-12' },
        { id: '2', payout_code: 'PAYOUT-2026-002', partner_name: 'Sharma Properties', total_payable: 130000, tds_deduction: 2600, net_amount: 127400, status: 'pending', payout_date: '2026-12-21' },
      ];
      summary = [
        { label: 'Total Paid', value: formatINR(210700) },
        { label: 'Pending', value: formatINR(127400) },
        { label: 'Payout Count', value: String(allRows.length) },
        { label: 'TDS Deducted', value: formatINR(6900) },
      ];
      columns = [
        { key: 'payout_code', label: 'Payout Code' },
        { key: 'partner_name', label: 'Partner' },
        { key: 'total_payable', label: 'Gross Payable', sortable: true, align: 'right', format: 'currency' },
        { key: 'tds_deduction', label: 'TDS', align: 'right', format: 'currency' },
        { key: 'net_amount', label: 'Net Paid', sortable: true, align: 'right', format: 'currency' },
        { key: 'status', label: 'Status', format: 'status' },
        { key: 'payout_date', label: 'Date', sortable: true, format: 'date' },
      ];
      charts = [
        {
          type: 'line',
          title: 'Monthly Payout Trend',
          value_label: 'Net Paid (₹)',
          data: [
            { label: 'Sep', value: 185000 },
            { label: 'Oct', value: 242000 },
            { label: 'Nov', value: 198000 },
            { label: 'Dec', value: 338100 },
          ],
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    case 'BUILDER_PERFORMANCE': {
      allRows = [
        { id: '1', builder_name: 'ABC Developers', builder_type: 'residential', projects: 5, bookings: scale(112), revenue: scale(1780000) },
        { id: '2', builder_name: 'XYZ Builders', builder_type: 'mixed', projects: 4, bookings: scale(86), revenue: scale(1340000) },
        { id: '3', builder_name: 'Crown Estates', builder_type: 'commercial', projects: 3, bookings: scale(48), revenue: scale(960000) },
      ];
      summary = [
        { label: 'Total Builders', value: String(allRows.length) },
        { label: 'Active Projects', value: '12' },
        { label: 'Verified Bookings', value: String(allRows.reduce((s, r) => s + Number(r.bookings), 0)) },
        { label: 'Builder Revenue', value: formatINR(allRows.reduce((s, r) => s + Number(r.revenue), 0)) },
      ];
      columns = [
        { key: 'builder_name', label: 'Builder', link_prefix: '/super-admin/builders', link_id_key: 'id' },
        { key: 'builder_type', label: 'Type', format: 'status' },
        { key: 'projects', label: 'Projects', sortable: true, align: 'right', format: 'number' },
        { key: 'bookings', label: 'Bookings', sortable: true, align: 'right', format: 'number' },
        { key: 'revenue', label: 'Commission Earned', sortable: true, align: 'right', format: 'currency' },
      ];
      charts = [
        {
          type: 'bar',
          title: 'Revenue by Builder',
          value_label: 'Revenue (₹)',
          data: allRows.map((r) => ({ label: String(r.builder_name), value: Number(r.revenue) })),
        },
        {
          type: 'pie',
          title: 'Mix by Property Type',
          value_label: 'Bookings',
          data: allRows.map((r) => ({ label: String(r.builder_type), value: Number(r.bookings) })),
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    case 'BUILDER_COMMISSION': {
      allRows = [
        { id: '50', builder_name: 'ABC Developers', project: 'Green Valley Residency', expected_amount: 178000, received_amount: 178000, pending_amount: 0, aging_days: 0, status: 'received' },
        { id: '51', builder_name: 'ABC Developers', project: 'Green Valley Residency', expected_amount: 256000, received_amount: 0, pending_amount: 256000, aging_days: 6, status: 'pending' },
        { id: '52', builder_name: 'XYZ Builders', project: 'Skyline Heights', expected_amount: 208000, received_amount: 100000, pending_amount: 108000, aging_days: 19, status: 'partial' },
      ].filter((r) =>
        params.persona.role === 'builder' && params.persona.builder_id
          ? r.builder_name === 'ABC Developers'
          : true,
      );
      summary = [
        { label: 'Receivable', value: formatINR(allRows.reduce((s, r) => s + Number(r.expected_amount), 0)) },
        { label: 'Received', value: formatINR(allRows.reduce((s, r) => s + Number(r.received_amount), 0)) },
        { label: 'Pending', value: formatINR(allRows.reduce((s, r) => s + Number(r.pending_amount), 0)) },
        { label: 'Avg Aging', value: '12.5 days' },
      ];
      columns = [
        { key: 'builder_name', label: 'Builder' },
        { key: 'project', label: 'Project' },
        { key: 'expected_amount', label: 'Receivable', sortable: true, align: 'right', format: 'currency' },
        { key: 'received_amount', label: 'Received', sortable: true, align: 'right', format: 'currency' },
        { key: 'pending_amount', label: 'Pending', sortable: true, align: 'right', format: 'currency' },
        { key: 'aging_days', label: 'Aging (d)', sortable: true, align: 'right', format: 'number' },
        { key: 'status', label: 'Status', format: 'status' },
      ];
      charts = [
        {
          type: 'bar',
          title: 'Pending Receivables by Builder',
          value_label: 'Pending (₹)',
          data: allRows.map((r) => ({ label: String(r.builder_name), value: Number(r.pending_amount) })),
        },
        {
          type: 'pie',
          title: 'Receivables by Status',
          value_label: 'Amount (₹)',
          data: [
            { label: 'Received', value: 278000 },
            { label: 'Pending', value: 364000 },
          ],
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    case 'PROJECT_PERFORMANCE': {
      allRows = [
        { id: '1', project_name: 'Green Valley Residency', city: 'Jaipur', builder: 'ABC Developers', leads: scale(1850), bookings: scale(124), units_sold: scale(118) },
        { id: '2', project_name: 'Skyline Heights', city: 'Delhi', builder: 'XYZ Builders', leads: scale(1420), bookings: scale(96), units_sold: scale(89) },
        { id: '3', project_name: 'Royal Enclave', city: 'Mumbai', builder: 'Crown Estates', leads: scale(980), bookings: scale(64), units_sold: scale(60) },
      ];
      summary = [
        { label: 'Projects', value: String(allRows.length) },
        { label: 'Total Leads', value: allRows.reduce((s, r) => s + Number(r.leads), 0).toLocaleString('en-IN') },
        { label: 'Bookings', value: String(allRows.reduce((s, r) => s + Number(r.bookings), 0)) },
        { label: 'Units Sold', value: String(allRows.reduce((s, r) => s + Number(r.units_sold), 0)) },
      ];
      columns = [
        { key: 'project_name', label: 'Project' },
        { key: 'city', label: 'City' },
        { key: 'builder', label: 'Builder' },
        { key: 'leads', label: 'Leads', sortable: true, align: 'right', format: 'number' },
        { key: 'bookings', label: 'Bookings', sortable: true, align: 'right', format: 'number' },
        { key: 'units_sold', label: 'Units Sold', sortable: true, align: 'right', format: 'number' },
      ];
      charts = [
        {
          type: 'bar',
          title: 'Bookings by Project',
          value_label: 'Bookings',
          data: allRows.map((r) => ({ label: String(r.project_name), value: Number(r.bookings) })),
        },
        {
          type: 'line',
          title: 'Monthly Units Sold',
          value_label: 'Units',
          data: [
            { label: 'Sep', value: scale(52) },
            { label: 'Oct', value: scale(64) },
            { label: 'Nov', value: scale(71) },
            { label: 'Dec', value: scale(80) },
          ],
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    case 'INVENTORY_STATUS': {
      allRows = [
        { id: '1', unit_code: 'A-101', project: 'Green Valley Residency', status: 'booked', price: 4450000 },
        { id: '2', unit_code: 'A-102', project: 'Green Valley Residency', status: 'available', price: 4550000 },
        { id: '3', unit_code: 'B-204', project: 'Skyline Heights', status: 'on_hold', price: 6200000 },
        { id: '4', unit_code: 'C-301', project: 'Royal Enclave', status: 'sold', price: 7800000 },
        { id: '5', unit_code: 'D-105', project: 'Green Valley Residency', status: 'blocked', price: 4100000 },
      ].filter((r) => !params.filters.status || r.status === params.filters.status);
      summary = [
        { label: 'Total Units', value: String(scale(420)) },
        { label: 'Available', value: String(scale(190)) },
        { label: 'On Hold / Booked', value: String(scale(98)) },
        { label: 'Sold', value: String(scale(116)) },
      ];
      columns = [
        { key: 'unit_code', label: 'Unit', sortable: true },
        { key: 'project', label: 'Project' },
        { key: 'status', label: 'Status', sortable: true, format: 'status' },
        { key: 'price', label: 'Price', sortable: true, align: 'right', format: 'currency' },
      ];
      charts = [
        {
          type: 'pie',
          title: 'Inventory Distribution',
          value_label: 'Units',
          data: [
            { label: 'Available', value: scale(190) },
            { label: 'Sold', value: scale(116) },
            { label: 'Booked', value: scale(70) },
            { label: 'On Hold', value: scale(28) },
            { label: 'Blocked', value: scale(16) },
          ],
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    case 'EMPLOYEE_PERFORMANCE': {
      allRows = [
        { id: '80', employee_name: 'Amit Kumar', role: 'Sales Executive', city: 'Jaipur', leads_handled: scale(92), site_visits: scale(65), bookings: scale(28), conversion_percent: 30.43 },
        { id: '70', employee_name: 'Rohan Patel', role: 'Sales Manager', city: 'Mumbai', leads_handled: scale(120), site_visits: scale(78), bookings: scale(34), conversion_percent: 28.33 },
        { id: '60', employee_name: 'Priya Singh', role: 'Call Center Executive', city: 'Pune', leads_handled: scale(180), site_visits: scale(45), bookings: scale(14), conversion_percent: 25.0 },
        { id: '50', employee_name: 'Neha Desai', role: 'Call Center Manager', city: 'Delhi', leads_handled: scale(210), site_visits: scale(60), bookings: scale(19), conversion_percent: 28.57 },
      ].filter((r) => !params.filters.role || r.role.toLowerCase().includes(params.filters.role.toLowerCase()));
      summary = [
        { label: 'Employees', value: String(allRows.length) },
        { label: 'Top Performer', value: 'Rohan Patel' },
        { label: 'Total Visits', value: String(allRows.reduce((s, r) => s + Number(r.site_visits), 0)) },
        { label: 'Total Bookings', value: String(allRows.reduce((s, r) => s + Number(r.bookings), 0)) },
      ];
      columns = [
        { key: 'employee_name', label: 'Employee' },
        { key: 'role', label: 'Role' },
        { key: 'city', label: 'City' },
        { key: 'leads_handled', label: 'Leads Handled', sortable: true, align: 'right', format: 'number' },
        { key: 'site_visits', label: 'Site Visits', sortable: true, align: 'right', format: 'number' },
        { key: 'bookings', label: 'Bookings', sortable: true, align: 'right', format: 'number' },
        { key: 'conversion_percent', label: 'Conv %', sortable: true, align: 'right', format: 'percent' },
      ];
      charts = [
        {
          type: 'bar',
          title: 'Top Performers by Bookings',
          value_label: 'Bookings',
          data: allRows.map((r) => ({ label: String(r.employee_name), value: Number(r.bookings) })),
        },
        {
          type: 'line',
          title: 'Monthly Team Conversions',
          value_label: 'Conversions',
          data: [
            { label: 'Sep', value: scale(48) },
            { label: 'Oct', value: scale(62) },
            { label: 'Nov', value: scale(74) },
            { label: 'Dec', value: scale(95) },
          ],
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    case 'CITY_PERFORMANCE':
    case 'CITY_COMPARISON': {
      const cityMatrix = [
        { id: '1', city: 'Jaipur', leads: 1720, bookings: 112, revenue: 1620000, conversion_percent: 6.51 },
        { id: '2', city: 'Delhi', leads: 1490, bookings: 88, revenue: 1380000, conversion_percent: 5.91 },
        { id: '3', city: 'Mumbai', leads: 1180, bookings: 72, revenue: 1140000, conversion_percent: 6.1 },
        { id: '4', city: 'Pune', leads: 640, bookings: 32, revenue: 490000, conversion_percent: 5.0 },
        { id: '5', city: 'Ahmedabad', leads: 370, bookings: 16, revenue: 260000, conversion_percent: 4.32 },
      ].filter((r) => {
        if (params.persona.role === 'city_admin' && params.persona.city_id) {
          return Number(r.id) === params.persona.city_id;
        }
        if (params.reportCode === 'CITY_COMPARISON' && params.filters.cities.length > 0) {
          return params.filters.cities.includes(Number(r.id));
        }
        if (params.filters.city_id) {
          return Number(r.id) === params.filters.city_id;
        }
        return true;
      });
      summary = [
        { label: 'Cities', value: String(cityMatrix.length) },
        { label: 'Total Leads', value: cityMatrix.reduce((s, r) => s + r.leads, 0).toLocaleString('en-IN') },
        { label: 'Total Bookings', value: cityMatrix.reduce((s, r) => s + r.bookings, 0).toLocaleString('en-IN') },
        { label: 'Total Revenue', value: formatINR(cityMatrix.reduce((s, r) => s + r.revenue, 0)) },
      ];
      columns = [
        { key: 'city', label: 'City' },
        { key: 'leads', label: 'Leads', sortable: true, align: 'right', format: 'number' },
        { key: 'bookings', label: 'Bookings', sortable: true, align: 'right', format: 'number' },
        { key: 'conversion_percent', label: 'Conv %', sortable: true, align: 'right', format: 'percent' },
        { key: 'revenue', label: 'Commission', sortable: true, align: 'right', format: 'currency' },
      ];
      allRows = cityMatrix;
      charts = [
        {
          type: 'bar',
          title: params.reportCode === 'CITY_COMPARISON' ? 'Side-by-Side City Bookings' : 'City-Wise Leads',
          value_label: params.reportCode === 'CITY_COMPARISON' ? 'Bookings' : 'Leads',
          data: cityMatrix.map((r) => ({
            label: r.city,
            value: params.reportCode === 'CITY_COMPARISON' ? r.bookings : r.leads,
          })),
        },
        {
          type: 'line',
          title: 'Revenue Comparison (₹)',
          value_label: 'Revenue (₹)',
          data: cityMatrix.map((r) => ({ label: r.city, value: r.revenue })),
        },
      ];
      exportEstimatedRows = allRows.length;
      break;
    }

    default:
      break;
  }

  const sorted = applySorting(allRows, sortBy, sortOrder);
  const start = (page - 1) * perPage;
  const paged = sorted.slice(start, start + perPage);
  const totalPages = Math.max(1, Math.ceil(sorted.length / perPage));

  return {
    report_code: def.code,
    report_name: def.name,
    summary,
    charts,
    columns,
    rows: paged,
    total_rows: sorted.length,
    export_estimated_rows: exportEstimatedRows,
    page,
    per_page: perPage,
    total_pages: totalPages,
    generated_at: new Date().toISOString(),
    cache: {
      source: def.cache_source,
      ttl_seconds: def.cache_ttl_seconds,
      hit: Boolean(params.cacheHit && def.cache_ttl_seconds > 0),
    },
  };
}
