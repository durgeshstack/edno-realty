import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export type FestivalDisplayType = 'modal' | 'banner' | 'both';
export type FestivalPosterStatus = 'active' | 'scheduled' | 'expired' | 'inactive';

export interface FestivalPoster {
  id: number;
  title: string;
  subtitle: string | null;
  image_file_id: string | null;
  image_url: string | null;
  cta_label: string | null;
  cta_url: string | null;
  display_type: FestivalDisplayType;
  is_active: boolean;
  computed_status: FestivalPosterStatus;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UpsertFestivalPosterPayload {
  title: string;
  subtitle?: string | null;
  image_url?: string | null;
  cta_label?: string | null;
  cta_url?: string | null;
  display_type: FestivalDisplayType;
  is_active: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
}

export async function fetchActiveFestivalPoster(): Promise<FestivalPoster | null> {
  const res = await apiClient.get<ApiSuccessResponse<FestivalPoster | null>>(
    '/festival-posters/active',
    { skipAuth: true },
  );
  return res.data ?? null;
}

export async function fetchFestivalPosters(params?: {
  search?: string;
  status?: 'all' | 'active' | 'inactive';
}): Promise<FestivalPoster[]> {
  const res = await apiClient.get<ApiSuccessResponse<FestivalPoster[]>>('/festival-posters', {
    params,
  });
  return res.data ?? [];
}

export async function createFestivalPosterApi(
  payload: UpsertFestivalPosterPayload,
): Promise<FestivalPoster> {
  const res = await apiClient.post<ApiSuccessResponse<FestivalPoster>>('/festival-posters', payload);
  return res.data;
}

export async function updateFestivalPosterApi(
  id: number,
  payload: Partial<UpsertFestivalPosterPayload>,
): Promise<FestivalPoster> {
  const res = await apiClient.put<ApiSuccessResponse<FestivalPoster>>(
    `/festival-posters/${id}`,
    payload,
  );
  return res.data;
}

export async function toggleFestivalPosterApi(
  id: number,
  is_active: boolean,
): Promise<FestivalPoster> {
  const res = await apiClient.patch<ApiSuccessResponse<FestivalPoster>>(
    `/festival-posters/${id}/toggle`,
    { is_active },
  );
  return res.data;
}

export async function uploadFestivalPosterImageApi(
  id: number,
  file: File,
): Promise<FestivalPoster> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await apiClient.post<ApiSuccessResponse<FestivalPoster>>(
    `/festival-posters/${id}/image`,
    formData,
  );
  return res.data;
}

export async function deleteFestivalPosterApi(id: number): Promise<void> {
  await apiClient.delete(`/festival-posters/${id}`);
}

export async function generateFestivalPosterImageApi(payload: {
  prompt: string;
  title?: string;
}): Promise<{ image_url: string; image_file_id?: string | null }> {
  const res = await apiClient.post<
    ApiSuccessResponse<{ image_url: string; image_file_id?: string | null }>
  >('/festival-posters/generate-image', payload);
  return res.data;
}
