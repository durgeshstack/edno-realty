import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  getBuilderActivityFeed,
  getBuilderDashboardSummary,
  getBuilderInventoryStatus,
  getBuilderMappedCities,
  getBuilderPendingBookings,
  getBuilderProjectStatus,
  resolveBuilderScope,
} from './builder-dashboard.service.js';

const summaryQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  bypass_cache: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

const bypassQuerySchema = z.object({
  bypass_cache: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export async function builderDashboardRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('builder')];

  app.get('/summary', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const q = parseOrThrow(summaryQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await getBuilderDashboardSummary(scope, q.from, q.to, q.bypass_cache),
      'Builder dashboard summary retrieved',
    );
  });

  app.get('/pending-bookings', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const q = parseOrThrow(bypassQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await getBuilderPendingBookings(scope, q.bypass_cache),
      'Builder pending bookings retrieved',
    );
  });

  app.get('/project-status', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const q = parseOrThrow(bypassQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await getBuilderProjectStatus(scope, q.bypass_cache),
      'Builder project status retrieved',
    );
  });

  app.get('/inventory-status', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const q = parseOrThrow(bypassQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await getBuilderInventoryStatus(scope, q.bypass_cache),
      'Builder inventory status retrieved',
    );
  });

  app.get('/mapped-cities', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const q = parseOrThrow(bypassQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await getBuilderMappedCities(scope, q.bypass_cache),
      'Builder mapped cities retrieved',
    );
  });

  app.get('/activity-feed', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const q = parseOrThrow(bypassQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await getBuilderActivityFeed(scope, q.bypass_cache),
      'Builder activity feed retrieved',
    );
  });
}
