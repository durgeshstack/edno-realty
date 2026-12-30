import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type {
  CustomerMapSuggestion,
  CustomerReverseGeocodeData,
  DiscoveryCity,
  DiscoveryFiltersData,
  DiscoveryProjectDetailData,
  DiscoveryProjectsResponseData,
  DiscoveryQueryParams,
  DiscoveryStatsData,
} from '../types/discovery.types';

export async function fetchDiscoveryCities(): Promise<DiscoveryCity[]> {
  const res = await apiClient.get<ApiSuccessResponse<{ cities: DiscoveryCity[] }>>(
    '/customer/discovery/cities',
    { skipAuth: true },
  );
  return res.data.cities;
}

export async function fetchDiscoveryStats(): Promise<DiscoveryStatsData> {
  const res = await apiClient.get<ApiSuccessResponse<DiscoveryStatsData>>(
    '/customer/discovery/stats',
    { skipAuth: true },
  );
  return res.data;
}

export async function fetchDiscoveryFilters(cityId?: number): Promise<DiscoveryFiltersData> {
  const res = await apiClient.get<ApiSuccessResponse<DiscoveryFiltersData>>(
    '/customer/discovery/filters',
    {
      skipAuth: true,
      params: cityId ? { city_id: cityId } : undefined,
    },
  );
  return res.data;
}

export async function fetchDiscoveryProjects(
  params: DiscoveryQueryParams,
): Promise<DiscoveryProjectsResponseData> {
  const res = await apiClient.get<ApiSuccessResponse<DiscoveryProjectsResponseData>>(
    '/customer/discovery/projects',
    {
      skipAuth: true,
      params: {
        city_id: params.city_id,
        q: params.q,
        latitude: params.latitude,
        longitude: params.longitude,
        origin_name: params.origin_name,
        place_id: params.place_id,
        radius_km: params.radius_km,
        category: params.category,
        sub_category: params.sub_category,
        project_type: params.project_type,
        property_type: params.property_type,
        bhk: params.bhk,
        min_price: params.min_price,
        max_price: params.max_price,
        builder_id: params.builder_id,
        sort_by: params.sort_by,
        page: params.page,
        limit: params.limit,
      },
    },
  );
  return res.data;
}

export async function fetchDiscoveryProjectDetail(
  id: number,
): Promise<DiscoveryProjectDetailData> {
  const res = await apiClient.get<ApiSuccessResponse<DiscoveryProjectDetailData>>(
    `/customer/discovery/projects/${id}`,
    { skipAuth: true },
  );
  return res.data;
}

export async function fetchLocationAutocomplete(
  query: string,
  options?: { cityId?: number; lat?: number; lng?: number },
): Promise<CustomerMapSuggestion[]> {
  const res = await apiClient.get<
    ApiSuccessResponse<{ suggestions: CustomerMapSuggestion[] }>
  >('/customer/maps/autocomplete', {
    skipAuth: true,
    params: {
      q: query,
      city_id: options?.cityId,
      lat: options?.lat,
      lng: options?.lng,
    },
  });
  return res.data.suggestions;
}

export async function fetchReverseGeocode(
  lat: number,
  lng: number,
): Promise<CustomerReverseGeocodeData> {
  const res = await apiClient.get<ApiSuccessResponse<CustomerReverseGeocodeData>>(
    '/customer/maps/reverse-geocode',
    {
      skipAuth: true,
      params: { lat, lng },
    },
  );
  return res.data;
}

export async function submitCustomerEnquiry(payload: {
  full_name: string;
  email: string;
  phone: string;
  city_id?: number;
  notes?: string;
}): Promise<{ reference_code: string }> {
  const res = await apiClient.post<ApiSuccessResponse<{ reference_code: string }>>(
    '/public/early-access',
    {
      role: 'customer',
      full_name: payload.full_name,
      email: payload.email,
      phone: payload.phone,
      city_id: payload.city_id,
      notes: payload.notes,
    },
    { skipAuth: true },
  );
  return res.data;
}

export async function submitBuilderOnboarding(payload: {
  company_name: string;
  builder_type: 'international' | 'national' | 'regional' | 'local';
  gstin: string;
  pan: string;
  rera_number?: string;
  full_name: string;
  phone: string;
  contact_email: string;
  email: string;
  city_id?: number;
  city_ids?: number[];
  notes?: string;
}): Promise<{ reference_code: string }> {
  const res = await apiClient.post<ApiSuccessResponse<{ reference_code: string }>>(
    '/public/early-access',
    {
      role: 'builder',
      company_name: payload.company_name,
      builder_type: payload.builder_type,
      gstin: payload.gstin,
      pan: payload.pan,
      rera_number: payload.rera_number || '',
      full_name: payload.full_name,
      phone: payload.phone,
      contact_email: payload.contact_email,
      email: payload.email,
      city_id: payload.city_id,
      city_ids: payload.city_ids,
      notes: payload.notes || '',
    },
    { skipAuth: true },
  );
  return res.data;
}
