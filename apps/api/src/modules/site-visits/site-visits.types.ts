export interface SiteVisitActor {
  id: number;
  ip?: string | null;
  userAgent?: string | null;
  impersonatorId?: number | null;
}

export interface SiteVisitRowRaw {
  id: number;
  site_visit_code: string;
  lead_id: number;
  lead_code: string;
  lead_status: string;
  lead_source: string;
  lead_attribution_type: string | null;
  lead_attribution_locked_until: string | null;
  source_partner_id: number | null;
  partner_name: string | null;
  partner_code: string | null;
  customer_id: number;
  customer_code: string | null;
  customer_name: string;
  customer_mobile: string;
  customer_email: string | null;
  project_id: number;
  project_code: string | null;
  project_name: string;
  project_location: string | null;
  builder_id: number | null;
  builder_name: string | null;
  scheduled_date: string;
  scheduled_time: string | null;
  assigned_sales_executive: number | null;
  exec_employee_code: string | null;
  exec_first_name: string | null;
  exec_last_name: string | null;
  exec_mobile: string | null;
  exec_email: string | null;
  status: string;
  feedback: string | null;
  created_by: number | null;
  creator_first_name: string | null;
  creator_last_name: string | null;
  cancelled_by: number | null;
  cancelled_by_first: string | null;
  cancelled_by_last: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  reassigned_by: number | null;
  reassigned_by_first: string | null;
  reassigned_by_last: string | null;
  reassigned_at: string | null;
  reassignment_reason: string | null;
  rescheduled_by: number | null;
  rescheduled_by_first: string | null;
  rescheduled_by_last: string | null;
  rescheduled_at: string | null;
  reschedule_reason: string | null;
  reschedule_count: number;
  created_at: string;
  updated_at: string;
}

export interface SiteVisitExecutiveTargetRow {
  id: number;
  first_name: string;
  last_name: string | null;
  city_id: number | null;
  role_category: string;
  role_slug: string;
  role_name: string;
  status: string;
}
