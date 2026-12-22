import type {
  ApiSuccessResponse,
  CityAdminCommissionResponse,
  CityAdminDashboardSummaryResponse,
  CityAdminPendingActionsResponse,
  CityAdminProjectPerformanceResponse,
  DashboardActivityFeedResponse,
  DashboardEmployeePerformanceResponse,
  DashboardLeadFunnelResponse,
  DashboardTopPartnersResponse,
} from '@real-estate/shared';
import { apiClient, getApiBaseUrl } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export interface CityAdminDashboardQueryParams {
  from: string;
  to: string;
  bypass_cache?: boolean;
  limit?: number;
}

const BASE = '/dashboard/city-admin';

async function getData<T>(path: string, params?: CityAdminDashboardQueryParams): Promise<T> {
  const response = await apiClient.get<ApiSuccessResponse<T>>(path, {
    params: params as Record<string, string | number | boolean | undefined | null> | undefined,
  });
  return response.data;
}

export const cityAdminDashboardApi = {
  getSummary: (params: CityAdminDashboardQueryParams) =>
    getData<CityAdminDashboardSummaryResponse>(`${BASE}/summary`, params),
  getLeadFunnel: (params: CityAdminDashboardQueryParams) =>
    getData<DashboardLeadFunnelResponse>(`${BASE}/lead-funnel`, params),
  getCommission: (params: CityAdminDashboardQueryParams) =>
    getData<CityAdminCommissionResponse>(`${BASE}/commission`, params),
  getTopEmployees: (params: CityAdminDashboardQueryParams) =>
    getData<DashboardEmployeePerformanceResponse>(`${BASE}/top-employees`, {
      ...params,
      limit: params.limit ?? 5,
    }),
  getTopPartners: (params: CityAdminDashboardQueryParams) =>
    getData<DashboardTopPartnersResponse>(`${BASE}/top-partners`, {
      ...params,
      limit: params.limit ?? 5,
    }),
  getProjectPerformance: (params: CityAdminDashboardQueryParams) =>
    getData<CityAdminProjectPerformanceResponse>(`${BASE}/project-performance`, {
      ...params,
      limit: params.limit ?? 5,
    }),
  getPendingActions: (params: CityAdminDashboardQueryParams) =>
    getData<CityAdminPendingActionsResponse>(`${BASE}/pending-actions`, params),
  getActivityFeed: (params: CityAdminDashboardQueryParams) =>
    getData<DashboardActivityFeedResponse>(`${BASE}/activity-feed`, params),

  exportDashboard: async (
    params: Pick<CityAdminDashboardQueryParams, 'from' | 'to'>,
    format: 'pdf' | 'excel',
  ): Promise<{ blob: Blob; fileName: string }> => {
    const query = new URLSearchParams({ from: params.from, to: params.to }).toString();
    const token = useAuthStore.getState().accessToken;
    const headers = new Headers();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const res = await fetch(`${getApiBaseUrl()}${BASE}/export/${format}?${query}`, {
      method: 'GET',
      credentials: 'include',
      headers,
    });

    if (!res.ok) {
      throw new Error(`Export failed with status ${res.status}`);
    }

    const disposition = res.headers.get('content-disposition') ?? '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const ext = format === 'excel' ? 'xls' : 'pdf';
    const fileName = match?.[1] ?? `city-admin-dashboard-${params.from}-to-${params.to}.${ext}`;
    const blob = await res.blob();
    return { blob, fileName };
  },
};
