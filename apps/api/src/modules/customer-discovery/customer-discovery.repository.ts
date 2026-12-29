import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import {
  CATEGORY_SLUG_TO_CODE,
  DEFAULT_BUDGET_RANGE,
  EARTH_RADIUS_KM,
  SUB_CATEGORY_SLUG_TO_CODE,
  type DiscoveryRadiusKm,
  type DiscoverySortBy,
} from './customer-discovery.constants.js';

export interface SearchPublishedProjectsParams {
  cityId?: number;
  q?: string;
  latitude?: number;
  longitude?: number;
  radiusKm?: DiscoveryRadiusKm;
  category?: string;
  subCategory?: string;
  projectType?: 'residential' | 'commercial' | 'industrial';
  propertyType?: string;
  bhk?: '1' | '2' | '3' | '4+';
  minPrice?: number;
  maxPrice?: number;
  builderId?: number;
  sortBy: DiscoverySortBy;
  page: number;
  limit: number;
}

export interface RawProjectCardRow {
  id: string | number;
  project_code: string;
  name: string;
  project_type: string;
  location: string | null;
  city_id: string | number;
  city_name: string;
  state_code: string | null;
  latitude: string | number | null;
  longitude: string | number | null;
  builder_id: string | number;
  builder_name: string;
  rera_number: string | null;
  possession_date?: string | Date | null;
  approved_at: string | Date | null;
  published_at: string | Date | null;
  updated_at: string | Date;
  min_price: string | number | null;
  max_price: string | number | null;
  available_units: string | number;
  distance_km?: string | number | null;
}

export interface RawMediaRow {
  id: string | number;
  project_id: string | number;
  media_type: string;
  url: string;
  file_id: string | null;
  is_primary: boolean;
  sort_order: number;
  label: string | null;
  file_name: string | null;
}

function buildHaversineSql(originLat: number, originLng: number): { sql: string; bindings: number[] } {
  // Clamp cosine input to [-1, 1] so floating-point precision never causes PostgreSQL acos() domain errors.
  const sql = `(${EARTH_RADIUS_KM} * acos(LEAST(1.0, GREATEST(-1.0,
    cos(radians(?)) * cos(radians(p.latitude)) *
    cos(radians(p.longitude) - radians(?)) +
    sin(radians(?)) * sin(radians(p.latitude))
  ))))`;
  return { sql, bindings: [originLat, originLng, originLat] };
}

function applyPropertyTypeFilter(qb: Knex.QueryBuilder, propertyType: string): void {
  const normalized = propertyType.trim().toLowerCase();
  if (normalized === 'commercial') {
    qb.andWhere((sub) => {
      sub.whereRaw('LOWER(p.project_type) = ?', ['commercial']).orWhereExists(function () {
        this.select(db.raw('1'))
          .from('units as u_pt')
          .whereRaw('u_pt.project_id = p.id')
          .whereNull('u_pt.deleted_at')
          .whereRaw('LOWER(COALESCE(u_pt.unit_type, \'\')) LIKE ?', ['%commercial%']);
      });
    });
    return;
  }

  qb.whereExists(function () {
    this.select(db.raw('1'))
      .from('units as u_pt')
      .whereRaw('u_pt.project_id = p.id')
      .whereNull('u_pt.deleted_at')
      .whereRaw('LOWER(COALESCE(u_pt.unit_type, \'\')) LIKE ?', [`%${normalized}%`]);
  });
}

function applyBhkFilter(qb: Knex.QueryBuilder, bhk: '1' | '2' | '3' | '4+'): void {
  qb.whereExists(function () {
    this.select(db.raw('1'))
      .from('units as u_bhk')
      .whereRaw('u_bhk.project_id = p.id')
      .whereNull('u_bhk.deleted_at');

    if (bhk === '4+') {
      this.andWhere((sub) => {
        sub
          .whereRaw('LOWER(COALESCE(u_bhk.unit_type, \'\')) LIKE ?', ['%4%bhk%'])
          .orWhereRaw('LOWER(COALESCE(u_bhk.unit_type, \'\')) LIKE ?', ['%5%bhk%'])
          .orWhereRaw('LOWER(COALESCE(u_bhk.unit_type, \'\')) LIKE ?', ['%6%bhk%'])
          .orWhereRaw('LOWER(COALESCE(u_bhk.unit_type, \'\')) LIKE ?', ['%4+%']);
      });
    } else {
      this.whereRaw('LOWER(COALESCE(u_bhk.unit_type, \'\')) LIKE ?', [`%${bhk}%bhk%`]);
    }
  });
}

function applyCategoryFilter(qb: Knex.QueryBuilder, categorySlug: string): void {
  const normSlug = categorySlug.trim().toLowerCase();
  const code = CATEGORY_SLUG_TO_CODE[normSlug] ?? normSlug.replace(/-/g, '_').toUpperCase();
  qb.andWhere((sub) => {
    sub
      .whereExists(function () {
        this.select(db.raw('1'))
          .from('project_category_map as pcm')
          .join('project_categories as pc_cat', 'pc_cat.id', 'pcm.category_id')
          .whereRaw('pcm.project_id = p.id')
          .where((cSub) => {
            cSub
              .whereRaw('UPPER(pc_cat.code) = ?', [code])
              .orWhereRaw('LOWER(pc_cat.name) = ?', [normSlug]);
          });
      })
      .orWhereRaw('LOWER(p.project_type) = ?', [normSlug]);
  });
}

function applySubCategoryFilter(qb: Knex.QueryBuilder, subCategorySlug: string): void {
  const normSlug = subCategorySlug.trim().toLowerCase();
  const code = SUB_CATEGORY_SLUG_TO_CODE[normSlug] ?? normSlug.replace(/-/g, '_').toUpperCase();
  const spacedName = normSlug.replace(/-/g, ' ');
  qb.whereExists(function () {
    this.select(db.raw('1'))
      .from('project_sub_category_map as pscm')
      .join('project_sub_categories as psc_sub', 'psc_sub.id', 'pscm.sub_category_id')
      .whereRaw('pscm.project_id = p.id')
      .where((sSub) => {
        sSub
          .whereRaw('UPPER(psc_sub.code) = ?', [code])
          .orWhereRaw('LOWER(psc_sub.name) = ?', [spacedName]);
      });
  });
}

function buildBaseProjectQuery(params: SearchPublishedProjectsParams): {
  query: Knex.QueryBuilder;
  hasOrigin: boolean;
  haversine: { sql: string; bindings: number[] } | null;
} {
  const hasOrigin =
    typeof params.latitude === 'number' && typeof params.longitude === 'number';
  const haversine = hasOrigin
    ? buildHaversineSql(params.latitude as number, params.longitude as number)
    : null;

  const unitsAggSub = db('units')
    .whereNull('deleted_at')
    .groupBy('project_id')
    .select(
      'project_id',
      db.raw('COUNT(*) as total_rows'),
      db.raw("COUNT(*) FILTER (WHERE status = 'available') as available_units"),
      db.raw("MIN(price) FILTER (WHERE status = 'available') as min_price"),
      db.raw("MAX(price) FILTER (WHERE status = 'available') as max_price"),
    )
    .as('u_agg');

  const configsAggSub = db('project_configurations')
    .whereNull('deleted_at')
    .groupBy('project_id')
    .select(
      'project_id',
      db.raw('COALESCE(SUM(available_units), 0) as available_units'),
      db.raw('MIN(price_min) as min_price'),
      db.raw('MAX(price_max) as max_price'),
    )
    .as('pc_agg');

  const query = db('projects as p')
    .join('builders as b', 'b.id', 'p.builder_id')
    .join('cities as c', 'c.id', 'p.city_id')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .leftJoin(unitsAggSub, 'u_agg.project_id', 'p.id')
    .leftJoin(configsAggSub, 'pc_agg.project_id', 'p.id')
    .where('p.status', 'published')
    .whereNull('p.deleted_at');

  if (params.cityId) {
    query.where('p.city_id', params.cityId);
  }

  if (params.category) {
    applyCategoryFilter(query, params.category);
  }

  if (params.subCategory) {
    applySubCategoryFilter(query, params.subCategory);
  }

  if (params.projectType) {
    query.whereRaw('LOWER(p.project_type) = ?', [params.projectType]);
  }

  if (params.builderId) {
    query.where('p.builder_id', params.builderId);
  }

  if (params.q) {
    const pattern = `%${params.q}%`;
    query.where((qb) => {
      qb.whereILike('p.name', pattern)
        .orWhereILike('p.location', pattern)
        .orWhereILike('b.name', pattern)
        .orWhereILike('c.name', pattern)
        .orWhereILike('p.rera_number', pattern);
    });
  }

  if (params.propertyType) {
    applyPropertyTypeFilter(query, params.propertyType);
  }

  if (params.bhk) {
    applyBhkFilter(query, params.bhk);
  }

  if (hasOrigin) {
    query.whereNotNull('p.latitude').whereNotNull('p.longitude');

    if (params.radiusKm) {
      const originLat = params.latitude as number;
      const originLng = params.longitude as number;
      const latDelta = params.radiusKm / 111.0;
      const cosLat = Math.max(0.01, Math.abs(Math.cos((originLat * Math.PI) / 180)));
      const lngDelta = params.radiusKm / (111.0 * cosLat);

      // Bounding-box pre-filter leverages idx_projects_lat_lng
      query
        .whereBetween('p.latitude', [originLat - latDelta, originLat + latDelta])
        .whereBetween('p.longitude', [originLng - lngDelta, originLng + lngDelta]);
    }
  }

  const effectiveMinPrice =
    'CASE WHEN COALESCE(u_agg.total_rows, 0) > 0 THEN u_agg.min_price ELSE pc_agg.min_price END';
  const effectiveMaxPrice =
    'CASE WHEN COALESCE(u_agg.total_rows, 0) > 0 THEN u_agg.max_price ELSE pc_agg.max_price END';

  if (typeof params.minPrice === 'number') {
    query.whereRaw(`${effectiveMaxPrice} >= ?`, [params.minPrice]);
  }
  if (typeof params.maxPrice === 'number') {
    query.whereRaw(`${effectiveMinPrice} <= ?`, [params.maxPrice]);
  }

  if (hasOrigin && params.radiusKm && haversine) {
    query.whereRaw(`${haversine.sql} <= ?`, [...haversine.bindings, params.radiusKm]);
  }

  return { query, hasOrigin, haversine };
}

export async function searchPublishedProjects(params: SearchPublishedProjectsParams): Promise<{
  rows: RawProjectCardRow[];
  total: number;
  mediaByProject: Map<number, RawMediaRow>;
  unitTypesByProject: Map<number, string[]>;
}> {
  const { query, hasOrigin, haversine } = buildBaseProjectQuery(params);

  const countQuery = db
    .count('* as cnt')
    .from(query.clone().select('p.id').as('matched_projects'))
    .first();

  const effectiveMinPrice =
    'CASE WHEN COALESCE(u_agg.total_rows, 0) > 0 THEN u_agg.min_price ELSE pc_agg.min_price END';
  const effectiveMaxPrice =
    'CASE WHEN COALESCE(u_agg.total_rows, 0) > 0 THEN u_agg.max_price ELSE pc_agg.max_price END';
  const effectiveAvailUnits =
    'CASE WHEN COALESCE(u_agg.total_rows, 0) > 0 THEN COALESCE(u_agg.available_units, 0) ELSE COALESCE(pc_agg.available_units, 0) END';

  const selectCols: Array<string | Knex.Raw> = [
    'p.id',
    'p.project_code',
    'p.name',
    'p.project_type',
    'p.location',
    'c.id as city_id',
    'c.name as city_name',
    's.code as state_code',
    'p.latitude',
    'p.longitude',
    'b.id as builder_id',
    'b.name as builder_name',
    'p.rera_number',
    'p.possession_date',
    'p.approved_at',
    'p.published_at',
    'p.updated_at',
    db.raw(`${effectiveMinPrice} as min_price`),
    db.raw(`${effectiveMaxPrice} as max_price`),
    db.raw(`${effectiveAvailUnits} as available_units`),
  ];

  if (hasOrigin && haversine) {
    selectCols.push(
      db.raw(`ROUND((${haversine.sql})::numeric, 2) as distance_km`, haversine.bindings),
    );
  }

  const dataQuery = query.clone().select(selectCols);

  switch (params.sortBy) {
    case 'price_low':
      dataQuery.orderByRaw(`${effectiveMinPrice} ASC NULLS LAST`).orderBy('p.name', 'asc');
      break;
    case 'price_high':
      dataQuery.orderByRaw(`${effectiveMaxPrice} DESC NULLS LAST`).orderBy('p.name', 'asc');
      break;
    case 'name':
      dataQuery.orderBy('p.name', 'asc');
      break;
    case 'newest':
      dataQuery.orderByRaw('COALESCE(p.published_at, p.approved_at, p.created_at) DESC');
      break;
    case 'relevance':
    default:
      if (hasOrigin && haversine) {
        dataQuery.orderByRaw(`${haversine.sql} ASC`, haversine.bindings);
      } else {
        dataQuery.orderByRaw('COALESCE(p.published_at, p.approved_at, p.created_at) DESC');
      }
      break;
  }

  const offset = (params.page - 1) * params.limit;
  dataQuery.limit(params.limit).offset(offset);

  const [countRow, rows] = await Promise.all([countQuery, dataQuery]);
  const typedRows = rows as RawProjectCardRow[];
  const total = Number((countRow as { cnt?: string | number } | undefined)?.cnt ?? 0);

  const mediaByProject = new Map<number, RawMediaRow>();
  const unitTypesByProject = new Map<number, string[]>();

  if (typedRows.length > 0) {
    const projectIds = typedRows.map((r) => Number(r.id));
    const [mediaRows, unitTypeRows, cfgTypeRows] = await Promise.all([
      db('project_media')
        .whereIn('project_id', projectIds)
        .where('media_type', 'image')
        .orderBy([
          { column: 'is_primary', order: 'desc' },
          { column: 'sort_order', order: 'asc' },
          { column: 'id', order: 'asc' },
        ])
        .select(
          'id',
          'project_id',
          'media_type',
          'url',
          'file_id',
          'is_primary',
          'sort_order',
          'label',
          'file_name',
        ),
      db('units')
        .whereIn('project_id', projectIds)
        .where('status', 'available')
        .whereNull('deleted_at')
        .whereNotNull('unit_type')
        .distinct('project_id', 'unit_type')
        .orderBy('unit_type', 'asc'),
      db('project_configurations')
        .whereIn('project_id', projectIds)
        .whereNull('deleted_at')
        .where('available_units', '>', 0)
        .distinct(
          'project_id',
          db.raw(
            "COALESCE(NULLIF(TRIM(unit_type), ''), NULLIF(TRIM(variant_name), '')) as unit_type",
          ),
        ),
    ]);

    for (const m of mediaRows as RawMediaRow[]) {
      const pid = Number(m.project_id);
      if (!mediaByProject.has(pid)) {
        mediaByProject.set(pid, m);
      }
    }

    for (const row of unitTypeRows as Array<{ project_id: string | number; unit_type: string }>) {
      const pid = Number(row.project_id);
      const val = String(row.unit_type).trim();
      if (!val) continue;
      const list = unitTypesByProject.get(pid) ?? [];
      if (!list.includes(val)) {
        list.push(val);
        unitTypesByProject.set(pid, list);
      }
    }

    for (const row of cfgTypeRows as Array<{
      project_id: string | number;
      unit_type: string | null;
    }>) {
      const pid = Number(row.project_id);
      const val = row.unit_type ? String(row.unit_type).trim() : '';
      if (!val) continue;
      if (!unitTypesByProject.has(pid)) {
        unitTypesByProject.set(pid, [val]);
      } else {
        const list = unitTypesByProject.get(pid)!;
        if (!list.includes(val)) list.push(val);
      }
    }
  }

  return { rows: typedRows, total, mediaByProject, unitTypesByProject };
}

export async function findCityById(
  cityId: number,
): Promise<{ id: number; name: string; state_code: string } | null> {
  const row = await db('cities as c')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .where('c.id', cityId)
    .whereNull('c.deleted_at')
    .select('c.id', 'c.name', 's.code as state_code')
    .first();

  if (!row) return null;
  return {
    id: Number(row.id),
    name: String(row.name),
    state_code: String(row.state_code ?? 'IN'),
  };
}

export async function findCitiesWithPublishedProjects() {
  const rows = await db('cities as c')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .join('projects as p', function () {
      this.on('p.city_id', '=', 'c.id')
        .andOn(db.raw('p.status = ?', ['published']))
        .andOnNull('p.deleted_at');
    })
    .where('c.status', 'active')
    .whereNull('c.deleted_at')
    .groupBy('c.id', 's.code', 's.name')
    .select(
      'c.id',
      'c.name',
      's.code as state_code',
      's.name as state_name',
      db.raw('COUNT(p.id) as projects_count'),
    )
    .orderByRaw('COUNT(p.id) DESC')
    .orderBy('c.name', 'asc');

  return rows.map((r: Record<string, unknown>) => ({
    id: Number(r.id),
    name: String(r.name),
    state_code: String(r.state_code ?? 'IN'),
    state_name: String(r.state_name ?? ''),
    projects_count: Number(r.projects_count ?? 0),
  }));
}

export async function findBuildersWithPublishedProjects(cityId?: number) {
  const qb = db('builders as b')
    .join('projects as p', function () {
      this.on('p.builder_id', '=', 'b.id')
        .andOn(db.raw('p.status = ?', ['published']))
        .andOnNull('p.deleted_at');
    })
    .whereNull('b.deleted_at');

  if (cityId) {
    qb.where('p.city_id', cityId);
  }

  const rows = await qb
    .groupBy('b.id')
    .select('b.id', 'b.name')
    .orderBy('b.name', 'asc');

  return rows.map((r: Record<string, unknown>) => ({
    id: Number(r.id),
    name: String(r.name),
  }));
}

export async function findPriceBounds(cityId?: number): Promise<{ min: number; max: number }> {
  const unitsQb = db('units as u')
    .join('projects as p', 'p.id', 'u.project_id')
    .where('p.status', 'published')
    .whereNull('p.deleted_at')
    .where('u.status', 'available')
    .whereNull('u.deleted_at')
    .whereNotNull('u.price');

  const configsQb = db('project_configurations as pc')
    .join('projects as p', 'p.id', 'pc.project_id')
    .where('p.status', 'published')
    .whereNull('p.deleted_at')
    .whereNull('pc.deleted_at');

  if (cityId) {
    unitsQb.where('p.city_id', cityId);
    configsQb.where('p.city_id', cityId);
  }

  const [uRow, cRow] = await Promise.all([
    unitsQb
      .select(db.raw('MIN(u.price) as min_price'), db.raw('MAX(u.price) as max_price'))
      .first(),
    configsQb
      .select(db.raw('MIN(pc.price_min) as min_price'), db.raw('MAX(pc.price_max) as max_price'))
      .first(),
  ]);

  const mins = [
    Number((uRow as { min_price?: string | number | null } | undefined)?.min_price),
    Number((cRow as { min_price?: string | number | null } | undefined)?.min_price),
  ].filter((n) => Number.isFinite(n) && n >= 0);

  const maxs = [
    Number((uRow as { max_price?: string | number | null } | undefined)?.max_price),
    Number((cRow as { max_price?: string | number | null } | undefined)?.max_price),
  ].filter((n) => Number.isFinite(n) && n > 0);

  const minVal = mins.length > 0 ? Math.min(...mins) : DEFAULT_BUDGET_RANGE.min;
  const maxVal = maxs.length > 0 ? Math.max(...maxs) : DEFAULT_BUDGET_RANGE.max;

  return {
    min: minVal,
    max: Math.max(maxVal, minVal),
  };
}

export async function findDiscoveryStats() {
  const [projectsRow, citiesRow, buildersRow, unitsRow] = await Promise.all([
    db('projects').where('status', 'published').whereNull('deleted_at').count('* as c').first(),
    db('projects')
      .where('status', 'published')
      .whereNull('deleted_at')
      .countDistinct('city_id as c')
      .first(),
    db('projects')
      .where('status', 'published')
      .whereNull('deleted_at')
      .countDistinct('builder_id as c')
      .first(),
    db('units as u')
      .join('projects as p', 'p.id', 'u.project_id')
      .where('p.status', 'published')
      .whereNull('p.deleted_at')
      .where('u.status', 'available')
      .whereNull('u.deleted_at')
      .count('u.id as c')
      .first(),
  ]);

  return {
    total_published_projects: Number(projectsRow?.c ?? 0),
    total_cities: Number(citiesRow?.c ?? 0),
    total_builders: Number(buildersRow?.c ?? 0),
    total_available_units: Number(unitsRow?.c ?? 0),
  };
}

export async function findPublishedProjectById(projectId: number) {
  const project = await db('projects as p')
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
      'p.rera_number',
      'p.possession_date',
      'p.launch_date',
      'p.total_towers',
      'p.total_floors',
      'p.amenities',
      'p.parking',
      'p.approved_at',
      'p.published_at',
      'p.updated_at',
      'b.id as builder_id',
      'b.name as builder_name',
      'c.id as city_id',
      'c.name as city_name',
      's.code as state_code',
    )
    .first();

  if (!project) return null;

  const [mediaRows, unitConfigRows] = await Promise.all([
    db('project_media')
      .where('project_id', projectId)
      .orderBy([
        { column: 'is_primary', order: 'desc' },
        { column: 'sort_order', order: 'asc' },
        { column: 'id', order: 'asc' },
      ])
      .select(
        'id',
        'project_id',
        'media_type',
        'url',
        'file_id',
        'is_primary',
        'sort_order',
        'label',
        'file_name',
      ),
    db('units')
      .where('project_id', projectId)
      .where('status', 'available')
      .whereNull('deleted_at')
      .groupBy(db.raw("COALESCE(NULLIF(TRIM(unit_type), ''), 'Standard Unit')"))
      .select(
        db.raw("COALESCE(NULLIF(TRIM(unit_type), ''), 'Standard Unit') as unit_type"),
        db.raw('COUNT(*) as available_count'),
        db.raw('MIN(price) as min_price'),
        db.raw('MAX(price) as max_price'),
        db.raw('MIN(area_sqft) as min_area_sqft'),
        db.raw('MAX(area_sqft) as max_area_sqft'),
      )
      .orderByRaw('MIN(price) ASC NULLS LAST'),
  ]);

  return {
    project: project as Record<string, unknown>,
    media: mediaRows as RawMediaRow[],
    unitConfigs: unitConfigRows as Array<Record<string, unknown>>,
  };
}
