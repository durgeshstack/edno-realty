import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import { ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import type { PartnerScope } from '../partner-dashboard/partner-dashboard.service.js';
import { maskPartnerLeadMobile } from '../partner-leads/partner-leads.service.js';

export const PARTNER_BOOKING_STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  builder_confirmed: 'Under Verification',
  crm_verified: 'Under Verification',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  auto_cancelled: 'Auto-Cancelled',
};

export const PARTNER_COMMISSION_STATUS_LABELS: Record<string, string> = {
  calculated: 'Pending',
  payable: 'Payable',
  paid: 'Paid',
  reversed: 'Reversed',
  clawback_pending: 'Clawback Pending',
};

export function mapPartnerBookingStatus(status: string): string {
  return PARTNER_BOOKING_STATUS_LABELS[status] ?? status.replace(/_/g, ' ');
}

export function mapPartnerCommissionStatus(status: string): string {
  return PARTNER_COMMISSION_STATUS_LABELS[status] ?? status.replace(/_/g, ' ');
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  return v ? String(v) : new Date().toISOString();
}

export async function listPartnerBookings(
  scope: PartnerScope,
  query: {
    search?: string;
    status?: string;
    project_id?: number;
    commission_status?: string;
    date_from?: string;
    date_to?: string;
    page: number;
    limit: number;
    sort_by: 'booking_date' | 'total_value' | 'commission_amount';
    sort_order: 'asc' | 'desc';
  },
) {
  const offset = (query.page - 1) * query.limit;

  const base = db('bookings as b')
    .join('customers as c', 'c.id', 'b.customer_id')
    .join('projects as p', 'p.id', 'b.project_id')
    .join('units as u', 'u.id', 'b.unit_id')
    .leftJoin('partner_commissions as pc', function joinPc() {
      this.on('pc.booking_id', '=', 'b.id').andOnVal('pc.partner_id', '=', scope.id);
    })
    .where('b.partner_id', scope.id);

  const apply = (qb: Knex.QueryBuilder) => {
    let q = qb;
    if (query.status && query.status !== 'all') {
      if (query.status === 'under_verification') {
        q = q.whereIn('b.status', ['builder_confirmed', 'crm_verified']);
      } else {
        q = q.where('b.status', query.status);
      }
    }
    if (query.project_id) q = q.where('b.project_id', query.project_id);
    if (query.commission_status && query.commission_status !== 'all') {
      const mapped = query.commission_status === 'pending' ? 'calculated' : query.commission_status;
      q = q.where('pc.status', mapped);
    }
    if (query.date_from) q = q.where('b.booking_date', '>=', query.date_from);
    if (query.date_to) q = q.where('b.booking_date', '<=', query.date_to);
    if (query.search?.trim()) {
      const safe = `%${query.search.trim()}%`;
      q = q.where((sub) => {
        sub
          .whereILike('b.booking_code', safe)
          .orWhereILike('c.first_name', safe)
          .orWhereILike('c.last_name', safe)
          .orWhereILike('u.unit_number', safe);
      });
    }
    return q;
  };

  const countRow = await apply(base.clone()).count('* as cnt').first();
  const total = num(countRow?.cnt);

  const sortCol =
    query.sort_by === 'commission_amount'
      ? 'pc.total_amount'
      : `b.${query.sort_by}`;

  const rows = await apply(base.clone())
    .select(
      'b.id',
      'b.booking_code',
      'b.booking_date',
      'b.total_value',
      'b.agreement_value',
      'b.status',
      db.raw("NULLIF(TRIM(COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, '')), '') AS customer_name"),
      'c.mobile as customer_mobile',
      'p.id as project_id',
      'p.name as project_name',
      'u.unit_number',
      'u.unit_type',
      'pc.id as commission_id',
      'pc.total_amount as commission_amount',
      'pc.status as commission_status',
    )
    .orderBy(sortCol, query.sort_order)
    .limit(query.limit)
    .offset(offset);

  return {
    data: rows.map((r: Record<string, unknown>) => ({
      id: Number(r.id),
      booking_code: String(r.booking_code),
      customer: {
        name: String(r.customer_name ?? 'Customer'),
        mobile: maskPartnerLeadMobile(String(r.customer_mobile ?? '')),
      },
      project: {
        id: Number(r.project_id),
        name: String(r.project_name ?? 'Project'),
      },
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
      status: String(r.status),
      status_display: mapPartnerBookingStatus(String(r.status)),
      commission: r.commission_id
        ? {
            id: Number(r.commission_id),
            amount: num(r.commission_amount),
            status: String(r.commission_status),
            status_display: mapPartnerCommissionStatus(String(r.commission_status)),
          }
        : null,
    })),
    pagination: {
      current_page: query.page,
      per_page: query.limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / query.limit)),
    },
    filters: {
      search: query.search ?? null,
      status: query.status ?? 'all',
      project_id: query.project_id ?? null,
      commission_status: query.commission_status ?? 'all',
    },
  };
}

export async function getPartnerBookingStats(scope: PartnerScope) {
  const [bookingRows, commRows] = await Promise.all([
    db('bookings')
      .where({ partner_id: scope.id })
      .select('status', 'total_value'),
    db('partner_commissions')
      .where({ partner_id: scope.id })
      .select('status', 'total_amount'),
  ]);

  let confirmed = 0;
  let underVerification = 0;
  let cancelled = 0;
  let totalBusinessValue = 0;

  for (const b of bookingRows) {
    const st = String(b.status);
    if (st === 'confirmed') {
      confirmed += 1;
      totalBusinessValue += num(b.total_value);
    } else if (st === 'builder_confirmed' || st === 'crm_verified') {
      underVerification += 1;
    } else if (st === 'cancelled' || st === 'auto_cancelled') {
      cancelled += 1;
    }
  }

  let totalEarned = 0;
  let payable = 0;
  let paid = 0;
  for (const c of commRows) {
    const amt = num(c.total_amount);
    const st = String(c.status);
    if (st === 'calculated' || st === 'payable' || st === 'paid') totalEarned += amt;
    if (st === 'payable') payable += amt;
    if (st === 'paid') paid += amt;
  }

  return {
    partner_id: scope.id,
    total_bookings: bookingRows.length,
    confirmed,
    under_verification: underVerification,
    cancelled,
    total_business_value: totalBusinessValue,
    total_commission_earned: totalEarned,
    commission_payable: payable,
    commission_paid: paid,
  };
}

export async function getPartnerBookingFilters(scope: PartnerScope) {
  const projects = await db('bookings as b')
    .join('projects as p', 'p.id', 'b.project_id')
    .where('b.partner_id', scope.id)
    .distinct('p.id', 'p.name', 'p.city_id')
    .orderBy('p.name', 'asc');

  return {
    projects: projects.map((p) => ({
      id: Number(p.id),
      name: String(p.name),
      city_id: Number(p.city_id),
    })),
    statuses: [
      { value: 'pending', label: 'Pending' },
      { value: 'under_verification', label: 'Under Verification' },
      { value: 'confirmed', label: 'Confirmed' },
      { value: 'rejected', label: 'Rejected' },
      { value: 'cancelled', label: 'Cancelled' },
      { value: 'auto_cancelled', label: 'Auto-Cancelled' },
    ],
    commission_statuses: [
      { value: 'calculated', label: 'Pending' },
      { value: 'payable', label: 'Payable' },
      { value: 'paid', label: 'Paid' },
      { value: 'reversed', label: 'Reversed' },
      { value: 'clawback_pending', label: 'Clawback Pending' },
    ],
  };
}

export async function getPartnerBookingDetail(scope: PartnerScope, bookingId: number) {
  const b = await db('bookings as b')
    .join('customers as c', 'c.id', 'b.customer_id')
    .join('projects as p', 'p.id', 'b.project_id')
    .join('builders as bl', 'bl.id', 'p.builder_id')
    .join('cities as ci', 'ci.id', 'p.city_id')
    .leftJoin('states as st', 'st.id', 'ci.state_id')
    .join('units as u', 'u.id', 'b.unit_id')
    .leftJoin('leads as l', 'l.id', 'b.lead_id')
    .where('b.id', bookingId)
    .select(
      'b.*',
      db.raw("NULLIF(TRIM(COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, '')), '') AS customer_name"),
      'c.mobile as customer_mobile',
      'c.email as customer_email',
      'p.project_code',
      'p.name as project_name',
      'p.location as project_location',
      'bl.id as builder_id',
      'bl.name as builder_name',
      'ci.id as city_id',
      'ci.name as city_name',
      'st.code as state_code',
      'u.unit_number',
      'u.floor',
      'u.unit_type',
      'u.area_sqft',
      'u.price as unit_price',
      'l.attribution_locked_until',
      'l.source_referral_code',
    )
    .first();

  if (!b) throw new NotFoundError('Booking not found.');
  if (Number(b.partner_id) !== scope.id) {
    throw new ForbiddenError("You don't have access to this booking.");
  }

  const [comm, clawback, history] = await Promise.all([
    db('partner_commissions')
      .where({ booking_id: bookingId, partner_id: scope.id })
      .orderBy('created_at', 'desc')
      .first(),
    db('commission_clawbacks')
      .where({ booking_id: bookingId, partner_id: scope.id })
      .orderBy('created_at', 'desc')
      .first(),
    db('booking_status_history')
      .where({ booking_id: bookingId })
      .orderBy('created_at', 'asc'),
  ]);

  const isCancelled = b.status === 'cancelled' || b.status === 'auto_cancelled';

  return {
    id: Number(b.id),
    booking_code: String(b.booking_code),
    status: String(b.status),
    status_display: mapPartnerBookingStatus(String(b.status)),
    customer: {
      name: String(b.customer_name ?? 'Customer'),
      mobile: String(b.customer_mobile ?? ''),
      email: b.customer_email ? String(b.customer_email) : null,
    },
    project: {
      id: Number(b.project_id),
      project_code: String(b.project_code ?? ''),
      name: String(b.project_name),
      builder: { id: Number(b.builder_id), name: String(b.builder_name) },
      city: { id: Number(b.city_id), name: String(b.city_name), state_code: String(b.state_code ?? '') },
      location: b.project_location ? String(b.project_location) : null,
    },
    unit: {
      unit_number: String(b.unit_number),
      floor: b.floor ? String(b.floor) : null,
      unit_type: b.unit_type ? String(b.unit_type) : null,
      area_sqft: num(b.area_sqft),
      price: num(b.unit_price),
    },
    booking_details: {
      booking_date:
        b.booking_date instanceof Date
          ? b.booking_date.toISOString().slice(0, 10)
          : String(b.booking_date).slice(0, 10),
      booking_amount: num(b.booking_amount),
      total_value: num(b.total_value),
      agreement_value: num(b.agreement_value),
      booking_created_at: toIso(b.created_at),
      builder_confirmed_at: b.builder_confirmed_at ? toIso(b.builder_confirmed_at) : null,
      crm_verified_at: b.crm_verified_at ? toIso(b.crm_verified_at) : null,
      confirmed_at: b.status === 'confirmed' ? toIso(b.crm_verified_at ?? b.updated_at) : null,
    },
    attribution: {
      attributed_to_partner: {
        id: scope.id,
        partner_code: scope.partner_code,
        name: scope.name,
        referral_code: String(b.source_referral_code ?? scope.referral_code),
      },
      attribution_locked_until: b.attribution_locked_until
        ? toIso(b.attribution_locked_until)
        : null,
    },
    commission: comm
      ? {
          id: Number(comm.id),
          amount: num(comm.total_amount),
          status: String(comm.status),
          status_display: mapPartnerCommissionStatus(String(comm.status)),
          calculated_at: toIso(comm.calculated_at ?? comm.created_at),
          paid_at: comm.paid_at ? toIso(comm.paid_at) : null,
          view_details_link: `/partner/commissions/${Number(comm.id)}`,
        }
      : null,
    cancellation: isCancelled
      ? {
          cancelled_at: b.cancellation_date ? String(b.cancellation_date) : toIso(b.updated_at),
          reason: b.cancellation_reason ? String(b.cancellation_reason) : 'Cancelled',
          category: b.cancellation_category ? String(b.cancellation_category) : null,
          category_display: b.cancellation_category
            ? String(b.cancellation_category)
                .replace(/_/g, ' ')
                .replace(/\b\w/g, (ch) => ch.toUpperCase())
            : null,
        }
      : null,
    clawback: clawback
      ? {
          id: Number(clawback.id),
          amount: num(clawback.clawback_amount),
          status: String(clawback.status),
          reason: clawback.reason ? String(clawback.reason) : 'Booking cancelled',
          created_at: toIso(clawback.created_at),
        }
      : null,
    timeline_preview: history.map((h) => ({
      date: toIso(h.created_at),
      status: String(h.to_status),
      display:
        h.to_status === 'pending' ? 'Booking Created' : mapPartnerBookingStatus(String(h.to_status)),
    })),
    actions_available: {
      can_edit: false,
      can_cancel: false,
      can_view_commission: Boolean(comm),
      can_view_lead: true,
    },
  };
}

export async function getPartnerBookingTimeline(scope: PartnerScope, bookingId: number) {
  const b = await db('bookings').select('id', 'booking_code', 'partner_id').where({ id: bookingId }).first();
  if (!b) throw new NotFoundError('Booking not found.');
  if (Number(b.partner_id) !== scope.id) {
    throw new ForbiddenError("You don't have access to this booking.");
  }

  const history = await db('booking_status_history')
    .where({ booking_id: bookingId })
    .orderBy('created_at', 'asc');

  return {
    booking_id: Number(b.id),
    booking_code: String(b.booking_code),
    events: history.map((h) => ({
      date: toIso(h.created_at),
      status: String(h.to_status),
      display:
        h.to_status === 'pending' ? 'Booking Created' : mapPartnerBookingStatus(String(h.to_status)),
    })),
  };
}
