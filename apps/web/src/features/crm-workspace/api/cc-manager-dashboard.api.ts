import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export interface CcmKpiMetric {
  total: number;
  previous_total: number;
  delta_percent: number | null;
}

export interface CcmSummaryResponse {
  manager: {
    id: number;
    name: string;
    employee_code: string;
  };
  city: {
    id: number;
    name: string;
    state_code: string | null;
  };
  team_size: number;
  sla_first_call_minutes: number;
  max_per_executive: number;
  filters: {
    from: string;
    to: string;
    previous_period: { from: string; to: string };
  };
  kpi: {
    leads_assigned: CcmKpiMetric;
    contacted: CcmKpiMetric;
    interested: CcmKpiMetric;
    converted_to_site_visit: CcmKpiMetric;
    sla_breach: CcmKpiMetric;
    overdue_followup: CcmKpiMetric;
  };
  pending_actions: {
    unassigned_leads: number;
    sla_breached: number;
    overdue_followups: number;
    at_risk_sla: number;
  };
  sla_monitor: {
    breached: number;
    at_risk: number;
    on_track: number;
  };
  generated_at: string;
  cache_ttl_seconds: number;
  refreshed_manually: boolean;
}

export interface CcmUnassignedPreviewItem {
  lead_id: number;
  lead_code: string;
  customer_name: string;
  project_name: string | null;
  current_executive_name: string | null;
  created_at: string;
}

export interface CcmLeadQueueResponse {
  unassigned: number;
  assigned_in_progress: number;
  first_call_pending: number;
  awaiting_recontact: number;
  interested: number;
  site_visit: number;
  terminal: number;
  total: number;
  unassigned_preview: CcmUnassignedPreviewItem[];
  generated_at: string;
  cache_ttl_seconds: number;
}

export interface CcmTeamPerformanceItem {
  id: number;
  employee_code: string;
  name: string;
  leads_assigned: number;
  contacted: number;
  converted_to_site_visit: number;
  conversion_percent: number;
  sla_breached_count: number;
  lost: number;
  active_leads: number;
  max_capacity: number;
  capacity_percent: number;
}

export interface CcmTeamPerformanceResponse {
  date_range: { from: string; to: string };
  team_size: number;
  executives: CcmTeamPerformanceItem[];
  generated_at: string;
  cache_ttl_seconds: number;
}

export interface CcmTeamCapacityItem {
  id: number;
  employee_code: string;
  name: string;
  active_leads: number;
  max: number;
  percent: number;
}

export interface CcmTeamCapacityResponse {
  team_size: number;
  max_per_executive: number;
  total_capacity: number;
  total_active_leads: number;
  team_capacity_percent: number;
  executives: CcmTeamCapacityItem[];
  generated_at: string;
  cache_ttl_seconds: number;
}

export interface CcmTopPerformerItem {
  rank: number;
  id: number;
  name: string;
  conversions: number;
  previous: number;
  delta_percent: number | null;
}

export interface CcmTopPerformersResponse {
  performers: CcmTopPerformerItem[];
  generated_at: string;
  cache_ttl_seconds: number;
}

export interface CcmOverdueFollowupItem {
  lead_id: number;
  lead_code: string;
  customer_name: string;
  assigned_to: string;
  next_followup_at: string;
  overdue_hours: number;
}

export interface CcmFollowupStatusResponse {
  overdue: number;
  today: number;
  tomorrow: number;
  this_week: number;
  overdue_list: CcmOverdueFollowupItem[];
  generated_at: string;
  cache_ttl_seconds: number;
}

export interface CcmActivityFeedItem {
  type:
    | 'lead_assigned'
    | 'lead_called'
    | 'status_changed'
    | 'sla_breach'
    | 'site_visit_scheduled'
    | 'followup_scheduled'
    | 'lead_unassigned';
  title: string;
  description: string;
  timestamp: string;
  link: string;
  icon: 'user-plus' | 'phone' | 'refresh' | 'alert-triangle' | 'map-pin' | 'clock';
}

export interface CcmActivityFeedResponse {
  events: CcmActivityFeedItem[];
  total: number;
  generated_at: string;
  cache_ttl_seconds: number;
}

export interface CcmQuickAssignResult {
  lead_id: number;
  lead_code: string;
  assigned_to: {
    id: number;
    name: string;
    active_leads: number;
    max_capacity: number;
  };
  action: 'assign' | 'reassign';
  capacity_warning: string | null;
}

const BASE = '/crm/cc-manager/dashboard';

export interface CcmDateParams {
  from: string;
  to: string;
  bypass_cache?: boolean;
}

export async function fetchCcmSummary(params: CcmDateParams) {
  const res = await apiClient.get<ApiSuccessResponse<CcmSummaryResponse>>(`${BASE}/summary`, {
    params: {
      from: params.from,
      to: params.to,
      bypass_cache: params.bypass_cache ? 'true' : undefined,
    },
  });
  return res.data;
}

export async function fetchCcmLeadQueue(params: CcmDateParams) {
  const res = await apiClient.get<ApiSuccessResponse<CcmLeadQueueResponse>>(`${BASE}/lead-queue`, {
    params: {
      from: params.from,
      to: params.to,
      bypass_cache: params.bypass_cache ? 'true' : undefined,
    },
  });
  return res.data;
}

export async function fetchCcmTeamPerformance(params: CcmDateParams) {
  const res = await apiClient.get<ApiSuccessResponse<CcmTeamPerformanceResponse>>(
    `${BASE}/team-performance`,
    {
      params: {
        from: params.from,
        to: params.to,
        bypass_cache: params.bypass_cache ? 'true' : undefined,
      },
    },
  );
  return res.data;
}

export async function fetchCcmTeamCapacity(bypassCache?: boolean) {
  const res = await apiClient.get<ApiSuccessResponse<CcmTeamCapacityResponse>>(
    `${BASE}/team-capacity`,
    {
      params: { bypass_cache: bypassCache ? 'true' : undefined },
    },
  );
  return res.data;
}

export async function fetchCcmTopPerformers(params: CcmDateParams) {
  const res = await apiClient.get<ApiSuccessResponse<CcmTopPerformersResponse>>(
    `${BASE}/top-performers`,
    {
      params: {
        from: params.from,
        to: params.to,
        bypass_cache: params.bypass_cache ? 'true' : undefined,
      },
    },
  );
  return res.data;
}

export async function fetchCcmFollowupStatus(bypassCache?: boolean) {
  const res = await apiClient.get<ApiSuccessResponse<CcmFollowupStatusResponse>>(
    `${BASE}/followup-status`,
    {
      params: { bypass_cache: bypassCache ? 'true' : undefined },
    },
  );
  return res.data;
}

export async function fetchCcmActivityFeed(bypassCache?: boolean) {
  const res = await apiClient.get<ApiSuccessResponse<CcmActivityFeedResponse>>(
    `${BASE}/activity-feed`,
    {
      params: { bypass_cache: bypassCache ? 'true' : undefined },
    },
  );
  return res.data;
}

export async function quickAssignCcmLead(
  leadId: number,
  payload: { assigned_to: number; reason?: string },
) {
  const res = await apiClient.post<ApiSuccessResponse<CcmQuickAssignResult>>(
    `${BASE}/leads/${leadId}/assign`,
    payload,
  );
  return res.data;
}
