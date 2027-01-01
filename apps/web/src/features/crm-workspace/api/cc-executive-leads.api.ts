import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient, ApiClientError, getAccessToken, getApiBaseUrl } from '@/lib/api-client';

export type CceLeadSlaStatus = 'breached' | 'at_risk' | 'on_track';
export type CceLeadFollowupDue = 'overdue' | 'today' | 'tomorrow' | 'upcoming' | 'none';
export type CceCallOutcome = 'connected' | 'no_answer' | 'busy' | 'wrong_number';
export type CceCallSubOutcome =
  | 'interested'
  | 'not_interested'
  | 'follow_up_needed'
  | 'site_visit_requested'
  | 'other';
export type CceFollowupType = 'call' | 'whatsapp' | 'sms' | 'email' | 'meeting';

export interface CceLeadListItem {
  id: number;
  lead_code: string;
  customer: { name: string; mobile: string };
  project: {
    id: number;
    name: string;
    billing_model?: 'commission' | 'lead_sale';
    lead_price?: number | null;
  } | null;
  source: string;
  source_display: string;
  status: string;
  status_display: string;
  sla: { status: CceLeadSlaStatus; deadline: string | null; breached: boolean };
  next_followup_at: string | null;
  followup_due: CceLeadFollowupDue;
  created_at: string;
}

export interface CceLeadsListKpis {
  total: number;
  new_count: number;
  followup_due: number;
  sla_breached: number;
  overdue: number;
  interested: number;
}

export interface CceLeadsListResponse {
  data: CceLeadListItem[];
  kpis: CceLeadsListKpis;
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface CceLeadsFilterOptions {
  statuses: Array<{ value: string; label: string }>;
  update_statuses: Array<{ value: string; label: string }>;
  sources: Array<{ value: string; label: string }>;
  sla_options: Array<{ value: string; label: string }>;
  followup_options: Array<{ value: string; label: string }>;
  projects: Array<{ id: number; name: string }>;
}

export interface CceLeadDetailResponse {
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
    billing_model?: 'commission' | 'lead_sale';
    lead_price?: number | null;
    builder: { id: number; name: string } | null;
  } | null;
  assigned_to: { id: number; employee_code: string; name: string };
  sla: {
    status: CceLeadSlaStatus;
    deadline: string | null;
    breached: boolean;
    escalated_at: string | null;
  };
  next_followup: { due_at: string | null; due_status: CceLeadFollowupDue };
  calls_count: number;
  followups_count: number;
  site_visits_count: number;
  actions_available: {
    can_call: boolean;
    can_change_status: boolean;
    can_schedule_followup: boolean;
    can_escalate: boolean;
    can_reassign: boolean;
    can_transfer_to_sales: boolean;
  };
  created_at: string;
  updated_at: string;
}

export interface CceLeadCallItem {
  id: number;
  channel: string;
  direction: string;
  content: string | null;
  duration: number | null;
  duration_formatted: string;
  status: string | null;
  created_at: string;
}

export interface CceLeadFollowupItem {
  id: number;
  type: string;
  outcome: string | null;
  notes: string | null;
  next_followup_at: string | null;
  created_at: string;
}

export interface CceLeadSiteVisitItem {
  id: number;
  site_visit_code: string;
  scheduled_date: string;
  scheduled_time: string | null;
  status: string;
  feedback: string | null;
  created_at: string;
}

export interface CceLeadTimelineEvent {
  date: string;
  timestamp: string;
  event: string;
}

export interface CceLeadsQueryParams {
  search?: string;
  status?: string;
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

const BASE = '/crm/cc-executive/leads';

export async function fetchCceLeads(params: CceLeadsQueryParams) {
  const res = await apiClient.get<ApiSuccessResponse<CceLeadsListResponse>>(BASE, {
    params: params as Record<string, string | number | undefined>,
  });
  return res.data;
}

export async function fetchCceLeadFilters() {
  const res = await apiClient.get<ApiSuccessResponse<CceLeadsFilterOptions>>(`${BASE}/filters`);
  return res.data;
}

export async function fetchCceLeadDetail(leadId: number) {
  const res = await apiClient.get<ApiSuccessResponse<CceLeadDetailResponse>>(`${BASE}/${leadId}`);
  return res.data;
}

export async function fetchCceLeadCalls(leadId: number) {
  const res = await apiClient.get<
    ApiSuccessResponse<{ lead_id: number; total: number; calls: CceLeadCallItem[] }>
  >(`${BASE}/${leadId}/calls`);
  return res.data;
}

export async function fetchCceLeadFollowups(leadId: number) {
  const res = await apiClient.get<
    ApiSuccessResponse<{ lead_id: number; total: number; followups: CceLeadFollowupItem[] }>
  >(`${BASE}/${leadId}/follow-ups`);
  return res.data;
}

export async function fetchCceLeadSiteVisits(leadId: number) {
  const res = await apiClient.get<
    ApiSuccessResponse<{ lead_id: number; total: number; site_visits: CceLeadSiteVisitItem[] }>
  >(`${BASE}/${leadId}/site-visits`);
  return res.data;
}

export async function fetchCceLeadTimeline(leadId: number) {
  const res = await apiClient.get<
    ApiSuccessResponse<{ lead_id: number; events: CceLeadTimelineEvent[] }>
  >(`${BASE}/${leadId}/timeline`);
  return res.data;
}

export async function logCceLeadCall(
  leadId: number,
  payload: {
    outcome: CceCallOutcome;
    sub_outcome?: CceCallSubOutcome;
    notes?: string;
    duration_seconds?: number;
    next_followup_at?: string;
    followup_type?: CceFollowupType;
  },
) {
  const res = await apiClient.post<
    ApiSuccessResponse<{
      call_id: number;
      lead_id: number;
      outcome: string;
      sub_outcome: string | null;
      status_updated_to: string;
      status_changed: boolean;
      follow_up_scheduled: { id: number; next_followup_at: string; type: string } | null;
      message: string;
    }>
  >(`${BASE}/${leadId}/call`, payload);
  return res.data;
}

export async function updateCceLeadStatus(
  leadId: number,
  payload: { status: string; reason?: string },
) {
  const res = await apiClient.patch<
    ApiSuccessResponse<{
      id: number;
      from_status: string;
      to_status: string;
      reason: string;
      changed_at: string;
      message: string;
    }>
  >(`${BASE}/${leadId}/status`, payload);
  return res.data;
}

export async function scheduleCceLeadFollowup(
  leadId: number,
  payload: { date: string; time: string; type: CceFollowupType; notes?: string },
) {
  const res = await apiClient.post<
    ApiSuccessResponse<{ id: number; lead_id: number; type: string; next_followup_at: string; message: string }>
  >(`${BASE}/${leadId}/schedule-followup`, payload);
  return res.data;
}

export async function scheduleCceLeadSiteVisit(
  leadId: number,
  payload: { date: string; time: string; notes?: string; project_id?: number },
) {
  const res = await apiClient.post<
    ApiSuccessResponse<{
      site_visit_id: number;
      site_visit_code: string;
      status: string;
      message: string;
    }>
  >(`${BASE}/${leadId}/schedule-site-visit`, payload);
  return res.data;
}

export async function escalateCceLead(leadId: number, payload: { reason: string }) {
  const res = await apiClient.post<
    ApiSuccessResponse<{
      id: number;
      escalated_to: { id: number; name: string; role: string } | null;
      escalated_at: string;
      message: string;
    }>
  >(`${BASE}/${leadId}/escalate`, payload);
  return res.data;
}

export async function transferCceLeadToBuilder(
  leadId: number,
  payload: { notes?: string } = {},
): Promise<{
  id: number;
  lead_code: string;
  assignment_queue: string;
  builder_id: number;
  unit_price_snapshot: number;
  message: string;
}> {
  const res = await apiClient.post<
    ApiSuccessResponse<{
      id: number;
      lead_code: string;
      assignment_queue: string;
      builder_id: number;
      unit_price_snapshot: number;
      message: string;
    }>
  >(`${BASE}/${leadId}/transfer-to-builder`, payload);
  return res.data;
}

export async function downloadCceLeadsExcel(params: CceLeadsQueryParams): Promise<string> {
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
  const fileName = match?.[1] ?? `MyLeads_CC_${new Date().toISOString().slice(0, 10)}.xlsx`;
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

export interface CcePoolLeadItem {
  id: number;
  lead_code: string;
  customer: { name: string; mobile: string };
  project: {
    id: number;
    name: string;
    billing_model?: 'commission' | 'lead_sale';
    lead_price?: number | null;
  } | null;
  source: string;
  source_display: string;
  status: string;
  status_display: string;
  created_at: string;
}

export interface CcePoolLeadsResponse {
  data: CcePoolLeadItem[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export async function fetchCcePoolLeads(params: {
  search?: string;
  source?: string;
  project_id?: number;
  page?: number;
  limit?: number;
}) {
  const res = await apiClient.get<ApiSuccessResponse<CcePoolLeadsResponse>>(`${BASE}/pool`, {
    params: params as Record<string, string | number | undefined>,
  });
  return res.data;
}

export async function claimCcePoolLead(leadId: number) {
  const res = await apiClient.post<
    ApiSuccessResponse<{ id: number; lead_code: string; status: string; message: string }>
  >(`${BASE}/${leadId}/claim`);
  return res.data;
}
