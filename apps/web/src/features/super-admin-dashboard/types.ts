import type { DropdownOption } from '@real-estate/shared';

export type DateRangePreset = 'today' | 'week' | 'month' | 'quarter' | 'year' | 'custom';

export interface ProjectFilterOption extends DropdownOption<string> {
  builderId: string;
  cityId: string;
}

export interface DashboardFiltersState {
  preset: DateRangePreset;
  from: string;
  to: string;
  city: string[];
  builder: string[];
  project: string[];
  source: string[];
}

export interface DashboardFilterOptions {
  dateRanges: DropdownOption<DateRangePreset>[];
  cities: DropdownOption<string>[];
  builders: DropdownOption<string>[];
  projects: ProjectFilterOption[];
  sources: DropdownOption<string>[];
}

export interface KpiSummaryPayload {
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

export interface LeadFunnelPayload {
  stages: {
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
}

export interface CommissionSummaryPayload {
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
}

export interface FinanceSummaryPayload {
  income: number;
  expenses: number;
  profit: number;
  profit_percent: number;
  profit_delta_percent: number | null;
}

export interface CityPerformanceRow {
  id: string;
  city: string;
  leads: number;
  site_visits: number;
  bookings: number;
  conversion: number;
  commission_received: number;
  partner_payable: number;
}

export interface TopPartnerItem {
  id: string;
  name: string;
  city: string;
  bookings: number;
  commission: number;
}

export interface EmployeePerformanceItem {
  id: string;
  name: string;
  role: 'Sales Executive' | 'Sales Manager' | 'Call Center Executive' | 'Call Center Manager';
  city: string;
  bookings?: number;
  site_visits?: number;
  leads_handled?: number;
  conversions?: number;
}

export interface ActivityFeedItem {
  id: string;
  type:
    | 'partner_registered'
    | 'builder_onboarded'
    | 'project_approved'
    | 'booking_confirmed'
    | 'commission_received'
    | 'payout_approved';
  title: string;
  timestamp: string;
  link: string;
}

export interface AlertsPayload {
  projects_pending_approval: number;
  partners_pending_approval: number;
  builder_commission_pending: number;
  payouts_pending: number;
  sla_breached_leads: number;
}

export interface SuperAdminDashboardData {
  kpiSummary: KpiSummaryPayload;
  leadFunnel: LeadFunnelPayload;
  commission: CommissionSummaryPayload;
  finance: FinanceSummaryPayload;
  cityPerformance: CityPerformanceRow[];
  topPartners: TopPartnerItem[];
  employeePerformance: EmployeePerformanceItem[];
  recentActivity: ActivityFeedItem[];
  alerts: AlertsPayload;
}
