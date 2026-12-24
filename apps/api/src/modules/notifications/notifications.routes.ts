import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db } from '../../core/database/index.js';
import { NotFoundError } from '../../core/errors/index.js';
import type { NotificationRecipientType } from '../../core/notifications/index.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const listNotificationsQuerySchema = z.object({
  unread_only: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(15),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

function resolveRecipient(authUser: { sub: string; role: string }): {
  recipientType: NotificationRecipientType;
  recipientId: number;
} {
  const recipientId = Number(authUser.sub);
  if (authUser.role === 'builder') {
    return { recipientType: 'builder', recipientId };
  }
  if (authUser.role === 'partner') {
    return { recipientType: 'partner', recipientId };
  }
  return { recipientType: 'user', recipientId };
}

function scopeWhere(
  qb: ReturnType<typeof db>,
  recipientType: NotificationRecipientType,
  recipientId: number,
) {
  if (recipientType === 'user') {
    return qb.where((inner) => {
      inner
        .where({ recipient_type: 'user', recipient_id: recipientId })
        .orWhere((legacy) => {
          legacy.where('user_id', recipientId).whereNull('recipient_id');
        });
    });
  }
  return qb.where({ recipient_type: recipientType, recipient_id: recipientId });
}

function formatRow(r: Record<string, unknown>) {
  const data =
    r.data && typeof r.data === 'object' ? (r.data as Record<string, unknown>) : {};
  return {
    id: Number(r.id),
    type: String(r.type),
    title: String(r.title),
    message: r.message ? String(r.message) : '',
    reference_type: r.reference_type ? String(r.reference_type) : null,
    reference_id: r.reference_id !== null && r.reference_id !== undefined ? Number(r.reference_id) : null,
    link: typeof data.link === 'string' ? data.link : null,
    data,
    is_read: Boolean(r.is_read),
    read_at: r.read_at instanceof Date ? r.read_at.toISOString() : r.read_at ? String(r.read_at) : null,
    created_at:
      r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  };
}

export async function notificationsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  app.get('/', async (request, reply) => {
    const { recipientType, recipientId } = resolveRecipient(request.authUser!);
    const query = parseOrThrow(listNotificationsQuerySchema, request.query);
    const offset = (query.page - 1) * query.limit;

    const listQb = scopeWhere(db('notifications'), recipientType, recipientId)
      .where('channel', 'in_app');
    if (query.unread_only) {
      listQb.where('is_read', false);
    }

    const unreadQb = scopeWhere(db('notifications'), recipientType, recipientId)
      .where('channel', 'in_app')
      .where('is_read', false);

    const [rows, totalRow, unreadRow] = (await Promise.all([
      listQb.clone().orderBy('created_at', 'desc').limit(query.limit).offset(offset),
      listQb.clone().count('* as cnt').first(),
      unreadQb.count('* as cnt').first(),
    ])) as [Array<Record<string, unknown>>, { cnt?: unknown } | undefined, { cnt?: unknown } | undefined];

    const total = Number(totalRow?.cnt ?? 0);
    const unreadCount = Number(unreadRow?.cnt ?? 0);

    return sendSuccess(reply, {
      notifications: (rows as Array<Record<string, unknown>>).map(formatRow),
      unread_count: unreadCount,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit)),
      },
    });
  });

  app.get('/unread-count', async (request, reply) => {
    const { recipientType, recipientId } = resolveRecipient(request.authUser!);
    const row = (await scopeWhere(db('notifications'), recipientType, recipientId)
      .where('channel', 'in_app')
      .where('is_read', false)
      .count('* as cnt')
      .first()) as { cnt?: unknown } | undefined;

    return sendSuccess(reply, { unread_count: Number(row?.cnt ?? 0) });
  });

  app.patch('/:id/read', async (request, reply) => {
    const { recipientType, recipientId } = resolveRecipient(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);

    const existing = await scopeWhere(db('notifications'), recipientType, recipientId)
      .where({ id })
      .first();

    if (!existing) {
      throw new NotFoundError('Notification not found.');
    }

    if (!existing.is_read) {
      await db('notifications').where({ id }).update({
        is_read: true,
        read_at: new Date(),
      });
    }

    return sendSuccess(reply, { id, is_read: true });
  });

  app.post('/read-all', async (request, reply) => {
    const { recipientType, recipientId } = resolveRecipient(request.authUser!);
    const updated = await scopeWhere(db('notifications'), recipientType, recipientId)
      .where('channel', 'in_app')
      .where('is_read', false)
      .update({
        is_read: true,
        read_at: new Date(),
      });

    return sendSuccess(reply, { marked_count: Number(updated) });
  });
}
