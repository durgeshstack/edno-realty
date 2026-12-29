import { env } from '../../config/env.js';
import { NotFoundError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { buildCacheKey, cacheGet, cacheSet } from '../../core/redis/index.js';
import { storageService } from '../../core/storage/index.js';
import { calculateHaversineKm } from '../customer-discovery/customer-discovery.service.js';
import { signMediaFileUrl } from '../public/public.routes.js';
import {
  PROJECT_DETAIL_CACHE_TTL_SECONDS,
  SIGNED_MEDIA_TTL_SECONDS,
} from './customer-projects.constants.js';
import {
  findAllPublishedProjectIdNames,
  findAvailableUnitsPaginated,
  findProjectMedia,
  findProjectUnitSummary,
  findPublishedProjectById,
  findSimilarPublishedProjects,
  type RawProjectMediaRow,
} from './customer-projects.repository.js';
import type { ProjectUnitsQuery } from './customer-projects.schema.js';
import type {
  ProjectDetailResponse,
  ProjectMapResponse,
  ProjectMediaResponse,
  ProjectUnitsResponse,
  SimilarProjectsResponse,
} from './customer-projects.types.js';

function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function toIsoString(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const s = String(val).trim();
  return s || null;
}

function parseAmenities(raw: unknown): string[] {
  if (!raw) return [];
  const str = String(raw).trim();
  if (!str) return [];
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.map((i) => String(i).trim()).filter(Boolean);
      }
    } catch {
      // Fallback below
    }
  }
  return str
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Generates an SEO-friendly lowercase slug from a project name.
 */
export function slugifyProjectName(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || 'project';
}

function getPublicSiteOrigin(): string {
  const firstOrigin = env.CORS_ORIGIN.split(',')[0]?.trim();
  return firstOrigin || 'http://localhost:3000';
}

async function resolveSignedMediaUrl(media: RawProjectMediaRow | undefined): Promise<string | null> {
  if (!media) return null;
  if (media.file_id) {
    try {
      const signed = await storageService.getFileSignedUrl(
        String(media.file_id),
        SIGNED_MEDIA_TTL_SECONDS,
      );
      if (signed) return signed;
    } catch {
      // Fallback to HMAC-signed local storage proxy URL (expires in 5 min)
    }
    return signMediaFileUrl(String(media.file_id), SIGNED_MEDIA_TTL_SECONDS);
  }
  return media.url ? String(media.url) : null;
}

async function safeCacheGet<T>(key: string): Promise<T | null> {
  try {
    return await cacheGet<T>(key);
  } catch (err) {
    logger.warn({ err, key }, 'Project detail cache read failed; using DB');
    return null;
  }
}

async function safeCacheSet(key: string, value: unknown): Promise<void> {
  try {
    await cacheSet(key, value, PROJECT_DETAIL_CACHE_TTL_SECONDS);
  } catch (err) {
    logger.warn({ err, key }, 'Project detail cache write failed');
  }
}

export async function getCustomerProjectDetail(
  idOrSlug: string,
  origin?: { lat?: number; lng?: number },
): Promise<ProjectDetailResponse> {
  let projectId: number | null = null;
  if (/^\d+$/.test(idOrSlug)) {
    projectId = Number(idOrSlug);
  } else {
    const normalizedSlug = slugifyProjectName(idOrSlug);
    const allPublished = await findAllPublishedProjectIdNames();
    const matched = allPublished.find(
      (item) =>
        slugifyProjectName(item.name) === normalizedSlug ||
        item.project_code.toLowerCase() === idOrSlug.toLowerCase(),
    );
    projectId = matched ? matched.id : null;
  }

  if (!projectId || !Number.isInteger(projectId) || projectId <= 0) {
    throw new NotFoundError('Published project not found.');
  }

  const hasOrigin = typeof origin?.lat === 'number' && typeof origin?.lng === 'number';
  const cacheKey = buildCacheKey('customer', 'project', 'detail', projectId);

  let baseDetail = await safeCacheGet<Omit<ProjectDetailResponse, 'distance_km'>>(cacheKey);

  if (!baseDetail) {
    const [project, unitSummary, mediaRows] = await Promise.all([
      findPublishedProjectById(projectId),
      findProjectUnitSummary(projectId),
      findProjectMedia(projectId),
    ]);

    if (!project) {
      throw new NotFoundError('Published project not found.');
    }

    const totalImages = mediaRows.filter((m) => m.media_type === 'image').length;
    const totalVideos = mediaRows.filter((m) => m.media_type === 'video').length;
    const totalFloorPlans = mediaRows.filter((m) => m.media_type === 'floor_plan').length;
    const totalBrochures = mediaRows.filter((m) => m.media_type === 'brochure').length;
    const totalPriceLists = mediaRows.filter((m) => m.media_type === 'price_list').length;
    const primaryImage = mediaRows.find((m) => m.media_type === 'image');
    const primaryImageUrl = await resolveSignedMediaUrl(primaryImage);

    const slug = slugifyProjectName(String(project.name));
    const shareUrl = `${getPublicSiteOrigin()}/projects/${projectId}/${slug}`;

    baseDetail = {
      id: projectId,
      project_code: String(project.project_code),
      slug,
      name: String(project.name),
      description: project.description ? String(project.description) : null,
      project_type: String(project.project_type),
      location: project.location ? String(project.location) : null,
      latitude: toNullableNumber(project.latitude),
      longitude: toNullableNumber(project.longitude),
      place_id: project.place_id ? String(project.place_id) : null,
      rera_number: project.rera_number ? String(project.rera_number) : null,
      total_floors: toNullableNumber(project.total_floors),
      total_towers: toNullableNumber(project.total_towers),
      possession_date: project.possession_date
        ? (toIsoString(project.possession_date)?.slice(0, 10) ?? null)
        : null,
      launch_date: project.launch_date
        ? (toIsoString(project.launch_date)?.slice(0, 10) ?? null)
        : null,
      amenities: parseAmenities(project.amenities),
      parking: project.parking ? String(project.parking) : null,
      key_highlights: Array.isArray(project.key_highlights)
        ? project.key_highlights.map((h) => String(h).trim()).filter(Boolean)
        : [],
      status: String(project.status),
      approved_at: toIsoString(project.approved_at ?? project.published_at),
      city: {
        id: Number(project.city_id),
        name: String(project.city_name),
        state_code: String(project.state_code ?? 'IN'),
        state_name: String(project.state_name ?? ''),
      },
      builder: {
        id: Number(project.builder_id),
        name: String(project.builder_name),
        type: project.builder_type ? String(project.builder_type) : null,
      },
      price_range: {
        min: toNullableNumber(unitSummary.min_price),
        max: toNullableNumber(unitSummary.max_price),
      },
      area_range: {
        min: toNullableNumber(unitSummary.min_area_sqft),
        max: toNullableNumber(unitSummary.max_area_sqft),
      },
      available_units_count: unitSummary.available_count,
      unit_types_available: unitSummary.unit_types_available,
      last_verified_at:
        toIsoString(unitSummary.last_verified_at) ?? toIsoString(project.updated_at),
      media_summary: {
        total_images: totalImages,
        total_videos: totalVideos,
        total_floor_plans: totalFloorPlans,
        total_brochures: totalBrochures,
        total_price_lists: totalPriceLists,
        primary_image_url: primaryImageUrl,
      },
      share_url: shareUrl,
      breadcrumb: [
        { label: 'Home', url: '/' },
        { label: String(project.city_name), url: `/?city_id=${Number(project.city_id)}` },
        { label: String(project.name), url: null },
      ],
      actions_available: {
        can_enquire: true,
        can_request_site_visit: true,
        can_share: true,
      },
    };

    await safeCacheSet(cacheKey, baseDetail);
  }

  const distanceKm =
    hasOrigin && baseDetail.latitude !== null && baseDetail.longitude !== null
      ? calculateHaversineKm(
          origin!.lat as number,
          origin!.lng as number,
          baseDetail.latitude,
          baseDetail.longitude,
        )
      : null;

  return {
    ...baseDetail,
    distance_km: distanceKm,
  };
}

export async function getCustomerProjectUnits(
  projectId: number,
  query: ProjectUnitsQuery,
): Promise<ProjectUnitsResponse> {
  const project = await findPublishedProjectById(projectId);
  if (!project) {
    throw new NotFoundError('Published project not found.');
  }

  const result = await findAvailableUnitsPaginated(projectId, {
    unitType: query.unit_type,
    bhk: query.bhk,
    sortBy: query.sort_by,
    sortOrder: query.sort_order,
    page: query.page,
    limit: query.limit,
  });

  const totalPages = Math.max(1, Math.ceil(result.total / query.limit));

  return {
    data: result.rows.map((u) => ({
      id: Number(u.id),
      unit_number: String(u.unit_number),
      floor: u.floor ? String(u.floor) : null,
      unit_type: u.unit_type ? String(u.unit_type) : null,
      area_sqft: toNullableNumber(u.area_sqft),
      price: toNullableNumber(u.price),
      last_verified_at: toIsoString(u.last_verified_at ?? u.updated_at),
    })),
    pagination: {
      current_page: query.page,
      per_page: query.limit,
      total: result.total,
      total_pages: totalPages,
    },
    filters: {
      unit_type: query.unit_type ?? 'all',
      bhk: query.bhk ?? 'all',
      sort_by: query.sort_by,
      sort_order: query.sort_order,
    },
    summary: {
      min_price: toNullableNumber(result.summary.min_price),
      max_price: toNullableNumber(result.summary.max_price),
      available_count: result.summary.available_count,
    },
  };
}

export async function getCustomerProjectMedia(projectId: number): Promise<ProjectMediaResponse> {
  const project = await findPublishedProjectById(projectId);
  if (!project) {
    throw new NotFoundError('Published project not found.');
  }

  const mediaRows = await findProjectMedia(projectId);
  const media = await Promise.all(
    mediaRows.map(async (m) => {
      const signed = (await resolveSignedMediaUrl(m)) ?? '';
      return {
        id: Number(m.id),
        media_type: String(m.media_type),
        url: signed,
        signed_url: signed,
        label: m.label ? String(m.label) : null,
        file_name: m.file_name ? String(m.file_name) : null,
        is_primary: Boolean(m.is_primary),
        sort_order: Number(m.sort_order ?? 0),
      };
    }),
  );

  const validMedia = media.filter((m) => Boolean(m.signed_url));
  return {
    project_id: projectId,
    media: validMedia,
    total: validMedia.length,
    expires_in_seconds: SIGNED_MEDIA_TTL_SECONDS,
  };
}

export async function getCustomerSimilarProjects(
  projectId: number,
  limit: number,
): Promise<SimilarProjectsResponse> {
  const cacheKey = buildCacheKey('customer', 'project', 'similar', projectId, limit);
  const cached = await safeCacheGet<SimilarProjectsResponse>(cacheKey);
  if (cached) return cached;

  const project = await findPublishedProjectById(projectId);
  if (!project) {
    throw new NotFoundError('Published project not found.');
  }

  const { rows, coverMediaByProject } = await findSimilarPublishedProjects({
    projectId,
    cityId: Number(project.city_id),
    builderId: Number(project.builder_id),
    projectType: String(project.project_type),
    latitude: toNullableNumber(project.latitude),
    longitude: toNullableNumber(project.longitude),
    limit,
  });

  const projects = await Promise.all(
    rows.map(async (r) => {
      const pid = Number(r.id);
      const name = String(r.name);
      return {
        id: pid,
        project_code: String(r.project_code),
        slug: slugifyProjectName(name),
        name,
        location: r.location ? String(r.location) : null,
        city_name: String(r.city_name),
        project_type: String(r.project_type),
        builder_name: String(r.builder_name),
        price_range: {
          min: toNullableNumber(r.min_price),
          max: toNullableNumber(r.max_price),
        },
        available_units: Number(r.available_units ?? 0),
        cover_image_url: await resolveSignedMediaUrl(coverMediaByProject.get(pid)),
        distance_km: toNullableNumber(r.distance_km),
      };
    }),
  );

  const payload: SimilarProjectsResponse = {
    projects,
    total: projects.length,
  };
  await safeCacheSet(cacheKey, payload);
  return payload;
}

export async function getCustomerProjectMap(projectId: number): Promise<ProjectMapResponse> {
  const project = await findPublishedProjectById(projectId);
  if (!project) {
    throw new NotFoundError('Published project not found.');
  }

  const lat = toNullableNumber(project.latitude);
  const lng = toNullableNumber(project.longitude);
  const hasCoords = lat !== null && lng !== null;

  // Never expose OLA_MAP_CLIENT_SECRET or OLA_MAP_API_KEY to the client.
  return {
    embed_url: hasCoords
      ? `https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.01},${lat - 0.01},${lng + 0.01},${lat + 0.01}&layer=mapnik&marker=${lat},${lng}`
      : null,
    static_map_url: null,
    latitude: lat,
    longitude: lng,
    open_in_maps_url: hasCoords
      ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
      : project.location
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${project.location}, ${project.city_name}`)}`
        : null,
    zoom: 15,
    location: project.location ? String(project.location) : null,
  };
}
