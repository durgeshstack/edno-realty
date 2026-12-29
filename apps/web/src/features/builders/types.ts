export type BuilderType = 'international' | 'national' | 'regional' | 'local';

export type BuilderStatus =
  | 'pending_setup'
  | 'active'
  | 'inactive'
  | 'suspended'
  | 'deactivated'
  | 'deleted';

export interface BuilderCityMapping {
  id: number;
  name: string;
  state_code: string;
  status: 'active' | 'suspended';
  published_projects: number;
}

export interface BuilderProjectSummary {
  id: number;
  name: string;
  city_id: number;
  city_name: string;
  status: 'published' | 'draft' | 'archived';
}

export interface BuilderSession {
  id: string;
  device: string;
  ip_address: string;
  last_active_at: string;
}

export interface BuilderInviteStatus {
  sent_at: string;
  expires_at: string;
  completed_at: string | null;
  resends: number;
  invite_token: string;
}

export interface BuilderAuditLog {
  id: string;
  builder_id: number;
  action:
    | 'create'
    | 'invite_sent'
    | 'invite_resent'
    | 'invite_completed'
    | 'update'
    | 'status_change'
    | 'city_added'
    | 'city_removed'
    | 'agreement_uploaded'
    | 'agreement_removed'
    | 'delete'
    | 'restore'
    | 'force_logout';
  summary: string;
  actor: string;
  timestamp: string;
}

export interface BuilderRecord {
  id: number;
  builder_code: string;
  name: string;
  type: BuilderType;
  gstin: string;
  pan: string;
  rera_number: string;
  authorized_contact: string;
  contact_mobile: string;
  contact_email: string;
  login_email: string;
  agreement_document_name: string | null;
  agreement_signed_at: string | null;
  cities: BuilderCityMapping[];
  projects: BuilderProjectSummary[];
  active_bookings_count: number;
  status: BuilderStatus;
  twofa_enabled: boolean;
  email_verified_at: string | null;
  last_login_at: string | null;
  last_login_ip: string | null;
  onboarded_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  invite_status: BuilderInviteStatus;
  active_sessions: BuilderSession[];
}

export interface BuilderDeleteBlockDetails {
  reason: 'published_projects_exist' | 'active_bookings_exist' | 'both';
  published_projects_count: number;
  active_bookings_count: number;
}
