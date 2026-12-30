import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import type {
  AdvertisementRow,
  AdvertisementSlideRow,
  AdvertisementStatus,
  AdvertisementType,
} from './advertisements.types.js';
import type { ListAdminAdsQuery, SlideInput } from './advertisements.schema.js';

function baseSelect(conn: Knex | Knex.Transaction) {
  return conn('advertisements as a')
    .leftJoin('builders as b', 'b.id', 'a.builder_id')
    .leftJoin('projects as p', 'p.id', 'a.project_id')
    .leftJoin('cities as c', 'c.id', 'a.city_id')
    .select<AdvertisementRow[]>(
      'a.*',
      'b.name as builder_name',
      'p.name as project_name',
      'c.name as city_name',
    );
}

export async function findSlidesByAdIds(
  adIds: number[],
  trx?: Knex.Transaction,
): Promise<Map<number, AdvertisementSlideRow[]>> {
  const result = new Map<number, AdvertisementSlideRow[]>();
  if (adIds.length === 0) return result;
  const conn = trx ?? db;
  const rows = await conn('advertisement_slides')
    .whereIn('advertisement_id', adIds)
    .orderBy([
      { column: 'sort_order', order: 'asc' },
      { column: 'id', order: 'asc' },
    ])
    .select<AdvertisementSlideRow[]>('*');

  for (const row of rows) {
    const adId = Number(row.advertisement_id);
    const list = result.get(adId) ?? [];
    list.push(row);
    result.set(adId, list);
  }
  return result;
}

export async function findPublicActiveAdvertisements(
  cityId?: number,
): Promise<AdvertisementRow[]> {
  const now = new Date();
  const query = baseSelect(db)
    .where('a.status', 'approved')
    .where('a.is_active', true)
    .andWhere((qb) => {
      qb.whereNull('a.starts_at').orWhere('a.starts_at', '<=', now);
    })
    .andWhere((qb) => {
      qb.whereNull('a.ends_at').orWhere('a.ends_at', '>=', now);
    });

  if (cityId) {
    query.andWhere((qb) => {
      qb.where('a.city_id', cityId).orWhereNull('a.city_id');
    });
    // City-targeted ads first, then highest priority
    query.orderByRaw('CASE WHEN a.city_id = ? THEN 0 ELSE 1 END ASC', [cityId]);
  } else {
    query.whereNull('a.city_id');
  }

  return query.orderBy([
    { column: 'a.priority', order: 'desc' },
    { column: 'a.updated_at', order: 'desc' },
  ]);
}

export async function findAdvertisementsForAdmin(
  filters: ListAdminAdsQuery,
): Promise<AdvertisementRow[]> {
  const query = baseSelect(db);
  if (filters.status && filters.status !== 'all') {
    query.where('a.status', filters.status);
  }
  if (filters.ad_type && filters.ad_type !== 'all') {
    query.where('a.ad_type', filters.ad_type);
  }
  if (filters.builder_id) {
    query.where('a.builder_id', filters.builder_id);
  }
  if (filters.city_id) {
    query.where('a.city_id', filters.city_id);
  }
  return query.orderByRaw(
    "CASE WHEN a.status = 'pending_approval' THEN 0 ELSE 1 END ASC, a.priority DESC, a.updated_at DESC",
  );
}

export async function findAdvertisementsByBuilder(
  builderId: number,
): Promise<AdvertisementRow[]> {
  return baseSelect(db)
    .where('a.builder_id', builderId)
    .orderBy([{ column: 'a.updated_at', order: 'desc' }]);
}

export async function findAdvertisementById(
  id: number,
  trx?: Knex.Transaction,
): Promise<AdvertisementRow | undefined> {
  const conn = trx ?? db;
  return baseSelect(conn).where('a.id', id).first();
}

export interface InsertAdPayload {
  title: string;
  subtitle: string | null;
  ad_type: AdvertisementType;
  builder_id: number | null;
  project_id: number | null;
  city_id: number | null;
  cta_label: string | null;
  cta_url: string | null;
  video_url: string | null;
  video_poster_url: string | null;
  status: AdvertisementStatus;
  is_active: boolean;
  priority: number;
  starts_at: Date | null;
  ends_at: Date | null;
  created_by: number | null;
  approved_by: number | null;
  approved_at: Date | null;
}

export async function insertAdvertisement(
  payload: InsertAdPayload,
  trx: Knex.Transaction,
): Promise<number> {
  const [inserted] = await trx('advertisements')
    .insert(payload)
    .returning<{ id: string | number }[]>('id');
  return Number(inserted!.id);
}

export async function updateAdvertisementRow(
  id: number,
  payload: Partial<InsertAdPayload> & { rejection_reason?: string | null },
  trx?: Knex.Transaction,
): Promise<void> {
  const conn = trx ?? db;
  await conn('advertisements')
    .where('id', id)
    .update({ ...payload, updated_at: conn.fn.now() });
}

export async function replaceAdvertisementSlides(
  adId: number,
  slides: SlideInput[],
  trx: Knex.Transaction,
): Promise<void> {
  await trx('advertisement_slides').where('advertisement_id', adId).del();
  if (slides.length === 0) return;
  await trx('advertisement_slides').insert(
    slides.map((s, idx) => ({
      advertisement_id: adId,
      image_url: s.image_url,
      caption: s.caption ?? null,
      cta_label: s.cta_label ?? null,
      cta_url: s.cta_url ?? null,
      sort_order: s.sort_order ?? idx,
    })),
  );
}

export async function deleteAdvertisementRow(id: number): Promise<number> {
  return db('advertisements').where('id', id).del();
}
