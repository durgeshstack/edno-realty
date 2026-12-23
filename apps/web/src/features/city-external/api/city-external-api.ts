import type {
  ApiSuccessResponse,
  CityBuilderDetailRecord,
  CityBuilderListResponse,
  CityBuildersStatsResponse,
  CityPartnerDetailRecord,
  CityPartnerListResponse,
  CityPartnersStatsResponse,
} from '@real-estate/shared';
import { apiClient, getApiBaseUrl } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

async function downloadExcel(path: string, params: Record<string, unknown>, filename: string) {
  const token = useAuthStore.getState().accessToken;
  const url = new URL(`${getApiBaseUrl()}${path}`);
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
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(downloadUrl);
}

export const cityExternalApi = {
  listBuilders: async (params: Record<string, unknown>): Promise<CityBuilderListResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<CityBuilderListResponse>>('/city/builders', {
      params: params as Record<string, string | number | boolean | undefined | null>,
    });
    return res.data;
  },
  buildersStats: async (): Promise<CityBuildersStatsResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<CityBuildersStatsResponse>>(
      '/city/builders/stats',
    );
    return res.data;
  },
  getBuilder: async (id: number): Promise<CityBuilderDetailRecord> => {
    const res = await apiClient.get<ApiSuccessResponse<CityBuilderDetailRecord>>(
      `/city/builders/${id}`,
    );
    return res.data;
  },
  exportBuilders: async (params: Record<string, unknown>): Promise<void> =>
    downloadExcel('/city/builders/export', params, `Builders_${new Date().toISOString().slice(0, 10)}.xls`),

  listPartners: async (params: Record<string, unknown>): Promise<CityPartnerListResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<CityPartnerListResponse>>('/city/partners', {
      params: params as Record<string, string | number | boolean | undefined | null>,
    });
    return res.data;
  },
  partnersStats: async (): Promise<CityPartnersStatsResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<CityPartnersStatsResponse>>(
      '/city/partners/stats',
    );
    return res.data;
  },
  getPartner: async (id: number): Promise<CityPartnerDetailRecord> => {
    const res = await apiClient.get<ApiSuccessResponse<CityPartnerDetailRecord>>(
      `/city/partners/${id}`,
    );
    return res.data;
  },
  exportPartners: async (params: Record<string, unknown>): Promise<void> =>
    downloadExcel('/city/partners/export', params, `Partners_${new Date().toISOString().slice(0, 10)}.xls`),
};
