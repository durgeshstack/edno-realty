import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type {
  ExternalUserAuditLog,
  ExternalUserRecord,
  ExternalUserRole,
  ExternalUserStatus,
} from '../types';

export interface ExternalUsersListResponse {
  records: ExternalUserRecord[];
  audit_logs: ExternalUserAuditLog[];
}

export const externalUsersApi = {
  list: async (): Promise<ExternalUsersListResponse> => {
    const res =
      await apiClient.get<ApiSuccessResponse<ExternalUsersListResponse>>('/external-users');
    return res.data;
  },
  create: async (input: {
    first_name: string;
    last_name: string;
    email: string;
    mobile: string;
    role: ExternalUserRole;
    invite_expiry_hours: number;
  }): Promise<ExternalUserRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<ExternalUserRecord>>(
      '/external-users',
      input,
    );
    return res.data;
  },
  update: async (
    id: number,
    input: { first_name: string; last_name: string; email: string; mobile: string },
  ): Promise<ExternalUserRecord> => {
    const res = await apiClient.patch<ApiSuccessResponse<ExternalUserRecord>>(
      `/external-users/${id}`,
      input,
    );
    return res.data;
  },
  changeStatus: async (
    id: number,
    status: Extract<ExternalUserStatus, 'active' | 'inactive' | 'suspended'>,
  ): Promise<ExternalUserRecord> => {
    const res = await apiClient.patch<ApiSuccessResponse<ExternalUserRecord>>(
      `/external-users/${id}/status`,
      { status },
    );
    return res.data;
  },
  softDelete: async (id: number): Promise<{ id: number }> => {
    const res = await apiClient.delete<ApiSuccessResponse<{ id: number }>>(`/external-users/${id}`);
    return res.data;
  },
  restore: async (id: number): Promise<ExternalUserRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<ExternalUserRecord>>(
      `/external-users/${id}/restore`,
    );
    return res.data;
  },
  resendInvite: async (id: number): Promise<ExternalUserRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<ExternalUserRecord>>(
      `/external-users/${id}/resend-invite`,
    );
    return res.data;
  },
  forceLogout: async (id: number): Promise<{ sessions_revoked: number }> => {
    const res = await apiClient.post<ApiSuccessResponse<{ sessions_revoked: number }>>(
      `/external-users/${id}/force-logout`,
    );
    return res.data;
  },
};
