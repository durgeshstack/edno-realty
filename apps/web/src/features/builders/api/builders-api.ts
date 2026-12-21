import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type { BuilderAuditLog, BuilderRecord, BuilderStatus, BuilderType } from '../types';

export interface BuildersListResponse {
  builders: BuilderRecord[];
  audit_logs: BuilderAuditLog[];
}

export const buildersApi = {
  list: async (): Promise<BuildersListResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<BuildersListResponse>>('/builders');
    return res.data;
  },
  create: async (input: {
    name: string;
    type: BuilderType;
    gstin: string;
    pan: string;
    rera_number: string;
    authorized_contact: string;
    contact_mobile: string;
    contact_email: string;
    login_email: string;
    city_ids: number[];
    invite_expiry_hours: number;
  }): Promise<BuilderRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<BuilderRecord>>('/builders', input);
    return res.data;
  },
  update: async (
    id: number,
    input: {
      name: string;
      type: BuilderType;
      gstin: string;
      pan: string;
      rera_number: string;
      authorized_contact: string;
      contact_mobile: string;
      contact_email: string;
      login_email: string;
    },
  ): Promise<BuilderRecord> => {
    const res = await apiClient.patch<ApiSuccessResponse<BuilderRecord>>(`/builders/${id}`, input);
    return res.data;
  },
  changeStatus: async (
    id: number,
    status: Extract<BuilderStatus, 'active' | 'inactive' | 'suspended' | 'deactivated'>,
  ): Promise<{ builder: BuilderRecord; projects_archived: number }> => {
    const res = await apiClient.patch<
      ApiSuccessResponse<{ builder: BuilderRecord; projects_archived: number }>
    >(`/builders/${id}/status`, { status });
    return res.data;
  },
  addCities: async (id: number, cityIds: number[]): Promise<BuilderRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<BuilderRecord>>(`/builders/${id}/cities`, {
      city_ids: cityIds,
    });
    return res.data;
  },
  removeCity: async (id: number, cityId: number): Promise<BuilderRecord> => {
    const res = await apiClient.delete<ApiSuccessResponse<BuilderRecord>>(
      `/builders/${id}/cities/${cityId}`,
    );
    return res.data;
  },
  uploadAgreement: async (id: number, fileName: string): Promise<BuilderRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<BuilderRecord>>(
      `/builders/${id}/agreement`,
      { file_name: fileName },
    );
    return res.data;
  },
  removeAgreement: async (id: number): Promise<BuilderRecord> => {
    const res = await apiClient.delete<ApiSuccessResponse<BuilderRecord>>(
      `/builders/${id}/agreement`,
    );
    return res.data;
  },
  resendInvite: async (id: number): Promise<BuilderRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<BuilderRecord>>(
      `/builders/${id}/resend-invite`,
    );
    return res.data;
  },
  forceLogout: async (id: number): Promise<{ sessions_revoked: number }> => {
    const res = await apiClient.post<ApiSuccessResponse<{ sessions_revoked: number }>>(
      `/builders/${id}/force-logout`,
    );
    return res.data;
  },
  softDelete: async (id: number): Promise<{ id: number }> => {
    const res = await apiClient.delete<ApiSuccessResponse<{ id: number }>>(`/builders/${id}`);
    return res.data;
  },
  restore: async (id: number): Promise<BuilderRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<BuilderRecord>>(`/builders/${id}/restore`);
    return res.data;
  },
};
