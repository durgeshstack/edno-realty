import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export interface CrmProfileData {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  role: string;
  city: {
    id: number;
    name: string;
    state_code: string | null;
  } | null;
}

export interface CrmTeamMember {
  id: number;
  employee_code: string;
  name: string;
  role_slug: string;
  role_name: string;
  status: string;
  active_leads_count: number;
  followups_count: number;
  qualified_count: number;
  visits_completed: number;
  bookings_count: number;
  overdue_followups: number;
  sla_adherence_pct: number;
}

export interface CrmLeadItem {
  id: number;
  lead_code: string;
  status: string;
  assignment_queue: string | null;
  source: string;
  source_priority_rank: number;
  source_priority_label: string;
  customer: {
    id: number;
    name: string;
    mobile_masked: string;
    email: string | null;
  };
  project: {
    id: number;
    name: string;
    location: string | null;
    builder_id: number | null;
    builder_name: string | null;
  } | null;
  city: {
    id: number;
    name: string;
  };
  partner: {
    id: number;
    partner_code: string;
    name: string;
  } | null;
  attribution_type: string | null;
  attribution_locked_until: string | null;
  lock_days_remaining: number;
  duplicate_status: string | null;
  duplicate_of_lead_id: number | null;
  assigned_to: {
    id: number;
    name: string;
    role_slug: string;
  } | null;
  notes: string | null;
  sla_minutes_elapsed: number;
  sla_breached: boolean;
  action_deadline: string | null;
  next_followup_at: string | null;
  latest_booking: {
    id: number;
    booking_code: string;
    status: string;
    unit_id: number;
    unit_number: string;
    total_value: number;
    agreement_value: number;
    booking_amount: number;
    builder_confirmed_at: string | null;
    crm_verified_at: string | null;
  } | null;
  created_at: string;
  updated_at: string;
}

export interface CrmSiteVisitItem {
  id: number;
  site_visit_code: string;
  lead_id: number;
  lead_code: string;
  customer_name: string;
  customer_mobile_masked: string;
  project_id: number;
  project_name: string;
  project_location: string | null;
  scheduled_date: string;
  scheduled_time: string | null;
  status: string;
  feedback: string | null;
  assigned_exec_id: number | null;
  assigned_exec_name: string | null;
}

export interface CrmUnitRef {
  id: number;
  project_id: number;
  unit_number: string;
  floor: string | null;
  unit_type: string;
  area_sqft: number;
  price: number;
  status: string;
}

export interface CrmCommunicationItem {
  id: number;
  lead_id: number;
  lead_code: string;
  channel: string;
  direction: string;
  content: string | null;
  duration: number | null;
  status: string | null;
  user_name: string | null;
  created_at: string;
}

export interface CrmBookingWatchItem {
  id: number;
  booking_code: string;
  status: string;
  project_name: string;
  unit_number: string;
  customer_name: string;
  partner_code: string | null;
  total_value: number;
  commission_amount: number;
  clawback_status: string;
  cancellation_reason: string | null;
  builder_confirmed_at: string | null;
  crm_verified_at: string | null;
  updated_at: string;
}

export interface CrmProjectFunnelItem {
  project_id: number;
  project_name: string;
  builder_name: string | null;
  leads_count: number;
  visits_count: number;
  bookings_count: number;
  partner_bookings_count: number;
}

export interface CallCenterWorkspaceData {
  sla_target_minutes: number;
  sla_warning_minutes: number;
  leads: CrmLeadItem[];
  duplicates_count: number;
  sales_executives: CrmTeamMember[];
  communications: CrmCommunicationItem[];
}

export interface CallCenterManagerDashboardData {
  kpis: {
    total_active: number;
    unassigned_count: number;
    escalations_count: number;
    avg_response_minutes: number;
    qualified_count: number;
    qualified_rate_pct: number;
    partner_locked_count: number;
    duplicates_count: number;
  };
  leads: CrmLeadItem[];
  escalations: CrmLeadItem[];
  team: CrmTeamMember[];
  source_breakdown: Array<{ key: string; label: string; count: number; pct: number }>;
}

export interface SalesWorkspaceData {
  leads: CrmLeadItem[];
  site_visits: CrmSiteVisitItem[];
  units: CrmUnitRef[];
  communications: CrmCommunicationItem[];
}

export interface SalesManagerDashboardData {
  kpis: {
    assigned_leads: number;
    team_count: number;
    visits_completed: number;
    visit_to_lead_pct: number;
    bookings_closed: number;
    visit_to_booking_pct: number;
    pending_dual_verify: number;
    pending_pipeline_value: number;
  };
  team: CrmTeamMember[];
  leads: CrmLeadItem[];
  project_funnel: CrmProjectFunnelItem[];
  clawback_watch: CrmBookingWatchItem[];
  pending_exceptions: CrmBookingWatchItem[];
  filter_options: {
    projects: Array<{ id: number; name: string }>;
    builders: Array<{ id: number; name: string }>;
  };
}

export async function fetchCrmMe() {
  const res = await apiClient.get<ApiSuccessResponse<CrmProfileData>>('/crm/me');
  return res.data;
}

export async function fetchCallCenterWorkspace() {
  const res = await apiClient.get<ApiSuccessResponse<CallCenterWorkspaceData>>(
    '/crm/call-center/workspace',
  );
  return res.data;
}

export async function fetchCallCenterManagerDashboard() {
  const res = await apiClient.get<ApiSuccessResponse<CallCenterManagerDashboardData>>(
    '/crm/call-center/manager-dashboard',
  );
  return res.data;
}

export async function fetchSalesWorkspace() {
  const res = await apiClient.get<ApiSuccessResponse<SalesWorkspaceData>>('/crm/sales/workspace');
  return res.data;
}

export async function fetchSalesManagerDashboard(params?: {
  days?: number;
  project_id?: number;
  builder_id?: number;
  source?: string;
  exec_id?: number;
}) {
  const res = await apiClient.get<ApiSuccessResponse<SalesManagerDashboardData>>(
    '/crm/sales/manager-dashboard',
    { params },
  );
  return res.data;
}

export async function updateCrmLeadStatus(leadId: number, status: string, notes?: string) {
  const res = await apiClient.patch<ApiSuccessResponse<{ id: number; status: string }>>(
    `/crm/leads/${leadId}/status`,
    { status, notes },
  );
  return res.data;
}

export async function logCrmCommunication(
  leadId: number,
  payload: {
    channel: 'call' | 'whatsapp' | 'sms' | 'email' | 'note';
    direction?: 'inbound' | 'outbound' | 'internal';
    outcome?: string;
    content: string;
    duration?: number;
    next_followup_at?: string;
  },
) {
  const res = await apiClient.post<ApiSuccessResponse<{ id: number }>>(
    `/crm/leads/${leadId}/communications`,
    payload,
  );
  return res.data;
}

export async function handoffCrmLeadToSales(
  leadId: number,
  payload: { sales_exec_id: number; notes?: string },
) {
  const res = await apiClient.post<ApiSuccessResponse<{ id: number; assignment_queue: string }>>(
    `/crm/leads/${leadId}/handoff`,
    payload,
  );
  return res.data;
}

export async function assignCrmLead(
  leadId: number,
  payload: { assigned_to: number; reason: string; notes: string },
) {
  const res = await apiClient.post<ApiSuccessResponse<{ id: number; assignment_queue: string }>>(
    `/crm/leads/${leadId}/assign`,
    payload,
  );
  return res.data;
}

export async function updateCrmSiteVisitStatus(
  visitId: number,
  payload: { status: 'requested' | 'scheduled' | 'completed' | 'cancelled' | 'no_show'; feedback?: string },
) {
  const res = await apiClient.post<ApiSuccessResponse<{ id: number; status: string }>>(
    `/crm/site-visits/${visitId}/status`,
    payload,
  );
  return res.data;
}

export async function createCrmBookingEntry(payload: {
  lead_id: number;
  unit_id: number;
  booking_date: string;
  booking_amount: number;
  agreement_value: number;
  notes?: string;
}) {
  const res = await apiClient.post<ApiSuccessResponse<{ id: number; booking_code: string; status: string }>>(
    '/crm/bookings',
    payload,
  );
  return res.data;
}

export async function verifyCrmBooking(bookingId: number, notes?: string) {
  const res = await apiClient.post<ApiSuccessResponse<{ id: number; booking_code: string; status: string }>>(
    `/crm/bookings/${bookingId}/crm-verify`,
    { notes },
  );
  return res.data;
}
