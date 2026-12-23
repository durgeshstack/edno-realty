import type {
  ApiSuccessResponse,
  CityCommunicationDetailRecord,
  CityCommunicationListResponse,
  CityCommunicationsStatsResponse,
} from '@real-estate/shared';
import { apiClient, getApiBaseUrl } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export const cityCommunicationsApi = {
  list: async (params: Record<string, unknown>): Promise<CityCommunicationListResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<CityCommunicationListResponse>>(
      '/city/communications',
      { params: params as Record<string, string | number | boolean | undefined | null> },
    );
    return res.data;
  },

  stats: async (): Promise<CityCommunicationsStatsResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<CityCommunicationsStatsResponse>>(
      '/city/communications/stats',
    );
    return res.data;
  },

  getById: async (id: number): Promise<CityCommunicationDetailRecord> => {
    const res = await apiClient.get<ApiSuccessResponse<CityCommunicationDetailRecord>>(
      `/city/communications/${id}`,
    );
    return res.data;
  },

  getRecording: async (
    id: number,
  ): Promise<{ recording_signed_url: string; expires_in: number; file_name: string }> => {
    const res = await apiClient.get<
      ApiSuccessResponse<{ recording_signed_url: string; expires_in: number; file_name: string }>
    >(`/city/communications/${id}/recording`);
    return res.data;
  },

  exportExcel: async (params: Record<string, unknown>): Promise<void> => {
    const token = useAuthStore.getState().accessToken;
    const url = new URL(`${getApiBaseUrl()}/city/communications/export`);
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    });
    const response = await fetch(url.toString(), {
      method: 'GET',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) throw new Error('Export failed');
    const blob = await response.blob();
    const downloadUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `Communications_${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(downloadUrl);
  },
};
