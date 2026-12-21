import type { ApiPaginatedResponse, ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type {
  CityAdminUser,
  CityAuditEvent,
  CityRecord,
  CityStatus,
  CsvValidRow,
  StateRecord,
} from '../types';

export interface CityDetailResponse {
  city: CityRecord;
  audit_logs: CityAuditEvent[];
}

export const citiesApi = {
  listStates: async (): Promise<StateRecord[]> => {
    const res = await apiClient.get<ApiSuccessResponse<StateRecord[]>>('/cities/states');
    return res.data;
  },
  listAdmins: async (): Promise<CityAdminUser[]> => {
    const res = await apiClient.get<ApiSuccessResponse<CityAdminUser[]>>('/cities/admins');
    return res.data;
  },
  listCities: async (params?: {
    show_deleted?: boolean;
    limit?: number;
    page?: number;
  }): Promise<CityRecord[]> => {
    const res = await apiClient.get<ApiPaginatedResponse<CityRecord>>('/cities', {
      params: {
        show_deleted: params?.show_deleted ?? true,
        limit: params?.limit ?? 100,
        page: params?.page ?? 1,
      },
    });
    return res.data;
  },
  getCityDetail: async (id: number): Promise<CityDetailResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<CityDetailResponse>>(`/cities/${id}`);
    return res.data;
  },
  createCity: async (input: {
    state_id: number;
    name: string;
    city_admin_id: number | null;
    status: CityStatus;
  }): Promise<CityRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<CityRecord>>('/cities', input);
    return res.data;
  },
  updateCity: async (
    id: number,
    input: { name?: string; status?: CityStatus },
  ): Promise<CityRecord> => {
    const res = await apiClient.patch<ApiSuccessResponse<CityRecord>>(`/cities/${id}`, input);
    return res.data;
  },
  deleteCity: async (id: number): Promise<CityRecord> => {
    const res = await apiClient.delete<ApiSuccessResponse<CityRecord>>(`/cities/${id}`);
    return res.data;
  },
  restoreCity: async (id: number): Promise<CityRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<CityRecord>>(`/cities/${id}/restore`);
    return res.data;
  },
  assignAdmin: async (id: number, cityAdminId: number): Promise<CityRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<CityRecord>>(
      `/cities/${id}/assign-admin`,
      { city_admin_id: cityAdminId },
    );
    return res.data;
  },
  unassignAdmin: async (id: number): Promise<CityRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<CityRecord>>(
      `/cities/${id}/unassign-admin`,
    );
    return res.data;
  },
  bulkUpload: async (rows: CsvValidRow[]): Promise<{ created: number; skipped: number }> => {
    const res = await apiClient.post<ApiSuccessResponse<{ created: number; skipped: number }>>(
      '/cities/bulk-upload',
      {
        rows: rows.map((r) => ({
          state_id: r.state_id,
          name: r.city_name,
          status: r.status,
        })),
      },
    );
    return res.data;
  },
};
