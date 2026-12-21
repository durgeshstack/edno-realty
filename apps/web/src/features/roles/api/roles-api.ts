import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type { RoleAuditLog, RoleRecord } from '../types';

export interface RolesListResponse {
  roles: RoleRecord[];
  audit_logs: RoleAuditLog[];
}

export interface RoleDetailResponse {
  role: RoleRecord;
  audit_logs: RoleAuditLog[];
}

export const rolesApi = {
  listRoles: async (): Promise<RolesListResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<RolesListResponse>>('/roles');
    return res.data;
  },
  getRoleDetail: async (id: number): Promise<RoleDetailResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<RoleDetailResponse>>(`/roles/${id}`);
    return res.data;
  },
  createRole: async (input: {
    name: string;
    description: string;
    copy_from_role_id: number | null;
    permissions?: string[];
  }): Promise<RoleRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<RoleRecord>>('/roles', input);
    return res.data;
  },
  updateRole: async (
    id: number,
    input: { name: string; description: string },
  ): Promise<RoleRecord> => {
    const res = await apiClient.patch<ApiSuccessResponse<RoleRecord>>(`/roles/${id}`, input);
    return res.data;
  },
  updatePermissions: async (id: number, permissions: string[]): Promise<RoleRecord> => {
    const res = await apiClient.patch<ApiSuccessResponse<RoleRecord>>(
      `/roles/${id}/permissions`,
      { permissions },
    );
    return res.data;
  },
  toggleStatus: async (id: number, isActive: boolean): Promise<RoleRecord> => {
    const res = await apiClient.patch<ApiSuccessResponse<RoleRecord>>(`/roles/${id}/status`, {
      is_active: isActive,
    });
    return res.data;
  },
  cloneRole: async (
    id: number,
    input: { name: string; description: string },
  ): Promise<RoleRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<RoleRecord>>(`/roles/${id}/clone`, input);
    return res.data;
  },
  deleteRole: async (id: number): Promise<{ id: number }> => {
    const res = await apiClient.delete<ApiSuccessResponse<{ id: number }>>(`/roles/${id}`);
    return res.data;
  },
};
