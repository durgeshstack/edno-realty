import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export interface CceKpiMetric {
  total: number;
  previous_total: number;
  delta_percent: number | null;
}

export interface CceSummaryResponse {
  executive: { id: number; name: string; employee_code: string };
  city: { id: number; name: string; state_code: string | null };
  filters: { from: string; to: string; previous_period: { from: string; to: string } };
  kpi: {
    my_leads: CceKpiMetric;
    contacted: CceKpiMetric;
    interested: CceKpiMetric;
    converted_to_site_visit: CceKpiMetric;
    sla_breach: CceKpiMetric;
    followup_due: CceKpiMetric;
  };
  pending_actions: {
    overdue_followups: number;
    today_followups: number;
    sla_breached: number;
    at_risk_sla: number;
    new_leads_first_call: number;
  };
  generated_at: string;
  cache_ttl_seconds: number;
  refreshed_manually: boolean;
}

export interface CceTodayFollowupItem {
  lead_id: number;
  lead_code: string;
  customer: { name: string; mobile: string };
  project: { id: number; name: string } | null;
  status: string;
  next_followup_at: string;
  followup_status: 'overdue' | 'today';
  overdue_minutes: number;
  last_call_at: string | null;
}

export interface CceNewLeadItem {
  lead_id: number;
  lead_code: string;
  customer: { name: string; mobile: string };
  project: { id: number; name: string } | null;
  assigned_at: string;
  action_deadline: string | null;
  minutes_remaining: number | null;
  urgency: 'urgent' | 'normal';
}

export interface CceStatusBreakdownResponse {
  total: number;
  breakdown: Record<string, number>;
}

export interface CceSlaMonitorResponse {
  breached: number;
  at_risk: number;
  on_track: number;
  total_active: number;
  sla_compliance_percent: number;
  breached_leads: Array<{
    lead_id: number;
    lead_code: string;
    customer_name: string;
    action_deadline: string | null;
    overdue_minutes: number;
  }>;
  at_risk_leads: Array<{
    lead_id: number;
    lead_code: string;
    customer_name: string;
    action_deadline: string | null;
    minutes_remaining: number;
  }>;
}

export interface CcePerformanceResponse {
  period: { from: string; to: string };
  leads_assigned: number;
  contacted: number;
  interested: number;
  converted_to_site_visit: number;
  contact_rate_percent: number;
  interested_rate_percent: number;
  conversion_percent: number;
  avg_calls_per_lead: number;
}

export interface CceActivityItem {
  type: string;
  title: string;
  description: string;
  timestamp: string;
  link: string;
  icon: 'phone' | 'clock' | 'refresh' | 'user-plus' | 'alert-triangle';
}

const BASE = '/crm/cc-executive/dashboard';

export const fetchCceSummary = async (params: { from: string; to: string; bypass_cache?: boolean }) =>
  (
    await apiClient.get<ApiSuccessResponse<CceSummaryResponse>>(`${BASE}/summary`, {
      params: { ...params, bypass_cache: params.bypass_cache ? 'true' : undefined },
    })
  ).data;

export const fetchCceTodayFollowups = async (bypassCache?: boolean) =>
  (
    await apiClient.get<
      ApiSuccessResponse<{
        total: number;
        overdue_count: number;
        today_count: number;
        followups: CceTodayFollowupItem[];
      }>
    >(`${BASE}/today-followups`, { params: { bypass_cache: bypassCache ? 'true' : undefined } })
  ).data;

export const fetchCceNewLeads = async (bypassCache?: boolean) =>
  (
    await apiClient.get<ApiSuccessResponse<{ total: number; leads: CceNewLeadItem[] }>>(
      `${BASE}/new-leads`,
      { params: { bypass_cache: bypassCache ? 'true' : undefined } },
    )
  ).data;

export const fetchCceStatusBreakdown = async (bypassCache?: boolean) =>
  (
    await apiClient.get<ApiSuccessResponse<CceStatusBreakdownResponse>>(
      `${BASE}/status-breakdown`,
      { params: { bypass_cache: bypassCache ? 'true' : undefined } },
    )
  ).data;

export const fetchCceSlaMonitor = async (bypassCache?: boolean) =>
  (
    await apiClient.get<ApiSuccessResponse<CceSlaMonitorResponse>>(`${BASE}/sla-monitor`, {
      params: { bypass_cache: bypassCache ? 'true' : undefined },
    })
  ).data;

export const fetchCcePerformance = async (params: { from: string; to: string; bypass_cache?: boolean }) =>
  (
    await apiClient.get<ApiSuccessResponse<CcePerformanceResponse>>(`${BASE}/performance`, {
      params: { ...params, bypass_cache: params.bypass_cache ? 'true' : undefined },
    })
  ).data;

export const fetchCceActivityFeed = async (bypassCache?: boolean) =>
  (
    await apiClient.get<ApiSuccessResponse<{ events: CceActivityItem[]; total: number }>>(
      `${BASE}/activity-feed`,
      { params: { bypass_cache: bypassCache ? 'true' : undefined } },
    )
  ).data;

export const logCceQuickCall = async (
  leadId: number,
  payload: {
    call_outcome: 'connected' | 'no_answer' | 'busy' | 'wrong_number';
    outcome_detail: 'interested' | 'not_interested' | 'follow_up_needed' | 'site_visit_requested' | 'other';
    notes?: string;
    duration_seconds?: number;
    next_followup_at?: string;
  },
) =>
  (
    await apiClient.post<ApiSuccessResponse<{ lead_id: number; message: string }>>(
      `${BASE}/leads/${leadId}/quick-call`,
      payload,
    )
  ).data;
