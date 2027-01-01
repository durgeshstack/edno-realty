import { cache } from 'react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient, getApiBaseUrl } from '@/lib/api-client';
import type {
  ProjectMapData,
  ProjectMediaResponseData,
  ProjectUnitsResponseData,
  PropertyDetailData,
  SimilarProjectsResponseData,
} from '../types/property-detail.types';

export async function fetchPropertyDetail(
  idOrSlug: string | number,
  origin?: { lat?: number; lng?: number },
): Promise<PropertyDetailData> {
  const res = await apiClient.get<ApiSuccessResponse<PropertyDetailData>>(
    `/customer/projects/${encodeURIComponent(String(idOrSlug))}`,
    {
      skipAuth: true,
      params: {
        lat: origin?.lat,
        lng: origin?.lng,
      },
    },
  );
  return res.data;
}

export async function fetchProjectUnits(
  projectId: number,
  params: {
    unit_type?: string;
    bhk?: string;
    sort_by?: 'unit_number' | 'area_sqft' | 'price';
    sort_order?: 'asc' | 'desc';
    page?: number;
    limit?: number;
  },
): Promise<ProjectUnitsResponseData> {
  const res = await apiClient.get<ApiSuccessResponse<ProjectUnitsResponseData>>(
    `/customer/projects/${projectId}/units`,
    { skipAuth: true, params },
  );
  return res.data;
}

export async function fetchProjectMedia(projectId: number): Promise<ProjectMediaResponseData> {
  const res = await apiClient.get<ApiSuccessResponse<ProjectMediaResponseData>>(
    `/customer/projects/${projectId}/media`,
    { skipAuth: true },
  );
  return res.data;
}

export async function fetchSimilarProjects(
  projectId: number,
  limit = 4,
): Promise<SimilarProjectsResponseData> {
  const res = await apiClient.get<ApiSuccessResponse<SimilarProjectsResponseData>>(
    `/customer/projects/${projectId}/similar`,
    { skipAuth: true, params: { limit } },
  );
  return res.data;
}

export async function fetchProjectMap(projectId: number): Promise<ProjectMapData> {
  const res = await apiClient.get<ApiSuccessResponse<ProjectMapData>>(
    `/customer/projects/${projectId}/map`,
    { skipAuth: true },
  );
  return res.data;
}

/**
 * Server-side fetch helper for SSR SEO metadata & JSON-LD (never throws on offline API during build).
 * Wrapped in React.cache() so generateMetadata() and the page component share one fetch per request.
 */
export const fetchPropertyDetailServer = cache(async function fetchPropertyDetailServer(
  idOrSlug: string,
): Promise<PropertyDetailData | null> {
  try {
    const base = getApiBaseUrl();
    const res = await fetch(`${base}/customer/projects/${encodeURIComponent(idOrSlug)}`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as ApiSuccessResponse<PropertyDetailData>;
    return json.success ? json.data : null;
  } catch {
    return null;
  }
});
