/**
 * Shared City Admin External Views contracts — Builders & Partners (RESPONSIBILITY-CA-09).
 */

export interface CityExternalCityRef {
  id: number;
  name: string;
  state_code?: string;
}

export interface CityBuilderListItem {
  id: number;
  builder_code: string;
  name: string;
  type: string;
  rera_number: string | null;
  contact_person: string | null;
  contact_email: string | null;
  contact_mobile: string | null;
  login_email: string;
  status: string;
  city_mapping_status: string;
  city_mapped_since: string;
  own_city_projects_count: number;
  own_city_units_count: number;
  own_city_bookings_count: number;
  own_city_confirmed_bookings: number;
  created_at: string;
}

export interface CityBuilderListResponse {
  data: CityBuilderListItem[];
  city: CityExternalCityRef;
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
  filters: {
    search: string | null;
    type: string;
    status: string;
  };
}

export interface CityBuilderDetailRecord {
  id: number;
  builder_code: string;
  name: string;
  type: string;
  gstin: string | null;
  pan: string | null;
  rera_number: string | null;
  authorized_contact: string | null;
  contact_mobile: string | null;
  contact_email: string | null;
  login_email: string;
  status: string;
  twofa_enabled: boolean;
  last_login_at: string | null;
  created_at: string;
  city_mapping: {
    city_id: number;
    city_name: string;
    status: string;
    mapped_since: string;
  };
  agreement: {
    document_url: string | null;
    signed_at: string | null;
    uploaded: boolean;
  };
  summary_own_city: {
    total_projects: number;
    published_projects: number;
    pending_approval_projects: number;
    total_units: number;
    units_available: number;
    units_booked: number;
    units_sold: number;
    total_bookings: number;
    confirmed_bookings: number;
    cancelled_bookings: number;
    total_business_value: number;
    commission_received: number;
    commission_pending: number;
  };
  projects_in_own_city: Array<{
    id: number;
    project_code: string;
    name: string;
    project_type: string;
    status: string;
    units_count: number;
    units_available: number;
    units_booked: number;
    units_sold: number;
    submitted_at: string | null;
    approved_at: string | null;
  }>;
  actions_available: {
    can_edit: false;
    can_suspend: false;
    can_deactivate: false;
    can_impersonate: false;
    can_change_city_mapping: false;
  };
}

export interface CityBuildersStatsResponse {
  city_id: number;
  total_builders: number;
  by_type: Record<string, number>;
  by_status: Record<string, number>;
  with_agreement: number;
  without_agreement: number;
  total_projects: number;
  total_units: number;
}

export interface CityPartnerListItem {
  id: number;
  partner_code: string;
  referral_code: string | null;
  name: string;
  category: string;
  business_name: string | null;
  mobile: string;
  email: string | null;
  pan: string | null;
  status: string;
  city_mapping_status: string;
  city_mapped_since: string;
  own_city_leads_count: number;
  own_city_bookings_count: number;
  own_city_commission_earned: number;
  own_city_commission_paid: number;
  own_city_commission_payable: number;
  created_at: string;
}

export interface CityPartnerListResponse {
  data: CityPartnerListItem[];
  city: CityExternalCityRef;
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
  filters: {
    search: string | null;
    category: string;
    status: string;
  };
}

export interface CityPartnerDetailRecord {
  id: number;
  partner_code: string;
  referral_code: string | null;
  name: string;
  category: string;
  business_name: string | null;
  gstin: string | null;
  business_address: string | null;
  rera_agent_number: string | null;
  pan: string | null;
  pan_verified: boolean;
  kyc_status: string | null;
  mobile: string;
  email: string | null;
  mobile_verified: boolean;
  email_verified: boolean;
  bank_details: {
    bank_account_name: string | null;
    bank_account_number: string | null;
    bank_ifsc: string | null;
    bank_name: string | null;
    bank_verified: boolean;
  };
  status: string;
  twofa_enabled: boolean;
  last_login_at: string | null;
  approved_at: string | null;
  created_at: string;
  city_mapping: {
    city_id: number;
    city_name: string;
    status: string;
    mapped_since: string;
  };
  summary_own_city: {
    total_leads: number;
    approved_leads: number;
    duplicate_leads: number;
    rejected_leads: number;
    total_bookings: number;
    confirmed_bookings: number;
    cancelled_bookings: number;
    total_business_value: number;
    commission_earned: number;
    commission_paid: number;
    commission_payable: number;
    commission_clawback: number;
  };
  recent_leads_own_city: Array<{
    id: number;
    lead_code: string;
    customer_name: string;
    project_name: string | null;
    status: string;
    created_at: string;
  }>;
  recent_bookings_own_city: Array<{
    id: number;
    booking_code: string;
    customer_name: string;
    project_name: string | null;
    unit_number: string | null;
    status: string;
    booking_date: string;
    total_value: number | null;
  }>;
  actions_available: {
    can_edit: false;
    can_approve: false;
    can_reject: false;
    can_suspend: false;
    can_deactivate: false;
    can_change_city_mapping: false;
    can_impersonate: false;
  };
}

export interface CityPartnersStatsResponse {
  city_id: number;
  total_partners: number;
  by_category: Record<string, number>;
  by_status: Record<string, number>;
  total_leads_from_partners: number;
  total_bookings_from_partners: number;
  total_commission_earned: number;
  total_commission_paid: number;
  total_commission_payable: number;
}
