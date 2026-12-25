import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { resolveBuilderScope } from '../builder-dashboard/builder-dashboard.service.js';
import {
  getBuilderNotificationDetail,
  getBuilderNotificationFilters,
  getBuilderUnreadNotificationCounts,
  getRecentBuilderNotifications,
  listBuilderNotifications,
  markAllBuilderNotificationsRead,
  markBuilderNotificationRead,
  markBuilderNotificationUnread,
  resolveBuilderNotificationUserId,
} from './builder-notifications.service.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

const listQuerySchema = z.object({
  search: z.string().trim().optional(),
  type: z.string().trim().optional(),
  category: z.string().trim().optional(),
  priority: z.enum(['all', 'urgent', 'high', 'medium', 'normal']).default('all'),
  read_status: z.enum(['all', 'read', 'unread']).default('all'),
  date_from: z.string().trim().optional(),
  date_to: z.string().trim().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
});

export async function builderNotificationsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('builder')];

  app.get('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const userId = await resolveBuilderNotificationUserId(scope, request.authUser!.sub);
    const q = parseOrThrow(listQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await listBuilderNotifications(scope.id, userId, q),
      'Builder notifications retrieved',
    );
  });

  app.get('/recent', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const userId = await resolveBuilderNotificationUserId(scope, request.authUser!.sub);
    return sendSuccess(
      reply,
      await getRecentBuilderNotifications(scope.id, userId),
      'Recent builder notifications retrieved',
    );
  });

  app.get('/unread-count', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const userId = await resolveBuilderNotificationUserId(scope, request.authUser!.sub);
    return sendSuccess(
      reply,
      await getBuilderUnreadNotificationCounts(userId),
      'Builder unread notification count retrieved',
    );
  });

  app.get('/filters', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    await resolveBuilderScope(request.authUser!);
    return sendSuccess(
      reply,
      getBuilderNotificationFilters(),
      'Builder notification filters retrieved',
    );
  });

  app.post('/mark-all-read', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const userId = await resolveBuilderNotificationUserId(scope, request.authUser!.sub);
    return sendSuccess(
      reply,
      await markAllBuilderNotificationsRead(userId),
      'All builder notifications marked as read',
    );
  });

  app.get('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const userId = await resolveBuilderNotificationUserId(scope, request.authUser!.sub);
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(
      reply,
      await getBuilderNotificationDetail(scope.id, userId, id),
      'Builder notification detail retrieved',
    );
  });

  app.patch('/:id/read', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const userId = await resolveBuilderNotificationUserId(scope, request.authUser!.sub);
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(
      reply,
      await markBuilderNotificationRead(userId, id),
      'Builder notification marked as read',
    );
  });

  app.patch('/:id/unread', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveBuilderScope(request.authUser!);
    const userId = await resolveBuilderNotificationUserId(scope, request.authUser!.sub);
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(
      reply,
      await markBuilderNotificationUnread(userId, id),
      'Builder notification marked as unread',
    );
  });
}
