import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { resolvePartnerScope } from '../partner-dashboard/partner-dashboard.service.js';
import {
  getPartnerNotificationDetail,
  getPartnerNotificationFilters,
  getPartnerUnreadNotificationCount,
  getRecentPartnerNotifications,
  listPartnerNotifications,
  markAllPartnerNotificationsRead,
  markPartnerNotificationRead,
  markPartnerNotificationUnread,
  resolvePartnerNotificationUserId,
} from './partner-notifications.service.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

const listQuerySchema = z.object({
  search: z.string().trim().optional(),
  type: z.string().trim().optional(),
  category: z.string().trim().optional(),
  read_status: z.enum(['all', 'read', 'unread']).default('all'),
  date_from: z.string().trim().optional(),
  date_to: z.string().trim().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
});

export async function partnerNotificationsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('partner')];

  app.get('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const userId = await resolvePartnerNotificationUserId(scope, request.authUser!.sub);
    const q = parseOrThrow(listQuerySchema, request.query ?? {});
    return sendSuccess(reply, await listPartnerNotifications(userId, q), 'Partner notifications retrieved');
  });

  app.get('/recent', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const userId = await resolvePartnerNotificationUserId(scope, request.authUser!.sub);
    return sendSuccess(reply, await getRecentPartnerNotifications(userId), 'Recent notifications retrieved');
  });

  app.get('/unread-count', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const userId = await resolvePartnerNotificationUserId(scope, request.authUser!.sub);
    return sendSuccess(reply, await getPartnerUnreadNotificationCount(userId), 'Unread count retrieved');
  });

  app.get('/filters', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    await resolvePartnerScope(request.authUser!);
    return sendSuccess(reply, getPartnerNotificationFilters(), 'Notification filters retrieved');
  });

  app.post('/mark-all-read', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const userId = await resolvePartnerNotificationUserId(scope, request.authUser!.sub);
    return sendSuccess(reply, await markAllPartnerNotificationsRead(userId), 'All notifications marked as read');
  });

  app.get('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const userId = await resolvePartnerNotificationUserId(scope, request.authUser!.sub);
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(reply, await getPartnerNotificationDetail(userId, id), 'Notification detail retrieved');
  });

  app.patch('/:id/read', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const userId = await resolvePartnerNotificationUserId(scope, request.authUser!.sub);
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(reply, await markPartnerNotificationRead(userId, id), 'Notification marked as read');
  });

  app.patch('/:id/unread', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const userId = await resolvePartnerNotificationUserId(scope, request.authUser!.sub);
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(reply, await markPartnerNotificationUnread(userId, id), 'Notification marked as unread');
  });
}
