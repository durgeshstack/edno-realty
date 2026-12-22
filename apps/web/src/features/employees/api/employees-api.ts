import type {
  ApiSuccessResponse,
  EmployeeDetailRecord,
  EmployeeListResponse,
} from '@real-estate/shared';
import type {
  CreateEmployeeInput,
  UpdateEmployeeInput,
  UpdateEmployeeStatusInput,
} from '@real-estate/validation';
import { apiClient, getApiBaseUrl } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export interface EmployeeListParams {
  search?: string;
  role?: string;
  status?: string;
  show_deleted?: boolean;
  page?: number;
  limit?: number;
  sort_by?: 'name' | 'created_at' | 'last_login_at';
  sort_order?: 'asc' | 'desc';
}

export interface ImpersonationStartResponse {
  access_token: string;
  target_user_id: number;
  target_name: string;
  target_role: string;
  target_role_name: string;
  target_city: string | null;
  impersonator_id: number;
  impersonator_name: string;
  expires_at: string;
  read_only: boolean;
}

export const employeesApi = {
  list: async (params: EmployeeListParams): Promise<EmployeeListResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<EmployeeListResponse>>('/employees', {
      params: params as Record<string, string | number | boolean | undefined | null>,
    });
    return res.data;
  },

  getById: async (id: number): Promise<EmployeeDetailRecord> => {
    const res = await apiClient.get<ApiSuccessResponse<EmployeeDetailRecord>>(`/employees/${id}`);
    return res.data;
  },

  create: async (
    input: CreateEmployeeInput,
  ): Promise<{
    employee: EmployeeDetailRecord;
    invite: { sent_to: string; expires_at: string };
  }> => {
    const res = await apiClient.post<
      ApiSuccessResponse<{
        employee: EmployeeDetailRecord;
        invite: { sent_to: string; expires_at: string };
      }>
    >('/employees', input);
    return res.data;
  },

  update: async (id: number, input: UpdateEmployeeInput): Promise<EmployeeDetailRecord> => {
    const res = await apiClient.patch<ApiSuccessResponse<EmployeeDetailRecord>>(
      `/employees/${id}`,
      input,
    );
    return res.data;
  },

  updateStatus: async (
    id: number,
    input: UpdateEmployeeStatusInput,
  ): Promise<{ id: number; status: string; sessions_revoked: number; updated_at: string }> => {
    const res = await apiClient.patch<
      ApiSuccessResponse<{
        id: number;
        status: string;
        sessions_revoked: number;
        updated_at: string;
      }>
    >(`/employees/${id}/status`, input);
    return res.data;
  },

  softDelete: async (id: number): Promise<{ id: number; deleted: true }> => {
    const res = await apiClient.delete<ApiSuccessResponse<{ id: number; deleted: true }>>(
      `/employees/${id}`,
    );
    return res.data;
  },

  resendInvite: async (
    id: number,
  ): Promise<{ id: number; sent_to: string; expires_at: string }> => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ id: number; sent_to: string; expires_at: string }>
    >(`/employees/${id}/resend-invite`);
    return res.data;
  },

  forceLogout: async (id: number): Promise<{ id: number; sessions_revoked: number }> => {
    const res = await apiClient.post<ApiSuccessResponse<{ id: number; sessions_revoked: number }>>(
      `/employees/${id}/force-logout`,
    );
    return res.data;
  },

  exportExcel: async (params: EmployeeListParams): Promise<{ blob: Blob; fileName: string }> => {
    const search = new URLSearchParams();
    if (params.search) search.set('search', params.search);
    if (params.role && params.role !== 'all') search.set('role', params.role);
    if (params.status && params.status !== 'all') search.set('status', params.status);
    if (params.show_deleted) search.set('show_deleted', 'true');

    const token = useAuthStore.getState().accessToken;
    const headers = new Headers();
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const res = await fetch(`${getApiBaseUrl()}/employees/export?${search.toString()}`, {
      method: 'GET',
      credentials: 'include',
      headers,
    });
    if (!res.ok) {
      throw new Error(`Export failed with status ${res.status}`);
    }
    const disposition = res.headers.get('content-disposition') ?? '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const fileName = match?.[1] ?? `Employees_${new Date().toISOString().slice(0, 10)}.xls`;
    return { blob: await res.blob(), fileName };
  },

  startImpersonation: async (
    targetUserId: number,
    password: string,
  ): Promise<ImpersonationStartResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<ImpersonationStartResponse>>(
      '/impersonation/start',
      { target_user_id: targetUserId, password },
    );
    return res.data;
  },

  endImpersonation: async (targetUserId?: number): Promise<{ ended: true }> => {
    const res = await apiClient.post<ApiSuccessResponse<{ ended: true }>>('/impersonation/end', {
      target_user_id: targetUserId,
    });
    return res.data;
  },
};
