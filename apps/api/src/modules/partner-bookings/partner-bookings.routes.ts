import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { resolvePartnerScope } from '../partner-dashboard/partner-dashboard.service.js';
import {
  getPartnerBookingDetail,
  getPartnerBookingFilters,
  getPartnerBookingStats,
  getPartnerBookingTimeline,
  listPartnerBookings,
} from './partner-bookings.service.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

const listQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.string().trim().optional(),
  project_id: z.coerce.number().int().positive().optional(),
  commission_status: z.string().trim().optional(),
  date_from: z.string().trim().optional(),
  date_to: z.string().trim().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort_by: z.enum(['booking_date', 'total_value', 'commission_amount']).default('booking_date'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
});

export async function partnerBookingsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('partner')];

  app.get('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const q = parseOrThrow(listQuerySchema, request.query ?? {});
    return sendSuccess(reply, await listPartnerBookings(scope, q), 'Partner bookings retrieved');
  });

  app.get('/filters', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    return sendSuccess(reply, await getPartnerBookingFilters(scope), 'Partner booking filters retrieved');
  });

  app.get('/stats', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    return sendSuccess(reply, await getPartnerBookingStats(scope), 'Partner booking stats retrieved');
  });

  app.get('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(reply, await getPartnerBookingDetail(scope, id), 'Partner booking detail retrieved');
  });

  app.get('/:id/timeline', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(reply, await getPartnerBookingTimeline(scope, id), 'Partner booking timeline retrieved');
  });
}
