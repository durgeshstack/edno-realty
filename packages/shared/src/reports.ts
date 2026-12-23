/**
 * Shared Reports Center Catalog, RBAC Matrix & Validation Helpers (Responsibility #14)
 *
 * Single source of truth for:
 * - Core 20 Phase 1 reports + 4 navigation shortcuts
 * - Role-based access matrix (`report.<code>.view`)
 * - Common & report-specific filter metadata
 * - Hybrid caching policy (db | cache | mv, TTL 0-300s)
 * - Date range (max 730 days / 2 years) & export limits (1,000 confirm / 100,000 hard max)
 */

export type ReportCategoryKey =
  | 'lead'
  | 'sales'
  | 'partner'
  | 'builder'
  | 'project'
  | 'employee'
  | 'city'
  | 'finance'
  | 'shortcuts';

export type ReportChartType = 'bar' | 'line' | 'pie' | 'funnel';

export type ReportExportFormat = 'pdf' | 'excel';

export type ReportCacheSource = 'db' | 'cache' | 'mv';

export type ReportFilterKey =
  | 'city_id'
  | 'builder_id'
  | 'project_id'
  | 'partner_id'
  | 'employee_id'
  | 'source'
  | 'campaign'
  | 'status'
  | 'category'
  | 'role'
  | 'severity'
  | 'type'
  | 'cities';

export type ReportCode =
  | 'LEAD_FUNNEL'
  | 'LEAD_SOURCE'
  | 'LEAD_DETAIL'
  | 'DUPLICATE_ANALYSIS'
  | 'SLA_BREACH'
  | 'SITE_VISIT'
  | 'BOOKING'
  | 'BOOKING_CANCELLATION'
  | 'PARTNER_PERFORMANCE'
  | 'PARTNER_COMMISSION'
  | 'PARTNER_PAYOUT'
  | 'BUILDER_PERFORMANCE'
  | 'BUILDER_COMMISSION'
  | 'PROJECT_PERFORMANCE'
  | 'INVENTORY_STATUS'
  | 'EMPLOYEE_PERFORMANCE'
  | 'CITY_PERFORMANCE'
  | 'CITY_COMPARISON'
  | 'TRIAL_BALANCE'
  | 'PROFIT_LOSS'
  | 'BALANCE_SHEET'
  | 'PARTY_LEDGER'
  | 'AUDIT_LOG'
  | 'EXPORT_HISTORY';

export interface ReportDefinition {
  code: ReportCode;
  slug: string;
  name: string;
  category: ReportCategoryKey;
  description: string;
  url: string;
  permission: string;
  icon: string;
  counted_in_core_20: boolean;
  linked: boolean;
  supports_chart: boolean;
  chart_types: ReportChartType[];
  supports_export: ReportExportFormat[];
  cache_source: ReportCacheSource;
  cache_ttl_seconds: number;
  filters: ReportFilterKey[];
  sortable_columns: string[];
  default_sort_by: string;
  default_sort_order: 'asc' | 'desc';
}

export interface ReportCategoryMeta {
  key: ReportCategoryKey;
  label: string;
  description: string;
}

export const MAX_REPORT_DATE_RANGE_DAYS = 730;
export const EXPORT_CONFIRM_THRESHOLD = 1000;
export const MAX_EXPORT_ROWS = 100000;
export const DEFAULT_REPORT_PAGE_SIZE = 20;
export const MAX_REPORT_PAGE_SIZE = 100;

export const REPORT_CATEGORIES: ReportCategoryMeta[] = [
  { key: 'lead', label: 'Lead Reports', description: 'Funnel, sources, details, duplicates, and SLA tracking' },
  { key: 'sales', label: 'Sales Reports', description: 'Site visits, bookings, and cancellation patterns' },
  { key: 'partner', label: 'Partner Reports', description: 'Partner conversion, commissions, and payouts' },
  { key: 'builder', label: 'Builder Reports', description: 'Builder performance and commission receivables' },
  { key: 'project', label: 'Project Reports', description: 'Project velocity and unit inventory breakdown' },
  { key: 'employee', label: 'Employee Reports', description: 'Call center and field sales performance' },
  { key: 'city', label: 'City Reports', description: 'City-level performance and side-by-side comparisons' },
  { key: 'finance', label: 'Financial Reports (Linked)', description: 'Opens directly in Finance & Accounting (#13)' },
  { key: 'shortcuts', label: 'Shortcuts', description: 'Accounting, audit trail, and export history' },
];

export const REPORT_CATALOG: ReportDefinition[] = [
  // 5.1 Lead Reports (5)
  {
    code: 'LEAD_FUNNEL',
    slug: 'lead-funnel',
    name: 'Lead Funnel Report',
    category: 'lead',
    description: 'Stage-wise lead to verified booking conversion flow',
    url: '/reports/lead-funnel',
    permission: 'report.LEAD_FUNNEL.view',
    icon: 'filter',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['funnel', 'bar'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'cache',
    cache_ttl_seconds: 60,
    filters: ['city_id', 'project_id', 'source'],
    sortable_columns: ['count', 'percent'],
    default_sort_by: 'count',
    default_sort_order: 'desc',
  },
  {
    code: 'LEAD_SOURCE',
    slug: 'lead-source',
    name: 'Lead Source Report',
    category: 'lead',
    description: 'Source-wise lead count and conversion rate',
    url: '/reports/lead-source',
    permission: 'report.LEAD_SOURCE.view',
    icon: 'trending-up',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['pie', 'bar'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'mv',
    cache_ttl_seconds: 300,
    filters: ['city_id', 'source', 'campaign'],
    sortable_columns: ['leads', 'conversions', 'conversion_percent'],
    default_sort_by: 'leads',
    default_sort_order: 'desc',
  },
  {
    code: 'LEAD_DETAIL',
    slug: 'lead-detail',
    name: 'Lead Detail Report',
    category: 'lead',
    description: 'Real-time paginated lead list with full attribution',
    url: '/reports/lead-detail',
    permission: 'report.LEAD_DETAIL.view',
    icon: 'list',
    counted_in_core_20: true,
    linked: false,
    supports_chart: false,
    chart_types: [],
    supports_export: ['pdf', 'excel'],
    cache_source: 'db',
    cache_ttl_seconds: 0,
    filters: ['city_id', 'project_id', 'status', 'source', 'employee_id', 'partner_id'],
    sortable_columns: ['created_at', 'lead_code', 'status'],
    default_sort_by: 'created_at',
    default_sort_order: 'desc',
  },
  {
    code: 'DUPLICATE_ANALYSIS',
    slug: 'duplicate-analysis',
    name: 'Duplicate Lead Analysis',
    category: 'lead',
    description: 'Duplicate lead counts, review outcomes, and merge breakdown',
    url: '/reports/duplicate-analysis',
    permission: 'report.DUPLICATE_ANALYSIS.view',
    icon: 'copy',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['pie', 'bar'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'cache',
    cache_ttl_seconds: 300,
    filters: ['city_id', 'project_id', 'status'],
    sortable_columns: ['detected_at', 'status'],
    default_sort_by: 'detected_at',
    default_sort_order: 'desc',
  },
  {
    code: 'SLA_BREACH',
    slug: 'sla-breach',
    name: 'SLA Breach Report',
    category: 'lead',
    description: 'Leads exceeding response SLA with severity & delay trends',
    url: '/reports/sla-breach',
    permission: 'report.SLA_BREACH.view',
    icon: 'alert-triangle',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['bar', 'line'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'cache',
    cache_ttl_seconds: 300,
    filters: ['city_id', 'employee_id', 'severity'],
    sortable_columns: ['delay_hours', 'severity', 'breached_at'],
    default_sort_by: 'delay_hours',
    default_sort_order: 'desc',
  },

  // 5.2 Sales Reports (3)
  {
    code: 'SITE_VISIT',
    slug: 'site-visit',
    name: 'Site Visit Report',
    category: 'sales',
    description: 'Scheduled vs completed visits, no-shows, and feedback score',
    url: '/reports/site-visit',
    permission: 'report.SITE_VISIT.view',
    icon: 'calendar',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['bar', 'line'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'cache',
    cache_ttl_seconds: 300,
    filters: ['city_id', 'project_id', 'employee_id', 'status'],
    sortable_columns: ['visit_date', 'status', 'feedback_score'],
    default_sort_by: 'visit_date',
    default_sort_order: 'desc',
  },
  {
    code: 'BOOKING',
    slug: 'booking',
    name: 'Booking Report',
    category: 'sales',
    description: 'Confirmed, pending, and cancelled bookings with agreement value',
    url: '/reports/booking',
    permission: 'report.BOOKING.view',
    icon: 'check-circle',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['bar', 'line'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'cache',
    cache_ttl_seconds: 300,
    filters: ['city_id', 'project_id', 'builder_id', 'partner_id', 'status'],
    sortable_columns: ['booking_date', 'agreement_value', 'status'],
    default_sort_by: 'booking_date',
    default_sort_order: 'desc',
  },
  {
    code: 'BOOKING_CANCELLATION',
    slug: 'booking-cancellation',
    name: 'Booking Cancellation Report',
    category: 'sales',
    description: 'Cancellation reasons, value lost, and monthly patterns',
    url: '/reports/booking-cancellation',
    permission: 'report.BOOKING_CANCELLATION.view',
    icon: 'x-circle',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['pie', 'bar'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'cache',
    cache_ttl_seconds: 300,
    filters: ['city_id', 'project_id', 'category'],
    sortable_columns: ['cancelled_at', 'agreement_value', 'category'],
    default_sort_by: 'cancelled_at',
    default_sort_order: 'desc',
  },

  // 5.3 Partner Reports (3)
  {
    code: 'PARTNER_PERFORMANCE',
    slug: 'partner-performance',
    name: 'Partner Performance',
    category: 'partner',
    description: 'Leads, bookings, and conversion ranked by channel partner',
    url: '/reports/partner-performance',
    permission: 'report.PARTNER_PERFORMANCE.view',
    icon: 'award',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['bar', 'pie'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'mv',
    cache_ttl_seconds: 300,
    filters: ['city_id', 'partner_id', 'category'],
    sortable_columns: ['bookings', 'leads', 'conversion_percent', 'revenue'],
    default_sort_by: 'bookings',
    default_sort_order: 'desc',
  },
  {
    code: 'PARTNER_COMMISSION',
    slug: 'partner-commission',
    name: 'Partner Commission',
    category: 'partner',
    description: 'Commission earned, payable, paid, and clawback totals',
    url: '/reports/partner-commission',
    permission: 'report.PARTNER_COMMISSION.view',
    icon: 'wallet',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['bar'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'cache',
    cache_ttl_seconds: 300,
    filters: ['partner_id', 'status'],
    sortable_columns: ['earned_amount', 'payable_amount', 'paid_amount'],
    default_sort_by: 'earned_amount',
    default_sort_order: 'desc',
  },
  {
    code: 'PARTNER_PAYOUT',
    slug: 'partner-payout',
    name: 'Partner Payout Report',
    category: 'partner',
    description: 'Payout history with clawback, TDS, and net disbursements',
    url: '/reports/partner-payout',
    permission: 'report.PARTNER_PAYOUT.view',
    icon: 'banknote',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['line', 'bar'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'cache',
    cache_ttl_seconds: 300,
    filters: ['partner_id', 'status'],
    sortable_columns: ['payout_date', 'net_amount', 'total_payable'],
    default_sort_by: 'payout_date',
    default_sort_order: 'desc',
  },

  // 5.4 Builder Reports (2)
  {
    code: 'BUILDER_PERFORMANCE',
    slug: 'builder-performance',
    name: 'Builder Performance',
    category: 'builder',
    description: 'Projects, verified bookings, and revenue per builder',
    url: '/reports/builder-performance',
    permission: 'report.BUILDER_PERFORMANCE.view',
    icon: 'building-2',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['bar', 'pie'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'cache',
    cache_ttl_seconds: 300,
    filters: ['city_id', 'builder_id', 'type'],
    sortable_columns: ['bookings', 'revenue', 'projects'],
    default_sort_by: 'revenue',
    default_sort_order: 'desc',
  },
  {
    code: 'BUILDER_COMMISSION',
    slug: 'builder-commission',
    name: 'Builder Commission Report',
    category: 'builder',
    description: 'Receivables, receipts, TDS, pending balance, and aging',
    url: '/reports/builder-commission',
    permission: 'report.BUILDER_COMMISSION.view',
    icon: 'receipt',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['bar', 'pie'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'cache',
    cache_ttl_seconds: 300,
    filters: ['builder_id', 'project_id', 'status'],
    sortable_columns: ['expected_amount', 'received_amount', 'pending_amount', 'aging_days'],
    default_sort_by: 'pending_amount',
    default_sort_order: 'desc',
  },

  // 5.5 Project Reports (2)
  {
    code: 'PROJECT_PERFORMANCE',
    slug: 'project-performance',
    name: 'Project Performance',
    category: 'project',
    description: 'Leads, bookings, and unit sell-through across projects',
    url: '/reports/project-performance',
    permission: 'report.PROJECT_PERFORMANCE.view',
    icon: 'folder-kanban',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['bar', 'line'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'cache',
    cache_ttl_seconds: 300,
    filters: ['city_id', 'builder_id', 'project_id', 'type'],
    sortable_columns: ['leads', 'bookings', 'units_sold'],
    default_sort_by: 'bookings',
    default_sort_order: 'desc',
  },
  {
    code: 'INVENTORY_STATUS',
    slug: 'inventory-status',
    name: 'Inventory Status Report',
    category: 'project',
    description: 'Live unit distribution: available, on hold, booked, sold, blocked',
    url: '/reports/inventory-status',
    permission: 'report.INVENTORY_STATUS.view',
    icon: 'package',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['pie', 'bar'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'cache',
    cache_ttl_seconds: 300,
    filters: ['city_id', 'builder_id', 'project_id', 'status'],
    sortable_columns: ['unit_code', 'price', 'status'],
    default_sort_by: 'unit_code',
    default_sort_order: 'asc',
  },

  // 5.6 Employee Reports (1)
  {
    code: 'EMPLOYEE_PERFORMANCE',
    slug: 'employee-performance',
    name: 'Employee Performance',
    category: 'employee',
    description: 'Call Center qualifications and Field Sales closures',
    url: '/reports/employee-performance',
    permission: 'report.EMPLOYEE_PERFORMANCE.view',
    icon: 'users',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['bar', 'line'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'mv',
    cache_ttl_seconds: 300,
    filters: ['city_id', 'role', 'employee_id'],
    sortable_columns: ['leads_handled', 'site_visits', 'bookings', 'conversion_percent'],
    default_sort_by: 'bookings',
    default_sort_order: 'desc',
  },

  // 5.7 City Reports (2)
  {
    code: 'CITY_PERFORMANCE',
    slug: 'city-performance',
    name: 'City Performance',
    category: 'city',
    description: 'City-level leads, bookings, commission, and conversion',
    url: '/reports/city-performance',
    permission: 'report.CITY_PERFORMANCE.view',
    icon: 'map-pin',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['bar', 'line'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'mv',
    cache_ttl_seconds: 300,
    filters: ['city_id'],
    sortable_columns: ['leads', 'bookings', 'revenue', 'conversion_percent'],
    default_sort_by: 'leads',
    default_sort_order: 'desc',
  },
  {
    code: 'CITY_COMPARISON',
    slug: 'city-comparison',
    name: 'City Comparison',
    category: 'city',
    description: 'Side-by-side comparison matrix for 2 to 5 cities',
    url: '/reports/city-comparison',
    permission: 'report.CITY_COMPARISON.view',
    icon: 'git-compare',
    counted_in_core_20: true,
    linked: false,
    supports_chart: true,
    chart_types: ['bar', 'line'],
    supports_export: ['pdf', 'excel'],
    cache_source: 'cache',
    cache_ttl_seconds: 300,
    filters: ['cities'],
    sortable_columns: ['leads', 'bookings', 'revenue', 'conversion_percent'],
    default_sort_by: 'revenue',
    default_sort_order: 'desc',
  },

  // 5.8 Financial Reports (Linked — 2 counted in core 20)
  {
    code: 'TRIAL_BALANCE',
    slug: 'trial-balance',
    name: 'Trial Balance',
    category: 'finance',
    description: 'Linked to Finance & Accounting (#13) — debit/credit totals',
    url: '/super-admin/finance/reports?tab=trial_balance',
    permission: 'report.TRIAL_BALANCE.view',
    icon: 'scale',
    counted_in_core_20: true,
    linked: true,
    supports_chart: false,
    chart_types: [],
    supports_export: [],
    cache_source: 'db',
    cache_ttl_seconds: 0,
    filters: [],
    sortable_columns: [],
    default_sort_by: 'account_code',
    default_sort_order: 'asc',
  },
  {
    code: 'PROFIT_LOSS',
    slug: 'profit-loss',
    name: 'Profit & Loss',
    category: 'finance',
    description: 'Linked to Finance & Accounting (#13) — income vs expenses',
    url: '/super-admin/finance/reports?tab=pnl',
    permission: 'report.PROFIT_LOSS.view',
    icon: 'bar-chart-3',
    counted_in_core_20: true,
    linked: true,
    supports_chart: false,
    chart_types: [],
    supports_export: [],
    cache_source: 'db',
    cache_ttl_seconds: 0,
    filters: [],
    sortable_columns: [],
    default_sort_by: 'account_code',
    default_sort_order: 'asc',
  },

  // 5.9 Additional Shortcuts (not counted in core 20)
  {
    code: 'BALANCE_SHEET',
    slug: 'balance-sheet',
    name: 'Balance Sheet',
    category: 'shortcuts',
    description: 'Assets = Liabilities + Equity snapshot in Finance menu',
    url: '/super-admin/finance/reports?tab=balance_sheet',
    permission: 'report.BALANCE_SHEET.view',
    icon: 'landmark',
    counted_in_core_20: false,
    linked: true,
    supports_chart: false,
    chart_types: [],
    supports_export: [],
    cache_source: 'db',
    cache_ttl_seconds: 0,
    filters: [],
    sortable_columns: [],
    default_sort_by: 'account_code',
    default_sort_order: 'asc',
  },
  {
    code: 'PARTY_LEDGER',
    slug: 'party-ledger',
    name: 'Party Ledger',
    category: 'shortcuts',
    description: 'Builder and partner sub-ledger statements in Finance menu',
    url: '/super-admin/finance/reports?tab=party_ledger',
    permission: 'report.PARTY_LEDGER.view',
    icon: 'book-open',
    counted_in_core_20: false,
    linked: true,
    supports_chart: false,
    chart_types: [],
    supports_export: [],
    cache_source: 'db',
    cache_ttl_seconds: 0,
    filters: [],
    sortable_columns: [],
    default_sort_by: 'transaction_date',
    default_sort_order: 'asc',
  },
  {
    code: 'AUDIT_LOG',
    slug: 'audit-log',
    name: 'Audit Log',
    category: 'shortcuts',
    description: 'Platform-wide immutable security & change audit log',
    url: '/admin/audit-logs',
    permission: 'audit.view',
    icon: 'scroll-text',
    counted_in_core_20: false,
    linked: true,
    supports_chart: false,
    chart_types: [],
    supports_export: [],
    cache_source: 'db',
    cache_ttl_seconds: 0,
    filters: [],
    sortable_columns: [],
    default_sort_by: 'created_at',
    default_sort_order: 'desc',
  },
  {
    code: 'EXPORT_HISTORY',
    slug: 'export-history',
    name: 'Export History',
    category: 'shortcuts',
    description: 'Track PDF and Excel report exports across users',
    url: '/admin/export-history',
    permission: 'report.EXPORT_HISTORY.view',
    icon: 'history',
    counted_in_core_20: false,
    linked: true,
    supports_chart: false,
    chart_types: [],
    supports_export: [],
    cache_source: 'db',
    cache_ttl_seconds: 0,
    filters: [],
    sortable_columns: [],
    default_sort_by: 'created_at',
    default_sort_order: 'desc',
  },
];

/**
 * Default role-to-report matrix used when a role only holds broad `report.view`
 * (legacy Responsibility #4 seed) instead of granular `report.<code>.view` grants.
 */
export const DEFAULT_ROLE_REPORT_MATRIX: Record<string, ReportCode[]> = {
  super_admin: REPORT_CATALOG.map((r) => r.code),
  city_admin: [
    'LEAD_FUNNEL',
    'LEAD_SOURCE',
    'LEAD_DETAIL',
    'DUPLICATE_ANALYSIS',
    'SLA_BREACH',
    'SITE_VISIT',
    'BOOKING',
    'BOOKING_CANCELLATION',
    'PARTNER_PERFORMANCE',
    'PARTNER_COMMISSION',
    'PARTNER_PAYOUT',
    'BUILDER_PERFORMANCE',
    'BUILDER_COMMISSION',
    'PROJECT_PERFORMANCE',
    'INVENTORY_STATUS',
    'EMPLOYEE_PERFORMANCE',
    'CITY_PERFORMANCE',
  ],
  accountant: [
    'BOOKING',
    'BOOKING_CANCELLATION',
    'PARTNER_COMMISSION',
    'PARTNER_PAYOUT',
    'BUILDER_COMMISSION',
    'TRIAL_BALANCE',
    'PROFIT_LOSS',
    'BALANCE_SHEET',
    'PARTY_LEDGER',
    'AUDIT_LOG',
    'EXPORT_HISTORY',
  ],
  marketing: [
    'LEAD_FUNNEL',
    'LEAD_SOURCE',
    'DUPLICATE_ANALYSIS',
    'CITY_PERFORMANCE',
    'CITY_COMPARISON',
    'EXPORT_HISTORY',
  ],
  sales_manager: [
    'LEAD_FUNNEL',
    'LEAD_DETAIL',
    'SLA_BREACH',
    'SITE_VISIT',
    'BOOKING',
    'INVENTORY_STATUS',
    'EMPLOYEE_PERFORMANCE',
    'EXPORT_HISTORY',
  ],
  call_center_manager: [
    'LEAD_FUNNEL',
    'LEAD_SOURCE',
    'LEAD_DETAIL',
    'DUPLICATE_ANALYSIS',
    'SLA_BREACH',
    'SITE_VISIT',
    'EMPLOYEE_PERFORMANCE',
    'EXPORT_HISTORY',
  ],
  partner: [
    'LEAD_FUNNEL',
    'BOOKING',
    'PARTNER_COMMISSION',
    'PARTNER_PAYOUT',
    'EXPORT_HISTORY',
  ],
  builder: [
    'BOOKING',
    'PROJECT_PERFORMANCE',
    'INVENTORY_STATUS',
    'BUILDER_COMMISSION',
    'EXPORT_HISTORY',
  ],
};

export interface ReportAccessUser {
  role: string;
  permissions?: readonly string[];
}

export function getReportByCode(code: string): ReportDefinition | undefined {
  const normalized = code.trim().toUpperCase();
  return REPORT_CATALOG.find((r) => r.code === normalized);
}

export function getReportBySlug(slug: string): ReportDefinition | undefined {
  const normalized = slug.trim().toLowerCase();
  return REPORT_CATALOG.find((r) => r.slug === normalized || r.code.toLowerCase() === normalized);
}

/**
 * Checks RBAC access for a report:
 * - Super Admin always allowed.
 * - Explicit granular permission (`report.<code>.view` or `audit.view`) takes priority.
 * - Falls back to DEFAULT_ROLE_REPORT_MATRIX when caller has broad `report.view`
 *   or no granular report permissions array was supplied.
 */
export function canAccessReport(reportCode: ReportCode, user: ReportAccessUser): boolean {
  if (user.role === 'super_admin') return true;
  const def = getReportByCode(reportCode);
  if (!def) return false;

  const perms = user.permissions;
  if (perms && perms.includes(def.permission)) return true;

  const roleDefaults = DEFAULT_ROLE_REPORT_MATRIX[user.role] ?? [];
  if (!perms || perms.includes('report.view')) {
    return roleDefaults.includes(reportCode);
  }
  return false;
}

export function getGroupedCatalogForUser(params: {
  user: ReportAccessUser;
  search?: string;
}): Array<ReportCategoryMeta & { reports: ReportDefinition[] }> {
  const q = params.search?.trim().toLowerCase() ?? '';
  const visible = REPORT_CATALOG.filter((report) => {
    if (!canAccessReport(report.code, params.user)) return false;
    if (!q) return true;
    return (
      report.name.toLowerCase().includes(q) ||
      report.code.toLowerCase().includes(q) ||
      report.description.toLowerCase().includes(q)
    );
  });

  return REPORT_CATEGORIES.map((meta) => ({
    ...meta,
    reports: visible.filter((r) => r.category === meta.key),
  })).filter((group) => group.reports.length > 0);
}

/**
 * Validates report date range (BR-2: from <= to and max 730 days / 2 years).
 */
export function validateReportDateRange(from: string, to: string): {
  valid: boolean;
  days: number;
  error?: string;
} {
  const fromDate = new Date(`${from}T00:00:00Z`);
  const toDate = new Date(`${to}T00:00:00Z`);
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
    return { valid: false, days: 0, error: 'Invalid date format. Use YYYY-MM-DD.' };
  }
  if (fromDate.getTime() > toDate.getTime()) {
    return { valid: false, days: 0, error: 'Start date must be on or before end date.' };
  }
  const days = Math.round((toDate.getTime() - fromDate.getTime()) / 86_400_000) + 1;
  if (days > MAX_REPORT_DATE_RANGE_DAYS) {
    return {
      valid: false,
      days,
      error: `Date range cannot exceed 2 years (${MAX_REPORT_DATE_RANGE_DAYS} days). Selected: ${days} days.`,
    };
  }
  return { valid: true, days };
}

/**
 * Builds spec-compliant export filename (BR-30): `{ReportName}_{YYYY-MM-DD}.{ext}`
 */
export function buildExportFileName(
  reportName: string,
  isoDate: string,
  format: ReportExportFormat,
): string {
  const safeBase = reportName.replace(/[^a-zA-Z0-9]+/g, '');
  const datePart = isoDate.slice(0, 10);
  const ext = format === 'pdf' ? 'pdf' : 'xlsx';
  return `${safeBase}_${datePart}.${ext}`;
}
