import type { FastifyReply, FastifyRequest } from 'fastify';
import { db } from '../../core/database/index.js';
import { ForbiddenError } from '../../core/errors/index.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  builderIdParamSchema,
  listAdminReviewsQuerySchema,
  moderateReviewSchema,
  projectIdParamSchema,
  reviewIdParamSchema,
  submitReviewSchema,
  tokenParamSchema,
} from './reviews.schema.js';
import {
  getInviteContext,
  getPublicBuilderReviews,
  getPublicProjectReviews,
  listAdminReviews,
  moderateAdminReview,
  removeAdminReview,
  submitTokenizedReview,
} from './reviews.service.js';

async function resolveCityId(userId: number, role: string): Promise<number | null> {
  if (role === 'super_admin') return null;
  const row = await db('city_admins').where({ user_id: userId }).select('city_id').first();
  if (!row?.city_id) throw new ForbiddenError('No city assigned to this account.');
  return Number(row.city_id);
}

export async function getPublicProjectReviewsHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { projectId } = parseOrThrow(projectIdParamSchema, req.params);
  const data = await getPublicProjectReviews(projectId);
  return sendSuccess(reply, data, 'Project reviews retrieved');
}

export async function getPublicBuilderReviewsHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { builderId } = parseOrThrow(builderIdParamSchema, req.params);
  const data = await getPublicBuilderReviews(builderId);
  return sendSuccess(reply, data, 'Builder reviews retrieved');
}

export async function getInviteContextHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { token } = parseOrThrow(tokenParamSchema, req.params);
  const data = await getInviteContext(token);
  return sendSuccess(reply, data, 'Review invitation verified');
}

export async function submitTokenizedReviewHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { token } = parseOrThrow(tokenParamSchema, req.params);
  const input = parseOrThrow(submitReviewSchema, req.body ?? {});
  const data = await submitTokenizedReview(token, input);
  return sendCreated(reply, data, 'Thank you! Your verified review is now live.');
}

export async function listAdminReviewsHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const cityId = await resolveCityId(Number(req.authUser!.sub), String(req.authUser!.role));
  const query = parseOrThrow(listAdminReviewsQuerySchema, req.query ?? {});
  const data = await listAdminReviews(cityId, query);
  return sendSuccess(reply, data, 'Reviews retrieved');
}

export async function moderateAdminReviewHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const cityId = await resolveCityId(Number(req.authUser!.sub), String(req.authUser!.role));
  const { id } = parseOrThrow(reviewIdParamSchema, req.params);
  const { status } = parseOrThrow(moderateReviewSchema, req.body ?? {});
  const data = await moderateAdminReview(id, status, cityId);
  return sendSuccess(reply, data, status === 'published' ? 'Review published' : 'Review hidden');
}

export async function deleteAdminReviewHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const cityId = await resolveCityId(Number(req.authUser!.sub), String(req.authUser!.role));
  const { id } = parseOrThrow(reviewIdParamSchema, req.params);
  await removeAdminReview(id, cityId);
  return sendSuccess(reply, { deleted: true, id }, 'Review deleted');
}
