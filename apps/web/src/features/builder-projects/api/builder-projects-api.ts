import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export type BuilderProjectStatus =
  | 'draft'
  | 'pending_approval'
  | 'published'
  | 'rejected'
  | 'archived';

export type BuilderProjectType = 'residential' | 'commercial' | 'industrial';
export type ProjectMediaType =
  | 'image'
  | 'video'
  | 'video_link'
  | 'floor_plan'
  | 'stilt_plan'
  | 'club_house'
  | 'brochure'
  | 'price_list';
export type InitialUnitStatus = 'available' | 'on_hold' | 'blocked';

export interface BuilderProjectListItem {
  id: number;
  project_code: string;
  name: string;
  status: BuilderProjectStatus;
  project_type: BuilderProjectType;
  city: { id: number; name: string };
  location: string;
  latitude: number | null;
  longitude: number | null;
  rera_number: string | null;
  rejection_reason: string | null;
  units_count: number;
  media_count: number;
  cover_image_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface BuilderProjectMediaItem {
  id: number;
  media_type: ProjectMediaType;
  url: string;
  is_primary: boolean;
  sort_order: number;
  file_name: string | null;
  file_size_bytes: number | null;
  mime_type: string | null;
  created_at: string;
}

export interface BuilderProjectUnitItem {
  id: number;
  unit_code: string;
  unit_number: string;
  floor: string | null;
  unit_type: string;
  area_sqft: number;
  price: number;
  status: InitialUnitStatus;
  created_at: string;
}

export interface BuilderProjectHistoryItem {
  id: number;
  from_status: string;
  to_status: string;
  action: string;
  actor_label: string;
  reason: string | null;
  created_at: string;
}

export interface BuilderProjectDetail {
  id: number;
  project_code: string;
  name: string;
  status: BuilderProjectStatus;
  project_type: BuilderProjectType;
  city: { id: number; name: string };
  categories?: Array<{ id: number; code: string; name: string }>;
  sub_categories?: Array<{ id: number; code: string; name: string }>;
  attributes?: Record<string, unknown>;
  unit_types?: string[];
  location: string;
  latitude: number | null;
  longitude: number | null;
  place_id: string | null;
  description: string;
  rera_number: string | null;
  total_floors: number | null;
  total_towers?: number | null;
  possession_date?: string | null;
  launch_date?: string | null;
  billing_model?: 'commission' | 'lead_sale';
  expected_lead_price?: number | null;
  lead_price?: number | null;
  builder_commission_percent?: number | null;
  amenities: string | null;
  parking: string | null;
  key_highlights?: string[];
  rejection_reason: string | null;
  submitted_at: string | null;
  approved_at: string | null;
  reviewed_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  media: BuilderProjectMediaItem[];
  units: BuilderProjectUnitItem[];
  history: BuilderProjectHistoryItem[];
  auto_unpublished?: boolean;
  message?: string;
}

export interface BuilderProjectFiltersResponse {
  cities: Array<{ id: number; name: string; state_code: string }>;
  statuses: BuilderProjectStatus[];
  project_types: BuilderProjectType[];
}

export interface BuilderProjectStatsResponse {
  all: number;
  draft: number;
  pending_approval: number;
  published: number;
  rejected: number;
  archived: number;
}

export interface CreateBuilderProjectPayload {
  name: string;
  city_id: number;
  project_type?: BuilderProjectType;
  sub_category_ids?: number[];
  attributes?: Record<string, unknown>;
  location: string;
  latitude: number;
  longitude: number;
  place_id?: string | null;
  description: string;
  rera_number?: string | null;
  total_floors?: number | null;
  total_towers?: number | null;
  possession_date?: string | null;
  launch_date?: string | null;
  billing_model?: 'commission' | 'lead_sale';
  expected_lead_price?: number | null;
  amenities?: string | null;
  parking?: string | null;
  key_highlights?: string[];
}

export interface UnitPayload {
  unit_number: string;
  floor?: string | null;
  unit_type: string;
  area_sqft: number;
  price: number;
  status: InitialUnitStatus;
}

export const builderProjectsApi = {
  list: async (params: {
    status?: string;
    project_type?: string;
    city_id?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params.status && params.status !== 'all') sp.set('status', params.status);
    if (params.project_type && params.project_type !== 'all') sp.set('project_type', params.project_type);
    if (params.city_id && params.city_id !== 'all') sp.set('city_id', params.city_id);
    if (params.search) sp.set('search', params.search);
    sp.set('page', String(params.page ?? 1));
    sp.set('limit', String(params.limit ?? 20));
    const res = await apiClient.get<
      ApiSuccessResponse<{
        projects: BuilderProjectListItem[];
        pagination: { page: number; limit: number; total: number; total_pages: number };
      }>
    >(`/builder/projects?${sp.toString()}`);
    return res.data;
  },

  getFilters: async () => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderProjectFiltersResponse>>(
      '/builder/projects/filters',
    );
    return res.data;
  },

  getStats: async () => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderProjectStatsResponse>>(
      '/builder/projects/stats',
    );
    return res.data;
  },

  create: async (payload: CreateBuilderProjectPayload) => {
    const res = await apiClient.post<ApiSuccessResponse<BuilderProjectDetail>>(
      '/builder/projects',
      payload,
    );
    return res.data;
  },

  getDetail: async (id: number) => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderProjectDetail>>(
      `/builder/projects/${id}`,
    );
    return res.data;
  },

  update: async (id: number, payload: Partial<CreateBuilderProjectPayload>) => {
    const res = await apiClient.patch<ApiSuccessResponse<BuilderProjectDetail>>(
      `/builder/projects/${id}`,
      payload,
    );
    return res.data;
  },

  submit: async (id: number) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ id: number; status: BuilderProjectStatus; message: string }>
    >(`/builder/projects/${id}/submit`);
    return res.data;
  },

  remove: async (id: number) => {
    const res = await apiClient.delete<ApiSuccessResponse<{ deleted: boolean; id: number }>>(
      `/builder/projects/${id}`,
    );
    return res.data;
  },

  uploadMedia: async (id: number, mediaType: ProjectMediaType, files: File[]) => {
    const form = new FormData();
    form.append('media_type', mediaType);
    for (const file of files) {
      form.append('files', file);
    }
    const res = await apiClient.post<
      ApiSuccessResponse<{ uploaded: BuilderProjectMediaItem[]; auto_unpublished: boolean }>
    >(`/builder/projects/${id}/media`, form);
    return res.data;
  },

  addMediaLink: async (id: number, payload: { url: string; label?: string }) => {
    const res = await apiClient.post<ApiSuccessResponse<BuilderProjectMediaItem>>(
      `/builder/projects/${id}/media-link`,
      payload,
    );
    return res.data;
  },

  deleteMedia: async (id: number, mediaId: number) => {
    const res = await apiClient.delete<ApiSuccessResponse<{ deleted: boolean; id: number }>>(
      `/builder/projects/${id}/media/${mediaId}`,
    );
    return res.data;
  },

  setPrimaryMedia: async (id: number, mediaId: number) => {
    const res = await apiClient.patch<
      ApiSuccessResponse<{ id: number; is_primary: boolean; auto_unpublished: boolean }>
    >(`/builder/projects/${id}/media/${mediaId}/primary`);
    return res.data;
  },

  addUnit: async (id: number, payload: UnitPayload) => {
    const res = await apiClient.post<ApiSuccessResponse<BuilderProjectUnitItem>>(
      `/builder/projects/${id}/units`,
      payload,
    );
    return res.data;
  },

  bulkAddUnits: async (id: number, units: UnitPayload[]) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ created_count: number; units: BuilderProjectUnitItem[] }>
    >(`/builder/projects/${id}/units/bulk`, { units });
    return res.data;
  },

  updateUnit: async (id: number, unitId: number, payload: Partial<UnitPayload>) => {
    const res = await apiClient.patch<ApiSuccessResponse<BuilderProjectUnitItem>>(
      `/builder/projects/${id}/units/${unitId}`,
      payload,
    );
    return res.data;
  },

  deleteUnit: async (id: number, unitId: number) => {
    const res = await apiClient.delete<ApiSuccessResponse<{ deleted: boolean; id: number }>>(
      `/builder/projects/${id}/units/${unitId}`,
    );
    return res.data;
  },
};
