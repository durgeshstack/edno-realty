import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { resolvePartnerScope } from '../partner-dashboard/partner-dashboard.service.js';
import {
  cancelPartnerPayout,
  generatePartnerPayoutPdf,
  getPartnerPayoutDetail,
  getPartnerPayoutFilters,
  getPartnerPayoutSummary,
  listPartnerPayouts,
  requestPartnerPayout,
} from './partner-payouts.service.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

const listQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.string().trim().optional(),
  date_from: z.string().trim().optional(),
  date_to: z.string().trim().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort_by: z.enum(['requested_at', 'net_amount']).default('requested_at'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
});

const requestBodySchema = z.object({
  notes: z.string().trim().max(500).optional(),
});

const cancelBodySchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export async function partnerPayoutsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('partner')];

  app.get('/summary', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    return sendSuccess(reply, await getPartnerPayoutSummary(scope), 'Partner payout summary retrieved');
  });

  app.get('/filters', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    await resolvePartnerScope(request.authUser!);
    return sendSuccess(reply, getPartnerPayoutFilters(), 'Partner payout filters retrieved');
  });

  app.get('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const q = parseOrThrow(listQuerySchema, request.query ?? {});
    return sendSuccess(reply, await listPartnerPayouts(scope, q), 'Partner payouts retrieved');
  });

  app.post('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const body = parseOrThrow(requestBodySchema, request.body ?? {});
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    const result = await requestPartnerPayout(scope, actorUserId, body);
    return sendSuccess(reply, result, 'Payout requested', 201);
  });

  app.get('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(reply, await getPartnerPayoutDetail(scope, id), 'Partner payout detail retrieved');
  });

  app.post('/:id/cancel', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const body = parseOrThrow(cancelBodySchema, request.body ?? {});
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    return sendSuccess(
      reply,
      await cancelPartnerPayout(scope, id, actorUserId, body.reason),
      'Payout request cancelled',
    );
  });

  app.get('/:id/receipt', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    const pdf = await generatePartnerPayoutPdf(scope, id, actorUserId, 'receipt');
    return reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="${pdf.filename}"`)
      .send(pdf.buffer);
  });

  app.get('/:id/statement', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const actorUserId = Number(request.authUser!.sub) || scope.id;
    const pdf = await generatePartnerPayoutPdf(scope, id, actorUserId, 'statement');
    return reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="${pdf.filename}"`)
      .send(pdf.buffer);
  });
}
