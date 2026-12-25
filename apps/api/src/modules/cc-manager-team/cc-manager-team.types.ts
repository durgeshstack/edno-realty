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
  filters: {
    search: string | null;
    status: string;
    date_from: string;
    date_to: string;
    sort_by: string;
    sort_order: string;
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
