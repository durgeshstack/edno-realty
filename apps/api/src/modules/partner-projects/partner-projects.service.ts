import { db } from '../../core/database/index.js';
import { ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import type { PartnerScope } from '../partner-dashboard/partner-dashboard.service.js';

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  return v ? String(v) : new Date().toISOString();
}

async function getPartnerMappedCityIds(partnerId: number): Promise<number[]> {
  const rows = await db('partner_city_mappings as pcm')
    .join('cities as c', 'c.id', 'pcm.city_id')
    .where('pcm.partner_id', partnerId)
    .where('pcm.status', 'active')
    .where('c.status', 'active')
    .whereNull('c.deleted_at')
    .select('c.id');
  return rows.map((r) => Number(r.id));
}

export async function listPartnerProjects(
  scope: PartnerScope,
  query: {
    search?: string;
    city_id?: number;
    project_type?: string;
    builder_id?: number;
    price_min?: number;
    price_max?: number;
    page: number;
    limit: number;
    sort_by: 'published_at' | 'name' | 'min_price' | 'max_price';
    sort_order: 'asc' | 'desc';
  },
) {
  const mappedCityIds = await getPartnerMappedCityIds(scope.id);
  if (mappedCityIds.length === 0) {
    return {
      data: [],
      pagination: { current_page: query.page, per_page: query.limit, total: 0, total_pages: 1 },
      filters: {
        search: query.search ?? null,
        city_id: query.city_id ?? null,
        project_type: query.project_type ?? 'all',
        builder_id: query.builder_id ?? null,
      },
    };
  }

  if (query.city_id && !mappedCityIds.includes(query.city_id)) {
    throw new ForbiddenError('Project city is not mapped to your partner account.');
  }

  const targetCities = query.city_id ? [query.city_id] : mappedCityIds;

  let q = db('projects as p')
    .join('cities as c', 'c.id', 'p.city_id')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .join('builders as b', 'b.id', 'p.builder_id')
    .whereIn('p.city_id', targetCities)
    .where('p.status', 'published')
    .whereNot('p.billing_model', 'lead_sale')
    .whereNull('p.deleted_at')
    .select(
      'p.id',
      'p.project_code',
      'p.name',
      'p.project_type',
      'p.location',
      'p.rera_number',
      'p.approved_at',
      'p.created_at',
      'c.id as city_id',
      'c.name as city_name',
      's.code as state_code',
      'b.id as builder_id',
      'b.name as builder_name',
      'b.type as builder_type',
    );

  if (query.project_type && query.project_type !== 'all') {
    q = q.where('p.project_type', query.project_type);
  }
  if (query.builder_id) {
    q = q.where('p.builder_id', query.builder_id);
  }
  if (query.search?.trim()) {
    const safe = `%${query.search.trim()}%`;
    q = q.where((sub) => {
      sub
        .whereILike('p.name', safe)
        .orWhereILike('b.name', safe)
        .orWhereILike('p.location', safe);
    });
  }

  const projectRows = await q;
  const projectIds = projectRows.map((r) => Number(r.id));

  const [unitAggs, mediaRows] =
    projectIds.length > 0
      ? await Promise.all([
          db('units')
            .whereIn('project_id', projectIds)
            .whereNull('deleted_at')
            .select(
              'project_id',
              db.raw("COUNT(*) as total_units"),
              db.raw("COUNT(*) FILTER (WHERE status = 'available') as available_units"),
              db.raw("MIN(price) FILTER (WHERE status = 'available') as min_price"),
              db.raw("MAX(price) FILTER (WHERE status = 'available') as max_price"),
              db.raw("AVG(price) FILTER (WHERE status = 'available') as avg_price"),
              db.raw("MAX(last_verified_at) as last_verified_at"),
            )
            .groupBy('project_id'),
          db('project_media')
            .whereIn('project_id', projectIds)
            .where('media_type', 'image')
            .orderBy('sort_order', 'asc')
            .select('project_id', 'url'),
        ])
      : [[], []];

  const aggMap = new Map<number, Record<string, unknown>>(
    unitAggs.map((u) => [Number(u.project_id), u as Record<string, unknown>]),
  );
  const imgMap = new Map<number, string>();
  for (const m of mediaRows) {
    const pid = Number(m.project_id);
    if (!imgMap.has(pid)) imgMap.set(pid, String(m.url));
  }

  let items = projectRows.map((p) => {
    const pid = Number(p.id);
    const agg = aggMap.get(pid);
    const minP = agg?.min_price !== null && agg?.min_price !== undefined ? num(agg.min_price) : 0;
    const maxP = agg?.max_price !== null && agg?.max_price !== undefined ? num(agg.max_price) : 0;
    const avgP = agg?.avg_price !== null && agg?.avg_price !== undefined ? num(agg.avg_price) : 0;
    return {
      id: pid,
      project_code: String(p.project_code),
      name: String(p.name),
      project_type: String(p.project_type),
      location: p.location ? String(p.location) : null,
      rera_number: p.rera_number ? String(p.rera_number) : null,
      primary_image_url: imgMap.get(pid) ?? null,
      city: {
        id: Number(p.city_id),
        name: String(p.city_name),
        state_code: String(p.state_code ?? ''),
      },
      builder: {
        id: Number(p.builder_id),
        name: String(p.builder_name),
        type: String(p.builder_type ?? 'regional'),
      },
      price_range: {
        min: minP,
        max: maxP,
        avg: Math.round(avgP),
      },
      available_units_count: num(agg?.available_units),
      total_units_count: num(agg?.total_units),
      last_verified_at: agg?.last_verified_at ? toIso(agg.last_verified_at) : null,
      published_at: toIso(p.approved_at ?? p.created_at),
    };
  });

  if (query.price_min !== undefined) {
    items = items.filter((it) => it.price_range.max >= query.price_min!);
  }
  if (query.price_max !== undefined) {
    items = items.filter((it) => it.price_range.min <= query.price_max!);
  }

  const dir = query.sort_order === 'asc' ? 1 : -1;
  items.sort((a, b) => {
    switch (query.sort_by) {
      case 'name':
        return a.name.localeCompare(b.name) * dir;
      case 'min_price':
        return (a.price_range.min - b.price_range.min) * dir;
      case 'max_price':
        return (a.price_range.max - b.price_range.max) * dir;
      case 'published_at':
      default:
        return a.published_at.localeCompare(b.published_at) * dir;
    }
  });

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / query.limit));
  const offset = (query.page - 1) * query.limit;

  return {
    data: items.slice(offset, offset + query.limit),
    pagination: {
      current_page: query.page,
      per_page: query.limit,
      total,
      total_pages: totalPages,
    },
    filters: {
      search: query.search ?? null,
      city_id: query.city_id ?? null,
      project_type: query.project_type ?? 'all',
      builder_id: query.builder_id ?? null,
    },
  };
}

export async function getPartnerProjectStats(scope: PartnerScope) {
  const mappedCityIds = await getPartnerMappedCityIds(scope.id);
  if (mappedCityIds.length === 0) {
    return {
      partner_id: scope.id,
      total_projects: 0,
      total_available_units: 0,
      min_price_across_all: 0,
      max_price_across_all: 0,
    };
  }

  const [projCountRow, unitAggRow] = await Promise.all([
    db('projects')
      .whereIn('city_id', mappedCityIds)
      .where('status', 'published')
      .whereNot('billing_model', 'lead_sale')
      .whereNull('deleted_at')
      .count('* as cnt')
      .first(),
    db('units as u')
      .join('projects as p', 'p.id', 'u.project_id')
      .whereIn('p.city_id', mappedCityIds)
      .where('p.status', 'published')
      .whereNot('p.billing_model', 'lead_sale')
      .whereNull('p.deleted_at')
      .where('u.status', 'available')
      .whereNull('u.deleted_at')
      .select(
        db.raw('COUNT(*) as available_units'),
        db.raw('MIN(u.price) as min_price'),
        db.raw('MAX(u.price) as max_price'),
      )
      .first(),
  ]);

  return {
    partner_id: scope.id,
    total_projects: num(projCountRow?.cnt),
    total_available_units: num(unitAggRow?.available_units),
    min_price_across_all: num(unitAggRow?.min_price),
    max_price_across_all: num(unitAggRow?.max_price),
  };
}

export async function getPartnerProjectFilters(scope: PartnerScope) {
  const cities = await db('partner_city_mappings as pcm')
    .join('cities as c', 'c.id', 'pcm.city_id')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .where('pcm.partner_id', scope.id)
    .where('pcm.status', 'active')
    .where('c.status', 'active')
    .whereNull('c.deleted_at')
    .select('c.id', 'c.name', 's.code as state_code')
    .orderBy('c.name', 'asc');

  const cityIds = cities.map((c) => Number(c.id));
  const builders =
    cityIds.length > 0
      ? await db('builders as b')
          .join('projects as p', 'p.builder_id', 'b.id')
          .whereIn('p.city_id', cityIds)
          .where('p.status', 'published')
          .whereNull('p.deleted_at')
          .whereNull('b.deleted_at')
          .distinct('b.id', 'b.name', 'b.type')
          .orderBy('b.name', 'asc')
      : [];

  return {
    mapped_cities: cities.map((c) => ({
      id: Number(c.id),
      name: String(c.name),
      state_code: String(c.state_code ?? ''),
    })),
    project_types: [
      { value: 'residential', label: 'Residential' },
      { value: 'commercial', label: 'Commercial' },
    ],
    builders: builders.map((b) => ({
      id: Number(b.id),
      name: String(b.name),
      type: String(b.type ?? 'regional'),
    })),
  };
}

async function assertPartnerProjectAccess(scope: PartnerScope, projectId: number) {
  const mappedCityIds = await getPartnerMappedCityIds(scope.id);
  const project = await db('projects as p')
    .join('cities as c', 'c.id', 'p.city_id')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .join('builders as b', 'b.id', 'p.builder_id')
    .where('p.id', projectId)
    .whereNull('p.deleted_at')
    .select(
      'p.*',
      'c.name as city_name',
      's.code as state_code',
      'b.builder_code',
      'b.name as builder_name',
      'b.type as builder_type',
    )
    .first();

  if (!project) throw new NotFoundError('Project not found.');
  if (
    project.status !== 'published' ||
    !mappedCityIds.includes(Number(project.city_id)) ||
    String(project.billing_model ?? 'commission') === 'lead_sale'
  ) {
    throw new ForbiddenError('Project not available for your partner account.');
  }
  return project;
}

export async function getPartnerProjectDetail(scope: PartnerScope, projectId: number) {
  const project = await assertPartnerProjectAccess(scope, projectId);

  const [mediaRows, unitAgg] = await Promise.all([
    db('project_media').where({ project_id: projectId }).select('media_type'),
    db('units')
      .where({ project_id: projectId })
      .whereNull('deleted_at')
      .select(
        db.raw('COUNT(*) as total'),
        db.raw("COUNT(*) FILTER (WHERE status = 'available') as available"),
        db.raw("COUNT(*) FILTER (WHERE status = 'booked') as booked"),
        db.raw("COUNT(*) FILTER (WHERE status = 'sold') as sold"),
        db.raw("COUNT(*) FILTER (WHERE status = 'blocked') as blocked"),
        db.raw("MIN(price) FILTER (WHERE status = 'available') as min_price"),
        db.raw("MAX(price) FILTER (WHERE status = 'available') as max_price"),
        db.raw("AVG(price) FILTER (WHERE status = 'available') as avg_price"),
        db.raw('MAX(last_verified_at) as last_verified_at'),
      )
      .first(),
  ]);

  const mediaSummary = {
    total: mediaRows.length,
    images: mediaRows.filter((m) => m.media_type === 'image').length,
    videos: mediaRows.filter((m) => m.media_type === 'video').length,
    floor_plans: mediaRows.filter((m) => m.media_type === 'floor_plan').length,
    brochures: mediaRows.filter((m) => m.media_type === 'brochure').length,
    price_lists: mediaRows.filter((m) => m.media_type === 'price_list').length,
  };

  return {
    id: Number(project.id),
    project_code: String(project.project_code),
    name: String(project.name),
    description: project.description ? String(project.description) : null,
    project_type: String(project.project_type),
    location: project.location ? String(project.location) : null,
    rera_number: project.rera_number ? String(project.rera_number) : null,
    city: {
      id: Number(project.city_id),
      name: String(project.city_name),
      state_code: String(project.state_code ?? ''),
    },
    builder: {
      id: Number(project.builder_id),
      builder_code: String(project.builder_code ?? ''),
      name: String(project.builder_name),
      type: String(project.builder_type ?? 'regional'),
    },
    media_summary: mediaSummary,
    price_range: {
      min: num(unitAgg?.min_price),
      max: num(unitAgg?.max_price),
      avg: Math.round(num(unitAgg?.avg_price)),
    },
    units_summary: {
      total: num(unitAgg?.total),
      available: num(unitAgg?.available),
      booked: num(unitAgg?.booked),
      sold: num(unitAgg?.sold),
      blocked: num(unitAgg?.blocked),
    },
    last_verified_at: unitAgg?.last_verified_at ? toIso(unitAgg.last_verified_at) : null,
    published_at: toIso(project.approved_at ?? project.created_at),
    actions_available: {
      can_submit_lead: true,
      can_edit: false,
      can_delete: false,
    },
  };
}

export async function listPartnerProjectUnits(
  scope: PartnerScope,
  projectId: number,
  query: {
    unit_type?: string;
    min_price?: number;
    max_price?: number;
    page: number;
    limit: number;
    sort_by: 'unit_number' | 'price' | 'area_sqft';
    sort_order: 'asc' | 'desc';
  },
) {
  await assertPartnerProjectAccess(scope, projectId);
  const offset = (query.page - 1) * query.limit;

  let base = db('units').where({ project_id: projectId, status: 'available' }).whereNull('deleted_at');
  if (query.unit_type && query.unit_type !== 'all') {
    base = base.andWhere('unit_type', query.unit_type);
  }
  if (query.min_price !== undefined) base = base.andWhere('price', '>=', query.min_price);
  if (query.max_price !== undefined) base = base.andWhere('price', '<=', query.max_price);

  const countRow = await base.clone().count('* as cnt').first();
  const total = num(countRow?.cnt);
  const rows = await base
    .clone()
    .orderBy(query.sort_by, query.sort_order)
    .limit(query.limit)
    .offset(offset);

  return {
    data: rows.map((u: Record<string, unknown>) => ({
      id: Number(u.id),
      unit_number: String(u.unit_number),
      floor: u.floor ? String(u.floor) : null,
      unit_type: u.unit_type ? String(u.unit_type) : null,
      area_sqft: num(u.area_sqft),
      price: num(u.price),
      last_verified_at: u.last_verified_at ? toIso(u.last_verified_at) : null,
    })),
    pagination: {
      current_page: query.page,
      per_page: query.limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getPartnerProjectMedia(scope: PartnerScope, projectId: number) {
  await assertPartnerProjectAccess(scope, projectId);
  const rows = await db('project_media')
    .where({ project_id: projectId })
    .orderBy('sort_order', 'asc');

  return {
    project_id: projectId,
    media: rows.map((m) => {
      const url = String(m.url);
      const fileName = url.split('/').pop()?.split('?')[0] || `media_${m.id}`;
      return {
        id: Number(m.id),
        media_type: String(m.media_type),
        url,
        signed_url: url,
        sort_order: Number(m.sort_order ?? 0),
        file_name: fileName,
      };
    }),
    total: rows.length,
  };
}

export async function getPartnerProjectMediaDownload(
  scope: PartnerScope,
  projectId: number,
  mediaId: number,
) {
  await assertPartnerProjectAccess(scope, projectId);
  const m = await db('project_media').where({ id: mediaId, project_id: projectId }).first();
  if (!m) throw new NotFoundError('Media asset not found.');
  const url = String(m.url);
  const fileName = url.split('/').pop()?.split('?')[0] || `media_${m.id}`;
  return {
    signed_url: url,
    expires_in: 300,
    file_name: fileName,
  };
}
