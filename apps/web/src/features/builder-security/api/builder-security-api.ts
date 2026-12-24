import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export interface BuilderSecurityOverviewResponse {
  twofa: {
    enabled: boolean;
    enabled_at: string | null;
    backup_codes_remaining: number;
  };
  password: {
    last_changed_at: string | null;
  };
  sessions: {
    active_count: number;
  };
  last_login: {
    at: string | null;
    ip_address: string | null;
  };
  failed_attempts_7d: number;
  password_policy: {
    min_length: number;
    require_upper: boolean;
    require_lower: boolean;
    require_number: boolean;
    require_special: boolean;
  };
}

export interface BuilderSessionItem {
  id: number;
  device_type: string;
  user_agent: string;
  ip_address: string;
  last_active_at: string | null;
  created_at: string | null;
  expires_at: string | null;
  is_current: boolean;
}

export interface BuilderLoginHistoryItem {
  id: number;
  status: string;
  failure_reason: string | null;
  ip_address: string;
  user_agent: string;
  device_type: string;
  created_at: string | null;
}

export const builderSecurityApi = {
  getOverview: async () => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderSecurityOverviewResponse>>(
      '/builder/security/overview',
    );
    return res.data;
  },

  changePassword: async (payload: {
    current_password: string;
    new_password: string;
    confirm_password: string;
  }) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ message: string; sessions_logged_out: number }>
    >('/builder/security/change-password', payload);
    return res.data;
  },

  setup2FA: async () => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ secret: string; manual_entry_key: string; otpauth_uri: string }>
    >('/builder/security/2fa/setup');
    return res.data;
  },

  confirm2FA: async (code: string) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ twofa_enabled: boolean; backup_codes: string[]; message: string }>
    >('/builder/security/2fa/confirm', { code });
    return res.data;
  },

  disable2FA: async (password: string, code: string) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ twofa_enabled: boolean; message: string }>
    >('/builder/security/2fa/disable', { password, code });
    return res.data;
  },

  regenerateBackupCodes: async (password: string) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ backup_codes: string[]; message: string }>
    >('/builder/security/2fa/regenerate-backup-codes', { password });
    return res.data;
  },

  listSessions: async () => {
    const res = await apiClient.get<
      ApiSuccessResponse<{ sessions: BuilderSessionItem[]; total: number }>
    >('/builder/security/sessions');
    return res.data;
  },

  logoutSession: async (id: number) => {
    const res = await apiClient.post<ApiSuccessResponse<{ message: string }>>(
      `/builder/security/sessions/${id}/logout`,
    );
    return res.data;
  },

  logoutAllOther: async () => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ sessions_logged_out: number; message: string }>
    >('/builder/security/sessions/logout-all');
    return res.data;
  },

  listLoginHistory: async (params: {
    status?: string;
    page?: number;
    limit?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params.status && params.status !== 'all') sp.set('status', params.status);
    sp.set('page', String(params.page ?? 1));
    sp.set('limit', String(params.limit ?? 20));
    const res = await apiClient.get<
      ApiSuccessResponse<{
        data: BuilderLoginHistoryItem[];
        pagination: { page: number; limit: number; total: number; total_pages: number };
      }>
    >(`/builder/security/login-history?${sp.toString()}`);
    return res.data;
  },
};
