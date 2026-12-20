export type ExternalUserRole = 'accountant' | 'marketing';

export type ExternalUserStatus =
  | 'active'
  | 'pending_setup'
  | 'inactive'
  | 'suspended'
  | 'deleted';

export interface ExternalUserSession {
  id: string;
  device: string;
  ip_address: string;
  last_active_at: string;
}

export interface ExternalUserInviteStatus {
  sent_at: string;
  expires_at: string;
  completed_at: string | null;
  resends: number;
  invite_token: string;
}

export interface ExternalUserAuditLog {
  id: string;
  user_id: number;
  action:
    | 'create'
    | 'invite_sent'
    | 'invite_resent'
    | 'invite_completed'
    | 'update'
    | 'status_change'
    | 'delete'
    | 'restore'
    | 'force_logout'
    | 'impersonation_start';
  summary: string;
  actor: string;
  timestamp: string;
}

export interface ExternalUserRecord {
  id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  role: ExternalUserRole;
  status: ExternalUserStatus;
  twofa_enabled: boolean;
  email_verified_at: string | null;
  last_login_at: string | null;
  last_login_ip: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  invite_status: ExternalUserInviteStatus;
  active_sessions: ExternalUserSession[];
}
