import {
  computeEffectiveFieldConfig,
  sanitizeProjectAttributes,
  validateProjectCoordinates,
  validateReraNumber,
  type FieldConfigMap,
  type SubCategoryFieldConfig,
} from '@real-estate/validation';
import { db, withTransaction } from '../../core/database/index.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../core/errors/index.js';
import { notificationService } from '../../core/notifications/index.js';
import { storageService } from '../../core/storage/index.js';
import { signMediaFileUrl } from '../public/public.routes.js';
import {
  resolveBuilderScope,
  type BuilderScope,
} from '../builder-dashboard/builder-dashboard.service.js';
import type {
  CreateBuilderProjectInput,
  ListBuilderProjectsQuery,
  ProjectMediaType,
  UnitInput,
  UpdateBuilderProjectInput,
  UpdateUnitInput,
} from './builder-projects.schema.js';

export { resolveBuilderScope };
export type { BuilderScope };

export interface RequestAuditMeta {
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
}

export interface UploadedMediaFile {
  filename: string;
  mimetype: string;
  buffer: Buffer;
}

const MAX_MEDIA_PER_PROJECT = 20;

const MEDIA_RULES: Record<
  ProjectMediaType,
  { mimes: readonly string[]; maxBytes: number; label: string }
> = {
  image: {
    mimes: ['image/jpeg', 'image/png', 'image/webp'],
    maxBytes: 5 * 1024 * 1024,
    label: 'JPG, PNG, WEBP (max 5 MB)',
  },
  video: {
    mimes: ['video/mp4', 'video/quicktime'],
    maxBytes: 50 * 1024 * 1024,
    label: 'MP4, MOV (max 50 MB)',
  },
  video_link: {
    mimes: ['text/uri-list'],
    maxBytes: 0,
    label: 'Video URL (YouTube / Vimeo / direct link)',
  },
  floor_plan: {
    mimes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    maxBytes: 10 * 1024 * 1024,
    label: 'PDF, JPG, PNG, WEBP (max 10 MB)',
  },
  stilt_plan: {
    mimes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    maxBytes: 10 * 1024 * 1024,
    label: 'PDF, JPG, PNG, WEBP (max 10 MB)',
  },
  club_house: {
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    maxBytes: 10 * 1024 * 1024,
    label: 'JPG, PNG, WEBP, PDF (max 10 MB)',
  },
  brochure: {
    mimes: ['application/pdf'],
    maxBytes: 10 * 1024 * 1024,
    label: 'PDF (max 10 MB)',
  },
  price_list: {
    mimes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ],
    maxBytes: 10 * 1024 * 1024,
    label: 'PDF, XLSX (max 10 MB)',
  },
};

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'string' && v) return v;
  return new Date().toISOString();
}

function toDateOnly(v: unknown): string {
  if (v instanceof Date) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dt = new Date(s);
  if (Number.isNaN(dt.getTime())) return s;
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

async function assertMappedCity(builderId: number, cityId: number): Promise<{ id: number; name: string }> {
  const row = await db('builder_city_mappings as bcm')
    .join('cities as c', 'c.id', 'bcm.city_id')
    .where('bcm.builder_id', builderId)
    .where('bcm.city_id', cityId)
    .where('bcm.status', 'active')
    .where('c.status', 'active')
    .whereNull('c.deleted_at')
    .select('c.id', 'c.name')
    .first();

  if (!row) {
    throw new ForbiddenError('Selected city is not mapped to your builder account.');
  }

  return { id: Number(row.id), name: String(row.name) };
}

async function getOwnedProject(builderId: number, projectId: number) {
  const row = await db('projects as p')
    .leftJoin('cities as c', 'c.id', 'p.city_id')
    .where('p.id', projectId)
    .where('p.builder_id', builderId)
    .whereNull('p.deleted_at')
    .select('p.*', 'c.name as city_name')
    .first();

  if (!row) {
    throw new NotFoundError('Project not found.');
  }
  return row as Record<string, unknown>;
}

async function resolveMediaUrl(row: Record<string, unknown>, _projectId: number): Promise<string> {
  const fileId = row.file_id ? String(row.file_id) : null;
  if (fileId) {
    try {
      const signed = await storageService.getFileSignedUrl(fileId, 3600);
      if (signed) return signed;
    } catch {
      // Fallback to HMAC-signed public media endpoint for local storage
    }
    return signMediaFileUrl(fileId, 3600);
  }
  return String(row.url ?? '');
}

export async function listBuilderProjects(
  scope: BuilderScope,
  query: ListBuilderProjectsQuery,
) {
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const offset = (page - 1) * limit;

  const baseQuery = db('projects as p')
    .leftJoin('cities as c', 'c.id', 'p.city_id')
    .where('p.builder_id', scope.id)
    .whereNull('p.deleted_at');

  if (query.status && query.status !== 'all') {
    baseQuery.where('p.status', query.status);
  }
  if (query.project_type && query.project_type !== 'all') {
    baseQuery.where('p.project_type', query.project_type);
  }
  if (query.city_id && query.city_id !== 'all') {
    const cid = Number(query.city_id);
    if (Number.isInteger(cid) && cid > 0) {
      baseQuery.where('p.city_id', cid);
    }
  }
  if (query.search) {
    const pattern = `%${query.search}%`;
    baseQuery.where((qb) => {
      qb.whereILike('p.name', pattern)
        .orWhereILike('p.project_code', pattern)
        .orWhereILike('p.location', pattern);
    });
  }

  const [countRow, rows] = await Promise.all([
    baseQuery.clone().count('* as cnt').first(),
    baseQuery
      .clone()
      .select(
        'p.id',
        'p.project_code',
        'p.name',
        'p.status',
        'p.project_type',
        'p.city_id',
        'c.name as city_name',
        'p.location',
        'p.latitude',
        'p.longitude',
        'p.rera_number',
        'p.rejection_reason',
        'p.created_at',
        'p.updated_at',
      )
      .orderBy('p.created_at', 'desc')
      .limit(limit)
      .offset(offset),
  ]);

  const projectIds = rows.map((r: Record<string, unknown>) => Number(r.id));
  const [unitCounts, mediaRows] =
    projectIds.length > 0
      ? await Promise.all([
          db('units')
            .whereIn('project_id', projectIds)
            .whereNull('deleted_at')
            .groupBy('project_id')
            .select('project_id', db.raw('COUNT(*) as cnt')),
          db('project_media')
            .whereIn('project_id', projectIds)
            .orderBy([
              { column: 'is_primary', order: 'desc' },
              { column: 'sort_order', order: 'asc' },
              { column: 'id', order: 'asc' },
            ]),
        ])
      : [[], []];

  const unitMap = new Map<number, number>();
  for (const u of unitCounts as Array<{ project_id: unknown; cnt: unknown }>) {
    unitMap.set(Number(u.project_id), num(u.cnt));
  }

  const mediaCountMap = new Map<number, number>();
  const primaryImageMap = new Map<number, string>();
  for (const m of mediaRows as Array<Record<string, unknown>>) {
    const pid = Number(m.project_id);
    mediaCountMap.set(pid, (mediaCountMap.get(pid) ?? 0) + 1);
    if (!primaryImageMap.has(pid) && String(m.media_type) === 'image') {
      primaryImageMap.set(pid, await resolveMediaUrl(m, pid));
    }
  }

  const total = num(countRow?.cnt);
  return {
    projects: rows.map((r: Record<string, unknown>) => {
      const id = Number(r.id);
      return {
        id,
        project_code: String(r.project_code),
        name: String(r.name),
        status: String(r.status),
        project_type: String(r.project_type),
        city: { id: Number(r.city_id), name: String(r.city_name ?? '—') },
        location: String(r.location ?? ''),
        latitude: r.latitude !== null && r.latitude !== undefined ? Number(r.latitude) : null,
        longitude: r.longitude !== null && r.longitude !== undefined ? Number(r.longitude) : null,
        rera_number: r.rera_number ? String(r.rera_number) : null,
        rejection_reason: r.rejection_reason ? String(r.rejection_reason) : null,
        units_count: unitMap.get(id) ?? 0,
        media_count: mediaCountMap.get(id) ?? 0,
        cover_image_url: primaryImageMap.get(id) ?? null,
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      };
    }),
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getBuilderProjectFilters(scope: BuilderScope) {
  const cities = await db('builder_city_mappings as bcm')
    .join('cities as c', 'c.id', 'bcm.city_id')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .where('bcm.builder_id', scope.id)
    .where('bcm.status', 'active')
    .where('c.status', 'active')
    .whereNull('c.deleted_at')
    .select('c.id', 'c.name', 's.code as state_code')
    .orderBy('c.name', 'asc');

  return {
    cities: cities.map((c: Record<string, unknown>) => ({
      id: Number(c.id),
      name: String(c.name),
      state_code: String(c.state_code ?? ''),
    })),
    statuses: ['draft', 'pending_approval', 'published', 'rejected', 'archived'],
    project_types: ['residential', 'commercial'],
  };
}

export async function getBuilderProjectStats(scope: BuilderScope) {
  const rows = await db('projects')
    .where({ builder_id: scope.id })
    .whereNull('deleted_at')
    .groupBy('status')
    .select('status', db.raw('COUNT(*) as cnt'));

  const counts = {
    all: 0,
    draft: 0,
    pending_approval: 0,
    published: 0,
    rejected: 0,
    archived: 0,
  };
  for (const r of rows as Array<{ status: string; cnt: unknown }>) {
    const c = num(r.cnt);
    counts.all += c;
    if (r.status in counts) {
      counts[r.status as keyof typeof counts] = c;
    }
  }
  return counts;
}

export async function createBuilderProject(
  scope: BuilderScope,
  input: CreateBuilderProjectInput,
  meta: RequestAuditMeta,
) {
  const city = await assertMappedCity(scope.id, input.city_id);

  // Load city geo bounds + state code for v1.1 validation
  const cityGeo = (await db('cities as c')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .where('c.id', city.id)
    .select('c.name', 'c.center_lat', 'c.center_lng', 'c.radius_km', 's.code as state_code')
    .first()) as Record<string, unknown> | undefined;

  // Validate coordinates (India bounds + city radius)
  const coordCheck = validateProjectCoordinates(input.latitude, input.longitude, {
    name: String(cityGeo?.name ?? city.name),
    centerLat: cityGeo?.center_lat !== null && cityGeo?.center_lat !== undefined ? Number(cityGeo.center_lat) : null,
    centerLng: cityGeo?.center_lng !== null && cityGeo?.center_lng !== undefined ? Number(cityGeo.center_lng) : null,
    radiusKm: cityGeo?.radius_km !== null && cityGeo?.radius_km !== undefined ? Number(cityGeo.radius_km) : 100,
  });
  if (!coordCheck.valid) {
    throw new BadRequestError(coordCheck.error ?? 'Invalid project coordinates');
  }

  // Validate RERA number if provided
  let normalizedRera: string | null = input.rera_number ?? null;
  if (input.rera_number && input.rera_number.trim().length > 0) {
    const reraCheck = validateReraNumber(
      input.rera_number,
      cityGeo?.state_code ? String(cityGeo.state_code) : null,
    );
    if (!reraCheck.valid) {
      throw new BadRequestError(reraCheck.error ?? 'Invalid RERA format');
    }
    normalizedRera = reraCheck.normalized;
  }

  // Resolve sub-categories & dynamic field_config when sub_category_ids are supplied
  const uniqueSubIds = Array.from(new Set(input.sub_category_ids ?? []));
  let resolvedCategories: Array<{ id: number; code: string; name: string }> = [];
  let resolvedSubCategories: Array<{ id: number; code: string; name: string }> = [];
  let sanitizedAttributes: Record<string, unknown> = input.attributes ?? {};

  if (uniqueSubIds.length > 0) {
    const subRows = (await db('project_sub_categories as sc')
      .join('project_categories as c', 'c.id', 'sc.category_id')
      .whereIn('sc.id', uniqueSubIds)
      .where('sc.is_active', true)
      .where('c.is_active', true)
      .select(
        'sc.id',
        'sc.code',
        'sc.name',
        'sc.field_config',
        'c.id as cat_id',
        'c.code as cat_code',
        'c.name as cat_name',
      )) as Array<Record<string, unknown>>;

    if (subRows.length !== uniqueSubIds.length) {
      throw new BadRequestError('One or more selected sub-categories are invalid or inactive');
    }

    const catMap = new Map<number, { id: number; code: string; name: string }>();
    const configMap: FieldConfigMap = {};
    const subCodes: string[] = [];

    resolvedSubCategories = subRows.map((s) => {
      const catId = Number(s.cat_id);
      if (!catMap.has(catId)) {
        catMap.set(catId, { id: catId, code: String(s.cat_code), name: String(s.cat_name) });
      }
      const code = String(s.code);
      subCodes.push(code);
      configMap[code] = (s.field_config as SubCategoryFieldConfig) ?? { visible: [], required: [] };
      return { id: Number(s.id), code, name: String(s.name) };
    });
    resolvedCategories = Array.from(catMap.values());

    // Build effective dynamic config & strip hidden/empty keys
    const effective = computeEffectiveFieldConfig(subCodes, configMap);
    const mergedAttrs: Record<string, unknown> = {
      ...(input.total_floors !== undefined && input.total_floors !== null ? { total_floors: input.total_floors } : {}),
      ...(input.parking !== undefined && input.parking !== null && input.parking !== '' ? { parking: input.parking } : {}),
      ...(input.amenities !== undefined && input.amenities !== null && input.amenities !== '' ? { amenities: input.amenities } : {}),
      ...(input.attributes ?? {}),
    };
    sanitizedAttributes = sanitizeProjectAttributes(mergedAttrs, subCodes, configMap);

    const missing = effective.required.filter((key) => sanitizedAttributes[key] === undefined);
    if (missing.length > 0) {
      throw new BadRequestError(`Missing required project attribute(s): ${missing.join(', ')}`);
    }
  }

  const derivedProjectType =
    resolvedCategories.length > 0
      ? resolvedCategories[0]!.code.toLowerCase()
      : input.project_type;

  const created = await withTransaction(async (trx) => {
    const tempCode = `PRJ-TMP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const [inserted] = await trx('projects')
      .insert({
        project_code: tempCode,
        builder_id: scope.id,
        city_id: city.id,
        name: input.name,
        description: input.description,
        project_type: derivedProjectType,
        location: input.location,
        latitude: input.latitude,
        longitude: input.longitude,
        place_id: input.place_id ?? null,
        rera_number: normalizedRera,
        total_floors: input.total_floors ?? null,
        total_towers: input.total_towers ?? null,
        possession_date: input.possession_date,
        launch_date: input.launch_date ?? null,
        billing_model: input.billing_model ?? 'commission',
        expected_lead_price:
          (input.billing_model ?? 'commission') === 'lead_sale'
            ? (input.expected_lead_price ?? null)
            : null,
        amenities: input.amenities ?? null,
        parking: input.parking ?? null,
        key_highlights: JSON.stringify(input.key_highlights ?? []),
        attributes: JSON.stringify(sanitizedAttributes),
        status: 'draft',
      })
      .returning('*');

    if (resolvedCategories.length > 0) {
      await trx('project_category_map')
        .insert(resolvedCategories.map((c) => ({ project_id: inserted.id, category_id: c.id })))
        .onConflict(['project_id', 'category_id'])
        .ignore();
    }
    if (resolvedSubCategories.length > 0) {
      await trx('project_sub_category_map')
        .insert(resolvedSubCategories.map((sc) => ({ project_id: inserted.id, sub_category_id: sc.id })))
        .onConflict(['project_id', 'sub_category_id'])
        .ignore();
    }

    const projectCode = `PRJ${String(inserted.id).padStart(4, '0')}`;
    const [updated] = await trx('projects')
      .where({ id: inserted.id })
      .update({ project_code: projectCode })
      .returning('*');

    await trx('project_review_history').insert({
      project_id: inserted.id,
      from_status: 'new',
      to_status: 'draft',
      action: 'created',
      actor_type: 'builder',
      actor_name: scope.name,
      reason: 'Draft project created',
    });

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'project',
      entity_id: inserted.id,
      action: 'project.create',
      new_value: JSON.stringify({
        project_code: projectCode,
        name: input.name,
        city_id: city.id,
        latitude: input.latitude,
        longitude: input.longitude,
      }),
      ip_address: meta.ipAddress ?? null,
      user_agent: meta.userAgent ?? null,
    });

    return updated as Record<string, unknown>;
  });

  return {
    id: Number(created.id),
    project_code: String(created.project_code),
    name: String(created.name),
    status: String(created.status),
    city: { id: city.id, name: city.name },
    project_type: String(created.project_type),
    location: String(created.location ?? ''),
    latitude: Number(created.latitude),
    longitude: Number(created.longitude),
    place_id: created.place_id ? String(created.place_id) : null,
    description: String(created.description ?? ''),
    rera_number: created.rera_number ? String(created.rera_number) : null,
    total_floors: created.total_floors !== null ? Number(created.total_floors) : null,
    total_towers:
      created.total_towers !== null && created.total_towers !== undefined
        ? Number(created.total_towers)
        : null,
    possession_date: created.possession_date ? toDateOnly(created.possession_date) : null,
    launch_date: created.launch_date ? toDateOnly(created.launch_date) : null,
    billing_model: created.billing_model === 'lead_sale' ? 'lead_sale' : 'commission',
    expected_lead_price:
      created.expected_lead_price !== null && created.expected_lead_price !== undefined
        ? Number(created.expected_lead_price)
        : null,
    lead_price:
      created.lead_price !== null && created.lead_price !== undefined
        ? Number(created.lead_price)
        : null,
    amenities: created.amenities ? String(created.amenities) : null,
    parking: created.parking ? String(created.parking) : null,
    key_highlights: Array.isArray(created.key_highlights)
      ? (created.key_highlights as unknown[]).map((h) => String(h)).filter(Boolean)
      : [],
    media_count: 0,
    units_count: 0,
    categories: resolvedCategories,
    sub_categories: resolvedSubCategories,
    attributes: sanitizedAttributes,
    created_at: toIso(created.created_at),
    message: 'Project created as draft. Add media and units, then submit for approval.',
  };
}

export async function getBuilderProjectDetail(scope: BuilderScope, projectId: number) {
  const row = await getOwnedProject(scope.id, projectId);

  const [mediaRows, unitRows, historyRows, catRows, subCatRows] = await Promise.all([
    db('project_media')
      .where({ project_id: projectId })
      .orderBy([
        { column: 'is_primary', order: 'desc' },
        { column: 'sort_order', order: 'asc' },
        { column: 'id', order: 'asc' },
      ]),
    db('units')
      .where({ project_id: projectId })
      .whereNull('deleted_at')
      .orderBy('id', 'asc'),
    db('project_review_history')
      .where({ project_id: projectId })
      .orderBy('created_at', 'desc'),
    db('project_category_map as pcm')
      .join('project_categories as c', 'c.id', 'pcm.category_id')
      .where('pcm.project_id', projectId)
      .orderBy('c.sort_order', 'asc')
      .select('c.id', 'c.code', 'c.name'),
    db('project_sub_category_map as pscm')
      .join('project_sub_categories as sc', 'sc.id', 'pscm.sub_category_id')
      .where('pscm.project_id', projectId)
      .orderBy('sc.sort_order', 'asc')
      .select('sc.id', 'sc.code', 'sc.name'),
  ]);

  const subIds = (subCatRows as Array<Record<string, unknown>>).map((sc) => Number(sc.id));
  const catIds = (catRows as Array<Record<string, unknown>>).map((c) => Number(c.id));
  let unitTypeRows: Array<Record<string, unknown>> = [];
  if (subIds.length > 0) {
    unitTypeRows = (await db('project_unit_types')
      .whereIn('sub_category_id', subIds)
      .where({ is_active: true })
      .orderBy('sort_order', 'asc')
      .orderBy('id', 'asc')
      .select('name')) as Array<Record<string, unknown>>;
  } else if (catIds.length > 0) {
    unitTypeRows = (await db('project_unit_types as put')
      .join('project_sub_categories as sc', 'sc.id', 'put.sub_category_id')
      .whereIn('sc.category_id', catIds)
      .where('put.is_active', true)
      .orderBy('put.sort_order', 'asc')
      .select('put.name')) as Array<Record<string, unknown>>;
  } else {
    unitTypeRows = (await db('project_unit_types')
      .where({ is_active: true })
      .orderBy('sort_order', 'asc')
      .orderBy('id', 'asc')
      .select('name')) as Array<Record<string, unknown>>;
  }
  const unitTypes = Array.from(new Set(unitTypeRows.map((ut) => String(ut.name))));

  const media = await Promise.all(
    (mediaRows as Array<Record<string, unknown>>).map(async (m) => ({
      id: Number(m.id),
      media_type: String(m.media_type),
      url: await resolveMediaUrl(m, projectId),
      is_primary: Boolean(m.is_primary),
      sort_order: num(m.sort_order),
      file_name: m.file_name ? String(m.file_name) : null,
      file_size_bytes: m.file_size_bytes !== null && m.file_size_bytes !== undefined ? Number(m.file_size_bytes) : null,
      mime_type: m.mime_type ? String(m.mime_type) : null,
      created_at: toIso(m.created_at),
    })),
  );

  return {
    id: Number(row.id),
    project_code: String(row.project_code),
    name: String(row.name),
    status: String(row.status),
    project_type: String(row.project_type),
    categories: (catRows as Array<Record<string, unknown>>).map((c) => ({
      id: Number(c.id),
      code: String(c.code),
      name: String(c.name),
    })),
    sub_categories: (subCatRows as Array<Record<string, unknown>>).map((sc) => ({
      id: Number(sc.id),
      code: String(sc.code),
      name: String(sc.name),
    })),
    unit_types: unitTypes,
    city: { id: Number(row.city_id), name: String(row.city_name ?? '—') },
    location: String(row.location ?? ''),
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
    place_id: row.place_id ? String(row.place_id) : null,
    description: String(row.description ?? ''),
    rera_number: row.rera_number ? String(row.rera_number) : null,
    total_floors: row.total_floors !== null && row.total_floors !== undefined ? Number(row.total_floors) : null,
    total_towers:
      row.total_towers !== null && row.total_towers !== undefined ? Number(row.total_towers) : null,
    possession_date: row.possession_date ? toDateOnly(row.possession_date) : null,
    launch_date: row.launch_date ? toDateOnly(row.launch_date) : null,
    billing_model: row.billing_model === 'lead_sale' ? 'lead_sale' : 'commission',
    expected_lead_price:
      row.expected_lead_price !== null && row.expected_lead_price !== undefined
        ? Number(row.expected_lead_price)
        : null,
    lead_price:
      row.lead_price !== null && row.lead_price !== undefined
        ? Number(row.lead_price)
        : null,
    builder_commission_percent:
      row.builder_commission_percent !== null && row.builder_commission_percent !== undefined
        ? Number(row.builder_commission_percent)
        : null,
    amenities: row.amenities ? String(row.amenities) : null,
    parking: row.parking ? String(row.parking) : null,
    key_highlights: Array.isArray(row.key_highlights)
      ? (row.key_highlights as unknown[]).map((h) => String(h)).filter(Boolean)
      : [],
    rejection_reason: row.rejection_reason ? String(row.rejection_reason) : null,
    submitted_at: row.submitted_at ? toIso(row.submitted_at) : null,
    approved_at: row.approved_at ? toIso(row.approved_at) : null,
    reviewed_at: row.reviewed_at ? toIso(row.reviewed_at) : null,
    published_at: row.published_at ? toIso(row.published_at) : null,
    created_at: toIso(row.created_at),
    updated_at: toIso(row.updated_at),
    media,
    units: (unitRows as Array<Record<string, unknown>>).map((u) => ({
      id: Number(u.id),
      unit_code: String(u.unit_code),
      unit_number: String(u.unit_number),
      floor: u.floor ? String(u.floor) : null,
      unit_type: u.unit_type ? String(u.unit_type) : '',
      area_sqft: num(u.area_sqft),
      price: num(u.price),
      status: String(u.status),
      created_at: toIso(u.created_at),
    })),
    history: (historyRows as Array<Record<string, unknown>>).map((h) => ({
      id: Number(h.id),
      from_status: String(h.from_status),
      to_status: String(h.to_status),
      action: String(h.action),
      actor_label: String(h.actor_type) === 'builder' ? scope.name : 'Reviewer',
      reason: h.reason ? String(h.reason) : null,
      created_at: toIso(h.created_at),
    })),
  };
}

export async function updateBuilderProject(
  scope: BuilderScope,
  projectId: number,
  input: UpdateBuilderProjectInput,
  meta: RequestAuditMeta,
) {
  const existing = await getOwnedProject(scope.id, projectId);
  const currentStatus = String(existing.status);

  if (currentStatus === 'pending_approval') {
    throw new ForbiddenError('Cannot edit a project while it is pending approval.');
  }
  if (currentStatus === 'archived') {
    throw new ForbiddenError('Cannot edit an archived project.');
  }

  if (input.city_id !== undefined) {
    await assertMappedCity(scope.id, input.city_id);
  }

  const autoUnpublished = currentStatus === 'published';
  const nextStatus =
    currentStatus === 'published' || currentStatus === 'rejected' ? 'draft' : currentStatus;

  const updatePayload: Record<string, unknown> = {
    status: nextStatus,
    updated_at: new Date(),
  };

  if (input.name !== undefined) updatePayload.name = input.name;
  if (input.city_id !== undefined) updatePayload.city_id = input.city_id;
  if (input.project_type !== undefined) updatePayload.project_type = input.project_type;
  if (input.location !== undefined) updatePayload.location = input.location;
  if (input.latitude !== undefined) updatePayload.latitude = input.latitude;
  if (input.longitude !== undefined) updatePayload.longitude = input.longitude;
  if (input.place_id !== undefined) updatePayload.place_id = input.place_id;
  if (input.description !== undefined) updatePayload.description = input.description;
  if (input.rera_number !== undefined) updatePayload.rera_number = input.rera_number;
  if (input.total_floors !== undefined) updatePayload.total_floors = input.total_floors;
  if (input.total_towers !== undefined) updatePayload.total_towers = input.total_towers;
  if (input.possession_date !== undefined) updatePayload.possession_date = input.possession_date;
  if (input.launch_date !== undefined) updatePayload.launch_date = input.launch_date;
  // Builders can only change billing_model while project is NOT yet published/pending
  const canChangeBilling =
    existing.status === 'draft' || existing.status === 'rejected';
  if (canChangeBilling && input.billing_model !== undefined) {
    updatePayload.billing_model = input.billing_model;
    if (input.billing_model !== 'lead_sale') {
      updatePayload.expected_lead_price = null;
    }
  }
  if (canChangeBilling && input.expected_lead_price !== undefined) {
    updatePayload.expected_lead_price =
      (input.billing_model ?? existing.billing_model) === 'lead_sale'
        ? input.expected_lead_price
        : null;
  }
  if (input.amenities !== undefined) updatePayload.amenities = input.amenities;
  if (input.parking !== undefined) updatePayload.parking = input.parking;
  if (input.key_highlights !== undefined) {
    updatePayload.key_highlights = JSON.stringify(input.key_highlights);
  }
  if (input.attributes !== undefined) updatePayload.attributes = JSON.stringify(input.attributes);

  const shouldUpdateCategories = input.sub_category_ids !== undefined;
  const uniqueSubIds = Array.from(new Set(input.sub_category_ids ?? []));
  let resolvedCategoryIds: number[] = [];
  if (shouldUpdateCategories && uniqueSubIds.length > 0) {
    const subRows = await db('project_sub_categories as sc')
      .join('project_categories as pc', 'pc.id', 'sc.category_id')
      .whereIn('sc.id', uniqueSubIds)
      .select('sc.id', 'pc.id as category_id', 'pc.code as category_code');
    resolvedCategoryIds = Array.from(new Set(subRows.map((r) => Number(r.category_id))));
    if (subRows.length > 0) {
      updatePayload.project_type = String(subRows[0]!.category_code).toLowerCase();
    }
  }

  if (autoUnpublished) {
    updatePayload.unpublished_by = scope.name;
    updatePayload.unpublished_at = new Date();
    updatePayload.unpublished_reason = 'Edited by builder (auto-unpublish)';
  }

  await withTransaction(async (trx) => {
    await trx('projects').where({ id: projectId }).update(updatePayload);

    if (shouldUpdateCategories) {
      await trx('project_sub_category_map').where({ project_id: projectId }).delete();
      await trx('project_category_map').where({ project_id: projectId }).delete();
      if (resolvedCategoryIds.length > 0) {
        await trx('project_category_map')
          .insert(resolvedCategoryIds.map((cid) => ({ project_id: projectId, category_id: cid })))
          .onConflict(['project_id', 'category_id'])
          .ignore();
      }
      if (uniqueSubIds.length > 0) {
        await trx('project_sub_category_map')
          .insert(uniqueSubIds.map((sid) => ({ project_id: projectId, sub_category_id: sid })))
          .onConflict(['project_id', 'sub_category_id'])
          .ignore();
      }
    }

    if (autoUnpublished) {
      await trx('project_review_history').insert({
        project_id: projectId,
        from_status: 'published',
        to_status: 'draft',
        action: 'auto_unpublished',
        actor_type: 'builder',
        actor_name: scope.name,
        reason: 'Project edited while published — auto-unpublished for re-approval',
      });
    } else if (currentStatus === 'rejected') {
      await trx('project_review_history').insert({
        project_id: projectId,
        from_status: 'rejected',
        to_status: 'draft',
        action: 'edited_after_rejection',
        actor_type: 'builder',
        actor_name: scope.name,
        reason: 'Builder updated rejected project',
      });
    }

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'project',
      entity_id: projectId,
      action: autoUnpublished ? 'project.auto_unpublish_edit' : 'project.update',
      new_value: JSON.stringify(input),
      ip_address: meta.ipAddress ?? null,
      user_agent: meta.userAgent ?? null,
    });
  });

  const detail = await getBuilderProjectDetail(scope, projectId);
  return {
    ...detail,
    auto_unpublished: autoUnpublished,
    message: autoUnpublished
      ? 'Project updated and auto-unpublished. Please resubmit for approval.'
      : 'Project updated.',
  };
}

export async function submitBuilderProject(
  scope: BuilderScope,
  projectId: number,
  meta: RequestAuditMeta,
) {
  const existing = await getOwnedProject(scope.id, projectId);
  const currentStatus = String(existing.status);

  if (currentStatus !== 'draft' && currentStatus !== 'rejected') {
    throw new ConflictError('Only draft or rejected projects can be submitted for approval.');
  }

  if (
    existing.latitude === null ||
    existing.latitude === undefined ||
    existing.longitude === null ||
    existing.longitude === undefined
  ) {
    throw new BadRequestError('Project location coordinates (latitude & longitude) are required before submission.');
  }

  const [configCountRow, unitCountRow] = await Promise.all([
    db('project_configurations')
      .where({ project_id: projectId })
      .whereNull('deleted_at')
      .count('* as cnt')
      .first(),
    db('units')
      .where({ project_id: projectId })
      .whereNull('deleted_at')
      .count('* as cnt')
      .first(),
  ]);

  if (num(configCountRow?.cnt) < 1 && num(unitCountRow?.cnt) < 1) {
    throw new BadRequestError(
      'Add at least 1 configuration / variant before submitting the project for approval.',
    );
  }

  await withTransaction(async (trx) => {
    await trx('projects')
      .where({ id: projectId })
      .update({
        status: 'pending_approval',
        submitted_at: new Date(),
        rejection_reason: null,
        updated_at: new Date(),
      });

    await trx('project_review_history').insert({
      project_id: projectId,
      from_status: currentStatus,
      to_status: 'pending_approval',
      action: currentStatus === 'rejected' ? 'resubmitted' : 'submitted',
      actor_type: 'builder',
      actor_name: scope.name,
      reason: 'Submitted for admin approval',
    });

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'project',
      entity_id: projectId,
      action: 'project.submit',
      new_value: JSON.stringify({ from_status: currentStatus, to_status: 'pending_approval' }),
      ip_address: meta.ipAddress ?? null,
      user_agent: meta.userAgent ?? null,
    });
  });

  notificationService.dispatchProjectSubmittedAsync({
    projectId,
    projectCode: String(existing.project_code),
    projectName: String(existing.name),
    builderName: scope.name,
  });

  return {
    id: projectId,
    status: 'pending_approval',
    message: "Project submitted for approval. You'll be notified once reviewed.",
  };
}

export async function deleteBuilderProject(
  scope: BuilderScope,
  projectId: number,
  meta: RequestAuditMeta,
) {
  const existing = await getOwnedProject(scope.id, projectId);
  const currentStatus = String(existing.status);

  if (currentStatus !== 'draft' && currentStatus !== 'rejected') {
    throw new ForbiddenError('Only draft or rejected projects can be deleted.');
  }

  await withTransaction(async (trx) => {
    await trx('projects')
      .where({ id: projectId })
      .update({ deleted_at: new Date(), updated_at: new Date() });

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'project',
      entity_id: projectId,
      action: 'project.delete',
      old_value: JSON.stringify({ project_code: existing.project_code, status: currentStatus }),
      ip_address: meta.ipAddress ?? null,
      user_agent: meta.userAgent ?? null,
    });
  });

  return { deleted: true, id: projectId };
}

export async function uploadBuilderProjectMedia(
  scope: BuilderScope,
  projectId: number,
  mediaType: ProjectMediaType,
  files: UploadedMediaFile[],
  meta: RequestAuditMeta,
) {
  if (files.length === 0) {
    throw new BadRequestError('Please select at least one file to upload.');
  }

  const existing = await getOwnedProject(scope.id, projectId);
  const currentStatus = String(existing.status);

  if (currentStatus === 'pending_approval' || currentStatus === 'archived') {
    throw new ForbiddenError(`Cannot upload media while project is ${currentStatus}.`);
  }

  const existingMedia = (await db('project_media')
    .where({ project_id: projectId })
    .orderBy('sort_order', 'desc')) as Array<Record<string, unknown>>;

  if (existingMedia.length + files.length > MAX_MEDIA_PER_PROJECT) {
    throw new BadRequestError(
      `Maximum ${MAX_MEDIA_PER_PROJECT} media files allowed per project (currently ${existingMedia.length}).`,
    );
  }

  const rules = MEDIA_RULES[mediaType];
  for (const f of files) {
    if (!rules.mimes.includes(f.mimetype)) {
      throw new BadRequestError(`Unsupported file type "${f.mimetype}" for ${mediaType}. Allowed: ${rules.label}`);
    }
    if (f.buffer.length > rules.maxBytes) {
      throw new BadRequestError(`File "${f.filename}" exceeds max size for ${mediaType} (${rules.label}).`);
    }
  }

  let hasPrimaryImage = existingMedia.some(
    (m) => String(m.media_type) === 'image' && Boolean(m.is_primary),
  );
  let nextSortOrder =
    existingMedia.length > 0 ? Math.max(...existingMedia.map((m) => num(m.sort_order))) + 1 : 0;

  const insertedItems: Array<Record<string, unknown>> = [];

  for (const f of files) {
    const stored = await storageService.uploadFile({
      category: 'projects',
      originalName: f.filename,
      mimeType: f.mimetype,
      buffer: f.buffer,
      uploadedBy: null,
      allowedMimeTypes: rules.mimes,
      maxSizeBytes: rules.maxBytes,
      metadata: { project_id: projectId, builder_id: scope.id, media_type: mediaType },
    });

    const isPrimary = mediaType === 'image' && !hasPrimaryImage;
    if (isPrimary) hasPrimaryImage = true;

    const [inserted] = await db('project_media')
      .insert({
        project_id: projectId,
        media_type: mediaType,
        url: `/api/v1/builder/projects/${projectId}/media/file/${stored.id}`,
        sort_order: nextSortOrder++,
        is_primary: isPrimary,
        file_id: stored.id,
        file_name: f.filename,
        file_size_bytes: f.buffer.length,
        mime_type: f.mimetype,
        uploaded_by: scope.id,
      })
      .returning('*');

    insertedItems.push(inserted as Record<string, unknown>);
  }

  const autoUnpublished = currentStatus === 'published';
  if (autoUnpublished || currentStatus === 'rejected') {
    await db('projects')
      .where({ id: projectId })
      .update({
        status: 'draft',
        ...(autoUnpublished
          ? {
              unpublished_by: scope.name,
              unpublished_at: new Date(),
              unpublished_reason: 'Media uploaded while published (auto-unpublish)',
            }
          : {}),
        updated_at: new Date(),
      });

    if (autoUnpublished) {
      await db('project_review_history').insert({
        project_id: projectId,
        from_status: 'published',
        to_status: 'draft',
        action: 'auto_unpublished',
        actor_type: 'builder',
        actor_name: scope.name,
        reason: 'Media added while published — auto-unpublished',
      });
    }
  }

  await db('audit_logs').insert({
    user_type: 'builder',
    user_id: scope.id,
    entity_type: 'project',
    entity_id: projectId,
    action: 'project.media_upload',
    new_value: JSON.stringify({ media_type: mediaType, count: insertedItems.length }),
    ip_address: meta.ipAddress ?? null,
    user_agent: meta.userAgent ?? null,
  });

  const media = await Promise.all(
    insertedItems.map(async (m) => ({
      id: Number(m.id),
      media_type: String(m.media_type),
      url: await resolveMediaUrl(m, projectId),
      is_primary: Boolean(m.is_primary),
      sort_order: num(m.sort_order),
      file_name: m.file_name ? String(m.file_name) : null,
      file_size_bytes: m.file_size_bytes !== null ? Number(m.file_size_bytes) : null,
      mime_type: m.mime_type ? String(m.mime_type) : null,
      created_at: toIso(m.created_at),
    })),
  );

  return { uploaded: media, auto_unpublished: autoUnpublished };
}

export async function addBuilderProjectMediaLink(
  scope: BuilderScope,
  projectId: number,
  input: { url: string; label?: string },
  meta: RequestAuditMeta,
) {
  const project = await db('projects')
    .where({ id: projectId, builder_id: scope.id })
    .whereNull('deleted_at')
    .select('id', 'status')
    .first();
  if (!project) throw new NotFoundError('Project not found');

  const countRow = await db('project_media')
    .where({ project_id: projectId })
    .count<{ count: string }[]>('id as count')
    .first();
  if (num(countRow?.count) >= MAX_MEDIA_PER_PROJECT) {
    throw new BadRequestError(`Maximum ${MAX_MEDIA_PER_PROJECT} media items allowed per project.`);
  }

  const maxSortRow = await db('project_media')
    .where({ project_id: projectId })
    .max<{ max_sort: string | number }>('sort_order as max_sort')
    .first();
  const nextSort = num(maxSortRow?.max_sort) + 1;

  const [inserted] = await db('project_media')
    .insert({
      project_id: projectId,
      media_type: 'video_link',
      url: input.url.trim(),
      sort_order: nextSort,
      is_primary: false,
      file_id: null,
      file_name: input.label?.trim() || 'Project Video Link',
      file_size_bytes: null,
      mime_type: 'text/uri-list',
      uploaded_by: scope.id,
    })
    .returning('*');

  await db('audit_logs').insert({
    user_type: 'builder',
    user_id: scope.id,
    entity_type: 'project',
    entity_id: projectId,
    action: 'project.media_link_add',
    new_value: JSON.stringify({ media_type: 'video_link', url: input.url.trim() }),
    ip_address: meta.ipAddress ?? null,
    user_agent: meta.userAgent ?? null,
  });

  return {
    id: Number(inserted?.id),
    media_type: 'video_link',
    url: String(inserted?.url ?? input.url),
    is_primary: false,
    sort_order: num(inserted?.sort_order),
    file_name: inserted?.file_name ? String(inserted.file_name) : 'Project Video Link',
    file_size_bytes: null,
    mime_type: 'text/uri-list',
    created_at: toIso(inserted?.created_at),
  };
}

export async function deleteBuilderProjectMedia(
  scope: BuilderScope,
  projectId: number,
  mediaId: number,
  meta: RequestAuditMeta,
) {
  const existing = await getOwnedProject(scope.id, projectId);
  const currentStatus = String(existing.status);

  if (currentStatus === 'pending_approval' || currentStatus === 'archived') {
    throw new ForbiddenError(`Cannot delete media while project is ${currentStatus}.`);
  }

  const media = (await db('project_media')
    .where({ id: mediaId, project_id: projectId })
    .first()) as Record<string, unknown> | undefined;

  if (!media) {
    throw new NotFoundError('Media item not found.');
  }

  await db('project_media').where({ id: mediaId }).del();

  if (media.file_id) {
    try {
      await storageService.deleteFile(String(media.file_id));
    } catch {
      // Ignore storage cleanup error if already removed
    }
  }

  if (media.is_primary) {
    const nextImage = await db('project_media')
      .where({ project_id: projectId, media_type: 'image' })
      .orderBy('sort_order', 'asc')
      .orderBy('id', 'asc')
      .first();
    if (nextImage) {
      await db('project_media').where({ id: nextImage.id }).update({ is_primary: true });
    }
  }

  if (currentStatus === 'published') {
    await db('projects')
      .where({ id: projectId })
      .update({
        status: 'draft',
        unpublished_by: scope.name,
        unpublished_at: new Date(),
        unpublished_reason: 'Media deleted while published (auto-unpublish)',
        updated_at: new Date(),
      });

    await db('project_review_history').insert({
      project_id: projectId,
      from_status: 'published',
      to_status: 'draft',
      action: 'auto_unpublished',
      actor_type: 'builder',
      actor_name: scope.name,
      reason: 'Media deleted while published — auto-unpublished',
    });
  }

  await db('audit_logs').insert({
    user_type: 'builder',
    user_id: scope.id,
    entity_type: 'project',
    entity_id: projectId,
    action: 'project.media_delete',
    old_value: JSON.stringify({ media_id: mediaId, file_name: media.file_name }),
    ip_address: meta.ipAddress ?? null,
    user_agent: meta.userAgent ?? null,
  });

  return { deleted: true, id: mediaId };
}

export async function setBuilderProjectPrimaryMedia(
  scope: BuilderScope,
  projectId: number,
  mediaId: number,
  meta: RequestAuditMeta,
) {
  const existing = await getOwnedProject(scope.id, projectId);
  const currentStatus = String(existing.status);

  if (currentStatus === 'pending_approval' || currentStatus === 'archived') {
    throw new ForbiddenError(`Cannot update primary image while project is ${currentStatus}.`);
  }

  const media = (await db('project_media')
    .where({ id: mediaId, project_id: projectId })
    .first()) as Record<string, unknown> | undefined;

  if (!media) {
    throw new NotFoundError('Media item not found.');
  }
  if (String(media.media_type) !== 'image') {
    throw new BadRequestError('Only image files can be set as the primary cover.');
  }

  const autoUnpublished = currentStatus === 'published';

  await withTransaction(async (trx) => {
    await trx('project_media').where({ project_id: projectId }).update({ is_primary: false });
    await trx('project_media').where({ id: mediaId, project_id: projectId }).update({ is_primary: true });

    if (autoUnpublished) {
      await trx('projects')
        .where({ id: projectId })
        .update({
          status: 'draft',
          unpublished_by: scope.name,
          unpublished_at: new Date(),
          unpublished_reason: 'Primary image changed while published (auto-unpublish)',
          updated_at: new Date(),
        });

      await trx('project_review_history').insert({
        project_id: projectId,
        from_status: 'published',
        to_status: 'draft',
        action: 'auto_unpublished',
        actor_type: 'builder',
        actor_name: scope.name,
        reason: 'Primary image changed while published — auto-unpublished',
      });
    }

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'project',
      entity_id: projectId,
      action: 'project.media_set_primary',
      new_value: JSON.stringify({ media_id: mediaId }),
      ip_address: meta.ipAddress ?? null,
      user_agent: meta.userAgent ?? null,
    });
  });

  return { id: mediaId, is_primary: true, auto_unpublished: autoUnpublished };
}

export async function downloadBuilderProjectMediaFile(
  scope: BuilderScope,
  projectId: number,
  mediaId: number,
) {
  await getOwnedProject(scope.id, projectId);
  const media = (await db('project_media')
    .where({ id: mediaId, project_id: projectId })
    .first()) as Record<string, unknown> | undefined;

  if (!media || !media.file_id) {
    throw new NotFoundError('Media file not found.');
  }
  return storageService.downloadFile(String(media.file_id));
}

function assertDraftOrRejectedForUnits(status: string): void {
  if (status !== 'draft' && status !== 'rejected') {
    throw new ForbiddenError(
      'Initial units can only be modified while project is draft or rejected. Use Inventory for published projects.',
    );
  }
}

export async function addBuilderProjectUnit(
  scope: BuilderScope,
  projectId: number,
  input: UnitInput,
  meta: RequestAuditMeta,
) {
  const existing = await getOwnedProject(scope.id, projectId);
  assertDraftOrRejectedForUnits(String(existing.status));

  const dup = await db('units')
    .where({ project_id: projectId, unit_number: input.unit_number })
    .whereNull('deleted_at')
    .first();
  if (dup) {
    throw new ConflictError(`Unit number "${input.unit_number}" already exists in this project.`);
  }

  const created = await withTransaction(async (trx) => {
    const tempCode = `UNT-TMP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const [inserted] = await trx('units')
      .insert({
        unit_code: tempCode,
        project_id: projectId,
        unit_number: input.unit_number,
        floor: input.floor ?? null,
        unit_type: input.unit_type,
        area_sqft: input.area_sqft,
        price: input.price,
        status: input.status,
      })
      .returning('*');

    const unitCode = `UNT${String(inserted.id).padStart(5, '0')}`;
    const [updated] = await trx('units')
      .where({ id: inserted.id })
      .update({ unit_code: unitCode })
      .returning('*');

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'unit',
      entity_id: inserted.id,
      action: 'unit.create',
      new_value: JSON.stringify({ project_id: projectId, unit_number: input.unit_number }),
      ip_address: meta.ipAddress ?? null,
      user_agent: meta.userAgent ?? null,
    });

    return updated as Record<string, unknown>;
  });

  return {
    id: Number(created.id),
    unit_code: String(created.unit_code),
    unit_number: String(created.unit_number),
    floor: created.floor ? String(created.floor) : null,
    unit_type: String(created.unit_type),
    area_sqft: num(created.area_sqft),
    price: num(created.price),
    status: String(created.status),
    created_at: toIso(created.created_at),
  };
}

export async function bulkAddBuilderProjectUnits(
  scope: BuilderScope,
  projectId: number,
  units: UnitInput[],
  meta: RequestAuditMeta,
) {
  const existing = await getOwnedProject(scope.id, projectId);
  assertDraftOrRejectedForUnits(String(existing.status));

  const numbers = units.map((u) => u.unit_number.trim());
  const uniqueSet = new Set(numbers.map((n) => n.toLowerCase()));
  if (uniqueSet.size !== numbers.length) {
    throw new BadRequestError('Duplicate unit numbers in bulk submission.');
  }

  const existingUnits = await db('units')
    .where({ project_id: projectId })
    .whereIn('unit_number', numbers)
    .whereNull('deleted_at')
    .select('unit_number');

  if (existingUnits.length > 0) {
    throw new ConflictError(
      `Unit number "${String(existingUnits[0].unit_number)}" already exists in this project.`,
    );
  }

  const createdUnits = await withTransaction(async (trx) => {
    const results: Array<Record<string, unknown>> = [];
    for (let i = 0; i < units.length; i++) {
      const u = units[i]!;
      const tempCode = `UNT-TMP-${Date.now()}-${i}-${Math.floor(Math.random() * 1000)}`;
      const [inserted] = await trx('units')
        .insert({
          unit_code: tempCode,
          project_id: projectId,
          unit_number: u.unit_number,
          floor: u.floor ?? null,
          unit_type: u.unit_type,
          area_sqft: u.area_sqft,
          price: u.price,
          status: u.status,
        })
        .returning('*');
      const unitCode = `UNT${String(inserted.id).padStart(5, '0')}`;
      const [updated] = await trx('units')
        .where({ id: inserted.id })
        .update({ unit_code: unitCode })
        .returning('*');
      results.push(updated as Record<string, unknown>);
    }

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'project',
      entity_id: projectId,
      action: 'unit.bulk_create',
      new_value: JSON.stringify({ count: results.length }),
      ip_address: meta.ipAddress ?? null,
      user_agent: meta.userAgent ?? null,
    });

    return results;
  });

  return {
    created_count: createdUnits.length,
    units: createdUnits.map((u) => ({
      id: Number(u.id),
      unit_code: String(u.unit_code),
      unit_number: String(u.unit_number),
      floor: u.floor ? String(u.floor) : null,
      unit_type: String(u.unit_type),
      area_sqft: num(u.area_sqft),
      price: num(u.price),
      status: String(u.status),
      created_at: toIso(u.created_at),
    })),
  };
}

export async function updateBuilderProjectUnit(
  scope: BuilderScope,
  projectId: number,
  unitId: number,
  input: UpdateUnitInput,
  meta: RequestAuditMeta,
) {
  const existing = await getOwnedProject(scope.id, projectId);
  assertDraftOrRejectedForUnits(String(existing.status));

  const unit = await db('units')
    .where({ id: unitId, project_id: projectId })
    .whereNull('deleted_at')
    .first();
  if (!unit) {
    throw new NotFoundError('Unit not found.');
  }

  if (input.unit_number && input.unit_number !== unit.unit_number) {
    const dup = await db('units')
      .where({ project_id: projectId, unit_number: input.unit_number })
      .whereNot({ id: unitId })
      .whereNull('deleted_at')
      .first();
    if (dup) {
      throw new ConflictError(`Unit number "${input.unit_number}" already exists in this project.`);
    }
  }

  const updatePayload: Record<string, unknown> = { updated_at: new Date() };
  if (input.unit_number !== undefined) updatePayload.unit_number = input.unit_number;
  if (input.floor !== undefined) updatePayload.floor = input.floor;
  if (input.unit_type !== undefined) updatePayload.unit_type = input.unit_type;
  if (input.area_sqft !== undefined) updatePayload.area_sqft = input.area_sqft;
  if (input.price !== undefined) updatePayload.price = input.price;
  if (input.status !== undefined) updatePayload.status = input.status;

  const [updated] = await db('units').where({ id: unitId }).update(updatePayload).returning('*');

  await db('audit_logs').insert({
    user_type: 'builder',
    user_id: scope.id,
    entity_type: 'unit',
    entity_id: unitId,
    action: 'unit.update',
    new_value: JSON.stringify(input),
    ip_address: meta.ipAddress ?? null,
    user_agent: meta.userAgent ?? null,
  });

  return {
    id: Number(updated.id),
    unit_code: String(updated.unit_code),
    unit_number: String(updated.unit_number),
    floor: updated.floor ? String(updated.floor) : null,
    unit_type: String(updated.unit_type),
    area_sqft: num(updated.area_sqft),
    price: num(updated.price),
    status: String(updated.status),
    created_at: toIso(updated.created_at),
  };
}

export async function deleteBuilderProjectUnit(
  scope: BuilderScope,
  projectId: number,
  unitId: number,
  meta: RequestAuditMeta,
) {
  const existing = await getOwnedProject(scope.id, projectId);
  assertDraftOrRejectedForUnits(String(existing.status));

  const unit = await db('units')
    .where({ id: unitId, project_id: projectId })
    .whereNull('deleted_at')
    .first();
  if (!unit) {
    throw new NotFoundError('Unit not found.');
  }

  await db('units')
    .where({ id: unitId })
    .update({ deleted_at: new Date(), deleted_by: scope.name, updated_at: new Date() });

  await db('audit_logs').insert({
    user_type: 'builder',
    user_id: scope.id,
    entity_type: 'unit',
    entity_id: unitId,
    action: 'unit.delete',
    old_value: JSON.stringify({ unit_number: unit.unit_number }),
    ip_address: meta.ipAddress ?? null,
    user_agent: meta.userAgent ?? null,
  });

  return { deleted: true, id: unitId };
}

export async function getBuilderProjectHistory(scope: BuilderScope, projectId: number) {
  await getOwnedProject(scope.id, projectId);
  const rows = await db('project_review_history')
    .where({ project_id: projectId })
    .orderBy('created_at', 'desc');

  return {
    history: (rows as Array<Record<string, unknown>>).map((h) => ({
      id: Number(h.id),
      from_status: String(h.from_status),
      to_status: String(h.to_status),
      action: String(h.action),
      actor_label: String(h.actor_type) === 'builder' ? scope.name : 'Reviewer',
      reason: h.reason ? String(h.reason) : null,
      created_at: toIso(h.created_at),
    })),
  };
}
