import { db } from '../../core/database/index.js';
import { ForbiddenError, ValidationError } from '../../core/errors/index.js';
import { getRedisClient } from '../../core/redis/index.js';
import { env } from '../../config/env.js';

export interface PartnerScope {
  id: number;
  partner_code: string;
  name: string;
  category: string;
  email: string | null;
  referral_code: string;
}

const MAX_DATE_RANGE_DAYS = 730;

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  return v ? String(v) : new Date().toISOString();
}

export function getDefaultPartnerDateRange(): { from: string; to: string } {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  return {
    from: `${y}-${m}-01`,
    to: now.toISOString().slice(0, 10),
  };
}

export function validatePartnerDateRange(fromRaw?: string, toRaw?: string): { from: string; to: string } {
  const defaults = getDefaultPartnerDateRange();
  const from = fromRaw || defaults.from;
  const to = toRaw || defaults.to;
  const fromMs = Date.parse(`${from}T00:00:00Z`);
  const toMs = Date.parse(`${to}T00:00:00Z`);

  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) {
    throw new ValidationError('Invalid date format. Use YYYY-MM-DD.');
  }
  if (fromMs > toMs) {
    throw new ValidationError('Start date cannot be after end date.');
  }
  const days = Math.floor((toMs - fromMs) / (24 * 60 * 60 * 1000)) + 1;
  if (days > MAX_DATE_RANGE_DAYS) {
    throw new ValidationError('Date range cannot exceed 2 years');
  }
  return { from, to };
}

export function getPreviousPeriod(from: string, to: string): { prevFrom: string; prevTo: string } {
  const fromDate = new Date(`${from}T00:00:00Z`);
  const toDate = new Date(`${to}T00:00:00Z`);
  const rangeDays = Math.floor((toDate.getTime() - fromDate.getTime()) / (24 * 60 * 60 * 1000)) + 1;
  const prevToDate = new Date(fromDate.getTime() - 24 * 60 * 60 * 1000);
  const prevFromDate = new Date(prevToDate.getTime() - (rangeDays - 1) * 24 * 60 * 60 * 1000);
  return {
    prevFrom: prevFromDate.toISOString().slice(0, 10),
    prevTo: prevToDate.toISOString().slice(0, 10),
  };
}

export function calcDeltaPercent(current: number, previous: number): number | null {
  if (previous === 0 && current === 0) return 0;
  if (previous === 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(2));
}

async function withPartnerCache<T>(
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
      // Transparent DB fallback on Redis error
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

export async function resolvePartnerScope(authUser: { sub: string; email: string }): Promise<PartnerScope> {
  const partner = await db('partners')
    .whereNull('deleted_at')
    .whereIn('status', ['active', 'approved'])
    .where((qb) => {
      if (authUser.email) {
        qb.whereRaw('LOWER(email) = ?', [authUser.email.toLowerCase()]);
      }
      const numericSub = Number(authUser.sub);
      if (Number.isInteger(numericSub) && numericSub > 0) {
        qb.orWhere('id', numericSub);
      }
    })
    .first();

  if (!partner) {
    throw new ForbiddenError('Partner account is not active or not found.');
  }

  const code = String(partner.partner_code);
  const referralCode =
    'referral_code' in partner && partner.referral_code ? String(partner.referral_code) : code;

  return {
    id: Number(partner.id),
    partner_code: code,
    name: String(partner.name),
    category: String(partner.category ?? 'individual'),
    email: partner.email ? String(partner.email) : null,
    referral_code: referralCode,
  };
}

async function queryPeriodKpis(partnerId: number, from: string, to: string) {
  const fromTs = `${from}T00:00:00Z`;
  const toTs = `${to}T23:59:59Z`;

  const [leadsRow, approvedRow, bookingsRow, earnedRow, paidRow] = await Promise.all([
    db('leads')
      .where({ source_partner_id: partnerId })
      .whereNull('deleted_at')
      .whereBetween('created_at', [fromTs, toTs])
      .count('* as cnt')
      .first(),
    db('leads')
      .where({ source_partner_id: partnerId })
      .whereNull('deleted_at')
      .whereNot('duplicate_status', 'rejected')
      .whereNotIn('status', ['duplicate', 'invalid'])
      .whereBetween('created_at', [fromTs, toTs])
      .count('* as cnt')
      .first(),
    db('bookings')
      .where({ partner_id: partnerId, status: 'confirmed' })
      .whereBetween('booking_date', [from, to])
      .count('* as cnt')
      .first(),
    db('partner_commissions')
      .where({ partner_id: partnerId })
      .whereIn('status', ['payable', 'paid'])
      .whereBetween('created_at', [fromTs, toTs])
      .sum('total_amount as total')
      .first(),
    db('partner_payouts')
      .where({ partner_id: partnerId, status: 'paid' })
      .whereBetween('created_at', [fromTs, toTs])
      .sum('net_amount as total')
      .first(),
  ]);

  return {
    total_leads: num(leadsRow?.cnt),
    approved_leads: num(approvedRow?.cnt),
    total_bookings: num(bookingsRow?.cnt),
    commission_earned: num(earnedRow?.total),
    commission_paid: num(paidRow?.total),
  };
}

export async function getPartnerSummary(
  scope: PartnerScope,
  from: string,
  to: string,
  bypassCache: boolean,
) {
  const cacheKey = `partner:${scope.id}:dashboard:summary:${from}:${to}`;
  return withPartnerCache(cacheKey, 60, bypassCache, async () => {
    const { prevFrom, prevTo } = getPreviousPeriod(from, to);

    const [currentKpi, prevKpi, earnedAllRow, paidAllRow, payableRow, clawbackRow, minPayoutSetting] =
      await Promise.all([
        queryPeriodKpis(scope.id, from, to),
        queryPeriodKpis(scope.id, prevFrom, prevTo),
        db('partner_commissions')
          .where({ partner_id: scope.id })
          .whereIn('status', ['calculated', 'payable', 'paid'])
          .sum('total_amount as total')
          .first(),
        db('partner_commissions')
          .where({ partner_id: scope.id, status: 'paid' })
          .sum('total_amount as total')
          .first(),
        db('partner_commissions')
          .where({ partner_id: scope.id, status: 'payable' })
          .sum('total_amount as total')
          .first(),
        db('commission_clawbacks')
          .where({ partner_id: scope.id, status: 'pending' })
          .sum('clawback_amount as total')
          .first(),
        db('settings').where({ key: 'booking.min_payout_amount' }).first(),
      ]);

    const payable = num(payableRow?.total);
    const clawbackPending = num(clawbackRow?.total);
    const availableForPayout = Math.max(0, payable - clawbackPending);
    const minPayoutAmount = num(minPayoutSetting?.value ?? 1000) || 1000;

    return {
      partner: {
        id: scope.id,
        partner_code: scope.partner_code,
        name: scope.name,
        category: scope.category,
        referral_code: scope.referral_code,
      },
      filters: {
        from,
        to,
        previous_period: { from: prevFrom, to: prevTo },
      },
      kpi: {
        total_leads: {
          total: currentKpi.total_leads,
          previous_total: prevKpi.total_leads,
          delta_percent: calcDeltaPercent(currentKpi.total_leads, prevKpi.total_leads),
        },
        approved_leads: {
          total: currentKpi.approved_leads,
          previous_total: prevKpi.approved_leads,
          delta_percent: calcDeltaPercent(currentKpi.approved_leads, prevKpi.approved_leads),
        },
        total_bookings: {
          total: currentKpi.total_bookings,
          previous_total: prevKpi.total_bookings,
          delta_percent: calcDeltaPercent(currentKpi.total_bookings, prevKpi.total_bookings),
        },
        commission_earned: {
          total: currentKpi.commission_earned,
          previous_total: prevKpi.commission_earned,
          delta_percent: calcDeltaPercent(currentKpi.commission_earned, prevKpi.commission_earned),
        },
        commission_paid: {
          total: currentKpi.commission_paid,
          previous_total: prevKpi.commission_paid,
          delta_percent: calcDeltaPercent(currentKpi.commission_paid, prevKpi.commission_paid),
        },
      },
      commission_summary: {
        earned_all_time: num(earnedAllRow?.total),
        paid_all_time: num(paidAllRow?.total),
        payable,
        clawback_pending: clawbackPending,
        available_for_payout: availableForPayout,
        min_payout_amount: minPayoutAmount,
        can_request_payout: availableForPayout >= minPayoutAmount,
      },
      generated_at: new Date().toISOString(),
      cache_ttl_seconds: 60,
      refreshed_manually: bypassCache,
    };
  });
}

async function queryFunnelCounts(partnerId: number, from: string, to: string) {
  const fromTs = `${from}T00:00:00Z`;
  const toTs = `${to}T23:59:59Z`;

  const [submittedRow, approvedRow, bookingRow, verifiedRow] = await Promise.all([
    db('leads')
      .where({ source_partner_id: partnerId })
      .whereNull('deleted_at')
      .whereBetween('created_at', [fromTs, toTs])
      .count('* as cnt')
      .first(),
    db('leads')
      .where({ source_partner_id: partnerId })
      .whereNull('deleted_at')
      .whereNot('duplicate_status', 'rejected')
      .whereNotIn('status', ['duplicate', 'invalid'])
      .whereBetween('created_at', [fromTs, toTs])
      .count('* as cnt')
      .first(),
    db('bookings')
      .where({ partner_id: partnerId })
      .whereIn('status', ['builder_confirmed', 'crm_verified', 'confirmed'])
      .whereBetween('booking_date', [from, to])
      .count('* as cnt')
      .first(),
    db('bookings')
      .where({ partner_id: partnerId, status: 'confirmed' })
      .whereBetween('booking_date', [from, to])
      .count('* as cnt')
      .first(),
  ]);

  return {
    submitted: num(submittedRow?.cnt),
    approved: num(approvedRow?.cnt),
    booking: num(bookingRow?.cnt),
    verified: num(verifiedRow?.cnt),
  };
}

export async function getPartnerLeadFunnel(
  scope: PartnerScope,
  from: string,
  to: string,
  bypassCache: boolean,
) {
  const cacheKey = `partner:${scope.id}:dashboard:lead-funnel:${from}:${to}`;
  return withPartnerCache(cacheKey, 60, bypassCache, async () => {
    const { prevFrom, prevTo } = getPreviousPeriod(from, to);
    const [stages, previousPeriod] = await Promise.all([
      queryFunnelCounts(scope.id, from, to),
      queryFunnelCounts(scope.id, prevFrom, prevTo),
    ]);

    return {
      stages,
      previous_period: previousPeriod,
      delta_percent: {
        submitted: calcDeltaPercent(stages.submitted, previousPeriod.submitted),
        approved: calcDeltaPercent(stages.approved, previousPeriod.approved),
        booking: calcDeltaPercent(stages.booking, previousPeriod.booking),
        verified: calcDeltaPercent(stages.verified, previousPeriod.verified),
      },
      conversion: {
        submitted_to_booking_percent:
          stages.submitted > 0 ? Number(((stages.booking / stages.submitted) * 100).toFixed(2)) : 0,
        booking_to_verified_percent:
          stages.booking > 0 ? Number(((stages.verified / stages.booking) * 100).toFixed(2)) : 0,
      },
    };
  });
}

export async function getPartnerTopProjects(
  scope: PartnerScope,
  from: string,
  to: string,
  bypassCache: boolean,
) {
  const cacheKey = `partner:${scope.id}:dashboard:top-projects:${from}:${to}`;
  return withPartnerCache(cacheKey, 300, bypassCache, async () => {
    const fromTs = `${from}T00:00:00Z`;
    const toTs = `${to}T23:59:59Z`;

    const rows = await db('leads as l')
      .join('projects as p', 'p.id', 'l.project_id')
      .join('cities as c', 'c.id', 'p.city_id')
      .leftJoin('bookings as b', function joinBookings() {
        this.on('b.lead_id', '=', 'l.id').andOnVal('b.status', '=', 'confirmed');
      })
      .where('l.source_partner_id', scope.id)
      .whereNull('l.deleted_at')
      .whereBetween('l.created_at', [fromTs, toTs])
      .select('p.id', 'p.name as project_name', 'p.city_id', 'c.name as city_name')
      .countDistinct('l.id as leads')
      .countDistinct('b.id as bookings')
      .groupBy('p.id', 'p.name', 'p.city_id', 'c.name')
      .orderBy('leads', 'desc')
      .limit(5);

    return {
      projects: rows.map((r) => ({
        id: Number(r.id),
        project_name: String(r.project_name),
        city: { id: Number(r.city_id), name: String(r.city_name) },
        leads: num(r.leads),
        bookings: num(r.bookings),
      })),
    };
  });
}

export async function getPartnerMappedCities(scope: PartnerScope, bypassCache: boolean) {
  const cacheKey = `partner:${scope.id}:dashboard:mapped-cities`;
  return withPartnerCache(cacheKey, 300, bypassCache, async () => {
    const rows = await db('partner_city_mappings as pcm')
      .join('cities as c', 'c.id', 'pcm.city_id')
      .leftJoin('states as s', 's.id', 'c.state_id')
      .where('pcm.partner_id', scope.id)
      .where('pcm.status', 'active')
      .where('c.status', 'active')
      .whereNull('c.deleted_at')
      .select('c.id', 'c.name', 's.code as state_code', 's.name as state_name')
      .orderBy('c.name', 'asc');

    return {
      cities: rows.map((r) => ({
        id: Number(r.id),
        name: String(r.name),
        state_code: String(r.state_code ?? ''),
        state_name: String(r.state_name ?? ''),
      })),
    };
  });
}

export async function getPartnerReferralCode(scope: PartnerScope, bypassCache: boolean) {
  const cacheKey = `partner:${scope.id}:dashboard:referral-code`;
  return withPartnerCache(cacheKey, 300, bypassCache, async () => {
    const appUrl = env.CORS_ORIGIN.split(',')[0]?.trim() || 'http://localhost:3000';
    return {
      referral_code: scope.referral_code,
      share_link: `${appUrl}?ref=${encodeURIComponent(scope.referral_code)}`,
      customize_link: '/partner/profile#referral-code',
    };
  });
}

export async function getPartnerActivityFeed(scope: PartnerScope, bypassCache: boolean) {
  const cacheKey = `partner:${scope.id}:dashboard:activity-feed`;
  return withPartnerCache(cacheKey, 30, bypassCache, async () => {
    const [
      submittedLeads,
      approvedLeads,
      rejectedLeads,
      createdBookings,
      confirmedBookings,
      commissions,
      payouts,
      clawbacks,
    ] =
      await Promise.all([
        db('leads as l')
          .leftJoin('customers as c', 'c.id', 'l.customer_id')
          .leftJoin('projects as p', 'p.id', 'l.project_id')
          .where('l.source_partner_id', scope.id)
          .whereNull('l.deleted_at')
          .andWhere((qb) => {
            qb.whereNull('p.billing_model').orWhereNot('p.billing_model', 'lead_sale');
          })
          .select(
            'l.id',
            'l.lead_code',
            db.raw("NULLIF(TRIM(COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, '')), '') AS customer_name"),
            'p.name as project_name',
            'l.created_at',
          )
          .orderBy('l.created_at', 'desc')
          .limit(3),
        db('leads as l')
          .leftJoin('customers as c', 'c.id', 'l.customer_id')
          .where('l.source_partner_id', scope.id)
          .whereNull('l.deleted_at')
          .where('l.duplicate_status', 'none')
          .whereNot('l.status', 'new')
          .select(
            'l.id',
            'l.lead_code',
            db.raw("NULLIF(TRIM(COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, '')), '') AS customer_name"),
            'l.updated_at',
          )
          .orderBy('l.updated_at', 'desc')
          .limit(2),
        db('leads as l')
          .leftJoin('customers as c', 'c.id', 'l.customer_id')
          .where('l.source_partner_id', scope.id)
          .whereNull('l.deleted_at')
          .where('l.duplicate_status', 'rejected')
          .select(
            'l.id',
            'l.lead_code',
            db.raw("NULLIF(TRIM(COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, '')), '') AS customer_name"),
            'l.updated_at',
          )
          .orderBy('l.updated_at', 'desc')
          .limit(2),
        db('bookings as b')
          .leftJoin('projects as p', 'p.id', 'b.project_id')
          .where('b.partner_id', scope.id)
          .select('b.id', 'b.booking_code', 'p.name as project_name', 'b.created_at')
          .orderBy('b.created_at', 'desc')
          .limit(2),
        db('bookings as b')
          .leftJoin('projects as p', 'p.id', 'b.project_id')
          .where('b.partner_id', scope.id)
          .where('b.status', 'confirmed')
          .select('b.id', 'b.booking_code', 'p.name as project_name', 'b.updated_at')
          .orderBy('b.updated_at', 'desc')
          .limit(2),
        db('partner_commissions as pc')
          .leftJoin('bookings as b', 'b.id', 'pc.booking_id')
          .where('pc.partner_id', scope.id)
          .select('pc.id', 'pc.total_amount', 'b.booking_code', 'pc.created_at')
          .orderBy('pc.created_at', 'desc')
          .limit(2),
        db('partner_payouts')
          .where({ partner_id: scope.id, status: 'paid' })
          .select('id', 'payout_code', 'net_amount', 'created_at')
          .orderBy('created_at', 'desc')
          .limit(2),
        db('commission_clawbacks')
          .where({ partner_id: scope.id })
          .select('id', 'clawback_amount', 'reason', 'created_at')
          .orderBy('created_at', 'desc')
          .limit(2),
      ]);

    const events: Array<{
      type: string;
      title: string;
      description: string;
      timestamp: string;
      link: string;
      icon: string;
    }> = [];

    for (const l of submittedLeads) {
      events.push({
        type: 'lead_submitted',
        title: `Lead submitted: ${String(l.customer_name ?? l.lead_code)}`,
        description: `${String(l.project_name ?? 'Project')} · ${String(l.lead_code)}`,
        timestamp: toIso(l.created_at),
        link: `/partner/leads/${l.id}`,
        icon: 'user-plus',
      });
    }
    for (const l of approvedLeads) {
      events.push({
        type: 'lead_approved',
        title: `Lead approved: ${String(l.customer_name ?? l.lead_code)}`,
        description: String(l.lead_code),
        timestamp: toIso(l.updated_at),
        link: `/partner/leads/${l.id}`,
        icon: 'check-circle',
      });
    }
    for (const l of rejectedLeads) {
      events.push({
        type: 'lead_duplicate_rejected',
        title: `Lead duplicate flagged: ${String(l.customer_name ?? l.lead_code)}`,
        description: String(l.lead_code),
        timestamp: toIso(l.updated_at),
        link: `/partner/leads/${l.id}`,
        icon: 'alert-triangle',
      });
    }
    for (const b of createdBookings) {
      events.push({
        type: 'booking_created',
        title: `Booking created: ${String(b.booking_code)}`,
        description: String(b.project_name ?? 'Project'),
        timestamp: toIso(b.created_at),
        link: `/partner/bookings/${b.id}`,
        icon: 'calendar',
      });
    }
    for (const b of confirmedBookings) {
      events.push({
        type: 'booking_confirmed',
        title: `Booking confirmed: ${String(b.booking_code)}`,
        description: String(b.project_name ?? 'Project'),
        timestamp: toIso(b.updated_at),
        link: `/partner/bookings/${b.id}`,
        icon: 'check-circle',
      });
    }
    for (const c of commissions) {
      events.push({
        type: 'commission_calculated',
        title: `Commission earned: ₹${Math.round(num(c.total_amount)).toLocaleString('en-IN')}`,
        description: `From ${String(c.booking_code ?? 'Booking')}`,
        timestamp: toIso(c.created_at),
        link: `/partner/commissions`,
        icon: 'dollar-sign',
      });
    }
    for (const p of payouts) {
      events.push({
        type: 'payout_paid',
        title: `Payout paid: ₹${Math.round(num(p.net_amount)).toLocaleString('en-IN')}`,
        description: String(p.payout_code),
        timestamp: toIso(p.created_at),
        link: `/partner/payouts`,
        icon: 'credit-card',
      });
    }
    for (const cl of clawbacks) {
      events.push({
        type: 'clawback_created',
        title: `Clawback recorded: ₹${Math.round(num(cl.clawback_amount)).toLocaleString('en-IN')}`,
        description: String(cl.reason ?? 'Cancellation clawback'),
        timestamp: toIso(cl.created_at),
        link: `/partner/commissions`,
        icon: 'alert-triangle',
      });
    }

    const sorted = events
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 10);

    return { events: sorted, total: sorted.length };
  });
}
