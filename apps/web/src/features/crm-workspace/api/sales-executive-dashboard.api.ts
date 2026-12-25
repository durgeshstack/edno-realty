import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export interface SeKpiMetric {
  total: number;
  previous_total: number;
  delta_percent: number | null;
}

export interface SeSummaryResponse {
  executive: { id: number; name: string; employee_code: string };
  city: { id: number; name: string; state_code: string | null };
  filters: {
    from: string;
    to: string;
    previous_period: { from: string; to: string };
  };
  kpi: {
    my_leads: SeKpiMetric;
    site_visits_scheduled: SeKpiMetric;
    site_visits_completed: SeKpiMetric;
    bookings_created: SeKpiMetric;
    bookings_confirmed: SeKpiMetric;
    revenue_confirmed: SeKpiMetric;
  };
  pending_actions: {
    today_site_visits: number;
    bookings_pending_crm: number;
    new_leads_first_contact: number;
    site_visits_today: number;
    bookings_in_progress: number;
    crm_verified: number;
  };
  generated_at: string;
  cache_ttl_seconds: number;
  refreshed_manually: boolean;
}

export interface SeTodaySiteVisitItem {
  id: number;
  site_visit_code: string;
  lead_id: number;
  lead_code: string;
  customer: { name: string; mobile: string };
  project: { id: number; name: string };
  scheduled_date: string;
  scheduled_time: string | null;
  visit_mode: string | null;
  status: string;
  hours_until_visit: number;
}

export interface SeUpcomingSiteVisitItem {
  id: number;
  site_visit_code: string;
  lead_id: number;
  lead_code: string;
  scheduled_date: string;
  scheduled_time: string | null;
  customer: { name: string };
  project: { id: number; name: string };
}

export interface SeNewLeadItem {
  lead_id: number;
  lead_code: string;
  source_display: string;
  customer: { name: string; mobile: string };
  project: { id: number; name: string } | null;
  assigned_at: string | null;
  notes: string | null;
}

export interface SeBookingInProgressItem {
  id: number;
  booking_code: string;
  status: string;
  status_display: string;
  customer: { name: string };
  project: { id: number; name: string };
  unit: { unit_number: string; unit_type: string | null };
  booking_date: string;
  total_value: number;
  agreement_value: number | null;
}

export interface SeStatusBreakdownResponse {
  total: number;
  breakdown: Record<string, number>;
}

export interface SePerformanceResponse {
  period: { from: string; to: string };
  leads_assigned: number;
  site_visits_scheduled: number;
  site_visits_completed: number;
  bookings_created: number;
  bookings_confirmed: number;
  revenue_confirmed: number;
  lead_to_booking_percent: number;
  site_visit_to_booking_percent: number;
  avg_booking_value: number;
}

export interface SeActivityEvent {
  type: string;
  icon: string;
  title: string;
  description: string;
  timestamp: string;
}

const BASE = '/crm/sales-executive/dashboard';

export const fetchSeSummary = async (params: {
  from: string;
  to: string;
  bypass_cache?: boolean;
}) =>
  (
    await apiClient.get<ApiSuccessResponse<SeSummaryResponse>>(`${BASE}/summary`, {
      params: { from: params.from, to: params.to, bypass_cache: params.bypass_cache ? 'true' : undefined },
    })
  ).data;

export const fetchSeTodaySiteVisits = async (bypassCache = false) =>
  (
    await apiClient.get<
      ApiSuccessResponse<{ total: number; site_visits: SeTodaySiteVisitItem[] }>
    >(`${BASE}/today-site-visits`, {
      params: bypassCache ? { bypass_cache: 'true' } : undefined,
    })
  ).data;

export const fetchSeUpcomingSiteVisits = async (bypassCache = false) =>
  (
    await apiClient.get<
      ApiSuccessResponse<{ total: number; site_visits: SeUpcomingSiteVisitItem[] }>
    >(`${BASE}/upcoming-site-visits`, {
      params: bypassCache ? { bypass_cache: 'true' } : undefined,
    })
  ).data;

export const fetchSeNewLeads = async (bypassCache = false) =>
  (
    await apiClient.get<ApiSuccessResponse<{ total: number; leads: SeNewLeadItem[] }>>(
      `${BASE}/new-leads`,
      { params: bypassCache ? { bypass_cache: 'true' } : undefined },
    )
  ).data;

export const fetchSeBookingsInProgress = async (bypassCache = false) =>
  (
    await apiClient.get<
      ApiSuccessResponse<{ total: number; bookings: SeBookingInProgressItem[] }>
    >(`${BASE}/bookings-in-progress`, {
      params: bypassCache ? { bypass_cache: 'true' } : undefined,
    })
  ).data;

export const fetchSeStatusBreakdown = async (bypassCache = false) =>
  (
    await apiClient.get<ApiSuccessResponse<SeStatusBreakdownResponse>>(
      `${BASE}/status-breakdown`,
      { params: bypassCache ? { bypass_cache: 'true' } : undefined },
    )
  ).data;

export const fetchSePerformance = async (params: {
  from: string;
  to: string;
  bypass_cache?: boolean;
}) =>
  (
    await apiClient.get<ApiSuccessResponse<SePerformanceResponse>>(`${BASE}/performance`, {
      params: { from: params.from, to: params.to, bypass_cache: params.bypass_cache ? 'true' : undefined },
    })
  ).data;

export const fetchSeActivityFeed = async (bypassCache = false) =>
  (
    await apiClient.get<ApiSuccessResponse<{ events: SeActivityEvent[] }>>(
      `${BASE}/activity-feed`,
      { params: bypassCache ? { bypass_cache: 'true' } : undefined },
    )
  ).data;

export const completeSeSiteVisit = async (
  siteVisitId: number,
  payload: {
    outcome: 'liked' | 'interested' | 'not_interested' | 'other';
    feedback: string;
    next_step: 'create_booking' | 'schedule_followup' | 'none';
  },
) =>
  (
    await apiClient.post<
      ApiSuccessResponse<{ id: number; site_visit_code: string; status: string; message: string }>
    >(`${BASE}/site-visits/${siteVisitId}/complete`, payload)
  ).data;
