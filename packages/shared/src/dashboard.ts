/**
 * Shared Super Admin Dashboard contracts, constants, and pure calculation helpers.
 * Single source of truth consumed by both `@real-estate/api` and `@real-estate/web`.
 */

import type { DropdownOption } from './types/common.js';

export const DASHBOARD_MAX_DATE_RANGE_DAYS = 730;

export const DASHBOARD_LEAD_SOURCES = [
  'partner',
  'customer_portal',
  'marketing',
  'walk_in',
  'company_customer',
] as const;

export type DashboardLeadSource = (typeof DASHBOARD_LEAD_SOURCES)[number];

export type DashboardDateRangePreset =
  | 'today'
  | 'week'
  | 'month'
  | 'quarter'
  | 'year'
  | 'custom';

export const DASHBOARD_CACHE_TTL = {
  FILTER_OPTIONS: 60,
  SUMMARY: 60,
  LEAD_FUNNEL: 60,
  COMMISSION: 60,
  FINANCE: 300,
  CITY_PERFORMANCE: 300,
  TOP_PARTNERS: 300,
  EMPLOYEE_PERFORMANCE: 300,
  ACTIVITY_FEED: 30,
  ALERTS: 60,
} as const;

export const DASHBOARD_DATE_RANGE_OPTIONS: DropdownOption<DashboardDateRangePreset>[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
  { value: 'quarter', label: 'This Quarter' },
  { value: 'year', label: 'This Year' },
  { value: 'custom', label: 'Custom Range' },
];

export const DASHBOARD_LEAD_SOURCE_OPTIONS: DropdownOption<DashboardLeadSource>[] = [
  { value: 'partner', label: 'Partner' },
  { value: 'customer_portal', label: 'Customer Portal' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'walk_in', label: 'Walk-in' },
  { value: 'company_customer', label: 'Company Customer' },
];

export interface DashboardProjectFilterOption extends DropdownOption<string> {
  builderId: string;
  cityId: string;
}

export interface DashboardFilterOptionsResponse {
  dateRanges: DropdownOption<DashboardDateRangePreset>[];
  cities: DropdownOption<string>[];
  builders: DropdownOption<string>[];
  projects: DashboardProjectFilterOption[];
  sources: DropdownOption<DashboardLeadSource>[];
}

export interface DashboardAppliedFilters {
  from: string;
  to: string;
  city_id: number[] | null;
  builder_id: number[] | null;
  project_id: number[] | null;
  source: DashboardLeadSource[] | null;
  previous_period: {
    from: string;
    to: string;
  };
}

export interface DashboardKpiSummary {
  builders: {
    total: number;
    active: number;
    delta_percent: number | null;
  };
  projects: {
    total: number;
    published: number;
    draft: number;
    delta_percent: number | null;
  };
  partners: {
    total: number;
    approved: number;
    pending: number;
    delta_percent: number | null;
  };
  employees: {
    total: number;
    active: number;
    delta_percent: number | null;
  };
  customers: {
    total: number;
    new_this_period: number;
    delta_percent: number | null;
  };
}

export interface DashboardAlerts {
  projects_pending_approval: number;
  partners_pending_approval: number;
  builder_commission_pending: number;
  payouts_pending: number;
  sla_breached_leads: number;
}

export interface DashboardSummaryResponse {
  filters: DashboardAppliedFilters;
  kpi: DashboardKpiSummary;
  alerts: DashboardAlerts;
  generated_at: string;
  cache_ttl_seconds: number;
  refreshed_manually: boolean;
}

export interface DashboardLeadFunnelResponse {
  stages: {
    total_leads: number;
    assigned: number;
    interested: number;
    site_visit: number;
    booking: number;
    verified: number;
  };
  previous_period: {
    total_leads: number;
    assigned: number;
    interested: number;
    site_visit: number;
    booking: number;
    verified: number;
  };
  delta_percent: {
    total_leads: number | null;
    assigned: number | null;
    interested: number | null;
    site_visit: number | null;
    booking: number | null;
    verified: number | null;
  };
  conversion: {
    lead_to_booking_percent: number;
    lead_to_verified_percent: number;
    assigned_to_booking_percent: number;
  };
  generated_at: string;
}

export interface DashboardCommissionResponse {
  builder_commission: {
    received_total: number;
    pending_total: number;
    received_delta_percent: number | null;
  };
  partner_commission: {
    payable_total: number;
    paid_total: number;
    payable_delta_percent: number | null;
  };
  generated_at: string;
}

export interface DashboardFinanceResponse {
  income: number;
  expenses: number;
  profit: number;
  profit_percent: number;
  profit_delta_percent: number | null;
  generated_at: string;
}

export interface DashboardCityPerformanceRow {
  id: string;
  city: string;
  leads: number;
  site_visits: number;
  bookings: number;
  conversion: number;
  commission_received: number;
  partner_payable: number;
}

export interface DashboardCityPerformanceResponse {
  cities: DashboardCityPerformanceRow[];
  total_cities: number;
  generated_at: string;
}

export interface DashboardTopPartnerItem {
  id: string;
  name: string;
  city: string;
  bookings: number;
  commission: number;
}

export interface DashboardTopPartnersResponse {
  partners: DashboardTopPartnerItem[];
  generated_at: string;
}

export type DashboardEmployeeRoleLabel =
  | 'Sales Executive'
  | 'Sales Manager'
  | 'Call Center Executive'
  | 'Call Center Manager';

export interface DashboardEmployeePerformanceItem {
  id: string;
  name: string;
  role: DashboardEmployeeRoleLabel;
  city: string;
  bookings?: number;
  site_visits?: number;
  leads_handled?: number;
  conversions?: number;
}

export interface DashboardEmployeePerformanceResponse {
  employees: DashboardEmployeePerformanceItem[];
  generated_at: string;
}

export type DashboardActivityType =
  | 'partner_registered'
  | 'builder_onboarded'
  | 'project_approved'
  | 'booking_confirmed'
  | 'commission_received'
  | 'payout_approved';

export interface DashboardActivityFeedItem {
  id: string;
  type: DashboardActivityType;
  title: string;
  timestamp: string;
  link: string;
}

export interface DashboardActivityFeedResponse {
  events: DashboardActivityFeedItem[];
  generated_at: string;
}

export interface DashboardAlertsResponse {
  alerts: DashboardAlerts;
  generated_at: string;
}

function toUtcDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
}

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffCalendarDaysUtc(from: string, to: string): number {
  const msPerDay = 86_400_000;
  return Math.round((toUtcDate(to).getTime() - toUtcDate(from).getTime()) / msPerDay);
}

/**
 * Computes the immediately preceding period of identical calendar-day length.
 * Example: 2026-12-01..2026-12-31 (31 days) -> 2026-10-31..2026-11-30 (31 days).
 */
export function getDashboardPreviousPeriod(
  from: string,
  to: string,
): { from: string; to: string } {
  const spanDays = diffCalendarDaysUtc(from, to) + 1;
  const prevToDate = toUtcDate(from);
  prevToDate.setUTCDate(prevToDate.getUTCDate() - 1);
  const prevFromDate = new Date(prevToDate.getTime());
  prevFromDate.setUTCDate(prevFromDate.getUTCDate() - (spanDays - 1));
  return {
    from: formatUtcDate(prevFromDate),
    to: formatUtcDate(prevToDate),
  };
}

/**
 * Computes percentage change rounded to 2 decimal places.
 * Returns `null` when previous is 0 and current > 0 so UI displays "New".
 */
export function calcDashboardDelta(current: number, previous: number): number | null {
  if (previous === 0 && current === 0) return 0;
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 10_000) / 100;
}

export function calcDashboardPercent(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 10_000) / 100;
}

export function filterDashboardProjects(
  projects: DashboardProjectFilterOption[],
  cityIds: string[],
  builderIds: string[],
): DashboardProjectFilterOption[] {
  return projects.filter((project) => {
    const matchesCity = cityIds.length === 0 || cityIds.includes(project.cityId);
    const matchesBuilder = builderIds.length === 0 || builderIds.includes(project.builderId);
    return matchesCity && matchesBuilder;
  });
}

export function getCurrentMonthDateRange(now: Date = new Date()): { from: string; to: string } {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const start = new Date(Date.UTC(year, month, 1));
  const end = new Date(Date.UTC(year, month + 1, 0));
  return {
    from: formatUtcDate(start),
    to: formatUtcDate(end),
  };
}

// ---------------------------------------------------------------------------
// City Admin Dashboard Contracts (RESPONSIBILITY-CA-01)
// ---------------------------------------------------------------------------

export interface CityAdminDashboardCityInfo {
  id: number;
  name: string;
  state_code: string;
}

export interface CityAdminDashboardAppliedFilters {
  from: string;
  to: string;
  previous_period: {
    from: string;
    to: string;
  };
}

export interface CityAdminKpiMetric {
  total: number;
  previous_total: number;
  delta_percent: number | null;
}

export interface CityAdminKpiSummary {
  leads: CityAdminKpiMetric;
  site_visits: CityAdminKpiMetric;
  bookings: CityAdminKpiMetric;
  partners: CityAdminKpiMetric;
  customers: CityAdminKpiMetric;
}

export interface CityAdminCommissionResponse {
  builder_received: number;
  partner_payable: number;
  partner_paid: number;
  generated_at: string;
}

export interface CityAdminPendingActions {
  projects_pending_approval: number;
  inventory_pending_verification: number;
  bookings_pending_verification: number;
  duplicate_leads_pending: number;
  sla_breached_leads: number;
}

export interface CityAdminPendingActionsResponse {
  pending_actions: CityAdminPendingActions;
  generated_at: string;
}

export interface CityAdminProjectPerformanceItem {
  id: string;
  name: string;
  leads: number;
  bookings: number;
  conversion_percent: number;
}

export interface CityAdminProjectPerformanceResponse {
  projects: CityAdminProjectPerformanceItem[];
  total_count: number;
  generated_at: string;
}

export interface CityAdminDashboardSummaryResponse {
  city: CityAdminDashboardCityInfo;
  filters: CityAdminDashboardAppliedFilters;
  kpi: CityAdminKpiSummary;
  lead_funnel: {
    stages: DashboardLeadFunnelResponse['stages'];
    conversion: {
      lead_to_booking_percent: number;
      lead_to_verified_percent: number;
    };
  };
  commission: {
    builder_received: number;
    partner_payable: number;
    partner_paid: number;
  };
  pending_actions: CityAdminPendingActions;
  generated_at: string;
  cache_ttl_seconds: number;
  refreshed_manually: boolean;
}
