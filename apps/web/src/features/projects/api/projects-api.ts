import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type { ProjectRecord, ProjectReviewHistoryEntry } from '../types';

export interface ProjectsListResponse {
  projects: ProjectRecord[];
  history: ProjectReviewHistoryEntry[];
}

export const projectsApi = {
  list: async (): Promise<ProjectsListResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<ProjectsListResponse>>('/projects');
    return res.data;
  },
  approve: async (
    id: number,
    internalNotes?: string,
    options?: {
      billing_model?: 'commission' | 'lead_sale';
      builder_commission_percent?: number;
      lead_price?: number;
    },
  ): Promise<ProjectRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<ProjectRecord>>(`/projects/${id}/approve`, {
      internal_notes: internalNotes,
      billing_model: options?.billing_model ?? 'commission',
      builder_commission_percent: options?.builder_commission_percent,
      lead_price: options?.lead_price,
    });
    return res.data;
  },
  reject: async (id: number, reason: string): Promise<ProjectRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<ProjectRecord>>(`/projects/${id}/reject`, {
      reason,
    });
    return res.data;
  },
  unpublish: async (id: number, reason: string): Promise<ProjectRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<ProjectRecord>>(
      `/projects/${id}/unpublish`,
      { reason },
    );
    return res.data;
  },
  publish: async (id: number): Promise<ProjectRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<ProjectRecord>>(`/projects/${id}/publish`);
    return res.data;
  },
  archive: async (id: number, reason: string): Promise<ProjectRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<ProjectRecord>>(`/projects/${id}/archive`, {
      reason,
    });
    return res.data;
  },
  saveNotes: async (id: number, internalNotes: string): Promise<ProjectRecord> => {
    const res = await apiClient.patch<ApiSuccessResponse<ProjectRecord>>(`/projects/${id}/notes`, {
      internal_notes: internalNotes,
    });
    return res.data;
  },
};
