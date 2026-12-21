import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import type { ListCitiesQuery } from './cities.schema.js';

export interface StateRow {
  id: number;
  name: string;
  code: string;
}

export interface CityAdminSummary {
  id: number;
  name: string;
  email: string;
  mobile: string;
  city_id: number | null;
}

export interface CityStatsDto {
  active_partners: number;
  active_builders: number;
  active_projects: number;
  total_leads: number;
  total_bookings: number;
  leads_this_month: number;
  bookings_this_month: number;
}

export interface CityDto {
  id: number;
  name: string;
  slug: string;
  state: StateRow;
  city_admin_id: number | null;
  status: 'active' | 'inactive';
  is_deleted: boolean;
  deleted_at: string | null;
  stats: CityStatsDto;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CityAuditEventDto {
  id: string;
  city_id: number;
  action: string;
  summary: string;
  actor: string;
  timestamp: string;
}

function toNum(val: unknown): number {
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function mapRawCity(row: Record<string, unknown>): CityDto {
  return {
    id: toNum(row.id),
    name: String(row.name ?? ''),
    slug: String(row.slug ?? slugify(String(row.name ?? ''))),
    state: {
      id: toNum(row.state_id),
      name: String(row.state_name ?? ''),
      code: String(row.state_code ?? ''),
    },
    city_admin_id: row.city_admin_id !== null && row.city_admin_id !== undefined ? toNum(row.city_admin_id) : null,
    status: row.status === 'inactive' ? 'inactive' : 'active',
    is_deleted: Boolean(row.deleted_at),
    deleted_at: row.deleted_at instanceof Date ? row.deleted_at.toISOString() : row.deleted_at ? String(row.deleted_at) : null,
    stats: {
      active_partners: toNum(row.active_partners),
      active_builders: toNum(row.active_builders),
      active_projects: toNum(row.active_projects),
      total_leads: toNum(row.total_leads),
      total_bookings: toNum(row.total_bookings),
      leads_this_month: toNum(row.leads_this_month),
      bookings_this_month: toNum(row.bookings_this_month),
    },
    created_by: String(row.created_by_name ?? 'Super Admin'),
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updated_at: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

export class CitiesRepository {
  constructor(private readonly database: Knex = db) {}

  async listStates(): Promise<StateRow[]> {
    const rows = await this.database('states')
      .select<{ id: number; name: string; code: string }[]>('id', 'name', 'code')
      .orderBy('name', 'asc');
    return rows.map((r) => ({ id: toNum(r.id), name: r.name, code: r.code }));
  }

  async findStateById(stateId: number, trx: Knex = this.database): Promise<StateRow | null> {
    const row = await trx('states')
      .select<{ id: number; name: string; code: string }>('id', 'name', 'code')
      .where({ id: stateId })
      .first();
    return row ? { id: toNum(row.id), name: row.name, code: row.code } : null;
  }

  async listCityAdmins(): Promise<CityAdminSummary[]> {
    const rows = await this.database('users')
      .select<
        Array<{
          id: number;
          first_name: string | null;
          last_name: string | null;
          email: string;
          mobile: string | null;
          city_id: number | null;
        }>
      >('id', 'first_name', 'last_name', 'email', 'mobile', 'city_id')
      .whereNull('deleted_at')
      .andWhere('role_slug', 'city_admin')
      .orderBy('first_name', 'asc');

    return rows.map((r) => ({
      id: toNum(r.id),
      name: `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim() || r.email,
      email: r.email,
      mobile: r.mobile ?? '',
      city_id: r.city_id !== null && r.city_id !== undefined ? toNum(r.city_id) : null,
    }));
  }

  private baseCitySelect(trx: Knex = this.database) {
    return trx('cities as c')
      .join('states as s', 's.id', 'c.state_id')
      .leftJoin('users as creator', 'creator.id', 'c.created_by')
      .select(
        'c.id',
        'c.name',
        'c.slug',
        'c.state_id',
        's.name as state_name',
        's.code as state_code',
        'c.city_admin_id',
        'c.status',
        'c.deleted_at',
        'c.created_at',
        'c.updated_at',
        trx.raw("NULLIF(TRIM(COALESCE(creator.first_name, '') || ' ' || COALESCE(creator.last_name, '')), '') AS created_by_name"),
        trx.raw(
          "(SELECT COUNT(*)::int FROM partner_city_mappings pcm JOIN partners pt ON pt.id = pcm.partner_id WHERE pcm.city_id = c.id AND pt.deleted_at IS NULL AND pt.status = 'approved') AS active_partners",
        ),
        trx.raw(
          "(SELECT COUNT(*)::int FROM builder_city_mappings bcm JOIN builders b ON b.id = bcm.builder_id WHERE bcm.city_id = c.id AND b.deleted_at IS NULL AND b.status = 'active') AS active_builders",
        ),
        trx.raw(
          "(SELECT COUNT(*)::int FROM projects p WHERE p.city_id = c.id AND p.deleted_at IS NULL AND p.status = 'published') AS active_projects",
        ),
        trx.raw(
          '(SELECT COUNT(*)::int FROM leads l WHERE l.city_id = c.id AND l.deleted_at IS NULL) AS total_leads',
        ),
        trx.raw(
          '(SELECT COUNT(*)::int FROM bookings bk JOIN projects p ON p.id = bk.project_id WHERE p.city_id = c.id) AS total_bookings',
        ),
        trx.raw(
          "(SELECT COUNT(*)::int FROM leads l WHERE l.city_id = c.id AND l.deleted_at IS NULL AND l.created_at >= date_trunc('month', NOW())) AS leads_this_month",
        ),
        trx.raw(
          "(SELECT COUNT(*)::int FROM bookings bk JOIN projects p ON p.id = bk.project_id WHERE p.city_id = c.id AND bk.booking_date >= date_trunc('month', CURRENT_DATE)::date) AS bookings_this_month",
        ),
      );
  }

  async listCities(query: ListCitiesQuery): Promise<{ items: CityDto[]; total: number }> {
    const applyFilters = (qb: Knex.QueryBuilder) => {
      if (!query.show_deleted) qb.whereNull('c.deleted_at');
      if (query.state_id) qb.where('c.state_id', query.state_id);
      if (query.status) qb.where('c.status', query.status);
      if (query.admin === 'assigned') qb.whereNotNull('c.city_admin_id');
      if (query.admin === 'unassigned') qb.whereNull('c.city_admin_id');
      if (query.search) {
        const pattern = `%${query.search}%`;
        qb.andWhere((inner) => {
          inner.whereILike('c.name', pattern).orWhereILike('s.name', pattern);
        });
      }
    };

    const countQb = this.database('cities as c').join('states as s', 's.id', 'c.state_id');
    applyFilters(countQb);
    const countRow = await countQb.count<{ count: string }[]>('* as count').first();
    const total = toNum(countRow?.count);

    const sortColumnMap: Record<ListCitiesQuery['sort_by'], string> = {
      name: 'c.name',
      state: 's.name',
      status: 'c.status',
      created_at: 'c.created_at',
    };

    const listQb = this.baseCitySelect();
    applyFilters(listQb);
    listQb
      .orderBy(sortColumnMap[query.sort_by], query.sort_order)
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    const rows = (await listQb) as Array<Record<string, unknown>>;
    return {
      items: rows.map(mapRawCity),
      total,
    };
  }

  async findCityById(id: number, trx: Knex = this.database): Promise<CityDto | null> {
    const row = (await this.baseCitySelect(trx).where('c.id', id).first()) as
      | Record<string, unknown>
      | undefined;
    return row ? mapRawCity(row) : null;
  }

  async findDuplicateCity(
    stateId: number,
    name: string,
    excludeId?: number,
    trx: Knex = this.database,
  ): Promise<{ id: number } | null> {
    const qb = trx('cities')
      .select<{ id: number }>('id')
      .where({ state_id: stateId })
      .whereRaw('LOWER(TRIM(name)) = LOWER(TRIM(?))', [name]);
    if (excludeId !== undefined) qb.whereNot('id', excludeId);
    const row = await qb.first();
    return row ? { id: toNum(row.id) } : null;
  }

  async insertCity(
    data: {
      state_id: number;
      name: string;
      slug: string;
      city_admin_id: number | null;
      status: 'active' | 'inactive';
      created_by: number | null;
    },
    trx: Knex,
  ): Promise<number> {
    const [inserted] = await trx('cities')
      .insert({
        state_id: data.state_id,
        name: data.name,
        slug: data.slug,
        city_admin_id: data.city_admin_id,
        status: data.status,
        created_by: data.created_by,
      })
      .returning<{ id: number }[]>('id');
    return toNum(inserted?.id);
  }

  async updateCity(
    id: number,
    patch: Partial<{
      name: string;
      slug: string;
      status: 'active' | 'inactive';
      city_admin_id: number | null;
      deleted_at: Date | null;
    }>,
    trx: Knex,
  ): Promise<void> {
    await trx('cities')
      .where({ id })
      .update({
        ...patch,
        updated_at: trx.fn.now(),
      });
  }

  async findAdminUser(
    adminId: number,
    trx: Knex = this.database,
  ): Promise<{ id: number; name: string; email: string; city_id: number | null } | null> {
    const row = await trx('users')
      .select<{
        id: number;
        first_name: string | null;
        last_name: string | null;
        email: string;
        city_id: number | null;
      }>('id', 'first_name', 'last_name', 'email', 'city_id')
      .whereNull('deleted_at')
      .andWhere({ id: adminId, role_slug: 'city_admin' })
      .first();
    if (!row) return null;
    return {
      id: toNum(row.id),
      name: `${row.first_name ?? ''} ${row.last_name ?? ''}`.trim() || row.email,
      email: row.email,
      city_id: row.city_id !== null && row.city_id !== undefined ? toNum(row.city_id) : null,
    };
  }

  async setUserCityId(userId: number, cityId: number | null, trx: Knex): Promise<void> {
    await trx('users').where({ id: userId }).update({
      city_id: cityId,
      role_city_id: cityId,
      updated_at: trx.fn.now(),
    });
  }

  async writeAuditLog(
    entry: {
      user_id: number | null;
      entity_id: number;
      action: string;
      old_value: Record<string, unknown> | null;
      new_value: Record<string, unknown> | null;
      ip_address?: string;
      user_agent?: string;
    },
    trx: Knex,
  ): Promise<void> {
    await trx('audit_logs').insert({
      user_type: 'user',
      user_id: entry.user_id,
      entity_type: 'city',
      entity_id: entry.entity_id,
      action: entry.action,
      old_value: entry.old_value ? JSON.stringify(entry.old_value) : null,
      new_value: entry.new_value ? JSON.stringify(entry.new_value) : null,
      ip_address: entry.ip_address ?? null,
      user_agent: entry.user_agent ?? null,
    });
  }

  async getCityAuditLogs(cityId: number, limit = 20): Promise<CityAuditEventDto[]> {
    const rows = await this.database('audit_logs as al')
      .leftJoin('users as u', 'u.id', 'al.user_id')
      .select<
        Array<{
          id: number;
          entity_id: number;
          action: string;
          new_value: Record<string, unknown> | string | null;
          actor_name: string | null;
          created_at: Date | string;
        }>
      >(
        'al.id',
        'al.entity_id',
        'al.action',
        'al.new_value',
        this.database.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS actor_name"),
        'al.created_at',
      )
      .where({ 'al.entity_type': 'city', 'al.entity_id': cityId })
      .orderBy('al.created_at', 'desc')
      .limit(limit);

    return rows.map((r) => {
      const payload =
        typeof r.new_value === 'string'
          ? (JSON.parse(r.new_value) as Record<string, unknown>)
          : r.new_value;
      const summary =
        typeof payload?.summary === 'string' ? payload.summary : `City ${r.action}`;
      return {
        id: String(r.id),
        city_id: toNum(r.entity_id),
        action: r.action,
        summary,
        actor: r.actor_name ?? 'Super Admin',
        timestamp: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      };
    });
  }
}

export const citiesRepository = new CitiesRepository();
