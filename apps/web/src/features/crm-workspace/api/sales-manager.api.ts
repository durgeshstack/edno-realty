import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

const SM_BASE = '/crm/sales-manager';

export interface SmDashboardFilters {
  projects: Array<{ id: number; name: string; builder_id: number | null }>;
  builders: Array<{ id: number; name: string }>;
  sources: Array<{ value: string; label: string }>;
}

export interface SmDashboardSummary {
  manager: { id: number; name: string; employee_code: string };
  city: { id: number; name: string; state_code: string | null };
  filters: {
    from: string;
    to: string;
    project_id: number | null;
    builder_id: number | null;
    source: string;
    previous_period: { from: string; to: string };
  };
  kpi: Record<
    | 'sales_leads'
    | 'site_visits_scheduled'
    | 'site_visits_completed'
    | 'bookings_created'
    | 'bookings_confirmed'
    | 'revenue_confirmed'
    | 'revenue_pipeline',
    { total: number; previous_total: number; delta_percent: number | null }
  >;
  conversion_ratios: {
    lead_to_visit_pct: number;
    visit_to_booking_pct: number;
    lead_to_booking_pct: number;
    booking_confirmation_pct: number;
  };
  commission_pipeline: {
    builder: {
      total_entries: number;
      expected_amount: number;
      received_amount: number;
      pending_amount: number;
      tds_deducted: number;
    };
    partner: {
      total_entries: number;
      calculated_amount: number;
      payable_amount: number;
      paid_amount: number;
      reversed_amount: number;
    };
  };
  pending_actions: {
    unassigned_sales_queue: number;
    today_site_visits: number;
    bookings_pending_crm: number;
    bookings_pending_builder: number;
    active_escalations: number;
    sla_breached: number;
    active_sales_execs: number;
    cancelled_bookings: number;
  };
  generated_at: string;
}

export interface SmLeadRow {
  id: number;
  lead_code: string;
  status: string;
  status_display: string;
  source_display: string;
  customer: { name: string; mobile: string };
  project: { id: number; name: string } | null;
  assigned_to: { id: number; employee_code: string; name: string } | null;
  sla: { status: string; deadline: string | null; breached: boolean };
  created_at: string;
}

export interface SmLeadDetail {
  id: number;
  lead_code: string;
  status: string;
  source_display: string;
  notes: string | null;
  customer: { id: number; name: string; mobile: string; email: string | null };
  project: { id: number; name: string; location: string | null; builder_name: string | null } | null;
  assigned_to: { id: number; employee_code: string; name: string } | null;
  calls: Array<{ id: number; status: string | null; content: string | null; duration_formatted: string | null; created_at: string | null }>;
  followups: Array<{ id: number; type: string | null; outcome: string | null; notes: string | null; next_followup_at: string | null; created_at: string | null }>;
  site_visits: Array<{ id: number; site_visit_code: string; scheduled_date: string; scheduled_time: string | null; status: string; feedback: string | null }>;
  bookings: Array<{ id: number; booking_code: string; status: string; booking_date: string; booking_amount: number; total_value: number; clawback_status: string | null }>;
  timeline: Array<{ from_status: string | null; to_status: string; notes: string | null; created_at: string | null }>;
  assignments: Array<{
    id: number;
    assignment_type: string;
    assigned_to_name: string;
    assigned_by_name: string;
    action_deadline: string | null;
    reassigned_at: string | null;
    reassign_reason: string | null;
    escalated_at: string | null;
    sla_breached: boolean;
    created_at: string | null;
  }>;
}

export interface SmTeamRow {
  id: number;
  employee_code: string;
  name: string;
  email: string;
  status: string;
  manager_id: number | null;
  is_direct_report: boolean;
  active_leads: number;
  total_leads: number;
  total_assignments: number;
  sla_breached_count: number;
  escalated_count: number;
  sla_adherence_pct: number;
  site_visits_total: number;
  site_visits_scheduled: number;
  site_visits_completed: number;
  sv_completion_pct: number;
  bookings_total: number;
  bookings_confirmed: number;
  visit_to_booking_pct: number;
  lead_to_booking_pct: number;
  revenue_confirmed: number;
  last_login_at: string | null;
  joined_at: string;
}

export interface SmSiteVisitRow {
  id: number;
  site_visit_code: string;
  scheduled_date: string;
  scheduled_time: string | null;
  status: string;
  visit_mode: string | null;
  reschedule_count: number;
  reschedule_reason: string | null;
  feedback: string | null;
  lead: { id: number; lead_code: string };
  customer: { name: string; mobile: string };
  project: { id: number; name: string };
  executive: { id: number; name: string } | null;
}

export interface SmBookingRow {
  id: number;
  booking_code: string;
  status: string;
  status_display: string;
  booking_date: string;
  booking_amount: number;
  total_value: number;
  agreement_value: number | null;
  builder_confirmed_at: string | null;
  crm_verified_at: string | null;
  crm_verified_by: number | null;
  crm_verified_by_name: string | null;
  clawback_status: string | null;
  customer: { name: string };
  project: { id: number; name: string };
  unit: { unit_number: string; unit_type: string | null; status: string | null };
  executive: { id: number; name: string } | null;
}

export interface SmBookingDetail {
  id: number;
  booking_code: string;
  status: string;
  status_display: string;
  booking_date: string;
  booking_amount: number;
  total_value: number;
  agreement_value: number | null;
  notes: string | null;
  builder_confirmed_at: string | null;
  builder_notes: string | null;
  builder_action_deadline: string | null;
  builder_rejection_reason: string | null;
  crm_verified_at: string | null;
  crm_verified_by: number | null;
  crm_verified_by_name: string | null;
  crm_rejection_reason: string | null;
  confirmed_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  clawback_status: string | null;
  commission_status: string | null;
  commission_amount: number | null;
  customer: { name: string; mobile: string };
  project: { name: string; builder_name: string | null };
  unit: { unit_number: string; unit_type: string | null; status: string | null };
  executive: { name: string };
  lead: { id: number; lead_code: string } | null;
  can_verify: boolean;
  can_reject: boolean;
  can_cancel: boolean;
  status_history: Array<{
    id: number;
    from_status: string | null;
    to_status: string;
    actor_type: string | null;
    actor_name: string | null;
    notes: string | null;
    created_at: string | null;
  }>;
}

export const fetchSmDashboardFilters = async () =>
  (await apiClient.get<ApiSuccessResponse<SmDashboardFilters>>(`${SM_BASE}/dashboard/filters`)).data;

export const fetchSmSummary = async (params: {
  from?: string;
  to?: string;
  project_id?: number;
  builder_id?: number;
  source?: string;
  bypass_cache?: boolean;
}) =>
  (await apiClient.get<ApiSuccessResponse<SmDashboardSummary>>(`${SM_BASE}/dashboard/summary`, { params })).data;

export const fetchSmFunnel = async () =>
  (await apiClient.get<ApiSuccessResponse<{ total: number; stages: Array<{ key: string; label: string; count: number }> }>>(`${SM_BASE}/dashboard/funnel`)).data;

export const fetchSmTeamSnapshot = async () =>
  (await apiClient.get<ApiSuccessResponse<{ executives: Array<{ id: number; employee_code: string; name: string; active_leads: number; sv_scheduled: number; sv_completed: number; bookings_created: number; bookings_confirmed: number; revenue_confirmed: number }> }>>(`${SM_BASE}/dashboard/team-snapshot`)).data;

export const fetchSmBookingsWatch = async () =>
  (await apiClient.get<ApiSuccessResponse<{ total: number; bookings: Array<{ id: number; booking_code: string; status: string; status_display: string; booking_date: string; total_value: number; clawback_status: string | null; customer_name: string; project_name: string; unit_number: string; executive_name: string }> }>>(`${SM_BASE}/dashboard/bookings-watch`)).data;

export const fetchSmLeads = async (params: Record<string, string | number | undefined>) =>
  (await apiClient.get<ApiSuccessResponse<{ data: SmLeadRow[]; kpis: { total: number; unassigned: number; assigned: number; sla_breached: number; in_site_visit: number; booked: number }; pagination: { current_page: number; per_page: number; total: number; total_pages: number } }>>(`${SM_BASE}/leads`, { params })).data;

export const fetchSmLeadDetail = async (id: number) =>
  (await apiClient.get<ApiSuccessResponse<SmLeadDetail>>(`${SM_BASE}/leads/${id}`)).data;

export const fetchSmTeamExecutives = async () =>
  (await apiClient.get<ApiSuccessResponse<{ executives: Array<{ id: number; employee_code: string; name: string; active_leads: number }> }>>(`${SM_BASE}/leads/team-executives`)).data;

export const autoAssignSmLeads = async () =>
  (await apiClient.post<ApiSuccessResponse<{ assigned_count: number; message: string }>>(`${SM_BASE}/leads/auto-assign`)).data;

export const assignSmLead = async (leadId: number, assignedTo: number, reason?: string) =>
  (await apiClient.patch<ApiSuccessResponse<{ id: number; message: string }>>(`${SM_BASE}/leads/${leadId}/assign`, { assigned_to: assignedTo, reason })).data;

export const reassignSmLead = async (leadId: number, assignedTo: number, reason: string) =>
  (await apiClient.patch<ApiSuccessResponse<{ id: number; message: string }>>(`${SM_BASE}/leads/${leadId}/reassign`, { assigned_to: assignedTo, reason })).data;

export const escalateSmLead = async (leadId: number, reason: string) =>
  (await apiClient.post<ApiSuccessResponse<{ id: number; message: string }>>(`${SM_BASE}/leads/${leadId}/escalate`, { reason })).data;

export const fetchSmTeam = async (scope: 'all' | 'direct' = 'all') =>
  (await apiClient.get<ApiSuccessResponse<{ executives: SmTeamRow[]; total: number; summary: { direct_reports: number; total_active_leads: number; avg_sla_adherence_pct: number; total_revenue_confirmed: number } }>>(`${SM_BASE}/team`, { params: { scope } })).data;

export const fetchSmSiteVisits = async (params: Record<string, string | number | boolean | undefined>) =>
  (await apiClient.get<ApiSuccessResponse<{ data: SmSiteVisitRow[]; kpis: { total: number; requested_count: number; scheduled: number; completed: number; cancelled: number; today_count: number; rescheduled_count: number; feedback_pending_count: number }; pagination: { current_page: number; per_page: number; total: number; total_pages: number } }>>(`${SM_BASE}/site-visits`, { params })).data;

export const approveSmSiteVisit = async (
  id: number,
  payload: { assigned_sales_executive: number; scheduled_date?: string; scheduled_time?: string; notes?: string },
) =>
  (await apiClient.post<ApiSuccessResponse<{ id: number; status: string; message: string }>>(`${SM_BASE}/site-visits/${id}/approve`, payload)).data;

export const cancelSmSiteVisit = async (id: number, reason: string) =>
  (await apiClient.post<ApiSuccessResponse<{ id: number; message: string }>>(`${SM_BASE}/site-visits/${id}/cancel`, { reason })).data;

export const fetchSmBookings = async (params: Record<string, string | number | undefined>) =>
  (await apiClient.get<ApiSuccessResponse<{ data: SmBookingRow[]; kpis: { total: number; pending_builder: number; pending_crm: number; confirmed: number; cancelled: number; revenue_confirmed: number }; pagination: { current_page: number; per_page: number; total: number; total_pages: number } }>>(`${SM_BASE}/bookings`, { params })).data;

export const fetchSmBookingDetail = async (id: number) =>
  (await apiClient.get<ApiSuccessResponse<SmBookingDetail>>(`${SM_BASE}/bookings/${id}`)).data;

export const verifySmBooking = async (id: number, notes?: string) =>
  (await apiClient.post<ApiSuccessResponse<{ id: number; status: string; message: string }>>(`${SM_BASE}/bookings/${id}/verify`, { notes })).data;

export const rejectSmBooking = async (id: number, reason: string) =>
  (await apiClient.post<ApiSuccessResponse<{ id: number; status: string; message: string }>>(`${SM_BASE}/bookings/${id}/reject`, { reason })).data;

export const cancelSmBooking = async (id: number, reason: string) =>
  (await apiClient.post<ApiSuccessResponse<{ id: number; status: string; message: string }>>(`${SM_BASE}/bookings/${id}/cancel`, { reason })).data;

export const fetchSmReportsCatalog = async () =>
  (await apiClient.get<ApiSuccessResponse<{ reports: Array<{ code: string; slug: string; title: string; category: string; description: string }> }>>(`${SM_BASE}/reports/catalog`)).data;

export const fetchSmReport = async (code: string, params?: { date_from?: string; date_to?: string }) =>
  (await apiClient.get<ApiSuccessResponse<{ meta: { code: string; slug: string; title: string; category: string; description: string }; columns: string[]; rows: Array<Array<string | number>> }>>(`${SM_BASE}/reports/${code}`, { params })).data;
