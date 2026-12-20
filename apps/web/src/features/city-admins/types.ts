export type CityAdminStatus = 'active' | 'pending_setup' | 'inactive' | 'suspended' | 'deleted';

export type ImpersonationMode = 'read_only' | 'full_access';

export interface CityAdminCityRef {
  id: number;
  name: string;
  state_code: string;
  active_partners: number;
  active_builders: number;
  active_projects: number;
}

export interface CityAdminSession {
  id: string;
  device: string;
  ip_address: string;
  last_active_at: string;
}

export interface CityAdminInviteStatus {
  sent_at: string;
  expires_at: string;
  completed_at: string | null;
  resends: number;
  invite_token: string;
}

export interface CityAdminAuditLog {
  id: string;
  user_id: number;
  action:
    | 'create'
    | 'invite_sent'
    | 'invite_resent'
    | 'invite_completed'
    | 'update'
    | 'status_change'
    | 'unassign_admin'
    | 'assign_admin'
    | 'delete'
    | 'restore'
    | 'force_logout'
    | 'impersonation_start'
    | 'impersonation_end';
  summary: string;
  actor: string;
  impersonator_id?: number;
  impersonated_user_id?: number;
  timestamp: string;
}

export interface CityAdminRecord {
  id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  city: CityAdminCityRef | null;
  status: CityAdminStatus;
  twofa_enabled: boolean;
  email_verified_at: string | null;
  last_login_at: string | null;
  last_login_ip: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  invite_status: CityAdminInviteStatus;
  active_sessions: CityAdminSession[];
}

export interface ActiveImpersonation {
  session_id: string;
  target_user_id: number;
  target_name: string;
  target_city_name: string | null;
  mode: ImpersonationMode;
  started_at: number;
  expires_at: number;
}

export interface CityAdminBlockedDetails {
  reason: 'active_data_block' | 'city_assigned';
  city_id: number;
  city_name: string;
  active_partners?: number;
  active_builders?: number;
  active_projects?: number;
}

export interface PasswordPolicyResult {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasDigit: boolean;
  hasSpecial: boolean;
  valid: boolean;
}
