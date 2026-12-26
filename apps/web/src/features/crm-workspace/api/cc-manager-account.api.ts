import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export interface CcmAccountProfile {
  id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  email: string;
  mobile: string | null;
  email_verified: boolean;
  mobile_verified: boolean;
  role: { id: number; slug: string; name: string };
  city: { id: number; name: string; state_code: string | null } | null;
  manager: { id: number; name: string; role: string } | null;
  status: string;
  twofa_enabled: boolean;
  last_login_at: string | null;
  joined_at: string;
}

export interface CcmSecurityOverview {
  user_id: number;
  twofa: {
    enabled: boolean;
    enabled_at: string | null;
    backup_codes_remaining: number;
    mandatory: boolean;
    can_enable: boolean;
    can_disable: boolean;
  };
  password: { last_changed_at: string | null; days_since_change: number | null };
  sessions: { active_count: number; max_allowed: number };
  login_summary: {
    last_login_at: string | null;
    last_login_ip: string | null;
    failed_attempts_last_7_days: number;
  };
  password_policy: {
    min_length: number;
    require_upper: boolean;
    require_lower: boolean;
    require_number: boolean;
    require_special: boolean;
  };
}

export interface CcmUserSession {
  id: number;
  ip_address: string | null;
  user_agent: string;
  device_type: string;
  created_at: string;
  last_active_at: string;
  expires_at: string;
  is_current: boolean;
  actions_available: { can_logout: boolean };
}

export interface CcmLoginHistoryItem {
  id: number;
  status: string;
  ip_address: string | null;
  user_agent: string | null;
  failure_reason: string | null;
  created_at: string;
}

export interface CcmNotificationItem {
  id: number;
  type: string;
  type_display: string;
  title: string;
  message: string;
  reference_type: string | null;
  reference_id: number | null;
  link: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export function createCrmAccountApi(base: string) {
  return {
    // Profile
    fetchProfile: async () =>
      (await apiClient.get<ApiSuccessResponse<CcmAccountProfile>>(`${base}/profile`)).data,
    updateBasicProfile: async (payload: { first_name: string; last_name: string }) =>
      (await apiClient.patch<ApiSuccessResponse<{ message: string }>>(`${base}/profile/basic`, payload)).data,
    sendEmailOtp: async (new_email: string) =>
      (await apiClient.post<ApiSuccessResponse<{ message: string }>>(`${base}/profile/email/send-otp`, { new_email })).data,
    verifyEmailOtp: async (payload: { new_email: string; otp: string }) =>
      (await apiClient.post<ApiSuccessResponse<{ message: string }>>(`${base}/profile/email/verify-otp`, payload)).data,
    sendMobileOtp: async (new_mobile: string) =>
      (await apiClient.post<ApiSuccessResponse<{ message: string }>>(`${base}/profile/mobile/send-otp`, { new_mobile })).data,
    verifyMobileOtp: async (payload: { new_mobile: string; otp: string }) =>
      (await apiClient.post<ApiSuccessResponse<{ message: string }>>(`${base}/profile/mobile/verify-otp`, payload)).data,

    // Security
    fetchSecurityOverview: async () =>
      (await apiClient.get<ApiSuccessResponse<CcmSecurityOverview>>(`${base}/security/overview`)).data,
    changePassword: async (payload: {
      current_password: string;
      new_password: string;
      confirm_password: string;
    }) =>
      (await apiClient.post<ApiSuccessResponse<{ message: string; sessions_revoked: number }>>(`${base}/security/change-password`, payload)).data,
    setup2fa: async () =>
      (
        await apiClient.post<
          ApiSuccessResponse<{
            twofa_secret: string;
            qr_code_url: string;
            manual_entry_key: string;
            instructions: string;
          }>
        >(`${base}/security/2fa/setup`, {})
      ).data,
    confirm2fa: async (code: string) =>
      (
        await apiClient.post<ApiSuccessResponse<{ backup_codes: string[]; message: string }>>(
          `${base}/security/2fa/confirm`,
          { code },
        )
      ).data,
    disable2fa: async (payload: { password: string; code: string }) =>
      (await apiClient.post<ApiSuccessResponse<{ message: string }>>(`${base}/security/2fa/disable`, payload)).data,
    regenerateBackupCodes: async (password: string) =>
      (
        await apiClient.post<ApiSuccessResponse<{ backup_codes: string[]; message: string }>>(
          `${base}/security/2fa/regenerate-backup-codes`,
          { password },
        )
      ).data,
    fetchSessions: async () =>
      (
        await apiClient.get<ApiSuccessResponse<{ sessions: CcmUserSession[]; total: number; max_allowed: number }>>(
          `${base}/security/sessions`,
        )
      ).data,
    logoutSession: async (id: number) =>
      (await apiClient.post<ApiSuccessResponse<{ message: string }>>(`${base}/security/sessions/${id}/logout`, {})).data,
    logoutAllSessions: async () =>
      (await apiClient.post<ApiSuccessResponse<{ message: string; sessions_revoked: number }>>(`${base}/security/sessions/logout-all`, {})).data,
    fetchLoginHistory: async (params: {
      status?: string;
      ip_address?: string;
      date_from?: string;
      date_to?: string;
      page?: number;
      limit?: number;
    }) =>
      (
        await apiClient.get<
          ApiSuccessResponse<{
            data: CcmLoginHistoryItem[];
            pagination: { current_page: number; per_page: number; total: number; total_pages: number };
          }>
        >(`${base}/security/login-history`, { params })
      ).data,

    // Notifications
    fetchNotifications: async (params: {
      search?: string;
      type?: string;
      category?: string;
      read_status?: string;
      date_from?: string;
      date_to?: string;
      page?: number;
      limit?: number;
    }) =>
      (
        await apiClient.get<
          ApiSuccessResponse<{
            data: CcmNotificationItem[];
            pagination: { current_page: number; per_page: number; total: number; total_pages: number };
          }>
        >(`${base}/notifications`, { params })
      ).data,
    fetchRecentNotifications: async () =>
      (
        await apiClient.get<
          ApiSuccessResponse<{
            notifications: CcmNotificationItem[];
            unread_count: number;
            badge_display: string;
            total: number;
          }>
        >(`${base}/notifications/recent`)
      ).data,
    markNotificationRead: async (id: number) =>
      (await apiClient.patch<ApiSuccessResponse<{ unread_count: number }>>(`${base}/notifications/${id}/read`, {})).data,
    markNotificationUnread: async (id: number) =>
      (await apiClient.patch<ApiSuccessResponse<{ unread_count: number }>>(`${base}/notifications/${id}/unread`, {})).data,
    markAllNotificationsRead: async () =>
      (await apiClient.post<ApiSuccessResponse<{ message: string; marked_count: number }>>(`${base}/notifications/mark-all-read`, {})).data,
  };
}

export type CrmAccountApi = ReturnType<typeof createCrmAccountApi>;

export const ccmAccountApi = createCrmAccountApi('/crm/cc-manager/account');
export const cceAccountApi = createCrmAccountApi('/crm/cc-executive/account');
export const seAccountApi = createCrmAccountApi('/crm/sales-executive/account');
export const smAccountApi = createCrmAccountApi('/crm/sales-manager/account');

// Backwards-compatible CCM exports
export const fetchCcmProfile = ccmAccountApi.fetchProfile;
export const updateCcmBasicProfile = ccmAccountApi.updateBasicProfile;
export const sendCcmEmailOtp = ccmAccountApi.sendEmailOtp;
export const verifyCcmEmailOtp = ccmAccountApi.verifyEmailOtp;
export const sendCcmMobileOtp = ccmAccountApi.sendMobileOtp;
export const verifyCcmMobileOtp = ccmAccountApi.verifyMobileOtp;
export const fetchCcmSecurityOverview = ccmAccountApi.fetchSecurityOverview;
export const changeCcmPassword = ccmAccountApi.changePassword;
export const setupCcm2fa = ccmAccountApi.setup2fa;
export const confirmCcm2fa = ccmAccountApi.confirm2fa;
export const disableCcm2fa = ccmAccountApi.disable2fa;
export const regenerateCcmBackupCodes = ccmAccountApi.regenerateBackupCodes;
export const fetchCcmSessions = ccmAccountApi.fetchSessions;
export const logoutCcmSession = ccmAccountApi.logoutSession;
export const logoutAllCcmSessions = ccmAccountApi.logoutAllSessions;
export const fetchCcmLoginHistory = ccmAccountApi.fetchLoginHistory;
export const fetchCcmNotifications = ccmAccountApi.fetchNotifications;
export const fetchCcmRecentNotifications = ccmAccountApi.fetchRecentNotifications;
export const markCcmNotificationRead = ccmAccountApi.markNotificationRead;
export const markCcmNotificationUnread = ccmAccountApi.markNotificationUnread;
export const markAllCcmNotificationsRead = ccmAccountApi.markAllNotificationsRead;
