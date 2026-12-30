import { db, withTransaction } from '../../core/database/index.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../core/errors/index.js';
import { notificationService } from '../../core/notifications/index.js';
import { triggerBookingReviewInvites } from '../reviews/reviews.service.js';
import {
  resolveBuilderScope,
  type BuilderScope,
} from '../builder-dashboard/builder-dashboard.service.js';
import type {
  ConfirmBuilderBookingInput,
  ListBuilderBookingsQuery,
  RejectBuilderBookingInput,
} from './builder-bookings.schema.js';

export { resolveBuilderScope };
export type { BuilderScope };

export interface RequestAuditMeta {
  ipAddress?: string;
  userAgent?: string;
}

const STATUS_DISPLAY: Record<string, string> = {
  pending: 'Pending Confirmation',
  builder_confirmed: 'Confirmed — Awaiting Verification',
  crm_verified: 'Under Verification',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  auto_cancelled: 'Auto-Cancelled',
};

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'string' && v) return v;
  return new Date().toISOString();
}

function toDateStr(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'string' && v) return v.slice(0, 10);
  return '';
}

function maskMobile(mobile: string | null | undefined): string {
  const clean = String(mobile ?? '').trim();
  if (clean.length < 6) return clean || '—';
  return `${clean.slice(0, 5)}****${clean.slice(-1)}`;
}

function computeCountdown(deadlineRaw: unknown) {
  if (!deadlineRaw) {
    return {
      deadline: null as string | null,
      days_remaining: null as number | null,
      hours_remaining: null as number | null,
      is_urgent: false,
      is_expired: false,
    };
  }
  const deadlineIso = toIso(deadlineRaw);
  const diffMs = Date.parse(deadlineIso) - Date.now();
  if (diffMs <= 0) {
    return {
      deadline: deadlineIso,
      days_remaining: 0,
      hours_remaining: 0,
      is_urgent: true,
      is_expired: true,
    };
  }
  const totalHours = Math.floor(diffMs / 3600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return {
    deadline: deadlineIso,
    days_remaining: days,
    hours_remaining: hours,
    is_urgent: diffMs < 2 * 86400_000,
    is_expired: false,
  };
}

function formatCustomerName(r: Record<string, unknown>): string {
  const full = `${String(r.customer_first_name ?? '')} ${String(r.customer_last_name ?? '')}`.trim();
  return full || 'Customer';
}

async function getOwnedBooking(builderId: number, bookingId: number) {
  const row = await db('bookings as b')
    .join('projects as p', 'p.id', 'b.project_id')
    .join('customers as c', 'c.id', 'b.customer_id')
    .join('units as u', 'u.id', 'b.unit_id')
    .where('b.id', bookingId)
    .whereNull('p.deleted_at')
    .select(
      'b.*',
      'p.builder_id',
      'p.city_id',
      'p.name as project_name',
      'p.project_code',
      'c.first_name as customer_first_name',
      'c.last_name as customer_last_name',
      'c.mobile as customer_phone',
      'c.email as customer_email',
      'u.unit_number',
      'u.unit_type',
      'u.floor as unit_floor',
      'u.area_sqft as unit_area_sqft',
      'u.price as unit_listed_price',
    )
    .first();

  if (!row) {
    throw new NotFoundError('Booking not found.');
  }
  if (Number(row.builder_id) !== builderId) {
    throw new ForbiddenError('You do not have access to this booking.');
  }
  return row as Record<string, unknown>;
}

function buildFilteredQuery(scope: BuilderScope, query: ListBuilderBookingsQuery) {
  const base = db('bookings as b')
    .join('projects as p', 'p.id', 'b.project_id')
    .join('customers as c', 'c.id', 'b.customer_id')
    .join('units as u', 'u.id', 'b.unit_id')
    .where('p.builder_id', scope.id)
    .whereNull('p.deleted_at');

  if (query.status && query.status !== 'all') {
    base.where('b.status', query.status);
  }
  if (query.pending_only) {
    base.where('b.status', 'pending');
  }
  if (query.project_id && query.project_id !== 'all') {
    const pid = Number(query.project_id);
    if (Number.isInteger(pid) && pid > 0) {
      base.where('b.project_id', pid);
    }
  }
  if (query.from) {
    base.where('b.booking_date', '>=', query.from);
  }
  if (query.to) {
    base.where('b.booking_date', '<=', query.to);
  }
  if (query.search) {
    const pat = `%${query.search}%`;
    base.where((qb) => {
      qb.whereILike('b.booking_code', pat)
        .orWhereILike('c.first_name', pat)
        .orWhereILike('c.last_name', pat)
        .orWhereILike('c.mobile', pat)
        .orWhereILike('u.unit_number', pat);
    });
  }

  return base;
}

export async function listBuilderBookings(
  scope: BuilderScope,
  query: ListBuilderBookingsQuery,
) {
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const offset = (page - 1) * limit;

  const base = buildFilteredQuery(scope, query);

  const listQb = base
    .clone()
    .select(
      'b.id',
      'b.booking_code',
      'b.booking_date',
      'b.booking_amount',
      'b.total_value',
      'b.agreement_value',
      'b.status',
      'b.builder_action_deadline',
      'b.created_at',
      'p.id as project_id',
      'p.name as project_name',
      'c.first_name as customer_first_name',
      'c.last_name as customer_last_name',
      'c.mobile as customer_phone',
      'u.unit_number',
      'u.unit_type',
    );

  if (query.sort === 'deadline') {
    listQb.orderByRaw("CASE WHEN b.status = 'pending' THEN 0 ELSE 1 END ASC, b.builder_action_deadline ASC NULLS LAST");
  } else if (query.sort === 'value') {
    listQb.orderBy('b.total_value', 'desc');
  } else if (query.sort === 'status') {
    listQb.orderBy('b.status', 'asc').orderBy('b.booking_date', 'desc');
  } else {
    listQb.orderBy('b.booking_date', 'desc').orderBy('b.id', 'desc');
  }

  const [countRow, rows] = (await Promise.all([
    base.clone().count('* as cnt').first(),
    listQb.limit(limit).offset(offset),
  ])) as [{ cnt?: unknown } | undefined, Array<Record<string, unknown>>];

  const total = num(countRow?.cnt);
  return {
    bookings: rows.map((r) => {
      const st = String(r.status);
      const countdown = st === 'pending' ? computeCountdown(r.builder_action_deadline) : null;
      return {
        id: Number(r.id),
        booking_code: String(r.booking_code),
        booking_date: toDateStr(r.booking_date),
        booking_amount: num(r.booking_amount),
        total_value: num(r.total_value),
        agreement_value: num(r.agreement_value),
        status: st,
        status_display: STATUS_DISPLAY[st] ?? st,
        customer: {
          name: formatCustomerName(r),
          mobile_masked: maskMobile(r.customer_phone ? String(r.customer_phone) : null),
        },
        project: {
          id: Number(r.project_id),
          name: String(r.project_name),
        },
        unit: {
          unit_number: String(r.unit_number),
          unit_type: String(r.unit_type ?? ''),
        },
        deadline: countdown,
        created_at: toIso(r.created_at),
      };
    }),
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getBuilderBookingsFilters(scope: BuilderScope) {
  const projects = await db('projects')
    .where({ builder_id: scope.id })
    .whereNull('deleted_at')
    .whereIn('status', ['published', 'draft', 'pending_approval'])
    .select('id', 'name')
    .orderBy('name', 'asc');

  return {
    projects: (projects as Array<Record<string, unknown>>).map((p) => ({
      id: Number(p.id),
      name: String(p.name),
    })),
    statuses: Object.entries(STATUS_DISPLAY).map(([value, label]) => ({ value, label })),
  };
}

export async function getBuilderBookingsStats(scope: BuilderScope) {
  const rows = (await db('bookings as b')
    .join('projects as p', 'p.id', 'b.project_id')
    .where('p.builder_id', scope.id)
    .whereNull('p.deleted_at')
    .select('b.status', 'b.total_value', 'b.builder_action_deadline')) as Array<
    Record<string, unknown>
  >;

  const byStatus = {
    pending: 0,
    builder_confirmed: 0,
    crm_verified: 0,
    confirmed: 0,
    rejected: 0,
    cancelled: 0,
    auto_cancelled: 0,
  };

  let urgentPending = 0;
  let totalConfirmedValue = 0;
  const twoDaysFromNow = Date.now() + 2 * 86400_000;

  for (const r of rows) {
    const st = String(r.status);
    if (st in byStatus) {
      byStatus[st as keyof typeof byStatus] += 1;
    }
    if (st === 'pending' && r.builder_action_deadline) {
      if (Date.parse(toIso(r.builder_action_deadline)) < twoDaysFromNow) {
        urgentPending += 1;
      }
    }
    if (st === 'confirmed') {
      totalConfirmedValue += num(r.total_value);
    }
  }

  return {
    builder_id: scope.id,
    total_bookings: rows.length,
    by_status: byStatus,
    pending_confirmations: byStatus.pending,
    urgent_pending: urgentPending,
    total_confirmed_value: totalConfirmedValue,
  };
}

export async function getBuilderBookingTimeline(scope: BuilderScope, bookingId: number) {
  const booking = await getOwnedBooking(scope.id, bookingId);
  const rows = (await db('booking_status_history')
    .where({ booking_id: bookingId })
    .orderBy('created_at', 'asc')) as Array<Record<string, unknown>>;

  const events = rows.map((r) => {
    const st = String(r.to_status);
    const isBuilder = String(r.actor_type) === 'builder';
    return {
      date: toIso(r.created_at),
      status: st,
      display:
        st === 'pending' ? 'Booking Created' : STATUS_DISPLAY[st] ?? st,
      actor_type: isBuilder ? 'builder' : 'company',
      actor_name: isBuilder ? scope.name : 'Company Team',
      notes: isBuilder && r.notes ? String(r.notes) : null,
    };
  });

  if (events.length === 0) {
    events.push({
      date: toIso(booking.created_at),
      status: String(booking.status),
      display: 'Booking Created',
      actor_type: 'company',
      actor_name: 'Company Team',
      notes: null,
    });
  }

  return {
    booking_id: bookingId,
    booking_code: String(booking.booking_code),
    events,
  };
}

export async function getBuilderBookingDetail(scope: BuilderScope, bookingId: number) {
  const b = await getOwnedBooking(scope.id, bookingId);
  const st = String(b.status);

  const [commissionRow, timeline] = await Promise.all([
    db('builder_commissions')
      .where({ booking_id: bookingId, builder_id: scope.id })
      .first(),
    getBuilderBookingTimeline(scope, bookingId),
  ]);

  const comm = commissionRow as Record<string, unknown> | undefined;

  return {
    id: Number(b.id),
    booking_code: String(b.booking_code),
    booking_date: toDateStr(b.booking_date),
    booking_amount: num(b.booking_amount),
    total_value: num(b.total_value),
    agreement_value: num(b.agreement_value),
    status: st,
    status_display: STATUS_DISPLAY[st] ?? st,
    customer: {
      name: formatCustomerName(b),
      mobile: b.customer_phone ? String(b.customer_phone) : '—',
      email: b.customer_email ? String(b.customer_email) : '—',
    },
    project: {
      id: Number(b.project_id),
      name: String(b.project_name),
      project_code: String(b.project_code),
    },
    unit: {
      id: Number(b.unit_id),
      unit_number: String(b.unit_number),
      unit_type: String(b.unit_type ?? ''),
      floor: b.unit_floor ? String(b.unit_floor) : null,
      area_sqft: num(b.unit_area_sqft),
      listed_price: num(b.unit_listed_price),
    },
    deadline: st === 'pending' ? computeCountdown(b.builder_action_deadline) : null,
    builder_confirmed_at: b.builder_confirmed_at ? toIso(b.builder_confirmed_at) : null,
    builder_notes: b.builder_notes ? String(b.builder_notes) : null,
    crm_verified_at: b.crm_verified_at ? toIso(b.crm_verified_at) : null,
    crm_verification_status: b.crm_verified_at
      ? 'verified'
      : st === 'builder_confirmed' || st === 'crm_verified'
        ? 'pending'
        : null,
    rejection_info:
      st === 'rejected'
        ? {
            rejected_by: b.builder_rejected_at ? 'builder' : 'crm',
            reason: b.builder_rejection_reason
              ? String(b.builder_rejection_reason)
              : b.crm_rejection_reason
                ? String(b.crm_rejection_reason)
                : null,
            rejected_at: b.builder_rejected_at
              ? toIso(b.builder_rejected_at)
              : b.crm_rejected_at
                ? toIso(b.crm_rejected_at)
                : null,
          }
        : null,
    cancellation_info:
      st === 'cancelled' || st === 'auto_cancelled'
        ? {
            cancelled_at: b.cancelled_at
              ? toIso(b.cancelled_at)
              : b.cancellation_date
                ? toDateStr(b.cancellation_date)
                : null,
            category: b.cancellation_category ? String(b.cancellation_category) : null,
            reason: b.cancellation_reason
              ? String(b.cancellation_reason)
              : st === 'auto_cancelled'
                ? 'Builder did not respond within 7 days'
                : null,
          }
        : null,
    commission: comm
      ? {
          commission_percent: num(comm.builder_commission_percent),
          base_amount: num(comm.base_amount_snapshot ?? b.agreement_value),
          expected_amount: num(comm.expected_amount),
          paid_amount: num(comm.received_amount),
          status: String(comm.status),
          paid_date: comm.received_date ? toDateStr(comm.received_date) : null,
        }
      : null,
    timeline: timeline.events,
    created_at: toIso(b.created_at),
  };
}

export async function confirmBuilderBooking(
  scope: BuilderScope,
  bookingId: number,
  input: ConfirmBuilderBookingInput,
  meta: RequestAuditMeta,
) {
  const b = await getOwnedBooking(scope.id, bookingId);
  const st = String(b.status);

  if (st !== 'pending') {
    throw new ConflictError(`Booking cannot be confirmed in "${st}" status.`);
  }

  const countdown = computeCountdown(b.builder_action_deadline);
  if (countdown.is_expired) {
    throw new ConflictError('Builder action deadline has expired. Booking will be auto-cancelled.');
  }

  const now = new Date();
  await withTransaction(async (trx) => {
    await trx('bookings')
      .where({ id: bookingId })
      .update({
        status: 'builder_confirmed',
        builder_confirmed_at: now,
        builder_confirmed_by: scope.id,
        builder_notes: input.notes ?? null,
        updated_at: now,
      });

    await trx('booking_status_history').insert({
      booking_id: bookingId,
      from_status: 'pending',
      to_status: 'builder_confirmed',
      actor_type: 'builder',
      actor_name: scope.name,
      notes: input.notes ?? 'Confirmed by builder',
    });

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'booking',
      entity_id: bookingId,
      action: 'builder_confirm',
      old_value: JSON.stringify({ status: 'pending' }),
      new_value: JSON.stringify({ status: 'builder_confirmed', notes: input.notes ?? null }),
      ip_address: meta.ipAddress ?? null,
      user_agent: meta.userAgent ?? null,
    });
  });

  // Notify CRM / City & Super Admins asynchronously
  setImmediate(() => {
    void triggerBookingReviewInvites(bookingId);
    void (async () => {
      const admins = await db('users as u')
        .join('roles as r', 'r.id', 'u.role_id')
        .whereIn('r.slug', ['city_admin', 'super_admin'])
        .where('u.status', 'active')
        .whereNull('u.deleted_at')
        .where((qb) => {
          qb.where('r.slug', 'super_admin').orWhere('u.city_id', Number(b.city_id));
        })
        .select('u.id');

      for (const a of admins as Array<{ id: number | string }>) {
        await notificationService.sendNow({
          recipientType: 'user',
          recipientId: Number(a.id),
          type: 'booking_builder_confirmed',
          title: `Booking Confirmed by Builder: ${String(b.booking_code)}`,
          message: `${scope.name} confirmed booking ${String(b.booking_code)}. Ready for CRM verification.`,
          referenceType: 'booking',
          referenceId: bookingId,
          link: `/super-admin/bookings`,
          channels: ['in_app'],
        });
      }
    })().catch(() => {
      // Non-blocking
    });
  });

  return {
    id: bookingId,
    status: 'builder_confirmed',
    status_display: STATUS_DISPLAY.builder_confirmed,
    confirmed_at: now.toISOString(),
    message: 'Booking confirmed. CRM team will verify.',
  };
}

export async function rejectBuilderBooking(
  scope: BuilderScope,
  bookingId: number,
  input: RejectBuilderBookingInput,
  meta: RequestAuditMeta,
) {
  const b = await getOwnedBooking(scope.id, bookingId);
  const st = String(b.status);

  if (st !== 'pending') {
    throw new ConflictError(`Booking cannot be rejected in "${st}" status.`);
  }

  const countdown = computeCountdown(b.builder_action_deadline);
  if (countdown.is_expired) {
    throw new ConflictError('Builder action deadline has expired.');
  }

  const reason = input.reason?.trim() || null;
  const now = new Date();

  await withTransaction(async (trx) => {
    await trx('bookings')
      .where({ id: bookingId })
      .update({
        status: 'rejected',
        builder_rejected_at: now,
        builder_rejected_by: scope.id,
        builder_rejection_reason: reason,
        updated_at: now,
      });

    await trx('units')
      .where({ id: Number(b.unit_id) })
      .update({ status: 'available', updated_at: now });

    await trx('booking_status_history').insert({
      booking_id: bookingId,
      from_status: 'pending',
      to_status: 'rejected',
      actor_type: 'builder',
      actor_name: scope.name,
      notes: reason ?? 'Rejected by builder',
    });

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'booking',
      entity_id: bookingId,
      action: 'builder_reject',
      old_value: JSON.stringify({ status: 'pending' }),
      new_value: JSON.stringify({ status: 'rejected', reason }),
      ip_address: meta.ipAddress ?? null,
      user_agent: meta.userAgent ?? null,
    });
  });

  // Notify Sales Exec + City Admin asynchronously
  setImmediate(() => {
    void (async () => {
      const recipientIds = new Set<number>();
      if (b.sales_exec_id) recipientIds.add(Number(b.sales_exec_id));
      const admins = await db('users as u')
        .join('roles as r', 'r.id', 'u.role_id')
        .whereIn('r.slug', ['city_admin', 'super_admin'])
        .where('u.status', 'active')
        .whereNull('u.deleted_at')
        .where((qb) => {
          qb.where('r.slug', 'super_admin').orWhere('u.city_id', Number(b.city_id));
        })
        .select('u.id');
      for (const a of admins as Array<{ id: number | string }>) {
        recipientIds.add(Number(a.id));
      }
      for (const uid of recipientIds) {
        await notificationService.sendNow({
          recipientType: 'user',
          recipientId: uid,
          type: 'booking_builder_rejected',
          title: `Booking Rejected by Builder: ${String(b.booking_code)}`,
          message: `${scope.name} rejected booking ${String(b.booking_code)}. Unit ${String(b.unit_number)} released.${reason ? ` Reason: ${reason}` : ''}`,
          referenceType: 'booking',
          referenceId: bookingId,
          link: `/super-admin/bookings`,
          channels: ['in_app'],
        });
      }
    })().catch(() => {
      // Non-blocking
    });
  });

  return {
    id: bookingId,
    status: 'rejected',
    status_display: STATUS_DISPLAY.rejected,
    reason,
    unit_released: { id: Number(b.unit_id), status: 'available' },
    rejected_at: now.toISOString(),
    message: 'Booking rejected. Unit released. Sales exec notified.',
  };
}

function csvCell(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportBuilderBookings(
  scope: BuilderScope,
  query: ListBuilderBookingsQuery,
  meta: RequestAuditMeta,
) {
  const base = buildFilteredQuery(scope, query);
  const rows = (await base
    .clone()
    .leftJoin('builder_commissions as bc', 'bc.booking_id', 'b.id')
    .select(
      'b.booking_code',
      'c.first_name as customer_first_name',
      'c.last_name as customer_last_name',
      'c.mobile as customer_phone',
      'p.name as project_name',
      'u.unit_number',
      'b.booking_date',
      'b.total_value',
      'b.agreement_value',
      'b.status',
      'b.builder_action_deadline',
      'b.builder_confirmed_at',
      'b.crm_verified_at',
      'bc.expected_amount as comm_expected',
      'bc.received_amount as comm_paid',
      'bc.status as comm_status',
    )
    .orderBy('b.booking_date', 'desc')
    .limit(2000)) as Array<Record<string, unknown>>;

  const headers = [
    'Booking Code',
    'Customer Name',
    'Customer Mobile',
    'Project',
    'Unit',
    'Booking Date',
    'Total Value',
    'Agreement Value',
    'Status',
    'Deadline',
    'Builder Confirmed At',
    'CRM Verified At',
    'Builder Commission Payable',
    'Builder Commission Paid',
    'Builder Commission Status',
  ];

  const lines = [headers.map(csvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.booking_code,
        formatCustomerName(r),
        maskMobile(r.customer_phone ? String(r.customer_phone) : null),
        r.project_name,
        r.unit_number,
        toDateStr(r.booking_date),
        num(r.total_value),
        num(r.agreement_value),
        STATUS_DISPLAY[String(r.status)] ?? String(r.status),
        r.builder_action_deadline ? toIso(r.builder_action_deadline) : '',
        r.builder_confirmed_at ? toIso(r.builder_confirmed_at) : '',
        r.crm_verified_at ? toIso(r.crm_verified_at) : '',
        r.comm_expected !== null && r.comm_expected !== undefined ? num(r.comm_expected) : '',
        r.comm_paid !== null && r.comm_paid !== undefined ? num(r.comm_paid) : '',
        r.comm_status ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
  }

  await db('audit_logs').insert({
    user_type: 'builder',
    user_id: scope.id,
    entity_type: 'report_export',
    entity_id: scope.id,
    action: 'export',
    new_value: JSON.stringify({ exported_count: rows.length }),
    ip_address: meta.ipAddress ?? null,
    user_agent: meta.userAgent ?? null,
  });

  const safeName = scope.name.replace(/[^a-zA-Z0-9]/g, '');
  const today = new Date().toISOString().slice(0, 10);
  return {
    filename: `Bookings_${safeName || 'Builder'}_${today}.csv`,
    content: `\uFEFF${lines.join('\r\n')}`,
  };
}
