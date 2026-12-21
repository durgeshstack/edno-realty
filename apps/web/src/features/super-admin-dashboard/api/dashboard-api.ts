import type {
  ApiSuccessResponse,
  DashboardActivityFeedResponse,
  DashboardAlertsResponse,
  DashboardCityPerformanceResponse,
  DashboardCommissionResponse,
  DashboardEmployeePerformanceResponse,
  DashboardFilterOptionsResponse,
  DashboardFinanceResponse,
  DashboardLeadFunnelResponse,
  DashboardSummaryResponse,
  DashboardTopPartnersResponse,
} from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type { DashboardFiltersState } from '../types';

export interface DashboardQueryParams {
  from: string;
  to: string;
  city_id?: string;
  builder_id?: string;
  project_id?: string;
  source?: string;
  bypass_cache?: boolean;
  limit?: number;
}

const BASE = '/dashboard/super-admin';

export function buildDashboardApiParams(
  filters: DashboardFiltersState,
  options?: { bypassCache?: boolean; limit?: number },
): DashboardQueryParams {
  return {
    from: filters.from,
    to: filters.to,
    city_id: filters.city.length > 0 ? filters.city.join(',') : undefined,
    builder_id: filters.builder.length > 0 ? filters.builder.join(',') : undefined,
    project_id: filters.project.length > 0 ? filters.project.join(',') : undefined,
    source: filters.source.length > 0 ? filters.source.join(',') : undefined,
    bypass_cache: options?.bypassCache ? true : undefined,
    limit: options?.limit,
  };
}

async function getData<T>(path: string, params?: DashboardQueryParams): Promise<T> {
  const response = await apiClient.get<ApiSuccessResponse<T>>(path, {
    params: params as Record<string, string | number | boolean | undefined | null> | undefined,
  });
  return response.data;
}

export const dashboardApi = {
  getFilterOptions: (bypassCache = false) =>
    getData<DashboardFilterOptionsResponse>(
      `${BASE}/filter-options`,
      bypassCache ? ({ bypass_cache: true } as DashboardQueryParams) : undefined,
    ),
  getSummary: (params: DashboardQueryParams) =>
    getData<DashboardSummaryResponse>(`${BASE}/summary`, params),
  getLeadFunnel: (params: DashboardQueryParams) =>
    getData<DashboardLeadFunnelResponse>(`${BASE}/lead-funnel`, params),
  getCommission: (params: DashboardQueryParams) =>
    getData<DashboardCommissionResponse>(`${BASE}/commission`, params),
  getFinance: (params: DashboardQueryParams) =>
    getData<DashboardFinanceResponse>(`${BASE}/finance`, params),
  getCityPerformance: (params: DashboardQueryParams) =>
    getData<DashboardCityPerformanceResponse>(`${BASE}/city-performance`, {
      ...params,
      limit: params.limit ?? 50,
    }),
  getTopPartners: (params: DashboardQueryParams) =>
    getData<DashboardTopPartnersResponse>(`${BASE}/top-partners`, {
      ...params,
      limit: params.limit ?? 10,
    }),
  getEmployeePerformance: (params: DashboardQueryParams) =>
    getData<DashboardEmployeePerformanceResponse>(`${BASE}/employee-performance`, {
      ...params,
      limit: params.limit ?? 10,
    }),
  getActivityFeed: (params: DashboardQueryParams) =>
    getData<DashboardActivityFeedResponse>(`${BASE}/activity-feed`, params),
  getAlerts: (params: DashboardQueryParams) =>
    getData<DashboardAlertsResponse>(`${BASE}/alerts`, params),
};
