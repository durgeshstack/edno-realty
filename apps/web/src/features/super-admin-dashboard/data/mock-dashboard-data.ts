import {
  differenceInCalendarDays,
  endOfMonth,
  endOfQuarter,
  endOfWeek,
  endOfYear,
  format,
  parseISO,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  startOfYear,
} from 'date-fns';
import { encodeRouteId } from '@/lib/url-id';
import type {
  DashboardFilterOptions,
  DashboardFiltersState,
  DateRangePreset,
  ProjectFilterOption,
  SuperAdminDashboardData,
} from '../types';

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-IN').format(value);
}

export function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatCompactINR(value: number): string {
  if (value >= 10000000) {
    return `₹${(value / 10000000).toFixed(2)} Cr`;
  }
  if (value >= 100000) {
    return `₹${(value / 100000).toFixed(1)} L`;
  }
  if (value >= 1000) {
    return `₹${(value / 1000).toFixed(0)}K`;
  }
  return `₹${value}`;
}

export function formatISTTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatRelativeTime(iso: string, nowMs: number = Date.now()): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr === 1 ? '' : 's'} ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 30) return `${diffDays} days ago`;
  return formatISTTimestamp(iso);
}

export function getDateRangeForPreset(
  preset: Exclude<DateRangePreset, 'custom'>,
  referenceDate: Date = new Date(),
): { from: string; to: string } {
  const fmt = (d: Date) => format(d, 'yyyy-MM-dd');
  switch (preset) {
    case 'today':
      return { from: fmt(referenceDate), to: fmt(referenceDate) };
    case 'week':
      return {
        from: fmt(startOfWeek(referenceDate, { weekStartsOn: 1 })),
        to: fmt(endOfWeek(referenceDate, { weekStartsOn: 1 })),
      };
    case 'month':
      return {
        from: fmt(startOfMonth(referenceDate)),
        to: fmt(endOfMonth(referenceDate)),
      };
    case 'quarter':
      return {
        from: fmt(startOfQuarter(referenceDate)),
        to: fmt(endOfQuarter(referenceDate)),
      };
    case 'year':
      return {
        from: fmt(startOfYear(referenceDate)),
        to: fmt(endOfYear(referenceDate)),
      };
  }
}

export function detectPresetFromDates(from: string, to: string): DateRangePreset {
  const presets: Array<Exclude<DateRangePreset, 'custom'>> = [
    'today',
    'week',
    'month',
    'quarter',
    'year',
  ];
  for (const preset of presets) {
    const range = getDateRangeForPreset(preset);
    if (range.from === from && range.to === to) {
      return preset;
    }
  }
  return 'custom';
}

export const DASHBOARD_FILTER_OPTIONS: DashboardFilterOptions = {
  dateRanges: [
    { value: 'today', label: 'Today' },
    { value: 'week', label: 'This Week' },
    { value: 'month', label: 'This Month' },
    { value: 'quarter', label: 'This Quarter' },
    { value: 'year', label: 'This Year' },
    { value: 'custom', label: 'Custom Range' },
  ],
  cities: [
    { value: '1', label: 'Ahmedabad' },
    { value: '2', label: 'Pune' },
    { value: '3', label: 'Mumbai' },
    { value: '4', label: 'Surat' },
    { value: '5', label: 'Bengaluru' },
  ],
  builders: [
    { value: '1', label: 'Prestige Group' },
    { value: '2', label: 'Lodha Developers' },
    { value: '3', label: 'Godrej Properties' },
    { value: '4', label: 'Shivalik Group' },
    { value: '5', label: 'Green Valley Realty' },
  ],
  projects: [
    { value: '101', label: 'Green Valley Heights', builderId: '5', cityId: '1' },
    { value: '102', label: 'Shivalik Harmony', builderId: '4', cityId: '1' },
    { value: '103', label: 'Skyline Residency', builderId: '3', cityId: '2' },
    { value: '104', label: 'Prestige Parkview', builderId: '1', cityId: '2' },
    { value: '105', label: 'Lodha Aura Grand', builderId: '2', cityId: '3' },
    { value: '106', label: 'Godrej Emerald Enclave', builderId: '3', cityId: '3' },
    { value: '107', label: 'Shivalik Horizon Towers', builderId: '4', cityId: '4' },
    { value: '108', label: 'Green Valley Greens', builderId: '5', cityId: '4' },
    { value: '109', label: 'Prestige Tech Vista', builderId: '1', cityId: '5' },
    { value: '110', label: 'Lodha Sovereign Square', builderId: '2', cityId: '5' },
  ],
  sources: [
    { value: 'partner', label: 'Partner' },
    { value: 'customer_portal', label: 'Customer Portal' },
    { value: 'marketing', label: 'Marketing' },
    { value: 'walk_in', label: 'Walk-in' },
    { value: 'company_customer', label: 'Company Customer' },
  ],
};

export function getCascadedProjects(
  cityIds: string[],
  builderIds: string[],
): ProjectFilterOption[] {
  return DASHBOARD_FILTER_OPTIONS.projects.filter((project) => {
    const matchesCity = cityIds.length === 0 || cityIds.includes(project.cityId);
    const matchesBuilder = builderIds.length === 0 || builderIds.includes(project.builderId);
    return matchesCity && matchesBuilder;
  });
}

export const MOCK_SUPER_ADMIN_DASHBOARD: SuperAdminDashboardData = {
  kpiSummary: {
    builders: { total: 12, active: 12, delta_percent: 9.09 },
    projects: { total: 45, published: 42, draft: 3, delta_percent: 13.51 },
    partners: { total: 30, approved: 28, pending: 2, delta_percent: -3.45 },
    employees: { total: 85, active: 82, delta_percent: 2.5 },
    customers: { total: 1250, new_this_period: 150, delta_percent: 13.64 },
  },
  leadFunnel: {
    stages: {
      total_leads: 5400,
      assigned: 4800,
      interested: 2100,
      site_visit: 800,
      booking: 320,
      verified: 280,
    },
    delta_percent: {
      total_leads: 10.2,
      assigned: 11.63,
      interested: 13.51,
      site_visit: 14.29,
      booking: 10.34,
      verified: 12.0,
    },
    conversion: {
      lead_to_booking_percent: 5.93,
      lead_to_verified_percent: 5.19,
      assigned_to_booking_percent: 6.67,
    },
  },
  commission: {
    builder_commission: {
      received_total: 4500000,
      pending_total: 850000,
      received_delta_percent: 14.2,
    },
    partner_commission: {
      payable_total: 1800000,
      paid_total: 2200000,
      payable_delta_percent: -4.5,
    },
  },
  finance: {
    income: 4500000,
    expenses: 3300000,
    profit: 1200000,
    profit_percent: 26.67,
    profit_delta_percent: 18.4,
  },
  cityPerformance: [
    {
      id: '1',
      city: 'Ahmedabad',
      leads: 1620,
      site_visits: 248,
      bookings: 104,
      conversion: 6.42,
      commission_received: 1420000,
      partner_payable: 560000,
    },
    {
      id: '2',
      city: 'Pune',
      leads: 1280,
      site_visits: 196,
      bookings: 82,
      conversion: 6.41,
      commission_received: 1180000,
      partner_payable: 470000,
    },
    {
      id: '3',
      city: 'Mumbai',
      leads: 1100,
      site_visits: 162,
      bookings: 61,
      conversion: 5.55,
      commission_received: 980000,
      partner_payable: 390000,
    },
    {
      id: '4',
      city: 'Surat',
      leads: 820,
      site_visits: 118,
      bookings: 45,
      conversion: 5.49,
      commission_received: 560000,
      partner_payable: 230000,
    },
    {
      id: '5',
      city: 'Bengaluru',
      leads: 580,
      site_visits: 76,
      bookings: 28,
      conversion: 4.83,
      commission_received: 360000,
      partner_payable: 150000,
    },
  ],
  topPartners: [
    { id: '123', name: 'Sharma Properties', city: 'Ahmedabad', bookings: 45, commission: 540000 },
    { id: '124', name: 'Royal Realty', city: 'Pune', bookings: 38, commission: 456000 },
    { id: '125', name: 'UrbanNest Advisors', city: 'Mumbai', bookings: 36, commission: 432000 },
    { id: '126', name: 'Horizon Homes', city: 'Surat', bookings: 29, commission: 348000 },
    { id: '127', name: 'PrimeKey Realtors', city: 'Ahmedabad', bookings: 24, commission: 288000 },
    { id: '128', name: 'Crestline Brokers', city: 'Bengaluru', bookings: 21, commission: 252000 },
    { id: '129', name: 'Metro Estates', city: 'Pune', bookings: 18, commission: 216000 },
    { id: '130', name: 'Nova Property Hub', city: 'Mumbai', bookings: 15, commission: 180000 },
    { id: '131', name: 'Skyline Associates', city: 'Surat', bookings: 12, commission: 144000 },
    { id: '132', name: 'Landmark Ventures', city: 'Ahmedabad', bookings: 10, commission: 120000 },
  ],
  employeePerformance: [
    {
      id: '456',
      name: 'Amit Kumar',
      role: 'Sales Executive',
      city: 'Ahmedabad',
      bookings: 28,
      site_visits: 65,
    },
    {
      id: '457',
      name: 'Priya Singh',
      role: 'Call Center Executive',
      city: 'Pune',
      leads_handled: 180,
      conversions: 45,
    },
    {
      id: '458',
      name: 'Rohan Patel',
      role: 'Sales Manager',
      city: 'Mumbai',
      bookings: 42,
      site_visits: 96,
    },
    {
      id: '459',
      name: 'Neha Desai',
      role: 'Call Center Manager',
      city: 'Surat',
      leads_handled: 320,
      conversions: 74,
    },
    {
      id: '460',
      name: 'Vikram Nair',
      role: 'Sales Executive',
      city: 'Bengaluru',
      bookings: 19,
      site_visits: 48,
    },
  ],
  recentActivity: [
    {
      id: 'a1',
      type: 'partner_registered',
      title: 'New partner registered: Sharma Properties',
      timestamp: '2026-12-20T10:30:00Z',
      link: `/super-admin/partners/${encodeRouteId(123)}`,
    },
    {
      id: 'a2',
      type: 'booking_confirmed',
      title: 'Booking confirmed: A-101, Green Valley',
      timestamp: '2026-12-20T10:25:00Z',
      link: `/super-admin/bookings/${encodeRouteId(456)}`,
    },
    {
      id: 'a3',
      type: 'commission_received',
      title: 'Builder commission received: ₹2,50,000',
      timestamp: '2026-12-20T10:15:00Z',
      link: '/super-admin/builder-commissions?status=received',
    },
    {
      id: 'a4',
      type: 'project_approved',
      title: 'Project approved: Skyline Residency',
      timestamp: '2026-12-20T09:50:00Z',
      link: `/super-admin/projects/${encodeRouteId(103)}`,
    },
    {
      id: 'a5',
      type: 'payout_approved',
      title: 'Partner payout approved: Royal Realty (₹1,80,000)',
      timestamp: '2026-12-20T09:20:00Z',
      link: '/super-admin/payouts',
    },
    {
      id: 'a6',
      type: 'builder_onboarded',
      title: 'New builder onboarded: Shivalik Group',
      timestamp: '2026-12-20T08:45:00Z',
      link: `/super-admin/builders/${encodeRouteId(4)}`,
    },
  ],
  alerts: {
    projects_pending_approval: 3,
    partners_pending_approval: 5,
    builder_commission_pending: 2,
    payouts_pending: 2,
    sla_breached_leads: 8,
  },
};

const CITY_ID_TO_NAME: Record<string, string> = {
  '1': 'Ahmedabad',
  '2': 'Pune',
  '3': 'Mumbai',
  '4': 'Surat',
  '5': 'Bengaluru',
};

const SOURCE_MULTIPLIER: Record<string, number> = {
  partner: 0.35,
  customer_portal: 0.25,
  marketing: 0.2,
  walk_in: 0.12,
  company_customer: 0.08,
};

function getDateScaleFactor(filters: DashboardFiltersState): number {
  if (filters.preset === 'month') return 1;
  if (filters.preset === 'today') return 0.08;
  if (filters.preset === 'week') return 0.28;
  if (filters.preset === 'quarter') return 2.8;
  if (filters.preset === 'year') return 11.4;
  try {
    const start = parseISO(filters.from);
    const end = parseISO(filters.to);
    const days = Math.max(1, differenceInCalendarDays(end, start) + 1);
    return Math.max(0.05, Math.min(12, days / 30));
  } catch {
    return 1;
  }
}

/**
 * Computes a filtered preview dataset across every dashboard widget.
 * Replace this call with TanStack Query (`useApiQuery`) when backend endpoints are ready.
 */
export function getFilteredDashboardData(
  filters: DashboardFiltersState,
): SuperAdminDashboardData {
  const base = MOCK_SUPER_ADMIN_DASHBOARD;

  const isDefaultState =
    filters.preset === 'month' &&
    filters.city.length === 0 &&
    filters.builder.length === 0 &&
    filters.project.length === 0 &&
    filters.source.length === 0;

  if (isDefaultState) {
    return base;
  }

  const selectedCityNames =
    filters.city.length > 0
      ? filters.city.map((id) => CITY_ID_TO_NAME[id]).filter((name): name is string => Boolean(name))
      : null;

  const dateScale = getDateScaleFactor(filters);
  const cityRatio =
    selectedCityNames && selectedCityNames.length > 0
      ? selectedCityNames.length / DASHBOARD_FILTER_OPTIONS.cities.length
      : 1;
  const builderRatio =
    filters.builder.length > 0
      ? filters.builder.length / DASHBOARD_FILTER_OPTIONS.builders.length
      : 1;
  const cascadedProjects = getCascadedProjects(filters.city, filters.builder);
  const projectRatio =
    filters.project.length > 0 && cascadedProjects.length > 0
      ? filters.project.length / Math.max(cascadedProjects.length, 1)
      : 1;
  const sourceRatio =
    filters.source.length > 0
      ? Math.min(
          1,
          filters.source.reduce((sum, src) => sum + (SOURCE_MULTIPLIER[src] ?? 0.2), 0),
        )
      : 1;

  const factor = Math.max(0.04, dateScale * cityRatio * builderRatio * projectRatio * sourceRatio);
  const entityFactor = Math.max(0.1, cityRatio * builderRatio * projectRatio);
  const scaleCount = (n: number, f = factor) => Math.max(0, Math.round(n * f));
  const pct = (num: number, den: number) => (den > 0 ? Number(((num / den) * 100).toFixed(2)) : 0);

  const cityPerformance = base.cityPerformance
    .filter((row) => !selectedCityNames || selectedCityNames.includes(row.city))
    .map((row) => {
      const cityLocalFactor = Math.max(0.04, dateScale * builderRatio * projectRatio * sourceRatio);
      const leads = scaleCount(row.leads, cityLocalFactor);
      const site_visits = Math.min(leads, scaleCount(row.site_visits, cityLocalFactor));
      const bookings = Math.min(site_visits, scaleCount(row.bookings, cityLocalFactor));
      return {
        ...row,
        leads,
        site_visits,
        bookings,
        conversion: pct(bookings, leads),
        commission_received: scaleCount(row.commission_received, cityLocalFactor),
        partner_payable: scaleCount(row.partner_payable, cityLocalFactor),
      };
    });

  const funnelStages = {
    total_leads: scaleCount(base.leadFunnel.stages.total_leads),
    assigned: scaleCount(base.leadFunnel.stages.assigned),
    interested: scaleCount(base.leadFunnel.stages.interested),
    site_visit: scaleCount(base.leadFunnel.stages.site_visit),
    booking: scaleCount(base.leadFunnel.stages.booking),
    verified: scaleCount(base.leadFunnel.stages.verified),
  };

  const income = scaleCount(base.finance.income);
  const expenses = scaleCount(base.finance.expenses);
  const profit = income - expenses;

  const kpiSummary = {
    builders: {
      total:
        filters.builder.length > 0
          ? filters.builder.length
          : Math.max(1, scaleCount(base.kpiSummary.builders.total, cityRatio)),
      active:
        filters.builder.length > 0
          ? filters.builder.length
          : Math.max(1, scaleCount(base.kpiSummary.builders.active, cityRatio)),
      delta_percent: base.kpiSummary.builders.delta_percent,
    },
    projects: {
      total:
        filters.project.length > 0
          ? filters.project.length
          : Math.min(
              cascadedProjects.length,
              Math.max(1, scaleCount(base.kpiSummary.projects.total, entityFactor)),
            ),
      published:
        filters.project.length > 0
          ? filters.project.length
          : Math.min(
              cascadedProjects.length,
              Math.max(1, scaleCount(base.kpiSummary.projects.published, entityFactor)),
            ),
      draft:
        filters.project.length > 0
          ? 0
          : Math.max(0, scaleCount(base.kpiSummary.projects.draft, entityFactor)),
      delta_percent: base.kpiSummary.projects.delta_percent,
    },
    partners: {
      total: Math.max(1, scaleCount(base.kpiSummary.partners.total, entityFactor)),
      approved: Math.max(1, scaleCount(base.kpiSummary.partners.approved, entityFactor)),
      pending: Math.max(0, scaleCount(base.kpiSummary.partners.pending, entityFactor)),
      delta_percent: base.kpiSummary.partners.delta_percent,
    },
    employees: {
      total: Math.max(1, scaleCount(base.kpiSummary.employees.total, entityFactor)),
      active: Math.max(1, scaleCount(base.kpiSummary.employees.active, entityFactor)),
      delta_percent: base.kpiSummary.employees.delta_percent,
    },
    customers: {
      total: scaleCount(base.kpiSummary.customers.total),
      new_this_period: scaleCount(base.kpiSummary.customers.new_this_period),
      delta_percent: base.kpiSummary.customers.delta_percent,
    },
  };

  const localFactor = Math.max(0.1, dateScale * builderRatio * projectRatio * sourceRatio);

  const topPartners = base.topPartners
    .filter((partner) => !selectedCityNames || selectedCityNames.includes(partner.city))
    .map((partner) => ({
      ...partner,
      bookings: scaleCount(partner.bookings, localFactor),
      commission: scaleCount(partner.commission, localFactor),
    }));

  const employeePerformance = base.employeePerformance
    .filter((emp) => !selectedCityNames || selectedCityNames.includes(emp.city))
    .map((emp) => ({
      ...emp,
      ...(emp.bookings !== undefined ? { bookings: scaleCount(emp.bookings, localFactor) } : {}),
      ...(emp.site_visits !== undefined
        ? { site_visits: scaleCount(emp.site_visits, localFactor) }
        : {}),
      ...(emp.leads_handled !== undefined
        ? { leads_handled: scaleCount(emp.leads_handled, localFactor) }
        : {}),
      ...(emp.conversions !== undefined
        ? { conversions: scaleCount(emp.conversions, localFactor) }
        : {}),
    }));

  return {
    ...base,
    kpiSummary,
    leadFunnel: {
      stages: funnelStages,
      delta_percent: base.leadFunnel.delta_percent,
      conversion: {
        lead_to_booking_percent: pct(funnelStages.booking, funnelStages.total_leads),
        lead_to_verified_percent: pct(funnelStages.verified, funnelStages.total_leads),
        assigned_to_booking_percent: pct(funnelStages.booking, funnelStages.assigned),
      },
    },
    commission: {
      builder_commission: {
        received_total: scaleCount(base.commission.builder_commission.received_total),
        pending_total: scaleCount(base.commission.builder_commission.pending_total),
        received_delta_percent: base.commission.builder_commission.received_delta_percent,
      },
      partner_commission: {
        payable_total: scaleCount(base.commission.partner_commission.payable_total),
        paid_total: scaleCount(base.commission.partner_commission.paid_total),
        payable_delta_percent: base.commission.partner_commission.payable_delta_percent,
      },
    },
    finance: {
      income,
      expenses,
      profit,
      profit_percent: pct(profit, income),
      profit_delta_percent: base.finance.profit_delta_percent,
    },
    cityPerformance,
    topPartners,
    employeePerformance,
  };
}
