import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import type { FestivalPosterRow } from './festival-posters.types.js';

export async function listFestivalPosters(filters: {
  search?: string;
  status?: 'all' | 'active' | 'inactive';
}): Promise<FestivalPosterRow[]> {
  const qb = db('festival_posters').whereNull('deleted_at');

  if (filters.search) {
    const term = `%${filters.search}%`;
    qb.where((sub) => {
      sub.whereILike('title', term).orWhereILike('subtitle', term);
    });
  }

  if (filters.status === 'active') {
    qb.where('is_active', true);
  } else if (filters.status === 'inactive') {
    qb.where('is_active', false);
  }

  const rows = await qb
    .orderBy('is_active', 'desc')
    .orderBy('updated_at', 'desc')
    .orderBy('id', 'desc');

  return rows as FestivalPosterRow[];
}

export async function findFestivalPosterById(
  id: number,
  trx: Knex.Transaction | Knex = db,
): Promise<FestivalPosterRow | null> {
  const row = await trx('festival_posters').where({ id }).whereNull('deleted_at').first();
  return (row as FestivalPosterRow | undefined) ?? null;
}

export async function findActiveFestivalPoster(): Promise<FestivalPosterRow | null> {
  const now = new Date();
  const row = await db('festival_posters')
    .where('is_active', true)
    .whereNull('deleted_at')
    .andWhere((sub) => {
      sub.whereNull('starts_at').orWhere('starts_at', '<=', now);
    })
    .andWhere((sub) => {
      sub.whereNull('ends_at').orWhere('ends_at', '>=', now);
    })
    .orderBy('updated_at', 'desc')
    .first();

  return (row as FestivalPosterRow | undefined) ?? null;
}

export async function deactivateAllFestivalPosters(
  trx: Knex.Transaction,
  excludeId?: number,
): Promise<void> {
  const qb = trx('festival_posters').where('is_active', true).whereNull('deleted_at');
  if (excludeId !== undefined) {
    qb.whereNot('id', excludeId);
  }
  await qb.update({
    is_active: false,
    updated_at: trx.fn.now(),
  });
}

export async function insertFestivalPoster(
  data: Record<string, unknown>,
  trx: Knex.Transaction,
): Promise<FestivalPosterRow> {
  const [inserted] = await trx('festival_posters').insert(data).returning('*');
  return inserted as FestivalPosterRow;
}

export async function updateFestivalPosterRow(
  id: number,
  data: Record<string, unknown>,
  trx: Knex.Transaction | Knex = db,
): Promise<FestivalPosterRow> {
  const [updated] = await trx('festival_posters')
    .where({ id })
    .whereNull('deleted_at')
    .update({
      ...data,
      updated_at: trx.fn.now(),
    })
    .returning('*');
  return updated as FestivalPosterRow;
}

export async function softDeleteFestivalPoster(id: number, actorId: number | null): Promise<void> {
  await db('festival_posters')
    .where({ id })
    .whereNull('deleted_at')
    .update({
      is_active: false,
      deleted_at: db.fn.now(),
      updated_by: actorId,
      updated_at: db.fn.now(),
    });
}
