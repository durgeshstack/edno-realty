import type {
  ApiSuccessResponse,
  LeadAssignResponse,
  LeadCommunicationsResponse,
  LeadDetailRecord,
  LeadDuplicateQueueResponse,
  LeadDuplicateResolveResponse,
  LeadListResponse,
  LeadSiteVisitsResponse,
  LeadStatsResponse,
  LeadStatusChangeResponse,
  LeadTimelineResponse,
  LeadTransferResponse,
} from '@real-estate/shared';
import type {
  AssignLeadInput,
  ChangeLeadStatusInput,
  ResolveLeadDuplicateInput,
  TransferLeadInput,
} from '@real-estate/validation';
import { apiClient, getApiBaseUrl } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export interface LeadListParams {
  search?: string;
  status?: string;
  source?: string;
  project_id?: number;
  assigned_to?: number;
  partner_id?: number;
  sla_breached?: boolean;
  duplicate_status?: string;
  date_from?: string;
  date_to?: string;
  show_terminal?: boolean;
  page?: number;
  limit?: number;
  sort_by?: 'created_at' | 'status' | 'lead_code';
  sort_order?: 'asc' | 'desc';
}

export const leadsApi = {
  list: async (params: LeadListParams): Promise<LeadListResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<LeadListResponse>>('/leads', {
      params: params as Record<string, string | number | boolean | undefined | null>,
    });
    return res.data;
  },

  stats: async (): Promise<LeadStatsResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<LeadStatsResponse>>('/leads/stats');
    return res.data;
  },

  getById: async (id: number): Promise<LeadDetailRecord> => {
    const res = await apiClient.get<ApiSuccessResponse<LeadDetailRecord>>(`/leads/${id}`);
    return res.data;
  },

  assign: async (id: number, input: AssignLeadInput): Promise<LeadAssignResponse> => {
    const res = await apiClient.patch<ApiSuccessResponse<LeadAssignResponse>>(
      `/leads/${id}/assign`,
      input,
    );
    return res.data;
  },

  changeStatus: async (
    id: number,
    input: ChangeLeadStatusInput,
  ): Promise<LeadStatusChangeResponse> => {
    const res = await apiClient.patch<ApiSuccessResponse<LeadStatusChangeResponse>>(
      `/leads/${id}/status`,
      input,
    );
    return res.data;
  },

  transfer: async (id: number, input: TransferLeadInput): Promise<LeadTransferResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<LeadTransferResponse>>(
      `/leads/${id}/transfer`,
      input,
    );
    return res.data;
  },

  timeline: async (id: number, page = 1, limit = 50): Promise<LeadTimelineResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<LeadTimelineResponse>>(
      `/leads/${id}/timeline`,
      { params: { page, limit } },
    );
    return res.data;
  },

  siteVisits: async (id: number): Promise<LeadSiteVisitsResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<LeadSiteVisitsResponse>>(
      `/leads/${id}/site-visits`,
    );
    return res.data;
  },

  communications: async (id: number): Promise<LeadCommunicationsResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<LeadCommunicationsResponse>>(
      `/leads/${id}/communications`,
    );
    return res.data;
  },

  duplicateQueue: async (params: {
    page?: number;
    limit?: number;
    date_from?: string;
    date_to?: string;
  }): Promise<LeadDuplicateQueueResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<LeadDuplicateQueueResponse>>(
      '/leads/duplicate-queue',
      { params: params as Record<string, string | number | undefined | null> },
    );
    return res.data;
  },

  resolveDuplicate: async (
    id: number,
    input: ResolveLeadDuplicateInput,
  ): Promise<LeadDuplicateResolveResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<LeadDuplicateResolveResponse>>(
      `/leads/duplicate/${id}/resolve`,
      input,
    );
    return res.data;
  },

  exportExcel: async (params: LeadListParams): Promise<void> => {
    const token = useAuthStore.getState().accessToken;
    const url = new URL(`${getApiBaseUrl()}/leads/export`);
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
      throw new Error('Failed to export leads');
    }
    const blob = await response.blob();
    const downloadUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `Leads_${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(downloadUrl);
  },
};
