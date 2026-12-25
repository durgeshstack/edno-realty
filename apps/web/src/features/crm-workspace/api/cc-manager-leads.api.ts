import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient, ApiClientError, getAccessToken, getApiBaseUrl } from '@/lib/api-client';

export type CcmLeadSlaStatus = 'breached' | 'at_risk' | 'on_track';
export type CcmLeadFollowupDue = 'overdue' | 'today' | 'tomorrow' | 'upcoming' | 'none';

export interface CcmLeadListItem {
  id: number;
  lead_code: string;
  customer: { name: string; mobile: string };
  project: { id: number; name: string } | null;
  source: string;
  status: string;
  status_display: string;
  assignment_queue: string | null;
  assigned_to: { id: number; name: string; employee_code: string } | null;
  sla: { status: CcmLeadSlaStatus; deadline: string | null; breached: boolean };
  next_followup_at: string | null;
  followup_due: CcmLeadFollowupDue;
  created_at: string;
}

export interface CcmLeadsListKpis {
  total: number;
  unassigned: number;
  assigned: number;
  sla_breached: number;
  overdue_followups: number;
  upcoming_followups: number;
}

export interface CcmLeadsListResponse {
  data: CcmLeadListItem[];
  kpis: CcmLeadsListKpis;
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface CcmLeadsFilterOptions {
  statuses: Array<{ value: string; label: string }>;
  override_statuses: Array<{ value: string; label: string }>;
  sources: Array<{ value: string; label: string }>;
  sla_options: Array<{ value: string; label: string }>;
  followup_options: Array<{ value: string; label: string }>;
  projects: Array<{ id: number; name: string }>;
}

export interface CcmTeamExecutiveOption {
  id: number;
  employee_code: string;
  name: string;
  active_leads: number;
  max_capacity: number;
  capacity_percent: number;
  available_capacity: number;
}

export interface CcmLeadDetailResponse {
  id: number;
  lead_code: string;
  status: string;
  status_display: string;
  source: string;
  source_partner: {
    id: number;
    partner_code: string;
    name: string;
    referral_code: string | null;
  } | null;
  attribution_type: string | null;
  attribution_locked_until: string | null;
  notes: string | null;
  assignment_queue: string | null;
  customer: { id: number; name: string; mobile: string; email: string | null };
  project: {
    id: number;
    name: string;
    location: string | null;
    builder: { id: number; name: string } | null;
  } | null;
  assigned_to: {
    id: number;
    employee_code: string;
    name: string;
    role: string;
  } | null;
  sla: {
    status: CcmLeadSlaStatus;
    deadline: string | null;
    breached: boolean;
    escalated_at: string | null;
  };
  next_followup: { due_at: string | null; due_status: CcmLeadFollowupDue };
  calls_count: number;
  followups_count: number;
  site_visits_count: number;
  site_visits: Array<{
    id: number;
    site_visit_code: string;
    scheduled_date: string;
    scheduled_time: string | null;
    status: string;
    visit_mode: string | null;
    feedback: string | null;
    assigned_exec_name: string | null;
  }>;
  actions_available: {
    can_assign: boolean;
    can_reassign: boolean;
    can_change_status: boolean;
    can_transfer_to_sales: boolean;
    can_escalate: boolean;
  };
  created_at: string;
  updated_at: string;
}

export interface CcmCallHistoryItem {
  id: number;
  channel: string;
  direction: string;
  content: string | null;
  duration: number | null;
  duration_formatted: string;
  recording_url: string | null;
  status: string | null;
  user: { id: number; name: string } | null;
  created_at: string;
}

export interface CcmFollowupHistoryItem {
  id: number;
  type: string;
  outcome: string | null;
  notes: string | null;
  next_followup_at: string | null;
  is_overdue: boolean;
  user: { id: number; name: string } | null;
  created_at: string;
}

export interface CcmTimelineEvent {
  date: string;
  timestamp: string;
  event: string;
  type: 'created' | 'assignment' | 'status' | 'call' | 'followup' | 'site_visit';
}

export interface CcmLeadsQueryParams {
  search?: string;
  status?: string;
  assignment?: string;
  assigned_to?: number;
  sla?: string;
  followup_due?: string;
  source?: string;
  project_id?: number;
  date_from?: string;
  date_to?: string;
  page?: number;
  limit?: number;
  sort_by?: string;
  sort_order?: string;
}

const BASE = '/crm/cc-manager/leads';

export async function fetchCcmLeads(params: CcmLeadsQueryParams) {
  const res = await apiClient.get<ApiSuccessResponse<CcmLeadsListResponse>>(BASE, {
    params: params as Record<string, string | number | undefined>,
  });
  return res.data;
}

export async function fetchCcmLeadFilters() {
  const res = await apiClient.get<ApiSuccessResponse<CcmLeadsFilterOptions>>(`${BASE}/filters`);
  return res.data;
}

export async function fetchCcmTeamExecutives() {
  const res = await apiClient.get<
    ApiSuccessResponse<{ executives: CcmTeamExecutiveOption[]; total_executives: number }>
  >(`${BASE}/team-executives`);
  return res.data;
}

export async function fetchCcmLeadDetail(leadId: number) {
  const res = await apiClient.get<ApiSuccessResponse<CcmLeadDetailResponse>>(`${BASE}/${leadId}`);
  return res.data;
}

export async function fetchCcmLeadCalls(leadId: number) {
  const res = await apiClient.get<
    ApiSuccessResponse<{ lead_id: number; total: number; calls: CcmCallHistoryItem[] }>
  >(`${BASE}/${leadId}/calls`);
  return res.data;
}

export async function fetchCcmLeadFollowups(leadId: number) {
  const res = await apiClient.get<
    ApiSuccessResponse<{ lead_id: number; total: number; followups: CcmFollowupHistoryItem[] }>
  >(`${BASE}/${leadId}/follow-ups`);
  return res.data;
}

export async function fetchCcmLeadTimeline(leadId: number) {
  const res = await apiClient.get<
    ApiSuccessResponse<{ lead_id: number; events: CcmTimelineEvent[] }>
  >(`${BASE}/${leadId}/timeline`);
  return res.data;
}

export async function assignCcmLead(leadId: number, payload: { assigned_to: number; reason?: string }) {
  const res = await apiClient.patch<ApiSuccessResponse<{ id: number; message: string }>>(
    `${BASE}/${leadId}/assign`,
    payload,
  );
  return res.data;
}

export async function reassignCcmLead(leadId: number, payload: { assigned_to: number; reason: string }) {
  const res = await apiClient.patch<ApiSuccessResponse<{ id: number; message: string }>>(
    `${BASE}/${leadId}/reassign`,
    payload,
  );
  return res.data;
}

export async function bulkAssignCcmLeads(payload: {
  lead_ids: number[];
  assigned_to: number;
  reason?: string;
}) {
  const res = await apiClient.post<
    ApiSuccessResponse<{
      assigned_count: number;
      skipped: Array<{ lead_id: number; reason: string }>;
      message: string;
    }>
  >(`${BASE}/bulk-assign`, payload);
  return res.data;
}

export async function overrideCcmLeadStatus(leadId: number, payload: { status: string; reason: string }) {
  const res = await apiClient.patch<ApiSuccessResponse<{ id: number; message: string }>>(
    `${BASE}/${leadId}/status`,
    payload,
  );
  return res.data;
}

export async function transferCcmLeadToSales(
  leadId: number,
  payload: { reason: string; notes?: string },
) {
  const res = await apiClient.post<ApiSuccessResponse<{ id: number; message: string }>>(
    `${BASE}/${leadId}/transfer-to-sales`,
    payload,
  );
  return res.data;
}

export async function escalateCcmLead(leadId: number, payload: { reason: string }) {
  const res = await apiClient.post<ApiSuccessResponse<{ id: number; message: string }>>(
    `${BASE}/${leadId}/escalate`,
    payload,
  );
  return res.data;
}

export async function downloadCcmLeadsExcel(params: CcmLeadsQueryParams): Promise<string> {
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
    throw new ApiClientError('Failed to export leads to Excel', res.status, 'EXPORT_FAILED');
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const fileName = match?.[1] ?? `Leads_CC_${new Date().toISOString().slice(0, 10)}.xlsx`;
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
