export interface LeadActor {
  id: number;
  ip?: string | null;
  userAgent?: string | null;
  impersonatorId?: number | null;
}

export interface LeadRowRaw {
  id: number;
  lead_code: string;
  customer_id: number;
  customer_code: string | null;
  customer_name: string;
  customer_mobile: string;
  customer_email: string | null;
  project_id: number | null;
  project_code: string | null;
  project_name: string | null;
  builder_id: number | null;
  builder_name: string | null;
  city_id: number;
  city_name: string;
  source: string;
  source_partner_id: number | null;
  partner_code: string | null;
  partner_name: string | null;
  source_referral_code: string | null;
  status: string;
  current_assigned_to: number | null;
  assigned_employee_code: string | null;
  assigned_first_name: string | null;
  assigned_last_name: string | null;
  assigned_role_name: string | null;
  assigned_role_slug: string | null;
  assigned_email: string | null;
  assigned_mobile: string | null;
  assignment_queue: string | null;
  duplicate_of_lead_id: number | null;
  duplicate_of_lead_code: string | null;
  duplicate_status: string | null;
  attribution_type: string | null;
  attribution_locked_until: string | null;
  notes: string | null;
  sla_breached: boolean;
  action_deadline: string | null;
  first_call_completed_at: string | null;
  reassigned_count: number;
  escalated_count: number;
  created_at: string;
  updated_at: string;
}

export interface LeadEmployeeTargetRow {
  id: number;
  first_name: string;
  last_name: string | null;
  city_id: number | null;
  role_category: string;
  role_slug: string;
  role_name: string;
  status: string;
}
