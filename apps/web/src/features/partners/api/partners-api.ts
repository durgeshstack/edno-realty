import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type {
  PartnerAuditLog,
  PartnerCategory,
  PartnerRecord,
  PartnerStatus,
  PendingPartnerRequest,
} from '../types';

export interface PartnersListResponse {
  partners: PartnerRecord[];
  pending_requests: PendingPartnerRequest[];
  audit_logs: PartnerAuditLog[];
}

export const partnersApi = {
  list: async (): Promise<PartnersListResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnersListResponse>>('/partners');
    return res.data;
  },
  directCreate: async (input: {
    category: PartnerCategory;
    name: string;
    email: string;
    mobile: string;
    business_name: string;
    gstin: string;
    business_address: string;
    rera_agent_number: string;
    pan: string;
    bank_account_name: string;
    bank_account_number: string;
    bank_ifsc: string;
    bank_name: string;
    city_ids: number[];
  }): Promise<PartnerRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<PartnerRecord>>('/partners', input);
    return res.data;
  },
  approveRequest: async (
    requestId: number,
    cityIds: number[],
    notes: string,
  ): Promise<PartnerRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<PartnerRecord>>(
      `/partners/requests/${requestId}/approve`,
      { city_ids: cityIds, notes },
    );
    return res.data;
  },
  rejectRequest: async (requestId: number, reason: string): Promise<{ id: number }> => {
    const res = await apiClient.post<ApiSuccessResponse<{ id: number }>>(
      `/partners/requests/${requestId}/reject`,
      { reason },
    );
    return res.data;
  },
  update: async (
    id: number,
    input: {
      name: string;
      email: string;
      mobile: string;
      business_name: string;
      business_address: string;
    },
  ): Promise<PartnerRecord> => {
    const res = await apiClient.patch<ApiSuccessResponse<PartnerRecord>>(`/partners/${id}`, input);
    return res.data;
  },
  changeStatus: async (
    id: number,
    status: Extract<PartnerStatus, 'active' | 'suspended' | 'deactivated'>,
  ): Promise<PartnerRecord> => {
    const res = await apiClient.patch<ApiSuccessResponse<PartnerRecord>>(`/partners/${id}/status`, {
      status,
    });
    return res.data;
  },
  addCities: async (id: number, cityIds: number[]): Promise<PartnerRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<PartnerRecord>>(`/partners/${id}/cities`, {
      city_ids: cityIds,
    });
    return res.data;
  },
  removeCity: async (id: number, cityId: number): Promise<PartnerRecord> => {
    const res = await apiClient.delete<ApiSuccessResponse<PartnerRecord>>(
      `/partners/${id}/cities/${cityId}`,
    );
    return res.data;
  },
  resendInvite: async (id: number): Promise<PartnerRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<PartnerRecord>>(
      `/partners/${id}/resend-invite`,
    );
    return res.data;
  },
  forceLogout: async (id: number): Promise<{ sessions_revoked: number }> => {
    const res = await apiClient.post<ApiSuccessResponse<{ sessions_revoked: number }>>(
      `/partners/${id}/force-logout`,
    );
    return res.data;
  },
  softDelete: async (id: number): Promise<{ id: number }> => {
    const res = await apiClient.delete<ApiSuccessResponse<{ id: number }>>(`/partners/${id}`);
    return res.data;
  },
  restore: async (id: number): Promise<PartnerRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<PartnerRecord>>(`/partners/${id}/restore`);
    return res.data;
  },
};
