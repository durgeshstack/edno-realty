import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient, getApiBaseUrl } from '@/lib/api-client';

export type AdvertisementType = 'carousel' | 'video';
export type AdvertisementStatus = 'draft' | 'pending_approval' | 'approved' | 'rejected';

export interface AdvertisementSlide {
  id: number;
  image_url: string;
  caption: string | null;
  cta_label: string | null;
  cta_url: string | null;
  sort_order: number;
}

export interface AdvertisementItem {
  id: number;
  title: string;
  subtitle: string | null;
  ad_type: AdvertisementType;
  builder_id: number | null;
  builder_name: string | null;
  project_id: number | null;
  project_name: string | null;
  city_id: number | null;
  city_name: string | null;
  cta_label: string | null;
  cta_url: string | null;
  video_url: string | null;
  video_poster_url: string | null;
  status: AdvertisementStatus;
  rejection_reason: string | null;
  is_active: boolean;
  priority: number;
  starts_at: string | null;
  ends_at: string | null;
  is_live_now: boolean;
  slides: AdvertisementSlide[];
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdvertisementSlidePayload {
  image_url: string;
  caption?: string | null;
  cta_label?: string | null;
  cta_url?: string | null;
  sort_order?: number;
}

export interface AdvertisementPayload {
  title: string;
  subtitle?: string | null;
  ad_type: AdvertisementType;
  builder_id?: number | null;
  project_id?: number | null;
  city_id?: number | null;
  cta_label?: string | null;
  cta_url?: string | null;
  video_url?: string | null;
  video_poster_url?: string | null;
  priority?: number;
  is_active?: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
  slides?: AdvertisementSlidePayload[];
  submit_now?: boolean;
}

export interface UploadAdMediaResult {
  file_id: string;
  url: string;
  media_type: 'image' | 'video';
}

// ─── Public ─────────────────────────────────────────────────────────────────

export async function fetchPublicActiveAdvertisements(
  cityId?: number | null,
): Promise<AdvertisementItem[]> {
  try {
    const query = cityId && cityId > 0 ? `?city_id=${cityId}` : '';
    const res = await apiClient.get<ApiSuccessResponse<AdvertisementItem[]>>(
      `/public/advertisements/active${query}`,
      { skipAuth: true },
    );
    return Array.isArray(res.data) ? res.data : [];
  } catch {
    return [];
  }
}

// ─── Multipart Upload (Builder / Super Admin) ───────────────────────────────

export async function uploadAdvertisementMedia(
  role: 'builder' | 'super_admin',
  file: File,
): Promise<UploadAdMediaResult> {
  const endpoint =
    role === 'super_admin'
      ? '/super-admin/advertisements/upload-media'
      : '/builder/advertisements/upload-media';
  const form = new FormData();
  form.append('file', file);

  const url = `${getApiBaseUrl()}${endpoint}`;
  const response = await fetch(url, {
    method: 'POST',
    body: form,
    credentials: 'include',
  });

  if (!response.ok) {
    let message = 'Upload failed. Please try again.';
    try {
      const json = (await response.json()) as { message?: string };
      if (json?.message) message = json.message;
    } catch {
      // Ignore parse error
    }
    throw new Error(message);
  }

  const payload = (await response.json()) as ApiSuccessResponse<UploadAdMediaResult>;
  return payload.data;
}

// ─── Builder API ────────────────────────────────────────────────────────────

export async function fetchBuilderAdvertisements(): Promise<AdvertisementItem[]> {
  const res = await apiClient.get<ApiSuccessResponse<AdvertisementItem[]>>(
    '/builder/advertisements',
  );
  return Array.isArray(res.data) ? res.data : [];
}

export async function createBuilderAdvertisement(
  payload: AdvertisementPayload,
): Promise<AdvertisementItem> {
  const res = await apiClient.post<ApiSuccessResponse<AdvertisementItem>>(
    '/builder/advertisements',
    payload,
  );
  return res.data;
}

export async function updateBuilderAdvertisement(
  id: number,
  payload: Partial<AdvertisementPayload>,
): Promise<AdvertisementItem> {
  const res = await apiClient.put<ApiSuccessResponse<AdvertisementItem>>(
    `/builder/advertisements/${id}`,
    payload,
  );
  return res.data;
}

export async function submitBuilderAdvertisement(id: number): Promise<AdvertisementItem> {
  const res = await apiClient.post<ApiSuccessResponse<AdvertisementItem>>(
    `/builder/advertisements/${id}/submit`,
    {},
  );
  return res.data;
}

export async function toggleBuilderAdvertisementActive(
  id: number,
  is_active: boolean,
): Promise<AdvertisementItem> {
  const res = await apiClient.post<ApiSuccessResponse<AdvertisementItem>>(
    `/builder/advertisements/${id}/toggle-active`,
    { is_active },
  );
  return res.data;
}

export async function deleteBuilderAdvertisement(id: number): Promise<void> {
  await apiClient.delete(`/builder/advertisements/${id}`);
}

// ─── Super Admin API ────────────────────────────────────────────────────────

export async function fetchAdminAdvertisements(params?: {
  status?: string;
  ad_type?: string;
}): Promise<AdvertisementItem[]> {
  const sp = new URLSearchParams();
  if (params?.status && params.status !== 'all') sp.set('status', params.status);
  if (params?.ad_type && params.ad_type !== 'all') sp.set('ad_type', params.ad_type);
  const qs = sp.toString();
  const res = await apiClient.get<ApiSuccessResponse<AdvertisementItem[]>>(
    `/super-admin/advertisements${qs ? `?${qs}` : ''}`,
  );
  return Array.isArray(res.data) ? res.data : [];
}

export async function createAdminAdvertisement(
  payload: AdvertisementPayload,
): Promise<AdvertisementItem> {
  const res = await apiClient.post<ApiSuccessResponse<AdvertisementItem>>(
    '/super-admin/advertisements',
    payload,
  );
  return res.data;
}

export async function updateAdminAdvertisement(
  id: number,
  payload: Partial<AdvertisementPayload>,
): Promise<AdvertisementItem> {
  const res = await apiClient.put<ApiSuccessResponse<AdvertisementItem>>(
    `/super-admin/advertisements/${id}`,
    payload,
  );
  return res.data;
}

export async function approveAdminAdvertisement(id: number): Promise<AdvertisementItem> {
  const res = await apiClient.post<ApiSuccessResponse<AdvertisementItem>>(
    `/super-admin/advertisements/${id}/approve`,
    {},
  );
  return res.data;
}

export async function rejectAdminAdvertisement(
  id: number,
  reason: string,
): Promise<AdvertisementItem> {
  const res = await apiClient.post<ApiSuccessResponse<AdvertisementItem>>(
    `/super-admin/advertisements/${id}/reject`,
    { reason },
  );
  return res.data;
}

export async function toggleAdminAdvertisementActive(
  id: number,
  is_active: boolean,
): Promise<AdvertisementItem> {
  const res = await apiClient.post<ApiSuccessResponse<AdvertisementItem>>(
    `/super-admin/advertisements/${id}/toggle-active`,
    { is_active },
  );
  return res.data;
}

export async function deleteAdminAdvertisement(id: number): Promise<void> {
  await apiClient.delete(`/super-admin/advertisements/${id}`);
}
