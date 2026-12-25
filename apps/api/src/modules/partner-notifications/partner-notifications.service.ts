import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import { ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import type { PartnerScope } from '../partner-dashboard/partner-dashboard.service.js';

export const PARTNER_NOTIFICATION_TYPES = [
  { value: 'lead_submitted', label: 'Lead Submitted', category: 'leads' },
  { value: 'lead_status_changed', label: 'Lead Status Changed', category: 'leads' },
  { value: 'lead_duplicate_flagged', label: 'Duplicate Lead', category: 'leads' },
  { value: 'lead_duplicate_resolved', label: 'Duplicate Resolved', category: 'leads' },
  { value: 'booking_created', label: 'Booking Created', category: 'bookings' },
  { value: 'booking_confirmed', label: 'Booking Confirmed', category: 'bookings' },
  { value: 'booking_cancelled', label: 'Booking Cancelled', category: 'bookings' },
  { value: 'commission_earned', label: 'Commission Earned', category: 'commission' },
  { value: 'clawback_created', label: 'Clawback Applied', category: 'commission' },
  { value: 'payout_status_changed', label: 'Payout Update', category: 'payouts' },
  { value: 'kyc_status_changed', label: 'KYC Status', category: 'profile' },
  { value: 'bank_verification_status', label: 'Bank Verification', category: 'profile' },
  { value: 'profile_change_required', label: 'Profile Update Required', category: 'profile' },
] as const;

export const NOTIFICATION_CATEGORY_TYPES: Record<string, string[]> = {
  leads: [
    'lead_submitted',
    'lead_status_changed',
    'lead_duplicate_flagged',
    'lead_duplicate_resolved',
  ],
  bookings: ['booking_created', 'booking_confirmed', 'booking_cancelled'],
  commission: ['commission_earned', 'clawback_created'],
  payouts: ['payout_status_changed'],
  profile: ['kyc_status_changed', 'bank_verification_status', 'profile_change_required'],
};

const TYPE_LABEL_MAP = new Map<string, string>(
  PARTNER_NOTIFICATION_TYPES.map((t) => [t.value, t.label]),
);

export function mapNotificationTypeDisplay(type: string): string {
  return TYPE_LABEL_MAP.get(type) ?? type.replace(/_/g, ' ');
}

export function formatNotificationBadge(count: number): string {
  if (count > 99) return '99+';
  return String(Math.max(0, count));
}

export function computeNotificationLink(
  type: string,
  referenceType: string | null | undefined,
  referenceId: number | null | undefined,
): string {
  if (referenceType === 'lead' && referenceId) return `/partner/leads/${referenceId}`;
  if (referenceType === 'booking' && referenceId) return `/partner/bookings/${referenceId}`;
  if (referenceType === 'partner_commission' && referenceId) {
    return `/partner/commissions/${referenceId}`;
  }
  if (referenceType === 'commission_clawback' && referenceId) {
    return `/partner/commissions`;
  }
  if (referenceType === 'partner_payout' && referenceId) {
    return `/partner/payouts/${referenceId}`;
  }
  if (type === 'kyc_status_changed') {
    return '/partner/profile#kyc';
  }
  if (type === 'bank_verification_status') {
    return '/partner/profile#bank';
  }
  if (type === 'profile_change_required') {
    return '/partner/profile';
  }
  return '/partner/notifications';
}

function toIso(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

export async function resolvePartnerNotificationUserId(
  scope: PartnerScope,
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

function formatNotificationRow(r: Record<string, unknown>) {
  const type = String(r.type);
  const refType = r.reference_type ? String(r.reference_type) : null;
  const refId = r.reference_id ? Number(r.reference_id) : null;
  return {
    id: Number(r.id),
    type,
    type_display: mapNotificationTypeDisplay(type),
    title: String(r.title),
    message: r.message ? String(r.message) : null,
    reference_type: refType,
    reference_id: refId,
    link: computeNotificationLink(type, refType, refId),
    is_read: Boolean(r.is_read),
    read_at: toIso(r.read_at),
    created_at: toIso(r.created_at) ?? new Date().toISOString(),
  };
}

export async function listPartnerNotifications(
  userId: number,
  query: {
    search?: string;
    type?: string;
    category?: string;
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
      const types = NOTIFICATION_CATEGORY_TYPES[query.category];
      if (types && types.length > 0) {
        q = q.whereIn('type', types);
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

  const rows = await apply(base.clone())
    .select('id', 'type', 'title', 'message', 'reference_type', 'reference_id', 'is_read', 'read_at', 'created_at')
    .orderBy('created_at', query.sort_order)
    .orderBy('id', query.sort_order)
    .limit(query.limit)
    .offset(offset);

  return {
    data: rows.map((r: Record<string, unknown>) => formatNotificationRow(r)),
    pagination: {
      current_page: query.page,
      per_page: query.limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / query.limit)),
    },
    filters: {
      type: query.type ?? 'all',
      category: query.category ?? 'all',
      read_status: query.read_status ?? 'all',
    },
  };
}

export async function getRecentPartnerNotifications(userId: number) {
  const [rows, unreadRow, totalRow] = await Promise.all([
    db('notifications')
      .where({ user_id: userId })
      .select('id', 'type', 'title', 'message', 'reference_type', 'reference_id', 'is_read', 'read_at', 'created_at')
      .orderBy('created_at', 'desc')
      .orderBy('id', 'desc')
      .limit(5),
    db('notifications').where({ user_id: userId, is_read: false }).count('* as cnt').first(),
    db('notifications').where({ user_id: userId }).count('* as cnt').first(),
  ]);

  return {
    notifications: rows.map((r: Record<string, unknown>) => formatNotificationRow(r)),
    unread_count: Number(unreadRow?.cnt ?? 0),
    total: Number(totalRow?.cnt ?? 0),
  };
}

export async function getPartnerUnreadNotificationCount(userId: number) {
  const row = await db('notifications')
    .where({ user_id: userId, is_read: false })
    .count('* as cnt')
    .first();
  const count = Number(row?.cnt ?? 0);
  return {
    unread_count: count,
    badge_display: formatNotificationBadge(count),
  };
}

async function fetchOwnedNotificationOrThrow(userId: number, notificationId: number) {
  const row = await db('notifications').where({ id: notificationId }).first();
  if (!row) {
    throw new NotFoundError('Notification not found.');
  }
  if (Number(row.user_id) !== userId) {
    throw new ForbiddenError("You don't have access to this notification.");
  }
  return row;
}

export async function getPartnerNotificationDetail(userId: number, notificationId: number) {
  const row = await fetchOwnedNotificationOrThrow(userId, notificationId);
  if (!row.is_read) {
    const now = new Date();
    await db('notifications').where({ id: notificationId }).update({ is_read: true, read_at: now });
    row.is_read = true;
    row.read_at = now;
  }
  return formatNotificationRow(row);
}

export async function markPartnerNotificationRead(userId: number, notificationId: number) {
  const row = await fetchOwnedNotificationOrThrow(userId, notificationId);
  const now = row.read_at ? row.read_at : new Date();
  if (!row.is_read) {
    await db('notifications').where({ id: notificationId }).update({ is_read: true, read_at: now });
  }
  const { unread_count } = await getPartnerUnreadNotificationCount(userId);
  return {
    id: notificationId,
    is_read: true,
    read_at: toIso(now),
    unread_count,
  };
}

export async function markPartnerNotificationUnread(userId: number, notificationId: number) {
  await fetchOwnedNotificationOrThrow(userId, notificationId);
  await db('notifications').where({ id: notificationId }).update({ is_read: false, read_at: null });
  const { unread_count } = await getPartnerUnreadNotificationCount(userId);
  return {
    id: notificationId,
    is_read: false,
    read_at: null,
    unread_count,
  };
}

export async function markAllPartnerNotificationsRead(userId: number) {
  const now = new Date();
  const markedCount = await db('notifications')
    .where({ user_id: userId, is_read: false })
    .update({ is_read: true, read_at: now });

  return {
    marked_count: markedCount,
    unread_count: 0,
    message: 'All notifications marked as read.',
  };
}

export function getPartnerNotificationFilters() {
  return {
    types: PARTNER_NOTIFICATION_TYPES,
    categories: [
      { value: 'leads', label: 'Leads' },
      { value: 'bookings', label: 'Bookings' },
      { value: 'commission', label: 'Commission' },
      { value: 'payouts', label: 'Payouts' },
      { value: 'profile', label: 'Profile' },
    ],
    read_statuses: [
      { value: 'all', label: 'All' },
      { value: 'unread', label: 'Unread' },
      { value: 'read', label: 'Read' },
    ],
  };
}

export async function cleanupExpiredNotifications(expireDays = 90): Promise<number> {
  const cutoff = new Date(Date.now() - expireDays * 24 * 60 * 60 * 1000);
  return db('notifications').where('created_at', '<', cutoff).del();
}
