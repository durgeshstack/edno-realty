import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { HTTP_STATUS } from '@real-estate/shared';
import { BadRequestError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  bulkPriceChangeSchema,
  listBuilderInventoryQuerySchema,
  listChangeRequestsQuerySchema,
  newUnitProposalSchema,
  priceChangeSchema,
  removalRequestSchema,
  statusChangeSchema,
} from './builder-inventory.schema.js';
import {
  cancelBuilderChangeRequest,
  getBuilderChangeRequestDetail,
  getBuilderInventoryFilters,
  getBuilderInventoryStats,
  getBuilderUnitDetail,
  listBuilderChangeRequests,
  listBuilderInventory,
  proposeBulkPriceChange,
  proposeNewUnit,
  proposeUnitPriceChange,
  proposeUnitRemoval,
  proposeUnitStatusChange,
  resolveBuilderScope,
} from './builder-inventory.service.js';

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export async function builderInventoryRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);
  app.addHook('preHandler', requireRoles('builder'));

  app.get('/', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const query = parseOrThrow(listBuilderInventoryQuerySchema, request.query);
    const data = await listBuilderInventory(scope, query);
    return sendSuccess(reply, data);
  });

  app.get('/filters', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const data = await getBuilderInventoryFilters(scope);
    return sendSuccess(reply, data);
  });

  app.get('/stats', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const data = await getBuilderInventoryStats(scope);
    return sendSuccess(reply, data);
  });

  app.get('/units/:id', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await getBuilderUnitDetail(scope, id);
    return sendSuccess(reply, data);
  });

  app.patch('/units/:id', async (request) => {
    await resolveBuilderScope(request.authUser!);
    throw new BadRequestError('Structural fields locked. Remove and add new unit instead.');
  });

  app.post('/units/:id/price-change', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const body = parseOrThrow(priceChangeSchema, request.body);
    const data = await proposeUnitPriceChange(scope, id, body, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });
    return sendSuccess(reply, data, undefined, HTTP_STATUS.CREATED);
  });

  app.post('/units/:id/status-change', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const body = parseOrThrow(statusChangeSchema, request.body);
    const data = await proposeUnitStatusChange(scope, id, body, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });
    return sendSuccess(reply, data, undefined, HTTP_STATUS.CREATED);
  });

  app.post('/units/:id/removal-request', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const body = parseOrThrow(removalRequestSchema, request.body ?? {});
    const data = await proposeUnitRemoval(scope, id, body, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });
    return sendSuccess(reply, data, undefined, HTTP_STATUS.CREATED);
  });

  app.post('/new-unit', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const body = parseOrThrow(newUnitProposalSchema, request.body);
    const data = await proposeNewUnit(scope, body, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });
    return sendSuccess(reply, data, undefined, HTTP_STATUS.CREATED);
  });

  app.post('/bulk-price-change', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const body = parseOrThrow(bulkPriceChangeSchema, request.body);
    const data = await proposeBulkPriceChange(scope, body, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });
    return sendSuccess(reply, data, undefined, HTTP_STATUS.CREATED);
  });

  app.get('/change-requests', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const query = parseOrThrow(listChangeRequestsQuerySchema, request.query);
    const data = await listBuilderChangeRequests(scope, query);
    return sendSuccess(reply, data);
  });

  app.get('/change-requests/:id', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await getBuilderChangeRequestDetail(scope, id);
    return sendSuccess(reply, data);
  });

  app.post('/change-requests/:id/cancel', async (request, reply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await cancelBuilderChangeRequest(scope, id, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });
    return sendSuccess(reply, data);
  });
}
