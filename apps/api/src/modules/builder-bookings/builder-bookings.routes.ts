import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  confirmBuilderBookingSchema,
  listBuilderBookingsQuerySchema,
  rejectBuilderBookingSchema,
} from './builder-bookings.schema.js';
import {
  confirmBuilderBooking,
  exportBuilderBookings,
  getBuilderBookingDetail,
  getBuilderBookingsFilters,
  getBuilderBookingsStats,
  getBuilderBookingTimeline,
  listBuilderBookings,
  rejectBuilderBooking,
  resolveBuilderScope,
} from './builder-bookings.service.js';

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export async function builderBookingsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);
  app.addHook('preHandler', requireRoles('builder'));

  app.get('/', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const query = parseOrThrow(listBuilderBookingsQuerySchema, request.query);
    const data = await listBuilderBookings(scope, query);
    return sendSuccess(reply, data);
  });

  app.get('/filters', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const data = await getBuilderBookingsFilters(scope);
    return sendSuccess(reply, data);
  });

  app.get('/stats', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const data = await getBuilderBookingsStats(scope);
    return sendSuccess(reply, data);
  });

  app.get('/export', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const query = parseOrThrow(listBuilderBookingsQuerySchema, request.query);
    const exported = await exportBuilderBookings(scope, query, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });
    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="${exported.filename}"`)
      .send(exported.content);
  });

  app.get('/:id', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await getBuilderBookingDetail(scope, id);
    return sendSuccess(reply, data);
  });

  app.get('/:id/timeline', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await getBuilderBookingTimeline(scope, id);
    return sendSuccess(reply, data);
  });

  app.post('/:id/confirm', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const body = parseOrThrow(confirmBuilderBookingSchema, request.body ?? {});
    const data = await confirmBuilderBooking(scope, id, body, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });
    return sendSuccess(reply, data);
  });

  app.post('/:id/reject', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const body = parseOrThrow(rejectBuilderBookingSchema, request.body ?? {});
    const data = await rejectBuilderBooking(scope, id, body, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });
    return sendSuccess(reply, data);
  });
}
