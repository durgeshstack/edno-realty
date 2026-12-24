import { db } from '../../core/database/index.js';
import { ForbiddenError } from '../../core/errors/index.js';
import { getRedisClient } from '../../core/redis/index.js';
import {
  calcDeltaPercent,
  getPreviousPeriod,
  validatePartnerDateRange,
} from '../partner-dashboard/partner-dashboard.service.js';

export interface BuilderScope {
  id: number;
  builder_code: string;
  name: string;
  type: string;
  email: string | null;
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  return v ? String(v) : new Date().toISOString();
}

async function withBuilderCache<T>(
  cacheKey: string,
  ttlSeconds: number,
  bypassCache: boolean,
  loader: () => Promise<T>,
): Promise<T> {
  if (!bypassCache) {
    try {
      const cached = await getRedisClient().get(cacheKey);
      if (cached) {
        return JSON.parse(cached) as T;
      }
    } catch {
      // Fallback to DB if Redis is unavailable
    }
  }
  const data = await loader();
  try {
    await getRedisClient().set(cacheKey, JSON.stringify(data), 'EX', ttlSeconds);
  } catch {
    // Ignore cache write errors
  }
  return data;
}

export async function resolveBuilderScope(authUser: { sub: string; email: string }): Promise<BuilderScope> {
  const builder = await db('builders')
    .whereNull('deleted_at')
    .whereIn('status', ['active', 'approved'])
    .where((qb) => {
      if (authUser.email) {
        qb.whereRaw('LOWER(login_email) = ?', [authUser.email.toLowerCase()]);
      }
      const numericSub = Number(authUser.sub);
      if (Number.isInteger(numericSub) && numericSub > 0) {
        qb.orWhere('id', numericSub);
      }
    })
    .first();

  if (!builder) {
    throw new ForbiddenError('Builder account is not active or not found.');
  }

  return {
    id: Number(builder.id),
    builder_code: String(builder.builder_code),
    name: String(builder.name),
    type: String(builder.type ?? 'local'),
    email: builder.login_email ? String(builder.login_email) : null,
  };
}

async function queryPeriodKpis(builderId: number, from: string, to: string) {
  const [
    projectsRow,
    unitsRow,
    bookingsRow,
    pendingConfirmRow,
    commReceivedRow,
    commPendingRow,
  ] = await Promise.all([
    db('projects')
      .where({ builder_id: builderId })
      .whereNull('deleted_at')
      .where('created_at', '<=', `${to}T23:59:59Z`)
      .count('* as cnt')
      .first(),
    db('units as u')
      .join('projects as p', 'p.id', 'u.project_id')
      .where('p.builder_id', builderId)
      .whereNull('u.deleted_at')
      .whereNull('p.deleted_at')
      .where('u.created_at', '<=', `${to}T23:59:59Z`)
      .count('* as cnt')
      .first(),
    db('bookings as b')
      .join('projects as p', 'p.id', 'b.project_id')
      .where('p.builder_id', builderId)
      .whereIn('b.status', ['builder_confirmed', 'crm_verified', 'confirmed'])
      .whereBetween('b.booking_date', [from, to])
      .count('* as cnt')
      .first(),
    db('bookings as b')
      .join('projects as p', 'p.id', 'b.project_id')
      .where('p.builder_id', builderId)
      .where('b.status', 'pending')
      .count('* as cnt')
      .first(),
    db('builder_commissions')
      .where({ builder_id: builderId, status: 'received' })
      .whereBetween('received_date', [from, to])
      .select(db.raw('COALESCE(SUM(received_amount), 0) as total'))
      .first(),
    db('builder_commissions')
      .where({ builder_id: builderId })
      .whereIn('status', ['pending', 'partial'])
      .select(db.raw('COALESCE(SUM(expected_amount - COALESCE(received_amount, 0)), 0) as total'))
      .first(),
  ]);

  return {
    total_projects: num(projectsRow?.cnt),
    total_units: num(unitsRow?.cnt),
    total_bookings: num(bookingsRow?.cnt),
    pending_confirmation: num(pendingConfirmRow?.cnt),
    commission_received: num(commReceivedRow?.total),
    commission_pending: num(commPendingRow?.total),
  };
}

export async function getBuilderDashboardSummary(
  scope: BuilderScope,
  fromRaw?: string,
  toRaw?: string,
  bypassCache = false,
) {
  const { from, to } = validatePartnerDateRange(fromRaw, toRaw);
  const { prevFrom, prevTo } = getPreviousPeriod(from, to);
  const cacheKey = `builder:${scope.id}:dashboard:summary:${from}:${to}`;

  return withBuilderCache(cacheKey, 60, bypassCache, async () => {
    const [current, previous, projPendingRow, invPendingRow, commRows] = await Promise.all([
      queryPeriodKpis(scope.id, from, to),
      queryPeriodKpis(scope.id, prevFrom, prevTo),
      db('projects')
        .where({ builder_id: scope.id })
        .whereIn('status', ['pending_approval', 'rejected'])
        .whereNull('deleted_at')
        .count('* as cnt')
        .first(),
      db('unit_change_requests')
        .where({ builder_id: scope.id, status: 'pending' })
        .count('* as cnt')
        .first(),
      db('builder_commissions')
        .where({ builder_id: scope.id })
        .select('status', 'expected_amount', 'received_amount'),
    ]);

    let expectedAllTime = 0;
    let receivedAllTime = 0;
    let pendingAllTime = 0;
    let reversedAllTime = 0;

    for (const c of commRows) {
      const exp = num(c.expected_amount);
      const rec = num(c.received_amount);
      const st = String(c.status);
      if (st === 'reversed') {
        reversedAllTime += exp;
      } else {
        expectedAllTime += exp;
        if (st === 'received') {
          receivedAllTime += rec;
        } else if (st === 'pending' || st === 'partial') {
          receivedAllTime += rec;
          pendingAllTime += Math.max(0, exp - rec);
        }
      }
    }

    return {
      builder: {
        id: scope.id,
        builder_code: scope.builder_code,
        name: scope.name,
        type: scope.type,
      },
      filters: {
        from,
        to,
        previous_period: { from: prevFrom, to: prevTo },
      },
      kpi: {
        total_projects: {
          total: current.total_projects,
          previous_total: previous.total_projects,
          delta_percent: calcDeltaPercent(current.total_projects, previous.total_projects),
        },
        total_units: {
          total: current.total_units,
          previous_total: previous.total_units,
          delta_percent: calcDeltaPercent(current.total_units, previous.total_units),
        },
        total_bookings: {
          total: current.total_bookings,
          previous_total: previous.total_bookings,
          delta_percent: calcDeltaPercent(current.total_bookings, previous.total_bookings),
        },
        pending_confirmation: {
          total: current.pending_confirmation,
          previous_total: previous.pending_confirmation,
          delta_percent: calcDeltaPercent(current.pending_confirmation, previous.pending_confirmation),
        },
        commission_received: {
          total: current.commission_received,
          previous_total: previous.commission_received,
          delta_percent: calcDeltaPercent(current.commission_received, previous.commission_received),
        },
        commission_pending: {
          total: current.commission_pending,
          previous_total: previous.commission_pending,
          delta_percent: calcDeltaPercent(current.commission_pending, previous.commission_pending),
        },
      },
      pending_actions: {
        projects_pending_approval: num(projPendingRow?.cnt),
        bookings_pending_confirmation: current.pending_confirmation,
        inventory_pending_verification: num(invPendingRow?.cnt),
      },
      commission_summary: {
        expected_all_time: expectedAllTime,
        received_all_time: receivedAllTime,
        pending: pendingAllTime,
        reversed: reversedAllTime,
      },
      generated_at: new Date().toISOString(),
      cache_ttl_seconds: 60,
      refreshed_manually: bypassCache,
    };
  });
}

export async function getBuilderPendingBookings(scope: BuilderScope, bypassCache = false) {
  const cacheKey = `builder:${scope.id}:dashboard:pending-bookings`;
  return withBuilderCache(cacheKey, 30, bypassCache, async () => {
    const [rows, countRow] = await Promise.all([
      db('bookings as b')
        .join('customers as c', 'c.id', 'b.customer_id')
        .join('projects as p', 'p.id', 'b.project_id')
        .join('units as u', 'u.id', 'b.unit_id')
        .where('p.builder_id', scope.id)
        .where('b.status', 'pending')
        .select(
          'b.id',
          'b.booking_code',
          'b.booking_date',
          'b.total_value',
          'b.agreement_value',
          'b.builder_action_deadline',
          db.raw("NULLIF(TRIM(COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, '')), '') AS customer_name"),
          'p.id as project_id',
          'p.name as project_name',
          'u.unit_number',
          'u.unit_type',
        )
        .orderByRaw('b.builder_action_deadline ASC NULLS LAST')
        .limit(5),
      db('bookings as b')
        .join('projects as p', 'p.id', 'b.project_id')
        .where('p.builder_id', scope.id)
        .where('b.status', 'pending')
        .count('* as cnt')
        .first(),
    ]);

    const nowMs = Date.now();
    return {
      bookings: rows.map((r: Record<string, unknown>) => {
        const deadlineIso = r.builder_action_deadline ? toIso(r.builder_action_deadline) : null;
        const daysUntil = deadlineIso
          ? Math.max(0, Math.ceil((Date.parse(deadlineIso) - nowMs) / (24 * 60 * 60 * 1000)))
          : null;
        return {
          id: Number(r.id),
          booking_code: String(r.booking_code),
          customer: { name: String(r.customer_name ?? 'Customer') },
          project: { id: Number(r.project_id), name: String(r.project_name) },
          unit: {
            unit_number: String(r.unit_number ?? '—'),
            unit_type: String(r.unit_type ?? '—'),
          },
          booking_date:
            r.booking_date instanceof Date
              ? r.booking_date.toISOString().slice(0, 10)
              : String(r.booking_date).slice(0, 10),
          total_value: num(r.total_value),
          agreement_value: num(r.agreement_value),
          builder_action_deadline: deadlineIso,
          days_until_auto_cancel: daysUntil,
        };
      }),
      total: num(countRow?.cnt),
    };
  });
}

export async function getBuilderProjectStatus(scope: BuilderScope, bypassCache = false) {
  const cacheKey = `builder:${scope.id}:dashboard:project-status`;
  return withBuilderCache(cacheKey, 300, bypassCache, async () => {
    const rows = await db('projects')
      .where({ builder_id: scope.id })
      .whereNull('deleted_at')
      .groupBy('status')
      .select('status', db.raw('COUNT(*)::int as cnt'));

    const counts = {
      published: 0,
      pending_approval: 0,
      draft: 0,
      rejected: 0,
      archived: 0,
    };

    let total = 0;
    for (const r of rows) {
      const st = String(r.status) as keyof typeof counts;
      const cnt = num(r.cnt);
      total += cnt;
      if (st in counts) counts[st] = cnt;
    }

    return { counts, total };
  });
}

export async function getBuilderInventoryStatus(scope: BuilderScope, bypassCache = false) {
  const cacheKey = `builder:${scope.id}:dashboard:inventory-status`;
  return withBuilderCache(cacheKey, 300, bypassCache, async () => {
    const rows = await db('units as u')
      .join('projects as p', 'p.id', 'u.project_id')
      .where('p.builder_id', scope.id)
      .whereNull('u.deleted_at')
      .whereNull('p.deleted_at')
      .groupBy('u.status')
      .select('u.status', db.raw('COUNT(*)::int as cnt'));

    const counts = {
      available: 0,
      booked: 0,
      sold: 0,
      blocked: 0,
      on_hold: 0,
    };

    let total = 0;
    for (const r of rows) {
      const st = String(r.status) as keyof typeof counts;
      const cnt = num(r.cnt);
      total += cnt;
      if (st in counts) counts[st] = cnt;
    }

    return { counts, total };
  });
}

export async function getBuilderMappedCities(scope: BuilderScope, bypassCache = false) {
  const cacheKey = `builder:${scope.id}:dashboard:mapped-cities`;
  return withBuilderCache(cacheKey, 300, bypassCache, async () => {
    const rows = await db('builder_city_mappings as bcm')
      .join('cities as c', 'c.id', 'bcm.city_id')
      .leftJoin('states as s', 's.id', 'c.state_id')
      .where('bcm.builder_id', scope.id)
      .where('bcm.status', 'active')
      .where('c.status', 'active')
      .whereNull('c.deleted_at')
      .select('c.id', 'c.name', 's.code as state_code')
      .orderBy('c.name', 'asc');

    return {
      cities: rows.map((r: Record<string, unknown>) => ({
        id: Number(r.id),
        name: String(r.name),
        state_code: String(r.state_code ?? ''),
      })),
    };
  });
}

export async function getBuilderActivityFeed(scope: BuilderScope, bypassCache = false) {
  const cacheKey = `builder:${scope.id}:dashboard:activity-feed`;
  return withBuilderCache(cacheKey, 30, bypassCache, async () => {
    const [projects, bookings, commissions] = await Promise.all([
      db('projects as p')
        .leftJoin('cities as c', 'c.id', 'p.city_id')
        .where('p.builder_id', scope.id)
        .whereNull('p.deleted_at')
        .select('p.id', 'p.project_code', 'p.name', 'p.status', 'c.name as city_name', 'p.updated_at')
        .orderBy('p.updated_at', 'desc')
        .limit(5),
      db('bookings as b')
        .join('projects as p', 'p.id', 'b.project_id')
        .leftJoin('units as u', 'u.id', 'b.unit_id')
        .where('p.builder_id', scope.id)
        .select(
          'b.id',
          'b.booking_code',
          'b.status',
          'b.total_value',
          'b.cancellation_reason',
          'p.name as project_name',
          'u.unit_number',
          'b.updated_at',
        )
        .orderBy('b.updated_at', 'desc')
        .limit(5),
      db('builder_commissions as bc')
        .leftJoin('bookings as b', 'b.id', 'bc.booking_id')
        .where('bc.builder_id', scope.id)
        .whereIn('bc.status', ['received', 'reversed'])
        .select('bc.id', 'bc.status', 'bc.received_amount', 'bc.expected_amount', 'bc.payment_reference', 'b.booking_code', 'bc.updated_at')
        .orderBy('bc.updated_at', 'desc')
        .limit(4),
    ]);

    const events: Array<{
      type: string;
      title: string;
      description: string;
      timestamp: string;
      link: string;
      icon: string;
    }> = [];

    for (const p of projects) {
      const st = String(p.status);
      const type =
        st === 'published'
          ? 'project_approved'
          : st === 'rejected'
            ? 'project_rejected'
            : 'project_submitted';
      events.push({
        type,
        title:
          st === 'published'
            ? `Project approved: ${p.name}`
            : st === 'rejected'
              ? `Project rejected: ${p.name}`
              : `Project updated: ${p.name}`,
        description: `${p.project_code} · ${p.city_name ?? 'City'}`,
        timestamp: toIso(p.updated_at),
        link: `/builder/projects/${Number(p.id)}`,
        icon: st === 'rejected' ? 'x-circle' : 'check',
      });
    }

    for (const b of bookings) {
      const st = String(b.status);
      const isCancelled = st === 'cancelled' || st === 'auto_cancelled';
      events.push({
        type: isCancelled ? 'booking_cancelled' : st === 'confirmed' ? 'booking_confirmed' : 'booking_created',
        title: isCancelled
          ? `Booking cancelled: ${b.booking_code}`
          : st === 'confirmed'
            ? `Booking confirmed: ${b.booking_code}`
            : `New booking: ${b.booking_code}`,
        description: isCancelled
          ? `Reason: ${b.cancellation_reason ?? 'Cancelled'}`
          : `${b.project_name} · ${b.unit_number ?? '—'} · ₹${Math.round(num(b.total_value)).toLocaleString('en-IN')}`,
        timestamp: toIso(b.updated_at),
        link: `/builder/bookings/${Number(b.id)}`,
        icon: isCancelled ? 'x-circle' : 'check-circle',
      });
    }

    for (const c of commissions) {
      const st = String(c.status);
      const amt = st === 'received' ? num(c.received_amount) : num(c.expected_amount);
      events.push({
        type: st === 'received' ? 'commission_paid' : 'commission_reversed',
        title:
          st === 'received'
            ? `Commission paid to company: ₹${Math.round(amt).toLocaleString('en-IN')}`
            : `Commission reversed: ₹${Math.round(amt).toLocaleString('en-IN')}`,
        description: `${c.booking_code ?? 'Booking'}${c.payment_reference ? ` · ${c.payment_reference}` : ''}`,
        timestamp: toIso(c.updated_at),
        link: `/builder/commissions`,
        icon: 'dollar-sign',
      });
    }

    events.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
    const sliced = events.slice(0, 10);
    return { events: sliced, total: sliced.length };
  });
}
