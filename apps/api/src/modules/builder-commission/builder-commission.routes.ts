import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { listBuilderCommissionQuerySchema } from './builder-commission.schema.js';
import {
  exportBuilderCommissions,
  getBuilderCommissionByBooking,
  getBuilderCommissionDetail,
  getBuilderCommissionFilters,
  getBuilderCommissionSummary,
  listBuilderCommissions,
  resolveBuilderScope,
} from './builder-commission.service.js';

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const bookingIdParamSchema = z.object({
  bookingId: z.coerce.number().int().positive(),
});

export async function builderCommissionRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);
  app.addHook('preHandler', requireRoles('builder'));

  app.get('/summary', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const data = await getBuilderCommissionSummary(scope);
    return sendSuccess(reply, data);
  });

  app.get('/filters', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const data = await getBuilderCommissionFilters(scope);
    return sendSuccess(reply, data);
  });

  app.get('/export', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const query = parseOrThrow(listBuilderCommissionQuerySchema, request.query);
    const exported = await exportBuilderCommissions(scope, query, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });
    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="${exported.filename}"`)
      .send(exported.content);
  });

  app.get('/booking/:bookingId', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { bookingId } = parseOrThrow(bookingIdParamSchema, request.params);
    const data = await getBuilderCommissionByBooking(scope, bookingId);
    return sendSuccess(reply, data);
  });

  app.get('/', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const query = parseOrThrow(listBuilderCommissionQuerySchema, request.query);
    const data = await listBuilderCommissions(scope, query);
    return sendSuccess(reply, data);
  });

  app.get('/:id', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await getBuilderCommissionDetail(scope, id);
    return sendSuccess(reply, data);
  });
}
