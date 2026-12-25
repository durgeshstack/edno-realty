import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient, ApiClientError, getAccessToken, getApiBaseUrl } from '@/lib/api-client';

export type SeCallOutcome = 'connected' | 'no_answer' | 'busy' | 'wrong_number';
export type SeCallSubOutcome =
  | 'interested'
  | 'ready_for_booking'
  | 'not_interested'
  | 'follow_up_needed'
  | 'other';
export type SeFollowupType = 'call' | 'whatsapp' | 'sms' | 'email' | 'meeting';

export interface SeLeadListItem {
  id: number;
  lead_code: string;
  customer: { name: string; mobile: string };
  project: { id: number; name: string } | null;
  source: string;
  source_display: string;
  status: string;
  status_display: string;
  site_visit: { next_scheduled_date: string | null; latest_status: string | null };
  booking: { latest_status: string | null };
  sla: { status: 'breached' | 'at_risk' | 'on_track'; deadline: string | null; breached: boolean };
  next_followup_at: string | null;
  followup_due: 'overdue' | 'today' | 'tomorrow' | 'upcoming' | 'none';
  created_at: string;
}

export interface SeLeadsListResponse {
  data: SeLeadListItem[];
  kpis: {
    total: number;
    sv_scheduled: number;
    sv_completed: number;
    bookings_created: number;
    interested: number;
    sla_breached: number;
  };
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface SeLeadsFilterOptions {
  statuses: Array<{ value: string; label: string }>;
  update_statuses: Array<{ value: string; label: string }>;
  sources: Array<{ value: string; label: string }>;
  sla_options: Array<{ value: string; label: string }>;
  followup_options: Array<{ value: string; label: string }>;
  site_visit_options: Array<{ value: string; label: string }>;
  booking_options: Array<{ value: string; label: string }>;
  projects: Array<{ id: number; name: string }>;
}

export interface SeAvailableUnit {
  id: number;
  unit_number: string;
  floor: string | null;
  unit_type: string | null;
  area_sqft: number | null;
  price: number;
  status: string;
}

export interface SeLeadDetailResponse {
  id: number;
  lead_code: string;
  status: string;
  status_display: string;
  source: string;
  source_display: string;
  notes: string | null;
  assignment_queue: string | null;
  customer: { id: number; name: string; mobile: string; email: string | null };
  project: {
    id: number;
    name: string;
    location: string | null;
    builder: { id: number; name: string } | null;
  } | null;
  assigned_to: { id: number; employee_code: string; name: string };
  sla: {
    status: 'breached' | 'at_risk' | 'on_track';
    deadline: string | null;
    breached: boolean;
    escalated_at: string | null;
  };
  next_followup: { due_at: string | null; due_status: string };
  calls_count: number;
  followups_count: number;
  site_visits_count: number;
  bookings_count: number;
  actions_available: {
    can_call: boolean;
    can_change_status: boolean;
    can_schedule_followup: boolean;
    can_schedule_site_visit: boolean;
    can_create_booking: boolean;
    can_escalate: boolean;
    can_reassign: boolean;
    can_crm_verify: boolean;
  };
  created_at: string;
  updated_at: string;
}

export interface SeLeadSiteVisitItem {
  id: number;
  site_visit_code: string;
  project: { id: number; name: string };
  scheduled_date: string;
  scheduled_time: string | null;
  status: string;
  status_display: string;
  feedback: string | null;
  reschedule_count: number;
  can_mark_complete: boolean;
  can_reschedule: boolean;
}

export interface SeLeadBookingItem {
  id: number;
  booking_code: string;
  status: string;
  status_display: string;
  unit: { id: number; unit_number: string; unit_type: string | null };
  booking_date: string;
  booking_amount: number;
  total_value: number;
  agreement_value: number | null;
  notes: string | null;
  builder_action_deadline: string | null;
  can_edit: boolean;
}

export interface SeLeadsQueryParams {
  search?: string;
  status?: string;
  sla?: string;
  followup_due?: string;
  site_visit_status?: string;
  booking_status?: string;
  source?: string;
  project_id?: number;
  date_from?: string;
  date_to?: string;
  page?: number;
  limit?: number;
  sort_by?: string;
  sort_order?: string;
}

const BASE = '/crm/sales-executive';

export const fetchSeLeads = async (params: SeLeadsQueryParams) =>
  (
    await apiClient.get<ApiSuccessResponse<SeLeadsListResponse>>(`${BASE}/leads`, {
      params: params as Record<string, string | number | undefined>,
    })
  ).data;

export const fetchSeLeadFilters = async () =>
  (await apiClient.get<ApiSuccessResponse<SeLeadsFilterOptions>>(`${BASE}/leads/filters`)).data;

export const fetchSeAvailableUnits = async (projectId: number) =>
  (
    await apiClient.get<
      ApiSuccessResponse<{ project_id: number; project_name: string; total: number; units: SeAvailableUnit[] }>
    >(`${BASE}/projects/${projectId}/available-units`)
  ).data;

export const fetchSeLeadDetail = async (leadId: number) =>
  (await apiClient.get<ApiSuccessResponse<SeLeadDetailResponse>>(`${BASE}/leads/${leadId}`)).data;

export const fetchSeLeadCalls = async (leadId: number) =>
  (
    await apiClient.get<
      ApiSuccessResponse<{
        lead_id: number;
        total: number;
        calls: Array<{ id: number; status: string | null; content: string | null; duration_formatted: string; created_at: string }>;
      }>
    >(`${BASE}/leads/${leadId}/calls`)
  ).data;

export const fetchSeLeadFollowups = async (leadId: number) =>
  (
    await apiClient.get<
      ApiSuccessResponse<{
        lead_id: number;
        total: number;
        followups: Array<{ id: number; type: string; outcome: string | null; notes: string | null; next_followup_at: string | null; created_at: string }>;
      }>
    >(`${BASE}/leads/${leadId}/follow-ups`)
  ).data;

export const fetchSeLeadSiteVisits = async (leadId: number) =>
  (
    await apiClient.get<ApiSuccessResponse<{ lead_id: number; total: number; site_visits: SeLeadSiteVisitItem[] }>>(
      `${BASE}/leads/${leadId}/site-visits`,
    )
  ).data;

export const fetchSeLeadBookings = async (leadId: number) =>
  (
    await apiClient.get<ApiSuccessResponse<{ lead_id: number; total: number; bookings: SeLeadBookingItem[] }>>(
      `${BASE}/leads/${leadId}/bookings`,
    )
  ).data;

export const fetchSeLeadTimeline = async (leadId: number) =>
  (
    await apiClient.get<
      ApiSuccessResponse<{ lead_id: number; events: Array<{ date: string; timestamp: string; event: string }> }>
    >(`${BASE}/leads/${leadId}/timeline`)
  ).data;

export const logSeLeadCall = async (
  leadId: number,
  payload: {
    outcome: SeCallOutcome;
    sub_outcome?: SeCallSubOutcome;
    notes?: string;
    duration_seconds?: number;
    next_followup_at?: string;
    followup_type?: SeFollowupType;
  },
) =>
  (await apiClient.post<ApiSuccessResponse<{ message: string }>>(`${BASE}/leads/${leadId}/call`, payload)).data;

export const updateSeLeadStatus = async (leadId: number, payload: { status: string; reason?: string }) =>
  (await apiClient.patch<ApiSuccessResponse<{ message: string }>>(`${BASE}/leads/${leadId}/status`, payload)).data;

export const scheduleSeLeadFollowup = async (
  leadId: number,
  payload: { date: string; time: string; type: SeFollowupType; notes?: string },
) =>
  (await apiClient.post<ApiSuccessResponse<{ message: string }>>(`${BASE}/leads/${leadId}/schedule-followup`, payload)).data;

export const scheduleSeSiteVisit = async (
  leadId: number,
  payload: { project_id?: number; date: string; time: string; notes?: string },
) =>
  (await apiClient.post<ApiSuccessResponse<{ site_visit_code: string; message: string }>>(`${BASE}/leads/${leadId}/schedule-site-visit`, payload)).data;

export const completeSeLeadSiteVisit = async (
  leadId: number,
  svId: number,
  payload: {
    outcome: 'liked_property' | 'interested' | 'not_interested' | 'no_show' | 'other';
    feedback: string;
    next_step: 'create_booking' | 'schedule_followup' | 'no_action';
  },
) =>
  (await apiClient.post<ApiSuccessResponse<{ next_step: string; message: string }>>(`${BASE}/leads/${leadId}/site-visits/${svId}/complete`, payload)).data;

export const rescheduleSeSiteVisit = async (
  leadId: number,
  svId: number,
  payload: { date: string; time: string; reason: string },
) =>
  (await apiClient.post<ApiSuccessResponse<{ message: string }>>(`${BASE}/leads/${leadId}/site-visits/${svId}/reschedule`, payload)).data;

export const createSeBooking = async (
  leadId: number,
  payload: {
    unit_id: number;
    booking_date: string;
    booking_amount: number;
    total_value: number;
    agreement_value?: number;
    notes?: string;
  },
) =>
  (await apiClient.post<ApiSuccessResponse<{ booking_code: string; message: string }>>(`${BASE}/leads/${leadId}/create-booking`, payload)).data;

export const editSeBooking = async (
  leadId: number,
  bookingId: number,
  payload: { booking_amount?: number; agreement_value?: number; notes?: string },
) =>
  (await apiClient.patch<ApiSuccessResponse<{ message: string }>>(`${BASE}/leads/${leadId}/bookings/${bookingId}`, payload)).data;

export const escalateSeLead = async (leadId: number, payload: { reason: string }) =>
  (await apiClient.post<ApiSuccessResponse<{ message: string }>>(`${BASE}/leads/${leadId}/escalate`, payload)).data;

export async function downloadSeLeadsExcel(params: SeLeadsQueryParams): Promise<string> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '' && v !== 'all') qs.set(k, String(v));
  }
  const url = `${getApiBaseUrl()}${BASE}/leads/export${qs.toString() ? `?${qs.toString()}` : ''}`;
  const token = getAccessToken();
  const res = await fetch(url, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new ApiClientError('Failed to export leads to Excel', res.status, 'EXPORT_FAILED');
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const fileName = match?.[1] ?? `MyLeads_Sales_${new Date().toISOString().slice(0, 10)}.xlsx`;
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
  return fileName;
}
