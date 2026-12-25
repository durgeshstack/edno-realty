export type CustomerEnquiryFlow = 'enquiry' | 'site_visit_request';

export interface OtpFormMetadata {
  flow: CustomerEnquiryFlow;
  name: string;
  mobile: string;
  email: string;
  notes: string | null;
  project_id: number;
  project_name: string;
  city_id: number;
  preferred_date: string | null;
  preferred_time: string | null;
  visit_mode: 'in_person' | 'live_video' | null;
  consent_given: true;
  consent_ip: string;
  referral_code: string | null;
  created_lead_code?: string;
}

export interface SendOtpResponse {
  otp_token: string;
  message: string;
  expires_in_seconds: number;
  next_resend_at: string;
}

export interface ResendOtpResponse {
  message: string;
  expires_in_seconds: number;
  next_resend_at: string;
}

export interface VerifyEnquiryResponse {
  lead_code: string;
  reference: string;
  status: string;
  customer: {
    id: number;
    customer_code: string;
    name: string;
    email: string;
  };
  project: {
    id: number;
    name: string;
  };
  duplicate_status: 'none' | 'pending_review';
  duplicate_message?: string;
  attribution: {
    type: 'company' | 'partner';
    partner_name?: string;
  };
  auto_logged_in: boolean;
  customer_session_token: string;
  message: string;
  next_steps: string;
  view_link: string;
}

export interface VerifySiteVisitResponse extends VerifyEnquiryResponse {
  site_visit_code: string;
  preferred_visit: {
    date: string;
    time: string;
    formatted: string;
    mode: 'in_person' | 'live_video';
  };
}
