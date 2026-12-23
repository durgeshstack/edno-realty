import type {
  ApiSuccessResponse,
  SiteVisitCalendarResponse,
  SiteVisitCancelResponse,
  SiteVisitDetailRecord,
  SiteVisitHistoryResponse,
  SiteVisitListResponse,
  SiteVisitReassignResponse,
  SiteVisitRescheduleResponse,
  SiteVisitStatsResponse,
} from '@real-estate/shared';
import type {
  CancelSiteVisitInput,
  ReassignSiteVisitInput,
  RescheduleSiteVisitInput,
} from '@real-estate/validation';
import { apiClient, getApiBaseUrl } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export interface SiteVisitListParams {
  search?: string;
  status?: string;
  project_id?: number;
  assigned_to?: number;
  date_from?: string;
  date_to?: string;
  feedback_present?: 'true' | 'false' | 'all';
  page?: number;
  limit?: number;
  sort_by?: 'scheduled_date' | 'created_at' | 'status';
  sort_order?: 'asc' | 'desc';
}

export const siteVisitsApi = {
  list: async (params: SiteVisitListParams): Promise<SiteVisitListResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<SiteVisitListResponse>>('/site-visits', {
      params: params as Record<string, string | number | boolean | undefined | null>,
    });
    return res.data;
  },

  stats: async (): Promise<SiteVisitStatsResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<SiteVisitStatsResponse>>('/site-visits/stats');
    return res.data;
  },

  calendar: async (params: {
    month: number;
    year: number;
    project_id?: number;
    assigned_to?: number;
    view?: 'month' | 'week';
  }): Promise<SiteVisitCalendarResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<SiteVisitCalendarResponse>>(
      '/site-visits/calendar',
      { params: params as Record<string, string | number | undefined | null> },
    );
    return res.data;
  },

  getById: async (id: number): Promise<SiteVisitDetailRecord> => {
    const res = await apiClient.get<ApiSuccessResponse<SiteVisitDetailRecord>>(
      `/site-visits/${id}`,
    );
    return res.data;
  },

  history: async (id: number): Promise<SiteVisitHistoryResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<SiteVisitHistoryResponse>>(
      `/site-visits/${id}/history`,
    );
    return res.data;
  },

  cancel: async (id: number, input: CancelSiteVisitInput): Promise<SiteVisitCancelResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<SiteVisitCancelResponse>>(
      `/site-visits/${id}/cancel`,
      input,
    );
    return res.data;
  },

  reassign: async (
    id: number,
    input: ReassignSiteVisitInput,
  ): Promise<SiteVisitReassignResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<SiteVisitReassignResponse>>(
      `/site-visits/${id}/reassign`,
      input,
    );
    return res.data;
  },

  reschedule: async (
    id: number,
    input: RescheduleSiteVisitInput,
  ): Promise<SiteVisitRescheduleResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<SiteVisitRescheduleResponse>>(
      `/site-visits/${id}/reschedule`,
      input,
    );
    return res.data;
  },

  exportExcel: async (params: SiteVisitListParams): Promise<void> => {
    const token = useAuthStore.getState().accessToken;
    const url = new URL(`${getApiBaseUrl()}/site-visits/export`);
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
    if (!response.ok) {
      throw new Error('Failed to export site visits');
    }
    const blob = await response.blob();
    const downloadUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `SiteVisits_${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(downloadUrl);
  },
};
