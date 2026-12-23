import type {
  ApiSuccessResponse,
  CustomerBookingItem,
  CustomerCommunicationItem,
  CustomerDetailRecord,
  CustomerEditHistoryItem,
  CustomerLeadItem,
  CustomerListResponse,
  CustomerStatsResponse,
  CustomerTimelineEvent,
  CustomerUpdateResponse,
} from '@real-estate/shared';
import type { UpdateCustomerInput } from '@real-estate/validation';
import { apiClient, getApiBaseUrl } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export interface CustomerListParams {
  search?: string;
  source?: string;
  partner_id?: number;
  attribution_type?: string;
  consent_given?: 'true' | 'false' | 'all';
  status?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
  limit?: number;
  sort_by?: 'name' | 'created_at' | 'last_login_at';
  sort_order?: 'asc' | 'desc';
}

export const customersApi = {
  list: async (params: CustomerListParams): Promise<CustomerListResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<CustomerListResponse>>('/customers', {
      params: params as Record<string, string | number | boolean | undefined | null>,
    });
    return res.data;
  },

  stats: async (): Promise<CustomerStatsResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<CustomerStatsResponse>>('/customers/stats');
    return res.data;
  },

  getById: async (id: number): Promise<CustomerDetailRecord> => {
    const res = await apiClient.get<ApiSuccessResponse<CustomerDetailRecord>>(`/customers/${id}`);
    return res.data;
  },

  update: async (id: number, input: UpdateCustomerInput): Promise<CustomerUpdateResponse> => {
    const res = await apiClient.patch<ApiSuccessResponse<CustomerUpdateResponse>>(
      `/customers/${id}`,
      input,
    );
    return res.data;
  },

  timeline: async (
    id: number,
    page = 1,
    limit = 50,
  ): Promise<{
    customer_id: number;
    customer_code: string;
    total_events: number;
    events: CustomerTimelineEvent[];
  }> => {
    const res = await apiClient.get<
      ApiSuccessResponse<{
        customer_id: number;
        customer_code: string;
        total_events: number;
        events: CustomerTimelineEvent[];
      }>
    >(`/customers/${id}/timeline`, { params: { page, limit } });
    return res.data;
  },

  leads: async (id: number): Promise<{ customer_id: number; leads: CustomerLeadItem[] }> => {
    const res = await apiClient.get<
      ApiSuccessResponse<{ customer_id: number; leads: CustomerLeadItem[] }>
    >(`/customers/${id}/leads`);
    return res.data;
  },

  bookings: async (
    id: number,
  ): Promise<{ customer_id: number; bookings: CustomerBookingItem[] }> => {
    const res = await apiClient.get<
      ApiSuccessResponse<{ customer_id: number; bookings: CustomerBookingItem[] }>
    >(`/customers/${id}/bookings`);
    return res.data;
  },

  communications: async (
    id: number,
  ): Promise<{ customer_id: number; communications: CustomerCommunicationItem[] }> => {
    const res = await apiClient.get<
      ApiSuccessResponse<{ customer_id: number; communications: CustomerCommunicationItem[] }>
    >(`/customers/${id}/communications`);
    return res.data;
  },

  editHistory: async (
    id: number,
  ): Promise<{ customer_id: number; edit_history: CustomerEditHistoryItem[] }> => {
    const res = await apiClient.get<
      ApiSuccessResponse<{ customer_id: number; edit_history: CustomerEditHistoryItem[] }>
    >(`/customers/${id}/edit-history`);
    return res.data;
  },

  exportExcel: async (params: CustomerListParams): Promise<void> => {
    const token = useAuthStore.getState().accessToken;
    const url = new URL(`${getApiBaseUrl()}/customers/export`);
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
      throw new Error('Failed to export customers');
    }
    const blob = await response.blob();
    const downloadUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `Customers_${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(downloadUrl);
  },
};
