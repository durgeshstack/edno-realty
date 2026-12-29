import { NotFoundError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { buildCacheKey, cacheGet, cacheSet } from '../../core/redis/index.js';
import { storageService } from '../../core/storage/index.js';
import { autocompletePlaces, reverseGeocode } from '../maps/maps.service.js';
import { signMediaFileUrl } from '../public/public.routes.js';
import {
  BHK_OPTIONS,
  DISCOVERY_CACHE_TTL_SECONDS,
  EARTH_RADIUS_KM,
  PROJECT_CATEGORIES_CATALOG,
  PROJECT_TYPE_OPTIONS,
  PROPERTY_TYPE_OPTIONS,
} from './customer-discovery.constants.js';
import {
  findBuildersWithPublishedProjects,
  findCitiesWithPublishedProjects,
  findCityById,
  findDiscoveryStats,
  findPriceBounds,
  findPublishedProjectById,
  searchPublishedProjects,
  type RawMediaRow,
} from './customer-discovery.repository.js';
import type { DiscoveryProjectsQuery } from './customer-discovery.schema.js';
import type {
  CustomerMapSuggestion,
  CustomerReverseGeocodeResult,
  DiscoveryCity,
  DiscoveryFiltersResponse,
  DiscoveryProjectCard,
  DiscoveryProjectDetail,
  DiscoveryProjectsResponse,
  DiscoveryStatsResponse,
} from './customer-discovery.types.js';

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toIsoString(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const str = String(value);
  return str.trim() ? str : null;
}

function parseAmenities(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  const str = String(raw).trim();
  if (!str) return [];
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      // Fallback to delimited split
    }
  }
  return str
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Pure Haversine distance calculation in kilometers (rounded to 2 decimal places).
 */
export function calculateHaversineKm(
  originLat: number,
  originLng: number,
  targetLat: number,
  targetLng: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(targetLat - originLat);
  const dLng = toRad(targetLng - originLng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(originLat)) *
      Math.cos(toRad(targetLat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

async function resolveMediaUrl(media: RawMediaRow | undefined): Promise<string | null> {
  if (!media) return null;
  if (media.file_id) {
    try {
      const signed = await storageService.getFileSignedUrl(String(media.file_id), 3600);
      if (signed) return signed;
    } catch {
      // Fallback to HMAC-signed public media endpoint for local storage
    }
    return signMediaFileUrl(String(media.file_id), 3600);
  }
  return media.url ? String(media.url) : null;
}

async function safeCacheGet<T>(key: string): Promise<T | null> {
  try {
    return await cacheGet<T>(key);
  } catch (err) {
    logger.warn({ err, key }, 'Discovery cache read failed; falling back to database');
    return null;
  }
}

async function safeCacheSet(key: string, value: unknown): Promise<void> {
  try {
    await cacheSet(key, value, DISCOVERY_CACHE_TTL_SECONDS);
  } catch (err) {
    logger.warn({ err, key }, 'Discovery cache write failed');
  }
}

export async function listDiscoveryCities(): Promise<{ cities: DiscoveryCity[] }> {
  const cacheKey = buildCacheKey('customer', 'discovery', 'cities');
  const cached = await safeCacheGet<{ cities: DiscoveryCity[] }>(cacheKey);
  if (cached) return cached;

  const cities = await findCitiesWithPublishedProjects();
  const payload = { cities };
  await safeCacheSet(cacheKey, payload);
  return payload;
}

export async function getDiscoveryFilters(cityId?: number): Promise<DiscoveryFiltersResponse> {
  const cacheKey = buildCacheKey('customer', 'discovery', 'filters', cityId ?? 'all');
  const cached = await safeCacheGet<DiscoveryFiltersResponse>(cacheKey);
  if (cached) return cached;

  const [builders, budgetRange] = await Promise.all([
    findBuildersWithPublishedProjects(cityId),
    findPriceBounds(cityId),
  ]);

  const payload: DiscoveryFiltersResponse = {
    categories: PROJECT_CATEGORIES_CATALOG.map((cat) => ({
      name: cat.name,
      slug: cat.slug,
      subCategories: cat.subCategories.map((sub) => ({ name: sub.name, slug: sub.slug })),
    })),
    project_types: [...PROJECT_TYPE_OPTIONS],
    property_types: [...PROPERTY_TYPE_OPTIONS],
    bhk_options: [...BHK_OPTIONS],
    budget_range: budgetRange,
    builders,
  };
  await safeCacheSet(cacheKey, payload);
  return payload;
}

export async function getDiscoveryStats(): Promise<DiscoveryStatsResponse> {
  const cacheKey = buildCacheKey('customer', 'discovery', 'stats');
  const cached = await safeCacheGet<DiscoveryStatsResponse>(cacheKey);
  if (cached) return cached;

  const stats = await findDiscoveryStats();
  await safeCacheSet(cacheKey, stats);
  return stats;
}

export async function searchDiscoveryProjects(
  query: DiscoveryProjectsQuery,
): Promise<DiscoveryProjectsResponse> {
  const warnings: string[] = [];
  const hasOrigin =
    typeof query.latitude === 'number' && typeof query.longitude === 'number';
  const effectiveRadiusKm = hasOrigin ? (query.radius_km ?? null) : null;

  if (query.radius_km && !hasOrigin) {
    warnings.push('radius_km was ignored because latitude and longitude were not provided.');
  }

  const normalizedKey = buildCacheKey(
    'customer',
    'discovery',
    'search',
    query.city_id ?? 'all',
    query.q ?? '',
    hasOrigin ? query.latitude!.toFixed(4) : '',
    hasOrigin ? query.longitude!.toFixed(4) : '',
    effectiveRadiusKm ?? '',
    query.category ?? '',
    query.sub_category ?? '',
    query.project_type ?? '',
    query.property_type ?? '',
    query.bhk ?? '',
    query.min_price ?? '',
    query.max_price ?? '',
    query.builder_id ?? '',
    query.sort_by,
    query.page,
    query.limit,
  );

  const cached = await safeCacheGet<DiscoveryProjectsResponse>(normalizedKey);
  if (cached) {
    return {
      ...cached,
      warnings: warnings.length > 0 ? warnings : cached.warnings,
      cache: {
        source: 'cache',
        ttl_seconds: DISCOVERY_CACHE_TTL_SECONDS,
      },
    };
  }

  const [city, searchResult] = await Promise.all([
    query.city_id ? findCityById(query.city_id) : Promise.resolve(null),
    searchPublishedProjects({
      cityId: query.city_id,
      q: query.q,
      latitude: hasOrigin ? query.latitude : undefined,
      longitude: hasOrigin ? query.longitude : undefined,
      radiusKm: effectiveRadiusKm ?? undefined,
      category: query.category,
      subCategory: query.sub_category,
      projectType: query.project_type,
      propertyType: query.property_type,
      bhk: query.bhk,
      minPrice: query.min_price,
      maxPrice: query.max_price,
      builderId: query.builder_id,
      sortBy: query.sort_by,
      page: query.page,
      limit: query.limit,
    }),
  ]);

  const results: DiscoveryProjectCard[] = await Promise.all(
    searchResult.rows.map(async (row) => {
      const id = Number(row.id);
      const coverImageUrl = await resolveMediaUrl(searchResult.mediaByProject.get(id));
      return {
        id,
        project_code: String(row.project_code),
        name: String(row.name),
        project_type: String(row.project_type),
        location: row.location ? String(row.location) : null,
        city: {
          id: Number(row.city_id),
          name: String(row.city_name),
          state_code: String(row.state_code ?? 'IN'),
        },
        latitude: toNullableNumber(row.latitude),
        longitude: toNullableNumber(row.longitude),
        builder: {
          id: Number(row.builder_id),
          name: String(row.builder_name),
        },
        price_range: {
          min: toNullableNumber(row.min_price),
          max: toNullableNumber(row.max_price),
        },
        available_units: Number(row.available_units ?? 0),
        unit_types: searchResult.unitTypesByProject.get(id) ?? [],
        cover_image_url: coverImageUrl,
        distance_km: hasOrigin ? toNullableNumber(row.distance_km) : null,
        rera_number: row.rera_number ? String(row.rera_number) : null,
        possession_date: row.possession_date
          ? (toIsoString(row.possession_date)?.slice(0, 10) ?? null)
          : null,
        approved_at: toIsoString(row.approved_at ?? row.published_at),
        updated_at: toIsoString(row.updated_at) ?? new Date().toISOString(),
      };
    }),
  );

  const totalPages = Math.max(1, Math.ceil(searchResult.total / query.limit));

  const response: DiscoveryProjectsResponse = {
    city,
    search_origin: hasOrigin
      ? {
          display_name: query.origin_name ?? null,
          latitude: query.latitude as number,
          longitude: query.longitude as number,
          place_id: query.place_id ?? null,
        }
      : null,
    filters: {
      q: query.q ?? null,
      radius_km: effectiveRadiusKm,
      category: query.category ?? null,
      sub_category: query.sub_category ?? null,
      project_type: query.project_type ?? null,
      property_type: query.property_type ?? null,
      bhk: query.bhk ?? null,
      min_price: query.min_price ?? null,
      max_price: query.max_price ?? null,
      builder_id: query.builder_id ?? null,
      sort_by: query.sort_by,
    },
    results,
    pagination: {
      current_page: query.page,
      per_page: query.limit,
      total: searchResult.total,
      total_pages: totalPages,
    },
    cache: {
      source: 'database',
      ttl_seconds: DISCOVERY_CACHE_TTL_SECONDS,
    },
    warnings,
  };

  await safeCacheSet(normalizedKey, response);
  return response;
}

export async function getDiscoveryProjectDetail(
  projectId: number,
): Promise<DiscoveryProjectDetail> {
  const cacheKey = buildCacheKey('customer', 'discovery', 'project', projectId);
  const cached = await safeCacheGet<DiscoveryProjectDetail>(cacheKey);
  if (cached) return cached;

  const found = await findPublishedProjectById(projectId);
  if (!found) {
    throw new NotFoundError('Published project not found.');
  }

  const p = found.project;
  const media = await Promise.all(
    found.media.map(async (m) => ({
      id: Number(m.id),
      media_type: String(m.media_type),
      url: (await resolveMediaUrl(m)) ?? '',
      is_primary: Boolean(m.is_primary),
      sort_order: Number(m.sort_order ?? 0),
      label: m.label ? String(m.label) : null,
      file_name: m.file_name ? String(m.file_name) : null,
    })),
  );

  const imageMedia = media.filter((m) => m.media_type === 'image' && m.url);
  const unitConfigurations = found.unitConfigs.map((u) => ({
    unit_type: String(u.unit_type),
    available_count: Number(u.available_count ?? 0),
    min_price: toNullableNumber(u.min_price),
    max_price: toNullableNumber(u.max_price),
    min_area_sqft: toNullableNumber(u.min_area_sqft),
    max_area_sqft: toNullableNumber(u.max_area_sqft),
  }));

  const availableUnits = unitConfigurations.reduce((sum, u) => sum + u.available_count, 0);
  const minPrices = unitConfigurations
    .map((u) => u.min_price)
    .filter((v): v is number => v !== null);
  const maxPrices = unitConfigurations
    .map((u) => u.max_price)
    .filter((v): v is number => v !== null);

  const detail: DiscoveryProjectDetail = {
    id: Number(p.id),
    project_code: String(p.project_code),
    name: String(p.name),
    description: p.description ? String(p.description) : null,
    project_type: String(p.project_type),
    location: p.location ? String(p.location) : null,
    city: {
      id: Number(p.city_id),
      name: String(p.city_name),
      state_code: String(p.state_code ?? 'IN'),
    },
    latitude: toNullableNumber(p.latitude),
    longitude: toNullableNumber(p.longitude),
    rera_number: p.rera_number ? String(p.rera_number) : null,
    possession_date: p.possession_date
      ? (toIsoString(p.possession_date)?.slice(0, 10) ?? null)
      : null,
    launch_date: p.launch_date
      ? (toIsoString(p.launch_date)?.slice(0, 10) ?? null)
      : null,
    total_towers: toNullableNumber(p.total_towers),
    total_floors: toNullableNumber(p.total_floors),
    amenities: parseAmenities(p.amenities),
    parking: p.parking ? String(p.parking) : null,
    approved_at: toIsoString(p.approved_at ?? p.published_at),
    updated_at: toIsoString(p.updated_at) ?? new Date().toISOString(),
    builder: {
      id: Number(p.builder_id),
      name: String(p.builder_name),
    },
    price_range: {
      min: minPrices.length > 0 ? Math.min(...minPrices) : null,
      max: maxPrices.length > 0 ? Math.max(...maxPrices) : null,
    },
    available_units: availableUnits,
    cover_image_url: imageMedia[0]?.url ?? null,
    media: media.filter((m) => Boolean(m.url)),
    unit_configurations: unitConfigurations,
  };

  await safeCacheSet(cacheKey, detail);
  return detail;
}

export async function customerAutocompletePlaces(
  query: string,
  cityId?: number,
  lat?: number,
  lng?: number,
): Promise<{ suggestions: CustomerMapSuggestion[] }> {
  let enrichedQuery = query;
  if (cityId) {
    const city = await findCityById(cityId);
    if (city && !query.toLowerCase().includes(city.name.toLowerCase())) {
      enrichedQuery = `${query}, ${city.name}`;
    }
  }

  const rawSuggestions = await autocompletePlaces(enrichedQuery, lat, lng);
  return {
    suggestions: rawSuggestions.map((s) => ({
      place_id: s.place_id,
      display_name: s.description,
      main_text: s.main_text,
      secondary_text: s.secondary_text,
      latitude: s.latitude,
      longitude: s.longitude,
    })),
  };
}

export async function customerReverseGeocode(
  lat: number,
  lng: number,
): Promise<CustomerReverseGeocodeResult> {
  const result = await reverseGeocode(lat, lng);
  return {
    display_name: result.formatted_address,
    latitude: result.latitude,
    longitude: result.longitude,
    place_id: result.place_id,
  };
}
