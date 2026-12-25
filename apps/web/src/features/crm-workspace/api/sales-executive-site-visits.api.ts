import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient, ApiClientError, getAccessToken, getApiBaseUrl } from '@/lib/api-client';

export interface SeSvListItem {
  id: number;
  site_visit_code: string;
  status: string;
  status_display: string;
  scheduled_date: string;
  scheduled_time: string | null;
  hours_until_visit: number;
  reschedule_count: number;
  feedback: string | null;
  lead: { id: number; lead_code: string; status: string; source_display: string };
  customer: { name: string; mobile: string };
  project: { id: number; name: string };
  actions_available: {
    can_call: boolean;
    can_mark_complete: boolean;
    can_reschedule: boolean;
    can_cancel: boolean;
  };
}

export interface SeSvListResponse {
  data: SeSvListItem[];
  kpis: {
    total: number;
    scheduled: number;
    completed: number;
    cancelled: number;
    no_show: number;
    rescheduled: number;
    today_count: number;
    upcoming_7_days_count: number;
  };
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface SeSvDetailResponse {
  id: number;
  site_visit_code: string;
  status: string;
  status_display: string;
  scheduled_date: string;
  scheduled_time: string | null;
  hours_until_visit: number;
  reschedule_count: number;
  feedback: string | null;
  cancellation_reason: string | null;
  cancelled_at: string | null;
  notes: string | null;
  created_at: string;
  lead: {
    id: number;
    lead_code: string;
    status: string;
    status_display: string;
    source: string;
    source_display: string;
  };
  customer: { id: number; name: string; mobile: string; email: string | null };
  project: {
    id: number;
    name: string;
    location: string | null;
    builder: { id: number; name: string } | null;
  };
  assigned_to: { id: number; employee_code: string; name: string };
  actions_available: {
    can_call: boolean;
    can_mark_complete: boolean;
    can_reschedule: boolean;
    can_cancel: boolean;
    can_create_booking: boolean;
  };
}

export interface SeSvCalendarResponse {
  month: string;
  days: Array<{
    date: string;
    site_visits: Array<{
      id: number;
      site_visit_code: string;
      scheduled_time: string | null;
      status: string;
      customer_name: string;
      project_name: string;
    }>;
  }>;
}

export interface SeLeadPickerItem {
  id: number;
  lead_code: string;
  customer_name: string;
  customer_mobile: string;
  project_id: number | null;
  project_name: string | null;
  status: string;
}

export interface SeSvQueryParams {
  search?: string;
  status?: string;
  date_from?: string;
  date_to?: string;
  project_id?: number;
  reschedule_count?: string;
  preset?: string;
  page?: number;
  limit?: number;
  sort_by?: string;
  sort_order?: string;
}

const BASE = '/crm/sales-executive';

export const fetchSeSiteVisits = async (params: SeSvQueryParams) =>
  (
    await apiClient.get<ApiSuccessResponse<SeSvListResponse>>(`${BASE}/site-visits`, {
      params: params as Record<string, string | number | undefined>,
    })
  ).data;

export const fetchSeSiteVisitFilters = async () =>
  (
    await apiClient.get<
      ApiSuccessResponse<{
        statuses: Array<{ value: string; label: string }>;
        projects: Array<{ id: number; name: string }>;
        reschedule_options: Array<{ value: string; label: string }>;
        presets: Array<{ value: string; label: string }>;
      }>
    >(`${BASE}/site-visits/filters`)
  ).data;

export const fetchSeSiteVisitCalendar = async (month: string) =>
  (
    await apiClient.get<ApiSuccessResponse<SeSvCalendarResponse>>(`${BASE}/site-visits/calendar`, {
      params: { month },
    })
  ).data;

export const searchSeLeadsForPicker = async (q: string) =>
  (
    await apiClient.get<ApiSuccessResponse<{ leads: SeLeadPickerItem[] }>>(`${BASE}/leads/search`, {
      params: { q, limit: 20 },
    })
  ).data;

export const fetchSeSiteVisitDetail = async (id: number) =>
  (await apiClient.get<ApiSuccessResponse<SeSvDetailResponse>>(`${BASE}/site-visits/${id}`)).data;

export const createSeSiteVisit = async (payload: {
  lead_id: number;
  project_id?: number;
  date: string;
  time: string;
  notes?: string;
}) =>
  (
    await apiClient.post<ApiSuccessResponse<{ id: number; site_visit_code: string; message: string }>>(
      `${BASE}/site-visits`,
      payload,
    )
  ).data;

export const completeSeSv = async (
  id: number,
  payload: {
    outcome: 'liked_property' | 'interested' | 'not_interested' | 'no_show' | 'other';
    feedback: string;
    next_step: 'create_booking' | 'schedule_followup' | 'no_action';
  },
) =>
  (
    await apiClient.post<
      ApiSuccessResponse<{ status: string; redirect_url?: string; message: string }>
    >(`${BASE}/site-visits/${id}/complete`, payload)
  ).data;

export const rescheduleSeSv = async (
  id: number,
  payload: { date: string; time: string; reason: string },
) =>
  (
    await apiClient.post<ApiSuccessResponse<{ message: string }>>(
      `${BASE}/site-visits/${id}/reschedule`,
      payload,
    )
  ).data;

export const cancelSeSv = async (id: number, payload: { reason: string }) =>
  (
    await apiClient.post<ApiSuccessResponse<{ message: string }>>(
      `${BASE}/site-visits/${id}/cancel`,
      payload,
    )
  ).data;

export async function downloadSeSiteVisitsExcel(params: SeSvQueryParams): Promise<string> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '' && v !== 'all') qs.set(k, String(v));
  }
  const url = `${getApiBaseUrl()}${BASE}/site-visits/export${qs.toString() ? `?${qs.toString()}` : ''}`;
  const token = getAccessToken();
  const res = await fetch(url, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new ApiClientError('Failed to export site visits', res.status, 'EXPORT_FAILED');
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const fileName = match?.[1] ?? `MySiteVisits_Sales_${new Date().toISOString().slice(0, 10)}.xlsx`;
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
