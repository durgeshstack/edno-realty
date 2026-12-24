import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  getPartnerActivityFeed,
  getPartnerLeadFunnel,
  getPartnerMappedCities,
  getPartnerReferralCode,
  getPartnerSummary,
  getPartnerTopProjects,
  resolvePartnerScope,
  validatePartnerDateRange,
} from './partner-dashboard.service.js';

const querySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  bypass_cache: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
});

export async function partnerDashboardRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('partner')];

  app.get('/summary', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const q = parseOrThrow(querySchema, request.query ?? {});
    const { from, to } = validatePartnerDateRange(q.from, q.to);
    return sendSuccess(
      reply,
      await getPartnerSummary(scope, from, to, q.bypass_cache),
      'Partner dashboard summary retrieved',
    );
  });

  app.get('/lead-funnel', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const q = parseOrThrow(querySchema, request.query ?? {});
    const { from, to } = validatePartnerDateRange(q.from, q.to);
    return sendSuccess(
      reply,
      await getPartnerLeadFunnel(scope, from, to, q.bypass_cache),
      'Partner lead funnel retrieved',
    );
  });

  app.get('/top-projects', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const q = parseOrThrow(querySchema, request.query ?? {});
    const { from, to } = validatePartnerDateRange(q.from, q.to);
    return sendSuccess(
      reply,
      await getPartnerTopProjects(scope, from, to, q.bypass_cache),
      'Partner top projects retrieved',
    );
  });

  app.get('/mapped-cities', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const q = parseOrThrow(querySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await getPartnerMappedCities(scope, q.bypass_cache),
      'Partner mapped cities retrieved',
    );
  });

  app.get('/referral-code', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const q = parseOrThrow(querySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await getPartnerReferralCode(scope, q.bypass_cache),
      'Partner referral code retrieved',
    );
  });

  app.get('/activity-feed', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const q = parseOrThrow(querySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await getPartnerActivityFeed(scope, q.bypass_cache),
      'Partner activity feed retrieved',
    );
  });
}
