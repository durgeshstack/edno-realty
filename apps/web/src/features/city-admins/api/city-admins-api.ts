import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type { CityAdminAuditLog, CityAdminRecord, CityAdminStatus } from '../types';

export interface CityAdminsListResponse {
  records: CityAdminRecord[];
  audit_logs: CityAdminAuditLog[];
}

export const cityAdminsApi = {
  list: async (): Promise<CityAdminsListResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<CityAdminsListResponse>>('/city-admins');
    return res.data;
  },
  create: async (input: {
    first_name: string;
    last_name: string;
    email: string;
    mobile: string;
    city_id: number | null;
    invite_expiry_hours: number;
  }): Promise<CityAdminRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<CityAdminRecord>>('/city-admins', input);
    return res.data;
  },
  update: async (
    id: number,
    input: { first_name: string; last_name: string; email: string; mobile: string },
  ): Promise<CityAdminRecord> => {
    const res = await apiClient.patch<ApiSuccessResponse<CityAdminRecord>>(
      `/city-admins/${id}`,
      input,
    );
    return res.data;
  },
  changeStatus: async (
    id: number,
    status: Extract<CityAdminStatus, 'active' | 'inactive' | 'suspended'>,
  ): Promise<CityAdminRecord> => {
    const res = await apiClient.patch<ApiSuccessResponse<CityAdminRecord>>(
      `/city-admins/${id}/status`,
      { status },
    );
    return res.data;
  },
  assignCity: async (id: number, cityId: number): Promise<CityAdminRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<CityAdminRecord>>(
      `/city-admins/${id}/assign-city`,
      { city_id: cityId },
    );
    return res.data;
  },
  unassignCity: async (id: number): Promise<CityAdminRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<CityAdminRecord>>(
      `/city-admins/${id}/unassign-city`,
    );
    return res.data;
  },
  softDelete: async (id: number): Promise<{ id: number }> => {
    const res = await apiClient.delete<ApiSuccessResponse<{ id: number }>>(`/city-admins/${id}`);
    return res.data;
  },
  restore: async (id: number): Promise<CityAdminRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<CityAdminRecord>>(
      `/city-admins/${id}/restore`,
    );
    return res.data;
  },
  resendInvite: async (id: number): Promise<CityAdminRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<CityAdminRecord>>(
      `/city-admins/${id}/resend-invite`,
    );
    return res.data;
  },
  forceLogout: async (id: number): Promise<{ sessions_revoked: number }> => {
    const res = await apiClient.post<ApiSuccessResponse<{ sessions_revoked: number }>>(
      `/city-admins/${id}/force-logout`,
    );
    return res.data;
  },
};
