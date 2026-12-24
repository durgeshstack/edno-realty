import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export interface PartnerProjectListItem {
  id: number;
  project_code: string;
  name: string;
  project_type: string;
  location: string | null;
  rera_number: string | null;
  primary_image_url: string | null;
  city: { id: number; name: string; state_code: string };
  builder: { id: number; name: string; type: string };
  price_range: { min: number; max: number; avg: number };
  available_units_count: number;
  total_units_count: number;
  last_verified_at: string | null;
  published_at: string;
}

export interface PartnerProjectListResponse {
  data: PartnerProjectListItem[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface PartnerProjectStatsResponse {
  partner_id: number;
  total_projects: number;
  total_available_units: number;
  min_price_across_all: number;
  max_price_across_all: number;
}

export interface PartnerProjectFiltersResponse {
  mapped_cities: Array<{ id: number; name: string; state_code: string }>;
  project_types: Array<{ value: string; label: string }>;
  builders: Array<{ id: number; name: string; type: string }>;
}

export interface PartnerProjectDetailResponse {
  id: number;
  project_code: string;
  name: string;
  description: string | null;
  project_type: string;
  location: string | null;
  rera_number: string | null;
  city: { id: number; name: string; state_code: string };
  builder: { id: number; builder_code: string; name: string; type: string };
  media_summary: {
    total: number;
    images: number;
    videos: number;
    floor_plans: number;
    brochures: number;
    price_lists: number;
  };
  price_range: { min: number; max: number; avg: number };
  units_summary: {
    total: number;
    available: number;
    booked: number;
    sold: number;
    blocked: number;
  };
  last_verified_at: string | null;
  published_at: string;
}

export interface PartnerProjectUnitItem {
  id: number;
  unit_number: string;
  floor: string | null;
  unit_type: string | null;
  area_sqft: number;
  price: number;
  last_verified_at: string | null;
}

export interface PartnerProjectMediaItem {
  id: number;
  media_type: string;
  url: string;
  signed_url: string;
  sort_order: number;
  file_name: string;
}

export const partnerProjectsApi = {
  list: async (params: {
    search?: string;
    city_id?: number;
    project_type?: string;
    builder_id?: number;
    price_min?: number;
    price_max?: number;
    sort_by?: string;
    sort_order?: string;
    page?: number;
    limit?: number;
  }): Promise<PartnerProjectListResponse> => {
    const sp = new URLSearchParams();
    if (params.search) sp.set('search', params.search);
    if (params.city_id) sp.set('city_id', String(params.city_id));
    if (params.project_type && params.project_type !== 'all') sp.set('project_type', params.project_type);
    if (params.builder_id) sp.set('builder_id', String(params.builder_id));
    if (params.price_min !== undefined) sp.set('price_min', String(params.price_min));
    if (params.price_max !== undefined) sp.set('price_max', String(params.price_max));
    if (params.sort_by) sp.set('sort_by', params.sort_by);
    if (params.sort_order) sp.set('sort_order', params.sort_order);
    sp.set('page', String(params.page ?? 1));
    sp.set('limit', String(params.limit ?? 20));
    const res = await apiClient.get<ApiSuccessResponse<PartnerProjectListResponse>>(
      `/partner/projects?${sp.toString()}`,
    );
    return res.data;
  },
  getStats: async (): Promise<PartnerProjectStatsResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerProjectStatsResponse>>(
      '/partner/projects/stats',
    );
    return res.data;
  },
  getFilters: async (): Promise<PartnerProjectFiltersResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerProjectFiltersResponse>>(
      '/partner/projects/filters',
    );
    return res.data;
  },
  getDetail: async (id: number): Promise<PartnerProjectDetailResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerProjectDetailResponse>>(
      `/partner/projects/${id}`,
    );
    return res.data;
  },
  listUnits: async (
    id: number,
    params: { unit_type?: string; page?: number; limit?: number; sort_by?: string; sort_order?: string },
  ) => {
    const sp = new URLSearchParams();
    if (params.unit_type && params.unit_type !== 'all') sp.set('unit_type', params.unit_type);
    if (params.sort_by) sp.set('sort_by', params.sort_by);
    if (params.sort_order) sp.set('sort_order', params.sort_order);
    sp.set('page', String(params.page ?? 1));
    sp.set('limit', String(params.limit ?? 20));
    const res = await apiClient.get<
      ApiSuccessResponse<{
        data: PartnerProjectUnitItem[];
        pagination: { current_page: number; per_page: number; total: number; total_pages: number };
      }>
    >(`/partner/projects/${id}/units?${sp.toString()}`);
    return res.data;
  },
  getMedia: async (id: number) => {
    const res = await apiClient.get<
      ApiSuccessResponse<{ project_id: number; media: PartnerProjectMediaItem[]; total: number }>
    >(`/partner/projects/${id}/media`);
    return res.data;
  },
  getMediaDownload: async (id: number, mediaId: number) => {
    const res = await apiClient.get<
      ApiSuccessResponse<{ signed_url: string; expires_in: number; file_name: string }>
    >(`/partner/projects/${id}/media/${mediaId}/download`);
    return res.data;
  },
};
