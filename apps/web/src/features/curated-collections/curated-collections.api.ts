import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export interface CuratedProjectCard {
  mapping_id: number;
  display_order: number;
  project_id: number;
  project_code: string;
  name: string;
  project_type: string;
  location: string | null;
  city_id: number;
  city_name: string;
  builder_name: string;
  possession_date: string | null;
  total_towers: number | null;
  min_price: number | null;
  max_price: number | null;
  available_units: number;
  cover_image_url: string | null;
}

export interface PublicCuratedCollection {
  id: number;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  projects: CuratedProjectCard[];
}

export interface AdminCuratedCollectionItem {
  id: number;
  collection_id: number;
  city_id: number;
  project_id: number;
  display_order: number;
  project_name: string;
  project_code: string;
  project_status: string;
  builder_name: string;
}

export interface AdminCuratedCollection {
  id: number;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  items: AdminCuratedCollectionItem[];
}

export interface AdminCuratedCollectionsResponse {
  selected_city_id: number | null;
  cities: Array<{ id: number; name: string }>;
  collections: AdminCuratedCollection[];
  available_projects: Array<{
    id: number;
    name: string;
    project_code: string;
    builder_name: string;
  }>;
}

export async function fetchPublicCuratedCollections(
  cityId?: number | null,
): Promise<PublicCuratedCollection[]> {
  const res = await apiClient.get<
    ApiSuccessResponse<{ collections: PublicCuratedCollection[] }>
  >('/public/curated-collections', {
    skipAuth: true,
    params: { city_id: cityId ?? undefined, limit: 20 },
  });
  return res.data.collections;
}

export interface PaginatedCollectionDetailResponse {
  collection: {
    id: number;
    slug: string;
    name: string;
    description: string;
  };
  projects: CuratedProjectCard[];
  pagination: {
    current_page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export async function fetchCuratedCollectionBySlug(
  slug: string,
  params?: { cityId?: number | null; page?: number; limit?: number },
): Promise<PaginatedCollectionDetailResponse> {
  const res = await apiClient.get<ApiSuccessResponse<PaginatedCollectionDetailResponse>>(
    `/public/curated-collections/${encodeURIComponent(slug)}`,
    {
      skipAuth: true,
      params: {
        city_id: params?.cityId ?? undefined,
        page: params?.page ?? 1,
        limit: params?.limit ?? 12,
      },
    },
  );
  return res.data;
}

export async function fetchAdminCuratedCollections(
  cityId?: number | null,
): Promise<AdminCuratedCollectionsResponse> {
  const res = await apiClient.get<ApiSuccessResponse<AdminCuratedCollectionsResponse>>(
    '/curated-collections',
    {
      params: { city_id: cityId ?? undefined },
    },
  );
  return res.data;
}

export async function assignProjectToCollection(payload: {
  collection_id: number;
  city_id: number;
  project_id: number;
}): Promise<void> {
  await apiClient.post('/curated-collections/assign', payload);
}

export async function reorderCollectionProjects(payload: {
  collection_id: number;
  city_id: number;
  project_ids: number[];
}): Promise<void> {
  await apiClient.put('/curated-collections/reorder', payload);
}

export async function removeCollectionProject(mappingId: number): Promise<void> {
  await apiClient.delete(`/curated-collections/items/${mappingId}`);
}
