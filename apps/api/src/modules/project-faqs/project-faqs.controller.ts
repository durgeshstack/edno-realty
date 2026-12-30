import type { FastifyReply, FastifyRequest } from 'fastify';
import { db } from '../../core/database/index.js';
import { ForbiddenError } from '../../core/errors/index.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { resolveBuilderScope } from '../builder-projects/builder-projects.service.js';
import {
  answerFaqSchema,
  createQuestionSchema,
  faqIdParamSchema,
  listFaqsQuerySchema,
  projectIdParamSchema,
  updateFaqSchema,
} from './project-faqs.schema.js';
import {
  answerFaq,
  getPublicProjectFaqs,
  listAdminFaqs,
  listBuilderFaqs,
  moderateFaq,
  submitPublicProjectQuestion,
} from './project-faqs.service.js';

async function resolveCityAdminCityId(userId: number, role: string): Promise<number | null> {
  if (role === 'super_admin') return null;
  const row = await db('city_admins').where({ user_id: userId }).select('city_id').first();
  if (!row?.city_id) throw new ForbiddenError('No city assigned to this City Admin account.');
  return Number(row.city_id);
}

// ─── Public ─────────────────────────────────────────────────────────────────

export async function getPublicFaqsHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { projectId } = parseOrThrow(projectIdParamSchema, req.params);
  const data = await getPublicProjectFaqs(projectId);
  return sendSuccess(reply, data, 'Project FAQs retrieved');
}

export async function submitPublicQuestionHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { projectId } = parseOrThrow(projectIdParamSchema, req.params);
  const input = parseOrThrow(createQuestionSchema, req.body ?? {});
  const customerId = req.authUser?.role === 'customer' ? Number(req.authUser.sub) : null;
  const data = await submitPublicProjectQuestion(projectId, input, customerId);
  return sendCreated(
    reply,
    data,
    'Your question has been submitted. The builder and city team have been notified.',
  );
}

// ─── Builder ────────────────────────────────────────────────────────────────

export async function listBuilderFaqsHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const scope = await resolveBuilderScope(req.authUser!);
  const query = parseOrThrow(listFaqsQuerySchema, req.query ?? {});
  const data = await listBuilderFaqs(scope.id, query);
  return sendSuccess(reply, data, 'Builder project FAQs retrieved');
}

export async function answerBuilderFaqHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const scope = await resolveBuilderScope(req.authUser!);
  const { id } = parseOrThrow(faqIdParamSchema, req.params);
  const input = parseOrThrow(answerFaqSchema, req.body ?? {});
  const data = await answerFaq({
    faqId: id,
    input,
    role: 'builder',
    actorId: scope.id,
    actorName: scope.name,
    scopedBuilderId: scope.id,
  });
  return sendSuccess(reply, data, 'Answer published and customer notified');
}

export async function updateBuilderFaqHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const scope = await resolveBuilderScope(req.authUser!);
  const { id } = parseOrThrow(faqIdParamSchema, req.params);
  const input = parseOrThrow(updateFaqSchema, req.body ?? {});
  const data = await moderateFaq({
    faqId: id,
    input,
    role: 'builder',
    scopedBuilderId: scope.id,
  });
  return sendSuccess(reply, data, 'FAQ updated');
}

// ─── City Admin & Super Admin ───────────────────────────────────────────────

export async function listAdminFaqsHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const userId = Number(req.authUser!.sub);
  const role = String(req.authUser!.role);
  const cityId = await resolveCityAdminCityId(userId, role);
  const query = parseOrThrow(listFaqsQuerySchema, req.query ?? {});
  const data = await listAdminFaqs(cityId, query);
  return sendSuccess(reply, data, 'Project FAQs retrieved');
}

export async function answerAdminFaqHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const userId = Number(req.authUser!.sub);
  const role = String(req.authUser!.role) === 'super_admin' ? 'super_admin' : 'city_admin';
  const cityId = await resolveCityAdminCityId(userId, role);
  const user = await db('users').where({ id: userId }).select('full_name').first();
  const { id } = parseOrThrow(faqIdParamSchema, req.params);
  const input = parseOrThrow(answerFaqSchema, req.body ?? {});
  const data = await answerFaq({
    faqId: id,
    input,
    role,
    actorId: userId,
    actorName: String(user?.full_name ?? 'EDNO Team'),
    scopedCityId: cityId,
  });
  return sendSuccess(reply, data, 'Answer published and customer notified');
}

export async function updateAdminFaqHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const userId = Number(req.authUser!.sub);
  const role = String(req.authUser!.role) === 'super_admin' ? 'super_admin' : 'city_admin';
  const cityId = await resolveCityAdminCityId(userId, role);
  const { id } = parseOrThrow(faqIdParamSchema, req.params);
  const input = parseOrThrow(updateFaqSchema, req.body ?? {});
  const data = await moderateFaq({
    faqId: id,
    input,
    role,
    scopedCityId: cityId,
  });
  return sendSuccess(reply, data, 'FAQ updated');
}
