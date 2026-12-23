/**
 * Shared City Admin Customers Management contracts (RESPONSIBILITY-CA-06).
 */

export const CUSTOMER_SOURCES = [
  'partner',
  'customer_portal',
  'marketing',
  'walk_in',
  'company_customer',
] as const;

export type CustomerSource = (typeof CUSTOMER_SOURCES)[number];

export const CUSTOMER_ATTRIBUTION_TYPES = ['partner', 'company'] as const;
export type CustomerAttributionType = (typeof CUSTOMER_ATTRIBUTION_TYPES)[number];

export const CUSTOMER_STATUSES = ['active', 'inactive'] as const;
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

export const CUSTOMER_LOCKED_FIELDS = [
  'customer_code',
  'city_id',
  'source',
  'source_partner_id',
  'source_referral_code',
  'attribution_type',
  'attribution_locked_until',
  'consent_given',
] as const;

export interface CustomerCityRef {
  id: number;
  name: string;
  state_code?: string;
}

export interface CustomerPartnerRef {
  id: number;
  name: string;
  partner_code?: string | null;
  referral_code?: string | null;
}

export interface CustomerListItem {
  id: number;
  customer_code: string;
  first_name: string;
  last_name: string;
  full_name: string;
  mobile: string;
  email: string | null;
  source: CustomerSource | string;
  source_partner: CustomerPartnerRef | null;
  attribution_type: CustomerAttributionType | string;
  attribution_locked_until: string | null;
  consent_given: boolean;
  status: CustomerStatus | string;
  leads_count: number;
  bookings_count: number;
  total_value: number;
  created_at: string;
  last_login_at: string | null;
}

export interface CustomerListResponse {
  data: CustomerListItem[];
  city: CustomerCityRef;
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
  filters: {
    source: string;
    attribution_type: string;
    consent_given: string;
  };
  options: {
    partners: Array<{ id: number; name: string }>;
  };
}

export interface CustomerLeadItem {
  id: number;
  lead_code: string;
  status: string;
  project: { id: number; name: string } | null;
  source: string;
  source_partner: { id: number; name: string } | null;
  assigned_to: { id: number; name: string } | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerBookingItem {
  id: number;
  booking_code: string;
  status: string;
  project: { id: number; name: string } | null;
  unit: { id: number; unit_number: string; unit_type: string | null } | null;
  partner: { id: number; name: string } | null;
  booking_date: string;
  booking_amount: number | null;
  total_value: number | null;
  agreement_value: number | null;
  created_at: string;
}

export interface CustomerCommunicationItem {
  id: number;
  channel: string;
  direction: string;
  content: string | null;
  duration_seconds: number | null;
  recording_url: string | null;
  status: string | null;
  user: { id: number; name: string } | null;
  created_at: string;
}

export interface CustomerEditHistoryItem {
  id: number;
  field_name: string;
  old_value: string | null;
  new_value: string | null;
  edit_reason: string;
  edited_by: { id: number; name: string } | null;
  created_at: string;
}

export interface CustomerTimelineEvent {
  type: string;
  timestamp: string;
  actor: {
    type: 'user' | 'partner' | 'system' | 'customer';
    id?: number | null;
    name: string;
  };
  description: string;
}

export interface CustomerDetailRecord {
  id: number;
  customer_code: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string | null;
  mobile: string;
  email_verified: boolean;
  mobile_verified: boolean;
  city: CustomerCityRef;
  address: string | null;
  source: CustomerSource | string;
  source_partner: CustomerPartnerRef | null;
  source_referral_code: string | null;
  attribution_type: CustomerAttributionType | string;
  attribution_locked_until: string | null;
  consent_given: boolean;
  consent_at: string | null;
  consent_ip: string | null;
  status: CustomerStatus | string;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
  summary: {
    total_leads: number;
    active_leads: number;
    total_bookings: number;
    confirmed_bookings: number;
    total_business_value: number;
    total_communications: number;
    site_visits_completed: number;
  };
  leads: CustomerLeadItem[];
  bookings: CustomerBookingItem[];
  communications_summary: {
    total: number;
    calls: number;
    sms: number;
    whatsapp: number;
    email: number;
    last_contact_at: string | null;
  };
  timeline_preview: Array<{ date: string; event: string }>;
  actions_available: {
    can_edit: boolean;
    can_create_lead: false;
    can_delete: false;
    can_change_attribution: false;
  };
}

export interface CustomerUpdateResponse {
  id: number;
  updated_fields: string[];
  edit_history_ids: number[];
  updated_at: string;
  message: string;
}

export interface CustomerStatsResponse {
  city_id: number;
  total_customers: number;
  this_month: {
    new_customers: number;
    active_customers: number;
    customers_with_booking: number;
    conversion_percent: number;
  };
  by_source: Record<string, number>;
  by_attribution: Record<string, number>;
  consent_given: number;
  consent_pending: number;
}
