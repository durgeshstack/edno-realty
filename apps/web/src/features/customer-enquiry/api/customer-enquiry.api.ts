import type { ApiSuccessResponse } from '@real-estate/shared';
import { setCustomerSessionToken } from '@/features/customer-account/api/customer-account.api';
import { apiClient } from '@/lib/api-client';

export interface SendOtpResponseData {
  otp_token: string;
  message: string;
  expires_in_seconds: number;
  next_resend_at: string;
}

export interface ResendOtpResponseData {
  message: string;
  expires_in_seconds: number;
  next_resend_at: string;
}

export interface VerifyEnquiryResponseData {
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

export interface VerifySiteVisitResponseData extends VerifyEnquiryResponseData {
  site_visit_code: string;
  preferred_visit: {
    date: string;
    time: string;
    formatted: string;
    mode: 'in_person' | 'live_video';
  };
}

export interface EnquiryFormPayload {
  name: string;
  mobile: string;
  email: string;
  notes?: string;
  project_id: number;
  consent_given: true;
  referral_code?: string;
  honeypot?: string;
}

export interface SiteVisitFormPayload extends EnquiryFormPayload {
  preferred_date: string;
  preferred_time: string;
  visit_mode?: 'in_person' | 'live_video';
}

export async function sendCustomerEnquiryOtp(
  payload: EnquiryFormPayload,
): Promise<SendOtpResponseData> {
  const res = await apiClient.post<ApiSuccessResponse<SendOtpResponseData>>(
    '/customer/enquiry/send-otp',
    payload,
    { skipAuth: true },
  );
  return res.data;
}

export async function verifyCustomerEnquiryOtp(payload: {
  otp_token: string;
  otp: string;
}): Promise<VerifyEnquiryResponseData> {
  const res = await apiClient.post<ApiSuccessResponse<VerifyEnquiryResponseData>>(
    '/customer/enquiry/verify-otp',
    payload,
    { skipAuth: true },
  );
  setCustomerSessionToken(res.data.customer_session_token);
  return res.data;
}

export async function resendCustomerEnquiryOtp(
  otp_token: string,
): Promise<ResendOtpResponseData> {
  const res = await apiClient.post<ApiSuccessResponse<ResendOtpResponseData>>(
    '/customer/enquiry/resend-otp',
    { otp_token },
    { skipAuth: true },
  );
  return res.data;
}

export async function sendCustomerSiteVisitOtp(
  payload: SiteVisitFormPayload,
): Promise<SendOtpResponseData> {
  const res = await apiClient.post<ApiSuccessResponse<SendOtpResponseData>>(
    '/customer/site-visit/send-otp',
    payload,
    { skipAuth: true },
  );
  return res.data;
}

export async function verifyCustomerSiteVisitOtp(payload: {
  otp_token: string;
  otp: string;
}): Promise<VerifySiteVisitResponseData> {
  const res = await apiClient.post<ApiSuccessResponse<VerifySiteVisitResponseData>>(
    '/customer/site-visit/verify-otp',
    payload,
    { skipAuth: true },
  );
  setCustomerSessionToken(res.data.customer_session_token);
  return res.data;
}

export async function resendCustomerSiteVisitOtp(
  otp_token: string,
): Promise<ResendOtpResponseData> {
  const res = await apiClient.post<ApiSuccessResponse<ResendOtpResponseData>>(
    '/customer/site-visit/resend-otp',
    { otp_token },
    { skipAuth: true },
  );
  return res.data;
}

export function buildUpcomingDateOptions(count = 30): Array<{ value: string; label: string; short: string }> {
  const options: Array<{ value: string; label: string; short: string }> = [];
  const today = new Date();
  for (let i = 1; i <= count; i++) {
    const dt = new Date(today);
    dt.setDate(today.getDate() + i);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    options.push({
      value: `${yyyy}-${mm}-${dd}`,
      label: dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
      short: dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }),
    });
  }
  return options;
}

export const SITE_VISIT_TIME_OPTIONS = [
  { value: '09:00', label: '09:00 AM' },
  { value: '10:00', label: '10:00 AM' },
  { value: '10:30', label: '10:30 AM' },
  { value: '11:30', label: '11:30 AM' },
  { value: '12:30', label: '12:30 PM' },
  { value: '14:00', label: '02:00 PM' },
  { value: '15:30', label: '03:30 PM' },
  { value: '17:00', label: '05:00 PM' },
  { value: '18:00', label: '06:00 PM' },
];
