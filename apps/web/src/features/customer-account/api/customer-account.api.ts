import type { ApiSuccessResponse, AuthUser } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export function mapCustomerToAuthUser(customer: {
  id: number;
  name: string;
  email: string;
  email_verified?: boolean;
  created_at?: string;
}): AuthUser {
  const parts = (customer.name || customer.email).trim().split(/\s+/);
  const firstName = parts[0] || customer.email;
  const lastName = parts.slice(1).join(' ');
  const nowIso = customer.created_at || new Date().toISOString();
  return {
    id: String(customer.id),
    email: customer.email,
    firstName,
    lastName,
    role: 'customer',
    permissions: [],
    isActive: true,
    emailVerifiedAt: customer.email_verified ? nowIso : null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

const CUSTOMER_TOKEN_STORAGE_KEY = 'edno_customer_session_token';

export function setCustomerSessionToken(token: string | null | undefined): void {
  if (typeof window === 'undefined' || !token) return;
  try {
    window.localStorage?.setItem(CUSTOMER_TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

export function getCustomerSessionToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage?.getItem(CUSTOMER_TOKEN_STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

export function clearCustomerSessionToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.removeItem(CUSTOMER_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function customerAuthHeaders(): HeadersInit | undefined {
  const token = getCustomerSessionToken();
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

export interface CustomerSessionInfo {
  id: number;
  ip_address: string | null;
  device_type: 'mobile' | 'tablet' | 'web';
  created_at: string;
  expires_at: string;
}

export interface CustomerMeData {
  customer: {
    id: number;
    customer_code: string;
    name: string;
    email: string;
    mobile: string | null;
    email_verified: boolean;
    mobile_verified: boolean;
    created_at: string;
  };
  session: CustomerSessionInfo | null;
}

export interface CustomerSessionListItem extends CustomerSessionInfo {
  user_agent: string | null;
  is_current: boolean;
  actions_available: {
    can_logout: boolean;
  };
}

export interface CustomerEnquiryListItem {
  id: number;
  lead_code: string;
  status: string;
  status_display: string;
  status_tone: string;
  project: {
    id: number;
    name: string;
    location: string | null;
  };
  site_visits_count: number;
  booking_code: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerEnquiryDetailData {
  id: number;
  lead_code: string;
  status: string;
  status_display: string;
  status_tone: string;
  project: {
    id: number;
    project_code: string;
    name: string;
    location: string | null;
    city: { id: number; name: string; state_code: string };
    project_type: string;
    builder: { id: number; name: string };
    view_link: string;
  };
  notes: string | null;
  timeline: Array<{ date: string; status: string; actor: string }>;
  site_visits: Array<{
    id: number;
    site_visit_code: string;
    scheduled_date: string;
    scheduled_time: string | null;
    status: string;
    status_display: string;
    status_tone: string;
  }>;
  booking: {
    booking_code: string;
    booking_date: string;
    status: string;
    status_display: string;
  } | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerSiteVisitListItem {
  id: number;
  site_visit_code: string;
  project: { id: number; name: string };
  lead: { id: number; lead_code: string };
  scheduled_date: string;
  scheduled_time: string | null;
  status: string;
  status_display: string;
  status_tone: string;
  requested_at: string | null;
  created_at: string;
}

export interface CustomerSiteVisitDetailData {
  id: number;
  site_visit_code: string;
  status: string;
  status_display: string;
  status_tone: string;
  project: {
    id: number;
    project_code: string;
    name: string;
    location: string | null;
    latitude: number | null;
    longitude: number | null;
    view_link: string;
  };
  lead: { id: number; lead_code: string; view_link: string };
  visit: {
    scheduled_date: string;
    scheduled_time: string | null;
    formatted: string;
    requested_at: string | null;
    confirmed_at: string | null;
    completed_at: string | null;
  };
  customer_notes: string | null;
  feedback: string | null;
  team: {
    assigned: boolean;
    executive_display: string;
  };
}

export interface CustomerProfileData {
  id: number;
  customer_code: string;
  name: string;
  email: string;
  mobile: string | null;
  email_verified: boolean;
  mobile_verified: boolean;
  city: { id: number; name: string } | null;
  created_at: string;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export async function customerLoginSendOtp(email: string) {
  const res = await apiClient.post<
    ApiSuccessResponse<{
      otp_token: string;
      message: string;
      expires_in_seconds: number;
      next_resend_at: string;
    }>
  >('/customer/auth/send-otp', { email }, { skipAuth: true });
  return res.data;
}

export async function customerLoginVerifyOtp(otp_token: string, otp: string) {
  const res = await apiClient.post<
    ApiSuccessResponse<{
      customer: { id: number; customer_code: string; name: string; email: string };
      token: string;
      message: string;
    }>
  >('/customer/auth/verify-otp', { otp_token, otp }, { skipAuth: true });
  setCustomerSessionToken(res.data.token);
  useAuthStore.getState().setSession(mapCustomerToAuthUser(res.data.customer), '');
  return res.data;
}

export async function customerLoginResendOtp(otp_token: string) {
  const res = await apiClient.post<ApiSuccessResponse<{ message: string }>>(
    '/customer/auth/resend-otp',
    { otp_token },
    { skipAuth: true },
  );
  return res.data;
}

export async function customerLogout() {
  try {
    const res = await apiClient.post<ApiSuccessResponse<{ message: string }>>(
      '/customer/auth/logout',
      undefined,
      { skipAuth: true, headers: customerAuthHeaders() },
    );
    return res.data;
  } finally {
    clearCustomerSessionToken();
    if (useAuthStore.getState().user?.role === 'customer') {
      useAuthStore.getState().clearSession();
    }
  }
}

export async function customerLogoutAll() {
  try {
    const res = await apiClient.post<
      ApiSuccessResponse<{ sessions_revoked: number; message: string }>
    >('/customer/auth/logout-all', undefined, { skipAuth: true, headers: customerAuthHeaders() });
    return res.data;
  } finally {
    clearCustomerSessionToken();
    if (useAuthStore.getState().user?.role === 'customer') {
      useAuthStore.getState().clearSession();
    }
  }
}

export async function fetchCustomerMe() {
  const res = await apiClient.get<ApiSuccessResponse<CustomerMeData>>('/customer/auth/me', {
    skipAuth: true,
    headers: customerAuthHeaders(),
  });
  return res.data;
}

export async function fetchCustomerSessions() {
  const res = await apiClient.get<
    ApiSuccessResponse<{ sessions: CustomerSessionListItem[]; total: number }>
  >('/customer/auth/sessions', { skipAuth: true, headers: customerAuthHeaders() });
  return res.data;
}

export async function revokeCustomerSession(id: number) {
  const res = await apiClient.delete<ApiSuccessResponse<{ message: string }>>(
    `/customer/auth/sessions/${id}`,
    { skipAuth: true, headers: customerAuthHeaders() },
  );
  return res.data;
}

export async function fetchCustomerEnquiries(params: {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  const res = await apiClient.get<ApiSuccessResponse<PaginatedResult<CustomerEnquiryListItem>>>(
    '/customer/enquiries',
    { skipAuth: true, headers: customerAuthHeaders(), params },
  );
  return res.data;
}

export async function fetchCustomerEnquiryDetail(id: number) {
  const res = await apiClient.get<ApiSuccessResponse<CustomerEnquiryDetailData>>(
    `/customer/enquiries/${id}`,
    { skipAuth: true, headers: customerAuthHeaders() },
  );
  return res.data;
}

export async function fetchCustomerSiteVisits(params: {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  const res = await apiClient.get<ApiSuccessResponse<PaginatedResult<CustomerSiteVisitListItem>>>(
    '/customer/site-visits',
    { skipAuth: true, headers: customerAuthHeaders(), params },
  );
  return res.data;
}

export async function fetchCustomerSiteVisitDetail(id: number) {
  const res = await apiClient.get<ApiSuccessResponse<CustomerSiteVisitDetailData>>(
    `/customer/site-visits/${id}`,
    { skipAuth: true, headers: customerAuthHeaders() },
  );
  return res.data;
}

export async function fetchCustomerProfile() {
  const res = await apiClient.get<ApiSuccessResponse<CustomerProfileData>>('/customer/profile', {
    skipAuth: true,
    headers: customerAuthHeaders(),
  });
  return res.data;
}

export async function updateCustomerProfileApi(payload: { name?: string; mobile?: string }) {
  const res = await apiClient.patch<
    ApiSuccessResponse<{ name: string; mobile: string | null; message: string }>
  >('/customer/profile', payload, { skipAuth: true, headers: customerAuthHeaders() });
  return res.data;
}

export async function changeCustomerEmailSendOtp(new_email: string) {
  const res = await apiClient.post<ApiSuccessResponse<{ otp_token: string; message: string }>>(
    '/customer/profile/email/send-otp',
    { new_email },
    { skipAuth: true, headers: customerAuthHeaders() },
  );
  return res.data;
}

export async function changeCustomerEmailVerifyOtp(otp_token: string, otp: string) {
  const res = await apiClient.post<
    ApiSuccessResponse<{ email: string; email_verified: boolean; message: string }>
  >('/customer/profile/email/verify-otp', { otp_token, otp }, { skipAuth: true, headers: customerAuthHeaders() });
  return res.data;
}
