import { apiClient } from '@/lib/api-client';

export interface PartnerSecurityOverviewResponse {
  partner_id: number;
  twofa: {
    enabled: boolean;
    enabled_at: string | null;
    backup_codes_remaining: number;
  };
  password: {
    last_changed_at: string | null;
    days_since_change: number | null;
  };
  sessions: {
    active_count: number;
    max_allowed: number;
  };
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

export interface PartnerSessionItem {
  id: number;
  ip_address: string;
  user_agent: string;
  device_type: string;
  created_at: string;
  last_active_at: string;
  expires_at: string;
  is_current: boolean;
  actions_available: { can_logout: boolean };
}

export interface PartnerSessionsResponse {
  sessions: PartnerSessionItem[];
  total: number;
  max_allowed: number;
}

export interface PartnerLoginHistoryItem {
  id: number;
  status: string;
  ip_address: string;
  user_agent: string;
  failure_reason: string | null;
  created_at: string;
}

export interface PartnerLoginHistoryResponse {
  data: PartnerLoginHistoryItem[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export const partnerSecurityApi = {
  getOverview: () =>
    apiClient.get<PartnerSecurityOverviewResponse>('/partner/security/overview'),

  changePassword: (payload: {
    current_password: string;
    new_password: string;
    confirm_password: string;
  }) =>
    apiClient.post<{ message: string; sessions_revoked: number }>(
      '/partner/security/change-password',
      payload,
    ),

  setup2FA: () =>
    apiClient.post<{
      twofa_secret: string;
      qr_code_url: string;
      manual_entry_key: string;
      instructions: string;
    }>('/partner/security/2fa/setup', {}),

  confirm2FA: (code: string) =>
    apiClient.post<{ status: string; backup_codes: string[]; message: string }>(
      '/partner/security/2fa/confirm',
      { code },
    ),

  disable2FA: (password: string, code: string) =>
    apiClient.post<{ status: string; message: string }>('/partner/security/2fa/disable', {
      password,
      code,
    }),

  regenerateBackupCodes: (password: string) =>
    apiClient.post<{ backup_codes: string[]; message: string }>(
      '/partner/security/2fa/regenerate-backup-codes',
      { password },
    ),

  listSessions: () =>
    apiClient.get<PartnerSessionsResponse>('/partner/security/sessions'),

  logoutSession: (id: number) =>
    apiClient.post<{ message: string }>(`/partner/security/sessions/${id}/logout`, {}),

  logoutAllOtherSessions: () =>
    apiClient.post<{ sessions_revoked: number; message: string }>(
      '/partner/security/sessions/logout-all',
      {},
    ),

  listLoginHistory: (params: {
    status?: string;
    ip_address?: string;
    date_from?: string;
    date_to?: string;
    page?: number;
    limit?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params.status) sp.set('status', params.status);
    if (params.ip_address) sp.set('ip_address', params.ip_address);
    if (params.date_from) sp.set('date_from', params.date_from);
    if (params.date_to) sp.set('date_to', params.date_to);
    if (params.page) sp.set('page', String(params.page));
    if (params.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return apiClient.get<PartnerLoginHistoryResponse>(
      `/partner/security/login-history${qs ? `?${qs}` : ''}`,
    );
  },
};
