/**
 * Shared City Admin Site Visits contracts (RESPONSIBILITY-CA-04).
 */

export const SITE_VISIT_STATUSES = [
  'scheduled',
  'completed',
  'cancelled',
  'no_show',
] as const;

export type SiteVisitStatus = (typeof SITE_VISIT_STATUSES)[number];

export const SITE_VISIT_MAX_RESCHEDULES = 5;

export interface SiteVisitCityRef {
  id: number;
  name: string;
  state_code?: string;
}

export interface SiteVisitListItem {
  id: number;
  site_visit_code: string;
  lead: {
    id: number;
    lead_code: string;
    customer: {
      id: number;
      name: string;
      mobile: string;
    };
    status: string;
  };
  project: {
    id: number;
    name: string;
    builder: { id: number; name: string } | null;
  };
  scheduled_date: string;
  scheduled_time: string | null;
  assigned_sales_executive: {
    id: number;
    employee_code: string | null;
    name: string;
    mobile: string | null;
  } | null;
  status: SiteVisitStatus;
  feedback: string | null;
  has_feedback: boolean;
  reschedule_count: number;
  created_at: string;
  updated_at: string;
  actions_available: {
    can_cancel: boolean;
    can_reassign: boolean;
    can_reschedule: boolean;
  };
}

export interface SiteVisitListResponse {
  data: SiteVisitListItem[];
  city: SiteVisitCityRef;
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
  filters: {
    status: string;
    project_id: number | null;
    assigned_to: number | null;
    date_from: string | null;
    date_to: string | null;
  };
  options: {
    projects: Array<{ id: number; name: string }>;
    executives: Array<{ id: number; name: string; role: string; role_slug: string }>;
  };
}

export interface SiteVisitStatusHistoryItem {
  id: number;
  from_status: string | null;
  to_status: string;
  changed_by: { id: number; name: string } | null;
  notes: string | null;
  created_at: string;
}

export interface SiteVisitDetailRecord {
  id: number;
  site_visit_code: string;
  status: SiteVisitStatus;
  scheduled_date: string;
  scheduled_time: string | null;
  feedback: string | null;
  created_by: { id: number; name: string } | null;
  created_at: string;
  updated_at: string;
  lead: {
    id: number;
    lead_code: string;
    status: string;
    source: string;
    source_partner: {
      id: number;
      name: string;
      partner_code: string | null;
    } | null;
    attribution_type: string;
    attribution_locked_until: string | null;
  };
  customer: {
    id: number;
    customer_code: string | null;
    name: string;
    mobile: string;
    email: string | null;
  };
  project: {
    id: number;
    project_code: string | null;
    name: string;
    builder: { id: number; name: string } | null;
    city: SiteVisitCityRef;
    location: string | null;
  };
  assigned_sales_executive: {
    id: number;
    employee_code: string | null;
    name: string;
    mobile: string | null;
    email: string | null;
  } | null;
  booking: {
    id: number;
    booking_code: string;
    status: string;
    booking_date: string;
    total_value: number | null;
  } | null;
  override_info: {
    cancelled_by: { id: number; name: string } | null;
    cancelled_at: string | null;
    cancellation_reason: string | null;
    reassigned_by: { id: number; name: string } | null;
    reassigned_at: string | null;
    reassignment_reason: string | null;
    rescheduled_by: { id: number; name: string } | null;
    rescheduled_at: string | null;
    reschedule_reason: string | null;
    reschedule_count: number;
  };
  status_history: SiteVisitStatusHistoryItem[];
  actions_available: {
    can_cancel: boolean;
    can_reassign: boolean;
    can_reschedule: boolean;
  };
}

export interface SiteVisitCalendarVisitItem {
  id: number;
  site_visit_code: string;
  scheduled_time: string | null;
  customer_name: string;
  project_name: string;
  assigned_to: string | null;
  status: SiteVisitStatus;
}

export interface SiteVisitCalendarDay {
  date: string;
  total: number;
  scheduled: number;
  completed: number;
  cancelled: number;
  no_show: number;
  visits: SiteVisitCalendarVisitItem[];
}

export interface SiteVisitCalendarResponse {
  month: number;
  year: number;
  view: 'month' | 'week';
  days: SiteVisitCalendarDay[];
  summary: {
    total_visits: number;
    scheduled: number;
    completed: number;
    cancelled: number;
    no_show: number;
  };
}

export interface SiteVisitCancelResponse {
  id: number;
  status: 'cancelled';
  cancelled_at: string;
  cancelled_by: { id: number; name: string };
  reason: string;
  message: string;
}

export interface SiteVisitReassignResponse {
  id: number;
  from_executive: { id: number; name: string } | null;
  to_executive: { id: number; name: string };
  reassigned_at: string;
  reason: string;
  message: string;
}

export interface SiteVisitRescheduleResponse {
  id: number;
  from_date: string;
  to_date: string;
  from_time: string | null;
  to_time: string | null;
  rescheduled_at: string;
  reason: string;
  reschedule_count: number;
  message: string;
}

export interface SiteVisitHistoryResponse {
  site_visit_id: number;
  site_visit_code: string;
  history: SiteVisitStatusHistoryItem[];
}

export interface SiteVisitStatsResponse {
  city_id: number;
  today: {
    scheduled: number;
    completed: number;
    cancelled: number;
    no_show: number;
  };
  this_week: {
    total: number;
    scheduled: number;
    completed: number;
    cancelled: number;
    no_show: number;
    completion_rate_percent: number;
  };
  this_month: {
    total: number;
    scheduled: number;
    completed: number;
    cancelled: number;
    no_show: number;
    completion_rate_percent: number;
    no_show_rate_percent: number;
  };
  by_executive: Array<{
    id: number;
    name: string;
    scheduled: number;
    completed: number;
    completion_rate: number;
  }>;
}
