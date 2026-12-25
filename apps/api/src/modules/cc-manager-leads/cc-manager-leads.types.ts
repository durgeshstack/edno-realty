export type CcmLeadSlaStatus = 'breached' | 'at_risk' | 'on_track';
export type CcmLeadFollowupDue = 'overdue' | 'today' | 'tomorrow' | 'upcoming' | 'none';

export interface CcmLeadListItem {
  id: number;
  lead_code: string;
  customer: {
    name: string;
    mobile: string;
  };
  project: {
    id: number;
    name: string;
  } | null;
  source: string;
  status: string;
  status_display: string;
  assignment_queue: string | null;
  assigned_to: {
    id: number;
    name: string;
    employee_code: string;
  } | null;
  sla: {
    status: CcmLeadSlaStatus;
    deadline: string | null;
    breached: boolean;
  };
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
  filters: Record<string, string | number | undefined>;
}

export interface CcmLeadSiteVisitItem {
  id: number;
  site_visit_code: string;
  scheduled_date: string;
  scheduled_time: string | null;
  status: string;
  visit_mode: string | null;
  feedback: string | null;
  assigned_exec_name: string | null;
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
  customer: {
    id: number;
    name: string;
    mobile: string;
    email: string | null;
  };
  project: {
    id: number;
    name: string;
    location: string | null;
    builder: {
      id: number;
      name: string;
    } | null;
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
  next_followup: {
    due_at: string | null;
    due_status: CcmLeadFollowupDue;
  };
  calls_count: number;
  followups_count: number;
  site_visits_count: number;
  site_visits: CcmLeadSiteVisitItem[];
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

export interface CcmTeamExecutiveOption {
  id: number;
  employee_code: string;
  name: string;
  active_leads: number;
  max_capacity: number;
  capacity_percent: number;
  available_capacity: number;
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
