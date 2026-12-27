/**
 * Shared City Admin Employee Management contracts (RESPONSIBILITY-CA-02).
 */

export const CALL_CENTER_SYSTEM_ROLES = [
  'call_center_manager',
  'call_center_executive',
] as const;

export type CallCenterSystemRoleSlug = (typeof CALL_CENTER_SYSTEM_ROLES)[number];

export const CITY_ADMIN_EMPLOYEE_ROLES = [
  'sales_manager',
  'sales_executive',
] as const;

export type EmployeeRoleSlug = (typeof CITY_ADMIN_EMPLOYEE_ROLES)[number];

export type EmployeeStatus =
  | 'pending_setup'
  | 'active'
  | 'inactive'
  | 'suspended'
  | 'deleted';

export interface EmployeeRoleRef {
  id: number;
  slug: EmployeeRoleSlug;
  name: string;
}

export interface EmployeeManagerRef {
  id: number;
  name: string;
  role_slug: EmployeeRoleSlug;
}

export interface EmployeeCityRef {
  id: number;
  name: string;
  state_code: string;
}

export interface EmployeeSessionItem {
  id: string;
  device: string;
  ip_address: string;
  last_active_at: string;
}

export interface EmployeeAuditLogItem {
  id: number;
  action: string;
  actor_name: string | null;
  summary: string;
  created_at: string;
}

export interface EmployeePerformanceMetrics {
  leads_assigned: number;
  leads_converted: number;
  site_visits_scheduled: number;
  site_visits_completed: number;
  bookings_confirmed: number;
  conversion_percent: number;
  team_size?: number;
}

export interface EmployeeRecord {
  id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  role: EmployeeRoleRef;
  manager: EmployeeManagerRef | null;
  city: EmployeeCityRef;
  status: EmployeeStatus;
  twofa_enabled: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface EmployeeDetailRecord extends EmployeeRecord {
  email_verified_at: string | null;
  last_login_ip: string | null;
  created_by: { id: number; name: string } | null;
  updated_at: string;
  invite_status: {
    sent_at: string | null;
    expires_at: string | null;
    completed_at: string | null;
    resends: number;
  };
  active_sessions: EmployeeSessionItem[];
  performance: EmployeePerformanceMetrics;
  recent_audit_logs: EmployeeAuditLogItem[];
}

export interface EmployeeListResponse {
  data: EmployeeRecord[];
  city: EmployeeCityRef;
  managers: EmployeeManagerRef[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
  filters: {
    search: string | null;
    role: string;
    status: string;
    show_deleted: boolean;
  };
}
