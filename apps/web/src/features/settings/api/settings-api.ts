import type { ApiSuccessResponse, SettingPrimitive } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type { NotificationTemplateItem, SettingsHistoryItem } from '../types';

export interface SettingsStateResponse {
  values: Record<string, SettingPrimitive>;
  templates: NotificationTemplateItem[];
  history: SettingsHistoryItem[];
  last_updated_at: string;
  last_updated_by: string;
}

export const settingsApi = {
  getState: async (): Promise<SettingsStateResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<SettingsStateResponse>>('/settings');
    return res.data;
  },
  saveCategory: async (input: {
    category: string;
    updates: Record<string, SettingPrimitive>;
    confirmed?: boolean;
  }): Promise<SettingsStateResponse> => {
    const res = await apiClient.patch<ApiSuccessResponse<SettingsStateResponse>>(
      '/settings/category',
      input,
    );
    return res.data;
  },
  resetSetting: async (key: string): Promise<SettingsStateResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<SettingsStateResponse>>('/settings/reset', {
      key,
    });
    return res.data;
  },
  updateTemplate: async (
    id: number,
    patch: { subject: string | null; body: string; is_active: boolean },
  ): Promise<SettingsStateResponse> => {
    const res = await apiClient.patch<ApiSuccessResponse<SettingsStateResponse>>(
      `/settings/templates/${id}`,
      patch,
    );
    return res.data;
  },
  resetTemplate: async (id: number): Promise<SettingsStateResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<SettingsStateResponse>>(
      `/settings/templates/${id}/reset`,
    );
    return res.data;
  },
};

export interface CityAllSettingsResponse {
  city: { id: number; name: string; state_code: string };
  read_only: boolean;
  categories: Record<string, Record<string, SettingPrimitive>>;
  warnings: string[];
  metadata: { last_updated_at: string; managed_by: string };
}

export interface CityProfileResponse {
  id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  email: string;
  mobile: string | null;
  role: { slug: string; name: string };
  city: { id: number; name: string };
  twofa_enabled: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface CitySessionItem {
  id: number;
  ip_address: string | null;
  user_agent: string | null;
  device_type: string;
  created_at: string;
  last_active_at: string;
  is_current: boolean;
  actions_available: { can_logout: boolean };
}

export const citySettingsApi = {
  getAllSettings: async (): Promise<CityAllSettingsResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<CityAllSettingsResponse>>('/city/settings');
    return res.data;
  },
  getIntegrationsStatus: async () => {
    const res = await apiClient.get<
      ApiSuccessResponse<{
        read_only: boolean;
        integrations: Record<string, Record<string, unknown>>;
        metadata: { managed_by: string };
      }>
    >('/city/settings/integrations-status');
    return res.data;
  },
  getFeatureFlags: async () => {
    const res = await apiClient.get<
      ApiSuccessResponse<{
        read_only: boolean;
        features: Array<{ key: string; label: string; description: string; enabled: boolean }>;
      }>
    >('/city/settings/features');
    return res.data;
  },
  listTemplates: async (params?: { search?: string; channel?: string; page?: number }) => {
    const sp = new URLSearchParams();
    if (params?.search) sp.set('search', params.search);
    if (params?.channel && params.channel !== 'all') sp.set('channel', params.channel);
    if (params?.page) sp.set('page', String(params.page));
    const res = await apiClient.get<
      ApiSuccessResponse<{
        read_only: boolean;
        data: Array<{
          id: number;
          code: string;
          channel: string;
          subject: string | null;
          is_active: boolean;
          is_system: boolean;
          updated_at: string;
        }>;
      }>
    >(`/city/notification-templates?${sp.toString()}`);
    return res.data;
  },
  getTemplate: async (id: number) => {
    const res = await apiClient.get<
      ApiSuccessResponse<{
        read_only: boolean;
        id: number;
        code: string;
        channel: string;
        subject: string | null;
        body: string;
        variables: string[];
        is_active: boolean;
        is_system: boolean;
        updated_at: string;
      }>
    >(`/city/notification-templates/${id}`);
    return res.data;
  },
  getProfile: async (): Promise<CityProfileResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<CityProfileResponse>>('/city/profile');
    return res.data;
  },
  updateProfile: async (input: { first_name: string; last_name?: string | null }) => {
    const res = await apiClient.patch<ApiSuccessResponse<{ message: string }>>('/city/profile', input);
    return res.data;
  },
  changePassword: async (input: {
    current_password: string;
    new_password: string;
    confirm_password: string;
  }) => {
    const res = await apiClient.post<ApiSuccessResponse<{ message: string; sessions_revoked: number }>>(
      '/city/profile/change-password',
      input,
    );
    return res.data;
  },
  setup2FA: async () => {
    const res = await apiClient.post<ApiSuccessResponse<{ secret: string; otpauth_url: string }>>(
      '/city/profile/2fa/setup',
    );
    return res.data;
  },
  confirm2FA: async (totp_code: string) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ status: string; backup_codes: string[]; message: string }>
    >('/city/profile/2fa/confirm', { totp_code });
    return res.data;
  },
  disable2FA: async (input: { password: string; totp_code: string }) => {
    const res = await apiClient.post<ApiSuccessResponse<{ status: string; message: string }>>(
      '/city/profile/2fa/disable',
      input,
    );
    return res.data;
  },
  listSessions: async (): Promise<{ sessions: CitySessionItem[]; total: number }> => {
    const res = await apiClient.get<
      ApiSuccessResponse<{ sessions: CitySessionItem[]; total: number }>
    >('/city/profile/sessions');
    return res.data;
  },
  revokeSession: async (id: number) => {
    const res = await apiClient.delete<ApiSuccessResponse<{ message: string }>>(
      `/city/profile/sessions/${id}`,
    );
    return res.data;
  },
  logoutAllOtherSessions: async () => {
    const res = await apiClient.post<ApiSuccessResponse<{ sessions_revoked: number; message: string }>>(
      '/city/profile/logout-all',
    );
    return res.data;
  },
};
