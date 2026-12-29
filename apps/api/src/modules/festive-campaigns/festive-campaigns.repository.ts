import { db } from '../../core/database/index.js';
import type { FestiveCampaignRow } from './festive-campaigns.types.js';

export async function findActiveFestiveCampaign(): Promise<FestiveCampaignRow | null> {
  const now = new Date();
  const row = await db('festive_campaigns')
    .where('is_active', true)
    .where('starts_at', '<=', now)
    .where('ends_at', '>=', now)
    .orderBy('priority', 'desc')
    .orderBy('updated_at', 'desc')
    .first();

  return (row as FestiveCampaignRow | undefined) ?? null;
}

export async function listFestiveCampaigns(): Promise<FestiveCampaignRow[]> {
  const rows = await db('festive_campaigns')
    .orderBy('is_active', 'desc')
    .orderBy('priority', 'desc')
    .orderBy('starts_at', 'desc')
    .orderBy('id', 'desc');

  return rows as FestiveCampaignRow[];
}

export async function findFestiveCampaignById(id: number): Promise<FestiveCampaignRow | null> {
  const row = await db('festive_campaigns').where({ id }).first();
  return (row as FestiveCampaignRow | undefined) ?? null;
}

export async function findFestiveCampaignBySlug(
  slug: string,
  excludeId?: number,
): Promise<FestiveCampaignRow | null> {
  const qb = db('festive_campaigns').where({ slug });
  if (excludeId !== undefined) qb.whereNot('id', excludeId);
  const row = await qb.first();
  return (row as FestiveCampaignRow | undefined) ?? null;
}

export async function insertFestiveCampaign(
  data: Record<string, unknown>,
): Promise<FestiveCampaignRow> {
  const [inserted] = await db('festive_campaigns').insert(data).returning('*');
  return inserted as FestiveCampaignRow;
}

export async function updateFestiveCampaignRow(
  id: number,
  data: Record<string, unknown>,
): Promise<FestiveCampaignRow> {
  const [updated] = await db('festive_campaigns')
    .where({ id })
    .update({ ...data, updated_at: db.fn.now() })
    .returning('*');
  return updated as FestiveCampaignRow;
}

export async function deleteFestiveCampaignRow(id: number): Promise<void> {
  await db('festive_campaigns').where({ id }).del();
}
