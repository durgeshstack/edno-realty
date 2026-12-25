import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import { ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import type { BuilderScope } from '../builder-dashboard/builder-dashboard.service.js';

export type BuilderNotificationPriority = 'urgent' | 'high' | 'medium' | 'normal';

export const BUILDER_NOTIFICATION_TYPES = [
  {
    value: 'booking_confirmation_needed',
    label: 'Booking Confirmation Needed',
    category: 'bookings',
    priority: 'urgent' as BuilderNotificationPriority,
  },
  {
    value: 'booking_confirmed',
    label: 'Booking Confirmed',
    category: 'bookings',
    priority: 'normal' as BuilderNotificationPriority,
  },
  {
    value: 'booking_rejected',
    label: 'Booking Rejected',
    category: 'bookings',
    priority: 'high' as BuilderNotificationPriority,
  },
  {
    value: 'booking_cancelled',
    label: 'Booking Cancelled',
    category: 'bookings',
    priority: 'medium' as BuilderNotificationPriority,
  },
  {
    value: 'booking_auto_cancelled',
    label: 'Booking Auto-Cancelled',
    category: 'bookings',
    priority: 'medium' as BuilderNotificationPriority,
  },
  {
    value: 'project_approved',
    label: 'Project Approved',
    category: 'projects',
    priority: 'normal' as BuilderNotificationPriority,
  },
  {
    value: 'project_rejected',
    label: 'Project Rejected',
    category: 'projects',
    priority: 'high' as BuilderNotificationPriority,
  },
  {
    value: 'project_unpublished',
    label: 'Project Unpublished',
    category: 'projects',
    priority: 'medium' as BuilderNotificationPriority,
  },
  {
    value: 'project_archived',
    label: 'Project Archived',
    category: 'projects',
    priority: 'medium' as BuilderNotificationPriority,
  },
  {
    value: 'unit_change_verified',
    label: 'Unit Change Verified',
    category: 'inventory',
    priority: 'normal' as BuilderNotificationPriority,
  },
  {
    value: 'unit_change_rejected',
    label: 'Unit Change Rejected',
    category: 'inventory',
    priority: 'high' as BuilderNotificationPriority,
  },
  {
    value: 'commission_received',
    label: 'Commission Received',
    category: 'commission',
    priority: 'normal' as BuilderNotificationPriority,
  },
  {
    value: 'commission_reversed',
    label: 'Commission Reversed',
    category: 'commission',
    priority: 'high' as BuilderNotificationPriority,
  },
] as const;

export const BUILDER_NOTIFICATION_CATEGORY_TYPES: Record<string, string[]> = {
  bookings: [
    'booking_confirmation_needed',
    'booking_confirmed',
    'booking_rejected',
    'booking_cancelled',
    'booking_auto_cancelled',
  ],
  projects: ['project_approved', 'project_rejected', 'project_unpublished', 'project_archived'],
  inventory: ['unit_change_verified', 'unit_change_rejected'],
  commission: ['commission_received', 'commission_reversed'],
};

export const BUILDER_NOTIFICATION_PRIORITY_TYPES: Record<BuilderNotificationPriority, string[]> = {
  urgent: ['booking_confirmation_needed'],
  high: ['booking_rejected', 'project_rejected', 'unit_change_rejected', 'commission_reversed'],
  medium: ['booking_cancelled', 'booking_auto_cancelled', 'project_unpublished', 'project_archived'],
  normal: ['booking_confirmed', 'project_approved', 'unit_change_verified', 'commission_received'],
};

const TYPE_LABEL_MAP = new Map<string, string>(
  BUILDER_NOTIFICATION_TYPES.map((t) => [t.value, t.label]),
);

const TYPE_PRIORITY_MAP = new Map<string, BuilderNotificationPriority>(
  BUILDER_NOTIFICATION_TYPES.map((t) => [t.value, t.priority]),
);

export function mapBuilderNotificationTypeDisplay(type: string): string {
  return TYPE_LABEL_MAP.get(type) ?? type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function getBuilderNotificationPriority(type: string): BuilderNotificationPriority {
  return TYPE_PRIORITY_MAP.get(type) ?? 'normal';
}

export function formatBuilderNotificationBadge(count: number): string {
  if (count > 99) return '99+';
  return String(Math.max(0, count));
}

export function computeBuilderNotificationLink(
  type: string,
  referenceType: string | null | undefined,
  referenceId: number | null | undefined,
): string {
  if (referenceType === 'booking' && referenceId) return `/builder/bookings/${referenceId}`;
  if (referenceType === 'project' && referenceId) return `/builder/projects/${referenceId}`;
  if (referenceType === 'unit' && referenceId) return `/builder/inventory/units/${referenceId}`;
  if (
    (referenceType === 'builder_commission' || referenceType === 'commission') &&
    referenceId
  ) {
    return `/builder/commissions/${referenceId}`;
  }
  if (type.startsWith('booking_')) return '/builder/bookings';
  if (type.startsWith('project_')) return '/builder/projects';
  if (type.startsWith('unit_')) return '/builder/inventory';
  if (type.startsWith('commission_')) return '/builder/commissions';
  return '/builder/notifications';
}

function toIso(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function computeCountdown(deadlineRaw: unknown): {
  deadline: string;
  days_remaining: number;
  hours_remaining: number;
} | null {
  const deadlineIso = toIso(deadlineRaw);
  if (!deadlineIso) return null;
  const diffMs = Date.parse(deadlineIso) - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return {
      deadline: deadlineIso,
      days_remaining: 0,
      hours_remaining: 0,
    };
  }
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  return {
    deadline: deadlineIso,
    days_remaining: Math.floor(totalHours / 24),
    hours_remaining: totalHours % 24,
  };
}

export async function resolveBuilderNotificationUserId(
  scope: BuilderScope,
  authSub: string,
): Promise<number> {
  const numericSub = Number(authSub);
  if (Number.isInteger(numericSub) && numericSub > 0) {
    const userExists = await db('users').where({ id: numericSub }).select('id').first();
    if (userExists) return Number(userExists.id);
  }
  if (scope.email) {
    const byEmail = await db('users')
      .whereRaw('LOWER(email) = ?', [scope.email.toLowerCase()])
      .select('id')
      .first();
    if (byEmail) return Number(byEmail.id);
  }
  return Number.isInteger(numericSub) && numericSub > 0 ? numericSub : scope.id;
}

async function fetchBookingDeadlines(
  builderId: number,
  rows: Array<Record<string, unknown>>,
): Promise<Map<number, unknown>> {
  const bookingIds = rows
    .filter(
      (r) =>
        String(r.type) === 'booking_confirmation_needed' &&
        String(r.reference_type ?? '') === 'booking' &&
        Number(r.reference_id) > 0,
    )
    .map((r) => Number(r.reference_id));

  const map = new Map<number, unknown>();
  if (bookingIds.length === 0) return map;

  const uniqueIds = Array.from(new Set(bookingIds));
  const bookingRows = await db('bookings as b')
    .join('projects as p', 'p.id', 'b.project_id')
    .whereIn('b.id', uniqueIds)
    .where('p.builder_id', builderId)
    .where('b.status', 'pending')
    .select('b.id', 'b.builder_action_deadline');

  for (const b of bookingRows) {
    map.set(Number(b.id), b.builder_action_deadline);
  }
  return map;
}

function formatBuilderNotificationRow(
  r: Record<string, unknown>,
  deadlines: Map<number, unknown>,
) {
  const type = String(r.type);
  const refType = r.reference_type ? String(r.reference_type) : null;
  const refId = r.reference_id ? Number(r.reference_id) : null;
  const priority = getBuilderNotificationPriority(type);
  const countdown =
    type === 'booking_confirmation_needed' && refType === 'booking' && refId
      ? computeCountdown(deadlines.get(refId))
      : null;

  return {
    id: Number(r.id),
    type,
    type_display: mapBuilderNotificationTypeDisplay(type),
    title: String(r.title),
    message: r.message ? String(r.message) : null,
    reference_type: refType,
    reference_id: refId,
    link: computeBuilderNotificationLink(type, refType, refId),
    priority,
    countdown,
    is_read: Boolean(r.is_read),
    read_at: toIso(r.read_at),
    created_at: toIso(r.created_at) ?? new Date().toISOString(),
  };
}

export async function getBuilderUnreadNotificationCounts(userId: number) {
  const urgentTypes = BUILDER_NOTIFICATION_PRIORITY_TYPES.urgent;
  const [unreadRow, urgentRow] = await Promise.all([
    db('notifications').where({ user_id: userId, is_read: false }).count('* as cnt').first(),
    db('notifications')
      .where({ user_id: userId, is_read: false })
      .whereIn('type', urgentTypes)
      .count('* as cnt')
      .first(),
  ]);
  const unreadCount = Number(unreadRow?.cnt ?? 0);
  const urgentUnreadCount = Number(urgentRow?.cnt ?? 0);
  return {
    unread_count: unreadCount,
    urgent_unread_count: urgentUnreadCount,
    badge_display: formatBuilderNotificationBadge(unreadCount),
  };
}

export async function listBuilderNotifications(
  builderId: number,
  userId: number,
  query: {
    search?: string;
    type?: string;
    category?: string;
    priority?: string;
    read_status?: string;
    date_from?: string;
    date_to?: string;
    page: number;
    limit: number;
    sort_order: 'asc' | 'desc';
  },
) {
  const offset = (query.page - 1) * query.limit;
  const base = db('notifications').where({ user_id: userId });

  const apply = (qb: Knex.QueryBuilder) => {
    let q = qb;
    if (query.type && query.type !== 'all') {
      q = q.where('type', query.type);
    }
    if (query.category && query.category !== 'all') {
      const types = BUILDER_NOTIFICATION_CATEGORY_TYPES[query.category];
      if (types && types.length > 0) {
        q = q.whereIn('type', types);
      }
    }
    if (query.priority && query.priority !== 'all') {
      const pTypes = BUILDER_NOTIFICATION_PRIORITY_TYPES[query.priority as BuilderNotificationPriority];
      if (pTypes && pTypes.length > 0) {
        q = q.whereIn('type', pTypes);
      }
    }
    if (query.read_status === 'read') {
      q = q.where('is_read', true);
    } else if (query.read_status === 'unread') {
      q = q.where('is_read', false);
    }
    if (query.date_from) {
      q = q.where('created_at', '>=', `${query.date_from}T00:00:00Z`);
    }
    if (query.date_to) {
      q = q.where('created_at', '<=', `${query.date_to}T23:59:59Z`);
    }
    if (query.search?.trim()) {
      const safe = `%${query.search.trim()}%`;
      q = q.where((sub) => {
        sub.whereILike('title', safe).orWhereILike('message', safe);
      });
    }
    return q;
  };

  const countRow = await apply(base.clone()).count('* as cnt').first();
  const total = Number(countRow?.cnt ?? 0);

  const rows = (await apply(base.clone())
    .select(
      'id',
      'type',
      'title',
      'message',
      'reference_type',
      'reference_id',
      'is_read',
      'read_at',
      'created_at',
    )
    .orderBy('created_at', query.sort_order)
    .orderBy('id', query.sort_order)
    .limit(query.limit)
    .offset(offset)) as Array<Record<string, unknown>>;

  const deadlines = await fetchBookingDeadlines(builderId, rows);

  return {
    data: rows.map((r) => formatBuilderNotificationRow(r, deadlines)),
    pagination: {
      current_page: query.page,
      per_page: query.limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / query.limit)),
    },
    filters: {
      type: query.type ?? 'all',
      category: query.category ?? 'all',
      priority: query.priority ?? 'all',
      read_status: query.read_status ?? 'all',
    },
  };
}

export async function getRecentBuilderNotifications(builderId: number, userId: number) {
  const [rows, counts, totalRow] = await Promise.all([
    db('notifications')
      .where({ user_id: userId })
      .select(
        'id',
        'type',
        'title',
        'message',
        'reference_type',
        'reference_id',
        'is_read',
        'read_at',
        'created_at',
      )
      .orderBy('created_at', 'desc')
      .orderBy('id', 'desc')
      .limit(5),
    getBuilderUnreadNotificationCounts(userId),
    db('notifications').where({ user_id: userId }).count('* as cnt').first(),
  ]);

  const typedRows = rows as Array<Record<string, unknown>>;
  const deadlines = await fetchBookingDeadlines(builderId, typedRows);

  return {
    notifications: typedRows.map((r) => formatBuilderNotificationRow(r, deadlines)),
    unread_count: counts.unread_count,
    urgent_unread_count: counts.urgent_unread_count,
    total: Number(totalRow?.cnt ?? 0),
  };
}

async function fetchOwnedBuilderNotificationOrThrow(userId: number, notificationId: number) {
  const row = await db('notifications').where({ id: notificationId }).first();
  if (!row) {
    throw new NotFoundError('Notification not found.');
  }
  if (Number(row.user_id) !== userId) {
    throw new ForbiddenError("You don't have access to this notification.");
  }
  return row as Record<string, unknown>;
}

export async function getBuilderNotificationDetail(
  builderId: number,
  userId: number,
  notificationId: number,
) {
  const row = await fetchOwnedBuilderNotificationOrThrow(userId, notificationId);
  if (!row.is_read) {
    const now = new Date();
    await db('notifications').where({ id: notificationId }).update({ is_read: true, read_at: now });
    row.is_read = true;
    row.read_at = now;
  }
  const deadlines = await fetchBookingDeadlines(builderId, [row]);
  return formatBuilderNotificationRow(row, deadlines);
}

export async function markBuilderNotificationRead(userId: number, notificationId: number) {
  const row = await fetchOwnedBuilderNotificationOrThrow(userId, notificationId);
  const now = row.read_at ? row.read_at : new Date();
  if (!row.is_read) {
    await db('notifications').where({ id: notificationId }).update({ is_read: true, read_at: now });
  }
  const counts = await getBuilderUnreadNotificationCounts(userId);
  return {
    id: notificationId,
    is_read: true,
    read_at: toIso(now),
    unread_count: counts.unread_count,
    urgent_unread_count: counts.urgent_unread_count,
  };
}

export async function markBuilderNotificationUnread(userId: number, notificationId: number) {
  await fetchOwnedBuilderNotificationOrThrow(userId, notificationId);
  await db('notifications').where({ id: notificationId }).update({ is_read: false, read_at: null });
  const counts = await getBuilderUnreadNotificationCounts(userId);
  return {
    id: notificationId,
    is_read: false,
    read_at: null,
    unread_count: counts.unread_count,
    urgent_unread_count: counts.urgent_unread_count,
  };
}

export async function markAllBuilderNotificationsRead(userId: number) {
  const now = new Date();
  const markedCount = await db('notifications')
    .where({ user_id: userId, is_read: false })
    .update({ is_read: true, read_at: now });

  return {
    marked_count: markedCount,
    unread_count: 0,
    urgent_unread_count: 0,
    message: 'All notifications marked as read.',
  };
}

export function getBuilderNotificationFilters() {
  return {
    types: BUILDER_NOTIFICATION_TYPES,
    categories: [
      { value: 'bookings', label: 'Bookings' },
      { value: 'projects', label: 'Projects' },
      { value: 'inventory', label: 'Inventory' },
      { value: 'commission', label: 'Commission' },
    ],
    priorities: [
      { value: 'urgent', label: 'Urgent' },
      { value: 'high', label: 'High' },
      { value: 'medium', label: 'Medium' },
      { value: 'normal', label: 'Normal' },
    ],
    read_statuses: [
      { value: 'all', label: 'All' },
      { value: 'unread', label: 'Unread' },
      { value: 'read', label: 'Read' },
    ],
  };
}
