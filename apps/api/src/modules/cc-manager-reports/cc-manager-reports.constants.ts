export const CCM_REPORTS_MAX_DATE_DAYS = 730;
export const CCM_REPORTS_DEFAULT_LIMIT = 20;
export const CCM_REPORTS_MAX_LIMIT = 100;
export const CCM_REPORTS_EXPORT_MAX_ROWS = 100_000;
export const CCM_REPORTS_AT_RISK_MINUTES = 15;

export const CCM_REPORT_CODES = [
  'CC_LEAD_FUNNEL',
  'CC_LEAD_SOURCE',
  'CC_LEAD_DETAIL',
  'CC_TEAM_PERFORMANCE',
  'CC_EXECUTIVE_PERFORMANCE',
  'CC_DAILY_ACTIVITY',
  'CC_SLA_BREACH',
  'CC_FOLLOWUP_COMPLIANCE',
  'CC_CALL_ACTIVITY',
  'CC_CONVERSION_ANALYSIS',
] as const;

export type CcmReportCode = (typeof CCM_REPORT_CODES)[number];

export interface CcmReportMeta {
  code: CcmReportCode;
  slug: string;
  name: string;
  description: string;
  category: 'leads' | 'team' | 'sla_followup' | 'calls_conversion';
  supports_chart: boolean;
  chart_type: 'funnel' | 'pie' | 'bar' | 'line' | null;
  cache_ttl_seconds: number;
  requires_executive: boolean;
}

export const CCM_REPORT_CATALOG: CcmReportMeta[] = [
  {
    code: 'CC_LEAD_FUNNEL',
    slug: 'cc-lead-funnel',
    name: 'Call Center Lead Funnel',
    description: 'Stage-wise conversion across the call center queue with delta vs previous period.',
    category: 'leads',
    supports_chart: true,
    chart_type: 'funnel',
    cache_ttl_seconds: 60,
    requires_executive: false,
  },
  {
    code: 'CC_LEAD_SOURCE',
    slug: 'cc-lead-source',
    name: 'Call Center Lead Source',
    description: 'Source-wise lead volume, contacted count, and conversion rate.',
    category: 'leads',
    supports_chart: true,
    chart_type: 'pie',
    cache_ttl_seconds: 300,
    requires_executive: false,
  },
  {
    code: 'CC_LEAD_DETAIL',
    slug: 'cc-lead-detail',
    name: 'Call Center Lead Detail',
    description: 'Real-time paginated list of call center queue leads with SLA and follow-up status.',
    category: 'leads',
    supports_chart: false,
    chart_type: null,
    cache_ttl_seconds: 0,
    requires_executive: false,
  },
  {
    code: 'CC_TEAM_PERFORMANCE',
    slug: 'cc-team-performance',
    name: 'Team Performance Report',
    description: 'Executive-wise leads assigned, contacted, conversions, SLA breaches, and capacity.',
    category: 'team',
    supports_chart: true,
    chart_type: 'bar',
    cache_ttl_seconds: 300,
    requires_executive: false,
  },
  {
    code: 'CC_EXECUTIVE_PERFORMANCE',
    slug: 'cc-executive-performance',
    name: 'Executive Performance Report',
    description: 'Deep-dive daily trend and KPIs for a single team CC Executive.',
    category: 'team',
    supports_chart: true,
    chart_type: 'line',
    cache_ttl_seconds: 300,
    requires_executive: true,
  },
  {
    code: 'CC_DAILY_ACTIVITY',
    slug: 'cc-daily-activity',
    name: 'Daily Activity Report',
    description: 'Day-wise leads assigned, calls made, follow-ups completed, and conversions.',
    category: 'team',
    supports_chart: true,
    chart_type: 'line',
    cache_ttl_seconds: 300,
    requires_executive: false,
  },
  {
    code: 'CC_SLA_BREACH',
    slug: 'cc-sla-breach',
    name: 'SLA Breach Report',
    description: 'Breached, at-risk, and on-track leads with delay analysis.',
    category: 'sla_followup',
    supports_chart: true,
    chart_type: 'bar',
    cache_ttl_seconds: 300,
    requires_executive: false,
  },
  {
    code: 'CC_FOLLOWUP_COMPLIANCE',
    slug: 'cc-followup-compliance',
    name: 'Follow-up Compliance Report',
    description: 'Scheduled vs completed follow-ups, overdue count, and compliance percentage.',
    category: 'sla_followup',
    supports_chart: true,
    chart_type: 'bar',
    cache_ttl_seconds: 300,
    requires_executive: false,
  },
  {
    code: 'CC_CALL_ACTIVITY',
    slug: 'cc-call-activity',
    name: 'Call Activity Report',
    description: 'Calls logged, durations, directions, outcomes, and executive activity.',
    category: 'calls_conversion',
    supports_chart: true,
    chart_type: 'bar',
    cache_ttl_seconds: 300,
    requires_executive: false,
  },
  {
    code: 'CC_CONVERSION_ANALYSIS',
    slug: 'cc-conversion-analysis',
    name: 'Conversion Analysis Report',
    description: 'Executive-wise funnel from lead intake through site visit and booking.',
    category: 'calls_conversion',
    supports_chart: true,
    chart_type: 'funnel',
    cache_ttl_seconds: 300,
    requires_executive: false,
  },
];

export const CCM_REPORT_CATEGORIES = [
  { category: 'leads', label: 'Lead Reports' },
  { category: 'team', label: 'Team Reports' },
  { category: 'sla_followup', label: 'SLA & Follow-up Reports' },
  { category: 'calls_conversion', label: 'Calls & Conversion Reports' },
] as const;

export const CCM_CONTACTED_STATUSES = [
  'first_call_completed',
  'interested',
  'follow_up',
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'booking_verified',
] as const;

export const CCM_INTERESTED_STATUSES = [
  'interested',
  'follow_up',
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'booking_verified',
] as const;

export const CCM_SITE_VISIT_STATUSES = [
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'booking_verified',
] as const;

export const CCM_BOOKING_STATUSES = ['booking_completed', 'booking_verified'] as const;

export const CCM_TERMINAL_STATUSES = [
  'lost',
  'not_interested',
  'cancelled',
  'invalid',
  'booking_verified',
  'partner_paid',
] as const;
