import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import type { ListAdminReviewsQuery } from './reviews.schema.js';
import type {
  RatingSummaryDto,
  ReviewInvitationRow,
  ReviewerType,
  ReviewRow,
  ReviewSourceType,
  ReviewStatus,
} from './reviews.types.js';

function baseReviewSelect() {
  return db('reviews as r')
    .join('projects as p', 'p.id', 'r.project_id')
    .join('builders as b', 'b.id', 'r.builder_id')
    .join('cities as c', 'c.id', 'r.city_id')
    .select<ReviewRow[]>(
      'r.*',
      'p.name as project_name',
      'b.name as builder_name',
      'c.name as city_name',
    );
}

export async function findInvitationByToken(
  token: string,
  trx?: Knex.Transaction,
): Promise<ReviewInvitationRow | undefined> {
  const conn = trx ?? db;
  return conn('review_invitations as ri')
    .join('projects as p', 'p.id', 'ri.project_id')
    .join('builders as b', 'b.id', 'ri.builder_id')
    .join('cities as c', 'c.id', 'ri.city_id')
    .where('ri.token', token)
    .select<ReviewInvitationRow[]>(
      'ri.*',
      'p.name as project_name',
      'b.name as builder_name',
      'c.name as city_name',
    )
    .first();
}

export async function findInvitationBySource(
  sourceType: ReviewSourceType,
  sourceId: number,
  reviewerType: ReviewerType,
): Promise<ReviewInvitationRow | undefined> {
  return db('review_invitations')
    .where({ source_type: sourceType, source_id: sourceId, reviewer_type: reviewerType })
    .first();
}

export async function insertInvitation(payload: {
  token: string;
  source_type: ReviewSourceType;
  source_id: number;
  project_id: number;
  builder_id: number;
  city_id: number;
  reviewer_type: ReviewerType;
  reviewer_id: number | null;
  reviewer_name: string;
  reviewer_email: string | null;
  reviewer_mobile: string | null;
  expires_at: Date;
}): Promise<number> {
  const [row] = await db('review_invitations')
    .insert(payload)
    .returning<{ id: string | number }[]>('id');
  return Number(row!.id);
}

export async function markInvitationSent(
  id: number,
  fields: { email_sent_at?: Date; whatsapp_sent_at?: Date },
): Promise<void> {
  if (!fields.email_sent_at && !fields.whatsapp_sent_at) return;
  await db('review_invitations').where({ id }).update(fields);
}

export async function markInvitationUsed(id: number, trx: Knex.Transaction): Promise<void> {
  await trx('review_invitations').where({ id }).update({ used_at: trx.fn.now() });
}

export async function insertReview(
  payload: {
    invitation_id: number;
    project_id: number;
    builder_id: number;
    city_id: number;
    reviewer_type: ReviewerType;
    reviewer_id: number | null;
    reviewer_name: string;
    source_type: ReviewSourceType;
    project_rating: number;
    amenities_rating: number;
    builder_rating: number;
    service_rating: number;
    comment: string | null;
  },
  trx: Knex.Transaction,
): Promise<number> {
  const [row] = await trx('reviews')
    .insert({ ...payload, is_verified_visit: true, status: 'published' })
    .returning<{ id: string | number }[]>('id');
  return Number(row!.id);
}

export async function computeSummary(
  scope: { projectId?: number; builderId?: number },
): Promise<RatingSummaryDto> {
  const qb = db('reviews').where('status', 'published');
  if (scope.projectId) qb.where('project_id', scope.projectId);
  if (scope.builderId) qb.where('builder_id', scope.builderId);

  const row = await qb
    .select(
      db.raw('COUNT(*)::int as total_reviews'),
      db.raw('COALESCE(ROUND(AVG(project_rating)::numeric, 1), 0)::float as project_avg'),
      db.raw('COALESCE(ROUND(AVG(amenities_rating)::numeric, 1), 0)::float as amenities_avg'),
      db.raw('COALESCE(ROUND(AVG(builder_rating)::numeric, 1), 0)::float as builder_avg'),
      db.raw('COALESCE(ROUND(AVG(service_rating)::numeric, 1), 0)::float as service_avg'),
      // Overall strictly from the 3 common categories: Project, Amenities, Builder
      db.raw(
        'COALESCE(ROUND(AVG((project_rating + amenities_rating + builder_rating) / 3.0)::numeric, 1), 0)::float as overall_avg',
      ),
    )
    .first<Record<string, unknown>>();

  return {
    total_reviews: Number(row?.total_reviews ?? 0),
    overall_avg: Number(row?.overall_avg ?? 0),
    project_avg: Number(row?.project_avg ?? 0),
    amenities_avg: Number(row?.amenities_avg ?? 0),
    builder_avg: Number(row?.builder_avg ?? 0),
    service_avg: Number(row?.service_avg ?? 0),
  };
}

export async function findPublishedReviewsByProject(projectId: number): Promise<ReviewRow[]> {
  return baseReviewSelect()
    .where({ 'r.project_id': projectId, 'r.status': 'published' })
    .orderBy('r.created_at', 'desc')
    .limit(50);
}

export async function findPublishedReviewsByBuilder(builderId: number): Promise<ReviewRow[]> {
  return baseReviewSelect()
    .where({ 'r.builder_id': builderId, 'r.status': 'published' })
    .orderBy('r.created_at', 'desc')
    .limit(50);
}

export async function findAdminReviews(
  cityId: number | null,
  query: ListAdminReviewsQuery,
): Promise<ReviewRow[]> {
  const qb = baseReviewSelect();
  if (cityId !== null) qb.where('r.city_id', cityId);
  if (query.status && query.status !== 'all') qb.where('r.status', query.status);
  if (query.reviewer_type && query.reviewer_type !== 'all') {
    qb.where('r.reviewer_type', query.reviewer_type);
  }
  if (query.project_id) qb.where('r.project_id', query.project_id);
  return qb.orderBy('r.created_at', 'desc').limit(200);
}

export async function findReviewById(id: number): Promise<ReviewRow | undefined> {
  return baseReviewSelect().where('r.id', id).first();
}

export async function updateReviewStatus(id: number, status: ReviewStatus): Promise<void> {
  await db('reviews').where({ id }).update({ status, updated_at: db.fn.now() });
}

export async function deleteReviewRow(id: number): Promise<number> {
  return db('reviews').where({ id }).del();
}
