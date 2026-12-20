export type PartnerCategory = 'professional' | 'individual';

export type PartnerStatus =
  | 'pending_password_setup'
  | 'active'
  | 'suspended'
  | 'deactivated'
  | 'deleted';

export interface PartnerCityMapping {
  id: number;
  name: string;
  state_code: string;
  status: 'active' | 'suspended';
  active_leads: number;
}

export interface PartnerKycDoc {
  key: 'pan' | 'aadhaar' | 'business_proof' | 'rera_cert';
  label: string;
  file_name: string;
  uploaded: boolean;
}

export interface PartnerBankDetails {
  account_name: string;
  account_number: string;
  ifsc: string;
  bank_name: string;
}

export interface PartnerSession {
  id: string;
  device: string;
  ip_address: string;
  last_active_at: string;
}

export interface PartnerAuditLog {
  id: string;
  partner_id: number;
  action:
    | 'create'
    | 'approve'
    | 'reject'
    | 'update'
    | 'city_added'
    | 'city_removed'
    | 'status_change'
    | 'delete'
    | 'restore'
    | 'invite_resent'
    | 'force_logout';
  summary: string;
  actor: string;
  timestamp: string;
}

export interface PendingPartnerRequest {
  id: number;
  reference_code: string;
  name: string;
  email: string;
  email_verified: boolean;
  mobile: string;
  category: PartnerCategory;
  business_name: string;
  gstin: string;
  business_address: string;
  rera_agent_number: string;
  pan: string;
  kyc_docs: PartnerKycDoc[];
  bank: PartnerBankDetails;
  city_preferences: number[];
  internal_notes: string;
  status: 'pending' | 'approved' | 'rejected';
  rejection_reason?: string;
  submitted_at: string;
}

export interface PartnerRecord {
  id: number;
  partner_code: string;
  referral_code: string;
  name: string;
  email: string;
  mobile: string;
  category: PartnerCategory;
  business_name: string;
  gstin: string;
  business_address: string;
  rera_agent_number: string;
  pan: string;
  bank: PartnerBankDetails;
  cities: PartnerCityMapping[];
  status: PartnerStatus;
  twofa_enabled: boolean;
  total_leads: number;
  bookings_count: number;
  commission_total: number;
  commission_paid: number;
  payouts_count: number;
  invite_token: string;
  invite_resends: number;
  last_login_at: string | null;
  last_login_ip: string | null;
  approved_by: string;
  approved_at: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  active_sessions: PartnerSession[];
}

export interface PartnerDeleteBlockDetails {
  total_leads: number;
  commission_total: number;
  payouts_count: number;
}
