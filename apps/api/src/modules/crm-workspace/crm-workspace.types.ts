export interface CrmActorContext {
  userId: number;
  role: string;
  email: string;
  firstName: string;
  lastName: string;
  cityId: number | null;
  cityName: string | null;
  stateCode: string | null;
  ipAddress: string | null;
  userAgent: string | null;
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
