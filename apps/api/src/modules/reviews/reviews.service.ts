import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { db, withTransaction } from '../../core/database/index.js';
import { emailService } from '../../core/email/index.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { sendWhatsAppSafe } from '../../core/whatsapp/index.js';
import {
  computeSummary,
  deleteReviewRow,
  findAdminReviews,
  findInvitationBySource,
  findInvitationByToken,
  findPublishedReviewsByBuilder,
  findPublishedReviewsByProject,
  findReviewById,
  insertInvitation,
  insertReview,
  markInvitationSent,
  markInvitationUsed,
  updateReviewStatus,
} from './reviews.repository.js';
import type { ListAdminReviewsQuery, SubmitReviewInput } from './reviews.schema.js';
import type {
  RatingSummaryDto,
  ReviewDto,
  ReviewerType,
  ReviewInviteContextDto,
  ReviewRow,
  ReviewSourceType,
  ReviewStatus,
} from './reviews.types.js';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toDto(r: ReviewRow): ReviewDto {
  const overall =
    Math.round(((r.project_rating + r.amenities_rating + r.builder_rating) / 3) * 10) / 10;
  return {
    id: Number(r.id),
    project_id: Number(r.project_id),
    project_name: String(r.project_name ?? ''),
    builder_id: Number(r.builder_id),
    builder_name: String(r.builder_name ?? ''),
    city_id: Number(r.city_id),
    city_name: String(r.city_name ?? ''),
    reviewer_type: r.reviewer_type,
    reviewer_name: String(r.reviewer_name),
    source_type: r.source_type,
    project_rating: Number(r.project_rating),
    amenities_rating: Number(r.amenities_rating),
    builder_rating: Number(r.builder_rating),
    service_rating: Number(r.service_rating),
    overall_rating: overall,
    comment: r.comment ? String(r.comment) : null,
    is_verified_visit: Boolean(r.is_verified_visit),
    status: r.status,
    created_at: new Date(r.created_at).toISOString(),
  };
}

function getBaseWebUrl(): string {
  return env.CORS_ORIGIN.split(',')[0]?.trim() || 'http://localhost:3000';
}

export async function createAndSendReviewInvite(params: {
  sourceType: ReviewSourceType;
  sourceId: number;
  projectId: number;
  builderId: number;
  cityId: number;
  reviewerType: ReviewerType;
  reviewerId: number | null;
  reviewerName: string;
  reviewerEmail: string | null;
  reviewerMobile: string | null;
}): Promise<void> {
  try {
    const existing = await findInvitationBySource(
      params.sourceType,
      params.sourceId,
      params.reviewerType,
    );
    if (existing) return; // Already invited — never duplicate

    const token = crypto.randomBytes(28).toString('base64url');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

    const inviteId = await insertInvitation({
      token,
      source_type: params.sourceType,
      source_id: params.sourceId,
      project_id: params.projectId,
      builder_id: params.builderId,
      city_id: params.cityId,
      reviewer_type: params.reviewerType,
      reviewer_id: params.reviewerId,
      reviewer_name: params.reviewerName,
      reviewer_email: params.reviewerEmail,
      reviewer_mobile: params.reviewerMobile,
      expires_at: expiresAt,
    });

    const project = await db('projects').where({ id: params.projectId }).select('name').first();
    const projectName = String(project?.name ?? 'your project');
    const reviewUrl = `${getBaseWebUrl()}/review?token=${encodeURIComponent(token)}`;
    const eventLabel = params.sourceType === 'booking' ? 'booking confirmation' : 'site visit';

    const sentFields: { email_sent_at?: Date; whatsapp_sent_at?: Date } = {};

    if (params.reviewerEmail) {
      await emailService.queueEmailSafe({
        to: params.reviewerEmail,
        subject: `How was your experience with ${projectName}? — EDNO Realty`,
        html: `
          <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0F2C4C">
            <h2 style="margin:0 0 12px">Share Your Verified Review</h2>
            <p style="margin:0 0 12px">Hi ${escapeHtml(params.reviewerName)},</p>
            <p style="margin:0 0 18px">Thank you for your recent ${eventLabel} for <strong>${escapeHtml(projectName)}</strong>. Please take 30 seconds to rate your experience across Project, Amenities, Builder &amp; Service:</p>
            <a href="${reviewUrl}" style="display:inline-block;padding:12px 24px;background:#0F2C4C;color:#FFFFFF;text-decoration:none;border-radius:8px;font-weight:700">
              Rate Your Experience ★
            </a>
            <p style="margin:18px 0 0;font-size:12px;color:#64748B">This link is unique to your verified ${eventLabel} and can be used once.</p>
          </div>
        `,
        text: `Hi ${params.reviewerName}, thank you for your recent ${eventLabel} for ${projectName}. Rate your experience here: ${reviewUrl}`,
      });
      sentFields.email_sent_at = new Date();
    }

    if (params.reviewerMobile) {
      const waResult = await sendWhatsAppSafe({
        to: params.reviewerMobile,
        template: 'review_request',
        body: `Hi ${params.reviewerName}, thank you for your recent ${eventLabel} for ${projectName} with EDNO Realty! Share your verified rating here: ${reviewUrl}`,
      });
      if (waResult.sent) sentFields.whatsapp_sent_at = new Date();
    }

    await markInvitationSent(inviteId, sentFields);
  } catch (err) {
    logger.warn({ err, sourceType: params.sourceType, sourceId: params.sourceId }, 'Failed to create/send review invite');
  }
}

/**
 * Sends verified review invitations after a booking is confirmed/completed.
 * Sends to Customer, and also to Partner if the booking is partner-sourced.
 */
export async function triggerBookingReviewInvites(bookingId: number): Promise<void> {
  try {
    const b = await db('bookings as bk')
      .join('projects as p', 'p.id', 'bk.project_id')
      .leftJoin('customers as c', 'c.id', 'bk.customer_id')
      .leftJoin('partners as pr', 'pr.id', 'bk.partner_id')
      .where('bk.id', bookingId)
      .select(
        'bk.id',
        'bk.project_id',
        'bk.customer_id',
        'bk.partner_id',
        'p.builder_id',
        'p.city_id',
        'c.first_name as c_first',
        'c.last_name as c_last',
        'c.email as c_email',
        'c.mobile as c_mobile',
        'pr.name as pr_name',
        'pr.email as pr_email',
        'pr.mobile as pr_mobile',
      )
      .first();
    if (!b) return;

    const customerName = [b.c_first, b.c_last].filter(Boolean).join(' ').trim() || 'Valued Buyer';
    await createAndSendReviewInvite({
      sourceType: 'booking',
      sourceId: Number(b.id),
      projectId: Number(b.project_id),
      builderId: Number(b.builder_id),
      cityId: Number(b.city_id),
      reviewerType: 'customer',
      reviewerId: b.customer_id ? Number(b.customer_id) : null,
      reviewerName: customerName,
      reviewerEmail: b.c_email ? String(b.c_email) : null,
      reviewerMobile: b.c_mobile ? String(b.c_mobile) : null,
    });

    if (b.partner_id) {
      await createAndSendReviewInvite({
        sourceType: 'booking',
        sourceId: Number(b.id),
        projectId: Number(b.project_id),
        builderId: Number(b.builder_id),
        cityId: Number(b.city_id),
        reviewerType: 'partner',
        reviewerId: Number(b.partner_id),
        reviewerName: b.pr_name ? String(b.pr_name) : 'Channel Partner',
        reviewerEmail: b.pr_email ? String(b.pr_email) : null,
        reviewerMobile: b.pr_mobile ? String(b.pr_mobile) : null,
      });
    }
  } catch (err) {
    logger.warn({ err, bookingId }, 'triggerBookingReviewInvites failed');
  }
}

/**
 * Sends verified review invitation after a site visit is completed.
 */
export async function triggerSiteVisitReviewInvite(siteVisitId: number): Promise<void> {
  try {
    const sv = await db('site_visits as sv')
      .join('projects as p', 'p.id', 'sv.project_id')
      .leftJoin('customers as c', 'c.id', 'sv.customer_id')
      .where('sv.id', siteVisitId)
      .select(
        'sv.id',
        'sv.project_id',
        'sv.customer_id',
        'p.builder_id',
        'p.city_id',
        'c.first_name as c_first',
        'c.last_name as c_last',
        'c.email as c_email',
        'c.mobile as c_mobile',
      )
      .first();
    if (!sv) return;

    const customerName = [sv.c_first, sv.c_last].filter(Boolean).join(' ').trim() || 'Valued Visitor';
    await createAndSendReviewInvite({
      sourceType: 'site_visit',
      sourceId: Number(sv.id),
      projectId: Number(sv.project_id),
      builderId: Number(sv.builder_id),
      cityId: Number(sv.city_id),
      reviewerType: 'customer',
      reviewerId: sv.customer_id ? Number(sv.customer_id) : null,
      reviewerName: customerName,
      reviewerEmail: sv.c_email ? String(sv.c_email) : null,
      reviewerMobile: sv.c_mobile ? String(sv.c_mobile) : null,
    });
  } catch (err) {
    logger.warn({ err, siteVisitId }, 'triggerSiteVisitReviewInvite failed');
  }
}

export async function getPublicProjectReviews(projectId: number): Promise<{
  summary: RatingSummaryDto;
  reviews: ReviewDto[];
}> {
  const [summary, rows] = await Promise.all([
    computeSummary({ projectId }),
    findPublishedReviewsByProject(projectId),
  ]);
  return { summary, reviews: rows.map(toDto) };
}

export async function getPublicBuilderReviews(builderId: number): Promise<{
  summary: RatingSummaryDto;
  reviews: ReviewDto[];
}> {
  const [summary, rows] = await Promise.all([
    computeSummary({ builderId }),
    findPublishedReviewsByBuilder(builderId),
  ]);
  return { summary, reviews: rows.map(toDto) };
}

export async function getInviteContext(token: string): Promise<ReviewInviteContextDto> {
  const invite = await findInvitationByToken(token);
  if (!invite) {
    throw new NotFoundError('This review link is invalid.');
  }
  const expired = new Date(invite.expires_at).getTime() < Date.now();
  return {
    token: invite.token,
    already_submitted: Boolean(invite.used_at),
    expired,
    source_type: invite.source_type,
    reviewer_type: invite.reviewer_type,
    reviewer_name: String(invite.reviewer_name),
    project_id: Number(invite.project_id),
    project_name: String(invite.project_name ?? ''),
    builder_name: String(invite.builder_name ?? ''),
    city_name: String(invite.city_name ?? ''),
  };
}

export async function submitTokenizedReview(
  token: string,
  input: SubmitReviewInput,
): Promise<ReviewDto> {
  const reviewId = await withTransaction(async (trx) => {
    const invite = await findInvitationByToken(token, trx);
    if (!invite) throw new NotFoundError('This review link is invalid.');
    if (invite.used_at) {
      throw new ConflictError('You have already submitted a review for this visit/booking.');
    }
    if (new Date(invite.expires_at).getTime() < Date.now()) {
      throw new BadRequestError('This review link has expired.');
    }

    const id = await insertReview(
      {
        invitation_id: Number(invite.id),
        project_id: Number(invite.project_id),
        builder_id: Number(invite.builder_id),
        city_id: Number(invite.city_id),
        reviewer_type: invite.reviewer_type,
        reviewer_id: invite.reviewer_id ? Number(invite.reviewer_id) : null,
        reviewer_name: String(invite.reviewer_name),
        source_type: invite.source_type,
        project_rating: input.project_rating,
        amenities_rating: input.amenities_rating,
        builder_rating: input.builder_rating,
        service_rating: input.service_rating,
        comment: input.comment ?? null,
      },
      trx,
    );

    await markInvitationUsed(Number(invite.id), trx);
    return id;
  });

  const saved = await findReviewById(reviewId);
  return toDto(saved!);
}

export async function listAdminReviews(
  cityId: number | null,
  query: ListAdminReviewsQuery,
): Promise<ReviewDto[]> {
  const rows = await findAdminReviews(cityId, query);
  return rows.map(toDto);
}

export async function moderateAdminReview(
  id: number,
  status: ReviewStatus,
  scopedCityId: number | null,
): Promise<ReviewDto> {
  const existing = await findReviewById(id);
  if (!existing) throw new NotFoundError('Review not found.');
  if (scopedCityId !== null && Number(existing.city_id) !== scopedCityId) {
    throw new ForbiddenError('You can only moderate reviews in your city.');
  }
  await updateReviewStatus(id, status);
  const updated = await findReviewById(id);
  return toDto(updated!);
}

export async function removeAdminReview(id: number, scopedCityId: number | null): Promise<void> {
  const existing = await findReviewById(id);
  if (!existing) throw new NotFoundError('Review not found.');
  if (scopedCityId !== null && Number(existing.city_id) !== scopedCityId) {
    throw new ForbiddenError('You can only delete reviews in your city.');
  }
  await deleteReviewRow(id);
}
