import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient, ApiClientError, getAccessToken, getApiBaseUrl } from '@/lib/api-client';

export interface CcmTeamListItem {
  id: number;
  employee_code: string;
  name: string;
  email: string;
  status: string;
  active_leads: number;
  max_capacity: number;
  capacity_percent: number;
  leads_assigned_period: number;
  contacted_period: number;
  converted_period: number;
  conversion_percent: number;
  sla_breached_period: number;
  last_login_at: string | null;
  joined_at: string;
}

export interface CcmTeamListResponse {
  data: CcmTeamListItem[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface CcmTeamSummaryResponse {
  team_size: number;
  active_executives: number;
  total_active_leads: number;
  total_capacity: number;
  team_capacity_percent: number;
  period: { from: string; to: string };
  total_leads_assigned: number;
  total_contacted: number;
  total_converted: number;
  team_conversion_percent: number;
  total_sla_breached: number;
}

export interface CcmExecutiveDetailResponse {
  id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  manager: { id: number; name: string };
  city: { id: number; name: string };
  status: string;
  last_login_at: string | null;
  last_login_ip: string | null;
  joined_at: string;
  active_leads: number;
  max_capacity: number;
  capacity_percent: number;
  actions_available: {
    can_reassign_all_leads: boolean;
    can_view_leads: boolean;
    can_view_calls: boolean;
    can_view_followups: boolean;
    can_edit_profile: false;
    can_deactivate: false;
    can_reset_password: false;
  };
}

export interface CcmExecutivePerformanceResponse {
  executive_id: number;
  period: { from: string; to: string };
  kpi: {
    leads_assigned: number;
    contacted: number;
    converted_to_site_visit: number;
    conversion_percent: number;
    sla_breached: number;
    at_risk: number;
    on_track: number;
    sla_compliance_percent: number;
    lost: number;
  };
  workload: {
    active_leads: number;
    max_capacity: number;
    capacity_percent: number;
  };
}

export interface CcmExecutiveActivityItem {
  type: 'call' | 'follow_up' | 'status_change';
  description: string;
  lead_id: number;
  lead_code: string;
  timestamp: string;
}

export interface CcmExecutiveCallItem {
  id: number;
  lead: { id: number; lead_code: string };
  customer: { name: string };
  direction: string;
  content: string | null;
  duration: number | null;
  duration_formatted: string;
  recording_url: string | null;
  status: string | null;
  created_at: string;
}

export interface CcmExecutiveFollowupItem {
  id: number;
  lead: { id: number; lead_code: string };
  customer: { name: string };
  type: string;
  outcome: string | null;
  notes: string | null;
  next_followup_at: string | null;
  is_overdue: boolean;
  created_at: string;
}

export interface CcmExecutiveDropdownItem {
  id: number;
  employee_code: string;
  name: string;
  active_leads: number;
  max_capacity: number;
  capacity_percent: number;
  available_capacity: number;
}

export interface CcmTeamQueryParams {
  search?: string;
  status?: string;
  date_from?: string;
  date_to?: string;
  sort_by?: string;
  sort_order?: string;
  page?: number;
  limit?: number;
}

const BASE = '/crm/cc-manager/team';

export async function fetchCcmTeam(params: CcmTeamQueryParams) {
  const res = await apiClient.get<ApiSuccessResponse<CcmTeamListResponse>>(BASE, {
    params: params as Record<string, string | number | undefined>,
  });
  return res.data;
}

export async function fetchCcmTeamSummary(params?: { from?: string; to?: string }) {
  const res = await apiClient.get<ApiSuccessResponse<CcmTeamSummaryResponse>>(`${BASE}/summary`, {
    params,
  });
  return res.data;
}

export async function fetchCcmTeamDropdown(excludeId?: number) {
  const res = await apiClient.get<
    ApiSuccessResponse<{ executives: CcmExecutiveDropdownItem[]; total_executives: number }>
  >(`${BASE}/executives-dropdown`, {
    params: excludeId ? { exclude_id: excludeId } : undefined,
  });
  return res.data;
}

export async function fetchCcmExecutiveDetail(executiveId: number) {
  const res = await apiClient.get<ApiSuccessResponse<CcmExecutiveDetailResponse>>(
    `${BASE}/${executiveId}`,
  );
  return res.data;
}

export async function fetchCcmExecutivePerformance(
  executiveId: number,
  params?: { from?: string; to?: string },
) {
  const res = await apiClient.get<ApiSuccessResponse<CcmExecutivePerformanceResponse>>(
    `${BASE}/${executiveId}/performance`,
    { params },
  );
  return res.data;
}

export async function fetchCcmExecutiveActivity(executiveId: number) {
  const res = await apiClient.get<
    ApiSuccessResponse<{ executive_id: number; events: CcmExecutiveActivityItem[]; total: number }>
  >(`${BASE}/${executiveId}/activity`);
  return res.data;
}

export async function fetchCcmExecutiveCalls(
  executiveId: number,
  params: {
    page?: number;
    limit?: number;
    date_from?: string;
    date_to?: string;
    search?: string;
    outcome?: string;
  },
) {
  const res = await apiClient.get<
    ApiSuccessResponse<{
      data: CcmExecutiveCallItem[];
      pagination: { current_page: number; per_page: number; total: number; total_pages: number };
    }>
  >(`${BASE}/${executiveId}/calls`, { params });
  return res.data;
}

export async function fetchCcmExecutiveFollowups(
  executiveId: number,
  params: {
    page?: number;
    limit?: number;
    date_from?: string;
    date_to?: string;
    search?: string;
    status?: string;
  },
) {
  const res = await apiClient.get<
    ApiSuccessResponse<{
      data: CcmExecutiveFollowupItem[];
      pagination: { current_page: number; per_page: number; total: number; total_pages: number };
    }>
  >(`${BASE}/${executiveId}/follow-ups`, { params });
  return res.data;
}

export async function reassignAllCcmExecutiveLeads(
  executiveId: number,
  payload: { target_executive_id: number; reason: string },
) {
  const res = await apiClient.post<
    ApiSuccessResponse<{
      reassigned_count: number;
      target_new_capacity: { current: number; max: number; percent: number };
      capacity_warning: string | null;
      message: string;
    }>
  >(`${BASE}/${executiveId}/reassign-all-leads`, payload);
  return res.data;
}

export async function downloadCcmTeamExcel(params: CcmTeamQueryParams): Promise<string> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '' && v !== 'all') qs.set(k, String(v));
  }
  const url = `${getApiBaseUrl()}${BASE}/export${qs.toString() ? `?${qs.toString()}` : ''}`;
  const token = getAccessToken();
  const res = await fetch(url, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new ApiClientError('Failed to export team report', res.status, 'EXPORT_FAILED');
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const fileName = match?.[1] ?? `CC_Team_${new Date().toISOString().slice(0, 10)}.xlsx`;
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
