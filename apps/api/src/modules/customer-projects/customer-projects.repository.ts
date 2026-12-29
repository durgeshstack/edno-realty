import { db } from '../../core/database/index.js';
import {
  SIMILAR_NEARBY_RADIUS_KM,
  type SortOrder,
  type UnitSortField,
} from './customer-projects.constants.js';

export interface RawPublishedProjectRow {
  id: string | number;
  project_code: string;
  name: string;
  description: string | null;
  project_type: string;
  location: string | null;
  latitude: string | number | null;
  longitude: string | number | null;
  place_id: string | null;
  rera_number: string | null;
  total_floors: number | null;
  total_towers?: number | null;
  possession_date?: string | Date | null;
  launch_date?: string | Date | null;
  amenities: string | null;
  parking: string | null;
  key_highlights?: unknown;
  status: string;
  approved_at: string | Date | null;
  published_at: string | Date | null;
  updated_at: string | Date;
  builder_id: string | number;
  builder_name: string;
  builder_type: string | null;
  city_id: string | number;
  city_name: string;
  state_code: string | null;
  state_name: string | null;
}

export interface RawProjectMediaRow {
  id: string | number;
  project_id: string | number;
  media_type: string;
  url: string;
  file_id: string | null;
  file_name: string | null;
  label: string | null;
  is_primary: boolean;
  sort_order: number;
}

export async function findPublishedProjectById(
  projectId: number,
): Promise<RawPublishedProjectRow | null> {
  // Strictly select public fields only (no builder contact, commission, partner, or internal notes).
  const row = await db('projects as p')
    .join('builders as b', 'b.id', 'p.builder_id')
    .join('cities as c', 'c.id', 'p.city_id')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .where('p.id', projectId)
    .where('p.status', 'published')
    .whereNull('p.deleted_at')
    .select(
      'p.id',
      'p.project_code',
      'p.name',
      'p.description',
      'p.project_type',
      'p.location',
      'p.latitude',
      'p.longitude',
      'p.place_id',
      'p.rera_number',
      'p.total_floors',
      'p.total_towers',
      'p.possession_date',
      'p.launch_date',
      'p.amenities',
      'p.parking',
      'p.key_highlights',
      'p.status',
      'p.approved_at',
      'p.published_at',
      'p.updated_at',
      'b.id as builder_id',
      'b.name as builder_name',
      'b.type as builder_type',
      'c.id as city_id',
      'c.name as city_name',
      's.code as state_code',
      's.name as state_name',
    )
    .first();

  return (row as RawPublishedProjectRow | undefined) ?? null;
}

export async function findAllPublishedProjectIdNames(): Promise<
  Array<{ id: number; name: string; project_code: string }>
> {
  const rows = await db('projects')
    .where('status', 'published')
    .whereNull('deleted_at')
    .select('id', 'name', 'project_code');

  return rows.map((r: Record<string, unknown>) => ({
    id: Number(r.id),
    name: String(r.name),
    project_code: String(r.project_code),
  }));
}

export async function findProjectUnitSummary(projectId: number) {
  const [totalUnitsRow, aggRow, unitTypeRows] = await Promise.all([
    db('units')
      .where('project_id', projectId)
      .whereNull('deleted_at')
      .count('* as cnt')
      .first(),
    db('units')
      .where('project_id', projectId)
      .where('status', 'available')
      .whereNull('deleted_at')
      .select(
        db.raw('MIN(price) as min_price'),
        db.raw('MAX(price) as max_price'),
        db.raw('MIN(area_sqft) as min_area_sqft'),
        db.raw('MAX(area_sqft) as max_area_sqft'),
        db.raw('COUNT(*) as available_count'),
        db.raw('MAX(COALESCE(last_verified_at, updated_at)) as last_verified_at'),
      )
      .first(),
    db('units')
      .where('project_id', projectId)
      .where('status', 'available')
      .whereNull('deleted_at')
      .whereNotNull('unit_type')
      .distinct('unit_type')
      .orderBy('unit_type', 'asc'),
  ]);

  const totalUnitsCount = Number(
    (totalUnitsRow as { cnt?: string | number } | undefined)?.cnt ?? 0,
  );

  // If no individual rows exist in `units`, fall back to variant inventory in `project_configurations`.
  if (totalUnitsCount === 0) {
    const [cfgAggRow, cfgTypeRows] = await Promise.all([
      db('project_configurations')
        .where('project_id', projectId)
        .whereNull('deleted_at')
        .select(
          db.raw('MIN(price_min) as min_price'),
          db.raw('MAX(price_max) as max_price'),
          db.raw('MIN(COALESCE(super_builtup_area_sqft, area_max_sqft, area_min_sqft)) as min_area_sqft'),
          db.raw('MAX(COALESCE(super_builtup_area_sqft, area_max_sqft, area_min_sqft)) as max_area_sqft'),
          db.raw('COALESCE(SUM(available_units), 0) as available_count'),
          db.raw('MAX(updated_at) as last_verified_at'),
        )
        .first(),
      db('project_configurations')
        .where('project_id', projectId)
        .whereNull('deleted_at')
        .where('available_units', '>', 0)
        .select(
          db.raw(
            "DISTINCT COALESCE(NULLIF(TRIM(unit_type), ''), NULLIF(TRIM(variant_name), '')) as unit_type",
          ),
        )
        .orderBy('unit_type', 'asc'),
    ]);

    return {
      min_price:
        (cfgAggRow as { min_price?: string | number | null } | undefined)?.min_price ?? null,
      max_price:
        (cfgAggRow as { max_price?: string | number | null } | undefined)?.max_price ?? null,
      min_area_sqft:
        (cfgAggRow as { min_area_sqft?: string | number | null } | undefined)?.min_area_sqft ??
        null,
      max_area_sqft:
        (cfgAggRow as { max_area_sqft?: string | number | null } | undefined)?.max_area_sqft ??
        null,
      available_count: Number(
        (cfgAggRow as { available_count?: string | number } | undefined)?.available_count ?? 0,
      ),
      last_verified_at:
        (cfgAggRow as { last_verified_at?: string | Date | null } | undefined)?.last_verified_at ??
        null,
      unit_types_available: (cfgTypeRows as Array<{ unit_type: string | null }>)
        .map((r) => (r.unit_type ? String(r.unit_type).trim() : ''))
        .filter(Boolean),
    };
  }

  return {
    min_price: (aggRow as { min_price?: string | number | null } | undefined)?.min_price ?? null,
    max_price: (aggRow as { max_price?: string | number | null } | undefined)?.max_price ?? null,
    min_area_sqft:
      (aggRow as { min_area_sqft?: string | number | null } | undefined)?.min_area_sqft ?? null,
    max_area_sqft:
      (aggRow as { max_area_sqft?: string | number | null } | undefined)?.max_area_sqft ?? null,
    available_count: Number(
      (aggRow as { available_count?: string | number } | undefined)?.available_count ?? 0,
    ),
    last_verified_at:
      (aggRow as { last_verified_at?: string | Date | null } | undefined)?.last_verified_at ??
      null,
    unit_types_available: (unitTypeRows as Array<{ unit_type: string }>)
      .map((r) => String(r.unit_type).trim())
      .filter(Boolean),
  };
}

export async function findAvailableUnitsPaginated(
  projectId: number,
  params: {
    unitType?: string;
    bhk?: '1' | '2' | '3' | '4+';
    sortBy: UnitSortField;
    sortOrder: SortOrder;
    page: number;
    limit: number;
  },
) {
  const baseQuery = db('units')
    .where('project_id', projectId)
    .where('status', 'available')
    .whereNull('deleted_at');

  if (params.unitType) {
    baseQuery.whereRaw('LOWER(COALESCE(unit_type, \'\')) = ?', [
      params.unitType.trim().toLowerCase(),
    ]);
  }

  if (params.bhk) {
    if (params.bhk === '4+') {
      baseQuery.andWhere((sub) => {
        sub
          .whereRaw('LOWER(COALESCE(unit_type, \'\')) LIKE ?', ['%4%bhk%'])
          .orWhereRaw('LOWER(COALESCE(unit_type, \'\')) LIKE ?', ['%5%bhk%'])
          .orWhereRaw('LOWER(COALESCE(unit_type, \'\')) LIKE ?', ['%6%bhk%'])
          .orWhereRaw('LOWER(COALESCE(unit_type, \'\')) LIKE ?', ['%4+%']);
      });
    } else {
      baseQuery.whereRaw('LOWER(COALESCE(unit_type, \'\')) LIKE ?', [`%${params.bhk}%bhk%`]);
    }
  }

  const sortColMap: Record<UnitSortField, string> = {
    unit_number: 'unit_number',
    area_sqft: 'area_sqft',
    price: 'price',
  };
  const sortCol = sortColMap[params.sortBy];
  const orderDir = params.sortOrder === 'desc' ? 'DESC' : 'ASC';
  const offset = (params.page - 1) * params.limit;

  const [countRow, rows, summary] = await Promise.all([
    baseQuery.clone().count('* as cnt').first(),
    baseQuery
      .clone()
      .select('id', 'unit_number', 'floor', 'unit_type', 'area_sqft', 'price', 'last_verified_at', 'updated_at')
      .orderByRaw(`${sortCol} ${orderDir} NULLS LAST`)
      .orderBy('id', 'asc')
      .limit(params.limit)
      .offset(offset),
    findProjectUnitSummary(projectId),
  ]);

  return {
    rows: rows as Array<Record<string, unknown>>,
    total: Number((countRow as { cnt?: string | number } | undefined)?.cnt ?? 0),
    summary,
  };
}

export async function findProjectMedia(projectId: number): Promise<RawProjectMediaRow[]> {
  const rows = await db('project_media')
    .where('project_id', projectId)
    .orderByRaw(
      `CASE
        WHEN media_type = 'image' THEN 0
        WHEN media_type = 'video' THEN 1
        ELSE 2
      END ASC`,
    )
    .orderByRaw('is_primary DESC NULLS LAST')
    .orderBy('sort_order', 'asc')
    .orderBy('id', 'asc')
    .select(
      'id',
      'project_id',
      'media_type',
      'url',
      'file_id',
      'file_name',
      'label',
      'is_primary',
      'sort_order',
    );

  return rows as RawProjectMediaRow[];
}

export async function findSimilarPublishedProjects(params: {
  projectId: number;
  cityId: number;
  builderId: number;
  projectType: string;
  latitude: number | null;
  longitude: number | null;
  limit: number;
}) {
  const hasCoords = params.latitude !== null && params.longitude !== null;
  const haversineExpr = hasCoords
    ? `(6371 * acos(LEAST(1.0, GREATEST(-1.0,
        cos(radians(?)) * cos(radians(p.latitude)) *
        cos(radians(p.longitude) - radians(?)) +
        sin(radians(?)) * sin(radians(p.latitude))
      ))))`
    : null;

  const query = db('projects as p')
    .join('builders as b', 'b.id', 'p.builder_id')
    .join('cities as c', 'c.id', 'p.city_id')
    .leftJoin('units as u', function () {
      this.on('u.project_id', '=', 'p.id')
        .andOn(db.raw('u.status = ?', ['available']))
        .andOnNull('u.deleted_at');
    })
    .where('p.status', 'published')
    .whereNull('p.deleted_at')
    .whereNot('p.id', params.projectId)
    .where('p.city_id', params.cityId)
    .groupBy('p.id', 'b.id', 'c.id');

  const selectCols = [
    'p.id',
    'p.project_code',
    'p.name',
    'p.location',
    'p.project_type',
    'p.latitude',
    'p.longitude',
    'b.name as builder_name',
    'c.name as city_name',
    db.raw('MIN(u.price) as min_price'),
    db.raw('MAX(u.price) as max_price'),
    db.raw('COUNT(u.id) as available_units'),
  ];

  if (hasCoords && haversineExpr) {
    const bindings = [params.latitude as number, params.longitude as number, params.latitude as number];
    selectCols.push(
      db.raw(
        `CASE WHEN p.latitude IS NOT NULL AND p.longitude IS NOT NULL
              THEN ROUND((${haversineExpr})::numeric, 2)
              ELSE NULL END as distance_km`,
        bindings,
      ),
    );
    // Priority: same builder (0), nearby within 10km (1), same project type (2), other in city (3)
    query.orderByRaw(
      `CASE
        WHEN p.builder_id = ? THEN 0
        WHEN p.latitude IS NOT NULL AND p.longitude IS NOT NULL AND ${haversineExpr} <= ? THEN 1
        WHEN LOWER(p.project_type) = LOWER(?) THEN 2
        ELSE 3
      END ASC`,
      [params.builderId, ...bindings, SIMILAR_NEARBY_RADIUS_KM, params.projectType],
    );
  } else {
    query.orderByRaw(
      `CASE
        WHEN p.builder_id = ? THEN 0
        WHEN LOWER(p.project_type) = LOWER(?) THEN 1
        ELSE 2
      END ASC`,
      [params.builderId, params.projectType],
    );
  }

  query
    .orderByRaw('COALESCE(p.published_at, p.approved_at, p.created_at) DESC')
    .select(selectCols)
    .limit(params.limit);

  const rows = (await query) as Array<Record<string, unknown>>;

  const coverMediaByProject = new Map<number, RawProjectMediaRow>();
  if (rows.length > 0) {
    const ids = rows.map((r) => Number(r.id));
    const mediaRows = (await db('project_media')
      .whereIn('project_id', ids)
      .where('media_type', 'image')
      .orderByRaw('is_primary DESC NULLS LAST')
      .orderBy('sort_order', 'asc')
      .orderBy('id', 'asc')
      .select(
        'id',
        'project_id',
        'media_type',
        'url',
        'file_id',
        'file_name',
        'label',
        'is_primary',
        'sort_order',
      )) as RawProjectMediaRow[];

    for (const m of mediaRows) {
      const pid = Number(m.project_id);
      if (!coverMediaByProject.has(pid)) {
        coverMediaByProject.set(pid, m);
      }
    }
  }

  return { rows, coverMediaByProject };
}
