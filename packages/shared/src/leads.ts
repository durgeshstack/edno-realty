/**
 * Shared City Admin Leads Management contracts (RESPONSIBILITY-CA-03).
 */

export const LEAD_STATUSES = [
  'new',
  'assigned',
  'first_call_completed',
  'interested',
  'not_interested',
  'follow_up',
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'booking_verified',
  'commission_received',
  'partner_paid',
  'lost',
  'cancelled',
  'duplicate',
  'invalid',
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_TERMINAL_STATUSES = [
  'booking_verified',
  'partner_paid',
  'lost',
  'not_interested',
  'cancelled',
  'invalid',
  'duplicate',
] as const;

export type LeadTerminalStatus = (typeof LEAD_TERMINAL_STATUSES)[number];

export const LEAD_ACTIVE_STATUSES = [
  'new',
  'assigned',
  'first_call_completed',
  'interested',
  'follow_up',
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'commission_received',
] as const;

export const LEAD_MANUAL_BLOCKED_STATUSES = [
  'booking_completed',
  'booking_verified',
] as const;

export const LEAD_REASON_REQUIRED_STATUSES = [
  'lost',
  'not_interested',
  'cancelled',
  'invalid',
  'duplicate',
] as const;

export const LEAD_SOURCES = [
  'partner',
  'customer_portal',
  'marketing',
  'walk_in',
  'company_customer',
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_DUPLICATE_STATUSES = [
  'none',
  'pending_review',
  'approved',
  'rejected',
  'merged',
] as const;

export type LeadDuplicateStatus = (typeof LEAD_DUPLICATE_STATUSES)[number];

export const LEAD_ASSIGNMENT_QUEUES = ['call_center', 'sales'] as const;
export type LeadAssignmentQueue = (typeof LEAD_ASSIGNMENT_QUEUES)[number];

export const LEAD_DUPLICATE_RESOLVE_ACTIONS = [
  'approve',
  'reject',
  'merge',
  'keep_existing',
] as const;
export type LeadDuplicateResolveAction = (typeof LEAD_DUPLICATE_RESOLVE_ACTIONS)[number];

export interface LeadCityRef {
  id: number;
  name: string;
  state_code?: string;
}

export interface LeadCustomerRef {
  id: number;
  customer_code?: string | null;
  name: string;
  mobile: string;
  email: string | null;
  city?: LeadCityRef | null;
}

export interface LeadProjectRef {
  id: number;
  project_code?: string | null;
  name: string;
  builder?: { id: number; name: string } | null;
  city?: LeadCityRef | null;
}

export interface LeadPartnerRef {
  id: number;
  partner_code?: string | null;
  name: string;
  referral_code?: string | null;
}

export interface LeadAssigneeRef {
  id: number;
  employee_code?: string | null;
  name: string;
  role: string;
  role_slug?: string;
  email?: string | null;
  mobile?: string | null;
}

export interface LeadListItem {
  id: number;
  lead_code: string;
  customer: LeadCustomerRef;
  project: LeadProjectRef | null;
  source: LeadSource | string;
  source_partner: LeadPartnerRef | null;
  attribution_type: string;
  attribution_locked_until: string | null;
  status: LeadStatus;
  assignment_queue: LeadAssignmentQueue | string | null;
  current_assigned_to: LeadAssigneeRef | null;
  duplicate_status: LeadDuplicateStatus | string;
  sla_breached: boolean;
  created_at: string;
  updated_at: string;
}

export interface LeadFilterOption {
  id: number;
  name: string;
  extra?: string;
}

export interface LeadListResponse {
  data: LeadListItem[];
  city: LeadCityRef;
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
  filters: {
    status: string;
    source: string;
    show_terminal: boolean;
  };
  options: {
    projects: LeadFilterOption[];
    employees: Array<{ id: number; name: string; role: string; role_slug: string }>;
    partners: LeadFilterOption[];
  };
}

export interface LeadSlaInfo {
  sla_breached: boolean;
  action_deadline: string | null;
  first_call_completed_at: string | null;
  reassigned_count: number;
  escalated_count: number;
}

export interface LeadBookingSummary {
  id: number;
  booking_code: string;
  status: string;
  booking_date: string;
  booking_amount: number | null;
  total_value: number | null;
  agreement_value: number | null;
}

export interface LeadFollowupItem {
  id: number;
  type: string;
  outcome: string | null;
  notes: string | null;
  next_followup_at: string | null;
  user: { id: number; name: string } | null;
  created_at: string;
}

export interface LeadTimelinePreviewItem {
  date: string;
  event: string;
}

export interface LeadDetailRecord {
  id: number;
  lead_code: string;
  status: LeadStatus;
  assignment_queue: LeadAssignmentQueue | string | null;
  source: LeadSource | string;
  source_partner: LeadPartnerRef | null;
  source_referral_code: string | null;
  attribution_type: string;
  attribution_locked_until: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  customer: LeadCustomerRef;
  project: LeadProjectRef | null;
  current_assigned_to: LeadAssigneeRef | null;
  duplicate_status: LeadDuplicateStatus | string;
  duplicate_info: {
    duplicate_of_lead_id: number;
    duplicate_of_lead_code: string;
    duplicate_status: string;
  } | null;
  sla_info: LeadSlaInfo;
  booking: LeadBookingSummary | null;
  site_visits_summary: {
    total: number;
    completed: number;
    scheduled: number;
    last_visit: string | null;
  };
  communications_summary: {
    total: number;
    calls: number;
    sms: number;
    whatsapp: number;
    email: number;
    last_contact: string | null;
  };
  timeline_preview: LeadTimelinePreviewItem[];
  followups: LeadFollowupItem[];
  actions_available: {
    can_assign: boolean;
    can_change_status: boolean;
    can_transfer: boolean;
    can_resolve_duplicate: boolean;
    can_view_booking: boolean;
  };
}

export interface LeadAssignResponse {
  id: number;
  current_assigned_to: LeadAssigneeRef;
  assignment_queue: LeadAssignmentQueue;
  assigned_at: string;
  message: string;
}

export interface LeadStatusChangeResponse {
  id: number;
  from_status: LeadStatus;
  to_status: LeadStatus;
  reason: string | null;
  changed_by: { id: number; name: string };
  changed_at: string;
}

export interface LeadTransferResponse {
  id: number;
  from_employee: { id: number; name: string } | null;
  to_employee: { id: number; name: string };
  reason: string;
  transferred_at: string;
}

export interface LeadTimelineEvent {
  type: string;
  timestamp: string;
  actor: {
    type: 'user' | 'partner' | 'system' | 'customer';
    id?: number | null;
    name: string;
  };
  description: string;
}

export interface LeadTimelineResponse {
  lead_id: number;
  lead_code: string;
  total_events: number;
  events: LeadTimelineEvent[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface LeadDuplicateQueueItem {
  id: number;
  lead_code: string;
  customer: {
    name: string;
    mobile: string;
  };
  project: { id: number; name: string } | null;
  source_partner: { id: number; name: string } | null;
  duplicate_of: {
    id: number;
    lead_code: string;
    source_partner: { id: number; name: string } | null;
    created_at: string;
  } | null;
  duplicate_status: LeadDuplicateStatus | string;
  flagged_at: string;
  existing_booking: {
    booking_code: string;
    status: string;
  } | null;
}

export interface LeadDuplicateQueueResponse {
  data: LeadDuplicateQueueItem[];
  city: LeadCityRef;
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface LeadDuplicateResolveResponse {
  new_lead: { id: number; duplicate_status: LeadDuplicateStatus };
  original_lead: { id: number; duplicate_status: LeadDuplicateStatus } | null;
  action: LeadDuplicateResolveAction;
  reason: string;
  resolved_by: { id: number; name: string };
  resolved_at: string;
}

export interface LeadSiteVisitItem {
  id: number;
  site_visit_code: string;
  scheduled_date: string;
  scheduled_time: string | null;
  assigned_sales_executive: { id: number; name: string } | null;
  status: string;
  feedback: string | null;
  created_at: string;
}

export interface LeadSiteVisitsResponse {
  lead_id: number;
  site_visits: LeadSiteVisitItem[];
}

export interface LeadCommunicationItem {
  id: number;
  channel: string;
  direction: string;
  content: string | null;
  duration_seconds: number | null;
  recording_url: string | null;
  status: string | null;
  user: { id: number; name: string } | null;
  created_at: string;
}

export interface LeadCommunicationsResponse {
  lead_id: number;
  communications: LeadCommunicationItem[];
  total: number;
}

export interface LeadStatsResponse {
  city_id: number;
  total_leads: number;
  by_status: Record<string, number>;
  by_source: Record<string, number>;
  sla_breached_count: number;
  duplicate_pending_count: number;
}
