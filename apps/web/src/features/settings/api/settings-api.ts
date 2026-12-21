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
