export interface CustomerActor {
  id: number;
  ip?: string | null;
  userAgent?: string | null;
  impersonatorId?: number | null;
}

export interface CustomerRowRaw {
  id: number;
  customer_code: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  mobile: string | null;
  email_verified: boolean;
  mobile_verified: boolean;
  city_id: number | null;
  city_name: string | null;
  state_code: string | null;
  address: string | null;
  source: string;
  source_partner_id: number | null;
  partner_name: string | null;
  partner_code: string | null;
  source_referral_code: string | null;
  attribution_type: string | null;
  attribution_locked_until: string | null;
  consent_given: boolean;
  consent_at: string | null;
  consent_ip: string | null;
  status: string;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
  leads_count?: number;
  bookings_count?: number;
  total_value?: number;
}
