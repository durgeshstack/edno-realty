import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { resolvePartnerScope } from '../partner-dashboard/partner-dashboard.service.js';
import {
  getPartnerProjectDetail,
  getPartnerProjectFilters,
  getPartnerProjectMedia,
  getPartnerProjectMediaDownload,
  getPartnerProjectStats,
  listPartnerProjectUnits,
  listPartnerProjects,
} from './partner-projects.service.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });
const mediaParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  mediaId: z.coerce.number().int().positive(),
});

const listQuerySchema = z.object({
  search: z.string().trim().optional(),
  city_id: z.coerce.number().int().positive().optional(),
  project_type: z.string().trim().optional(),
  builder_id: z.coerce.number().int().positive().optional(),
  price_min: z.coerce.number().nonnegative().optional(),
  price_max: z.coerce.number().nonnegative().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort_by: z.enum(['published_at', 'name', 'min_price', 'max_price']).default('published_at'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
});

const unitsQuerySchema = z.object({
  unit_type: z.string().trim().optional(),
  min_price: z.coerce.number().nonnegative().optional(),
  max_price: z.coerce.number().nonnegative().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort_by: z.enum(['unit_number', 'price', 'area_sqft']).default('unit_number'),
  sort_order: z.enum(['asc', 'desc']).default('asc'),
});

export async function partnerProjectsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('partner')];

  app.get('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const q = parseOrThrow(listQuerySchema, request.query ?? {});
    return sendSuccess(reply, await listPartnerProjects(scope, q), 'Partner projects retrieved');
  });

  app.get('/filters', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    return sendSuccess(reply, await getPartnerProjectFilters(scope), 'Partner project filters retrieved');
  });

  app.get('/stats', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    return sendSuccess(reply, await getPartnerProjectStats(scope), 'Partner project stats retrieved');
  });

  app.get('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(reply, await getPartnerProjectDetail(scope, id), 'Partner project detail retrieved');
  });

  app.get('/:id/units', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const q = parseOrThrow(unitsQuerySchema, request.query ?? {});
    return sendSuccess(reply, await listPartnerProjectUnits(scope, id, q), 'Available units retrieved');
  });

  app.get('/:id/media', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(reply, await getPartnerProjectMedia(scope, id), 'Project media retrieved');
  });

  app.get('/:id/media/:mediaId/download', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id, mediaId } = parseOrThrow(mediaParamSchema, request.params);
    return sendSuccess(
      reply,
      await getPartnerProjectMediaDownload(scope, id, mediaId),
      'Media download link retrieved',
    );
  });
}
