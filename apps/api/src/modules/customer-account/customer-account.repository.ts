import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import { CUSTOMER_MAX_ACTIVE_SESSIONS } from './customer-account.constants.js';
import type { ListEnquiriesQuery, ListSiteVisitsQuery } from './customer-account.schema.js';

export async function findActiveCustomerSessionByHash(tokenHash: string) {
  const row = await db('customer_sessions as cs')
    .join('customers as c', 'c.id', 'cs.customer_id')
    .where('cs.token_hash', tokenHash)
    .whereNull('cs.revoked_at')
    .where('cs.expires_at', '>', db.fn.now())
    .whereNull('c.deleted_at')
    .where('c.status', 'active')
    .select(
      'cs.id as session_id',
      'cs.ip_address',
      'cs.user_agent',
      'cs.created_at as session_created_at',
      'cs.expires_at as session_expires_at',
      'c.id as customer_id',
      'c.customer_code',
      'c.first_name',
      'c.last_name',
      'c.email',
      'c.mobile',
      'c.email_verified',
      'c.mobile_verified',
      'c.created_at as customer_created_at',
    )
    .first();

  return (row as Record<string, unknown> | undefined) ?? null;
}

export async function findCustomerByEmail(email: string) {
  const row = await db('customers')
    .whereRaw('LOWER(email) = ?', [email.toLowerCase()])
    .whereNull('deleted_at')
    .where('status', 'active')
    .select('id', 'customer_code', 'first_name', 'last_name', 'email', 'mobile')
    .first();

  return (row as Record<string, unknown> | undefined) ?? null;
}

export async function findCustomerProfileById(customerId: number) {
  const row = await db('customers as c')
    .leftJoin('cities as ci', 'ci.id', 'c.city_id')
    .where('c.id', customerId)
    .whereNull('c.deleted_at')
    .select(
      'c.id',
      'c.customer_code',
      'c.first_name',
      'c.last_name',
      'c.email',
      'c.mobile',
      'c.email_verified',
      'c.mobile_verified',
      'c.city_id',
      'ci.name as city_name',
      'c.created_at',
    )
    .first();

  return (row as Record<string, unknown> | undefined) ?? null;
}

export async function findCustomerSessions(customerId: number) {
  const rows = await db('customer_sessions')
    .where('customer_id', customerId)
    .whereNull('revoked_at')
    .where('expires_at', '>', db.fn.now())
    .select('id', 'ip_address', 'user_agent', 'created_at', 'expires_at')
    .orderBy('created_at', 'desc');

  return rows as Array<Record<string, unknown>>;
}

export async function enforceMaxSessionsAndCreate(
  trx: Knex.Transaction,
  params: {
    customerId: number;
    tokenHash: string;
    ipAddress: string;
    userAgent: string | null;
    expiresAt: Date;
  },
): Promise<void> {
  const active = await trx('customer_sessions')
    .where('customer_id', params.customerId)
    .whereNull('revoked_at')
    .where('expires_at', '>', trx.fn.now())
    .orderBy('created_at', 'asc')
    .select('id');

  const overflow = active.length - (CUSTOMER_MAX_ACTIVE_SESSIONS - 1);
  if (overflow > 0) {
    const idsToRevoke = active.slice(0, overflow).map((r: { id: string | number }) => r.id);
    await trx('customer_sessions')
      .whereIn('id', idsToRevoke)
      .update({ revoked_at: trx.fn.now() });
  }

  await trx('customer_sessions').insert({
    customer_id: params.customerId,
    token_hash: params.tokenHash,
    ip_address: params.ipAddress,
    user_agent: params.userAgent,
    expires_at: params.expiresAt,
  });
}

export async function revokeSessionById(customerId: number, sessionId: number): Promise<boolean> {
  const updated = await db('customer_sessions')
    .where({ id: sessionId, customer_id: customerId })
    .whereNull('revoked_at')
    .update({ revoked_at: db.fn.now() });
  return updated > 0;
}

export async function revokeAllCustomerSessions(customerId: number): Promise<number> {
  return db('customer_sessions')
    .where({ customer_id: customerId })
    .whereNull('revoked_at')
    .update({ revoked_at: db.fn.now() });
}

export async function listCustomerEnquiries(customerId: number, query: ListEnquiriesQuery) {
  const baseQuery = db('leads as l')
    .join('projects as p', 'p.id', 'l.project_id')
    .where('l.customer_id', customerId)
    .whereNull('l.deleted_at');

  if (query.search) {
    const pattern = `%${query.search}%`;
    baseQuery.where((qb) => {
      qb.whereILike('l.lead_code', pattern).orWhereILike('p.name', pattern);
    });
  }
  if (query.status) {
    baseQuery.where('l.status', query.status);
  }
  if (query.project_id) {
    baseQuery.where('l.project_id', query.project_id);
  }
  if (query.date_from) {
    baseQuery.whereRaw('l.created_at::date >= ?', [query.date_from]);
  }
  if (query.date_to) {
    baseQuery.whereRaw('l.created_at::date <= ?', [query.date_to]);
  }

  const orderCol = query.sort_by === 'status' ? 'l.status' : 'l.created_at';
  const offset = (query.page - 1) * query.limit;

  const [countRow, rows] = await Promise.all([
    baseQuery.clone().count('* as cnt').first(),
    baseQuery
      .clone()
      .select(
        'l.id',
        'l.lead_code',
        'l.status',
        'l.created_at',
        'l.updated_at',
        'p.id as project_id',
        'p.name as project_name',
        'p.location as project_location',
        db.raw(
          '(SELECT COUNT(*)::int FROM site_visits sv WHERE sv.lead_id = l.id) as site_visits_count',
        ),
        db.raw(
          "(SELECT b.booking_code FROM bookings b WHERE b.lead_id = l.id AND b.status = 'confirmed' ORDER BY b.id DESC LIMIT 1) as booking_code",
        ),
      )
      .orderBy(orderCol, query.sort_order)
      .limit(query.limit)
      .offset(offset),
  ]);

  return {
    rows: rows as Array<Record<string, unknown>>,
    total: Number((countRow as { cnt?: string | number } | undefined)?.cnt ?? 0),
  };
}

export async function findEnquiryOwnershipAndDetail(leadId: number) {
  const row = await db('leads as l')
    .join('projects as p', 'p.id', 'l.project_id')
    .join('cities as c', 'c.id', 'p.city_id')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .join('builders as bld', 'bld.id', 'p.builder_id')
    .where('l.id', leadId)
    .whereNull('l.deleted_at')
    .select(
      'l.id',
      'l.customer_id',
      'l.lead_code',
      'l.status',
      'l.notes',
      'l.created_at',
      'l.updated_at',
      'p.id as project_id',
      'p.project_code',
      'p.name as project_name',
      'p.location as project_location',
      'p.project_type',
      'c.id as city_id',
      'c.name as city_name',
      's.code as state_code',
      'bld.id as builder_id',
      'bld.name as builder_name',
    )
    .first();

  if (!row) return null;

  const [historyRows, siteVisitRows, bookingRow] = await Promise.all([
    db('lead_status_history')
      .where('lead_id', leadId)
      .orderBy('created_at', 'asc')
      .select('to_status', 'created_at', 'changed_by'),
    db('site_visits')
      .where('lead_id', leadId)
      .orderBy('created_at', 'desc')
      .select('id', 'site_visit_code', 'scheduled_date', 'scheduled_time', 'status'),
    db('bookings')
      .where('lead_id', leadId)
      .orderBy('id', 'desc')
      .select('booking_code', 'booking_date', 'status')
      .first(),
  ]);

  return {
    lead: row as Record<string, unknown>,
    history: historyRows as Array<Record<string, unknown>>,
    siteVisits: siteVisitRows as Array<Record<string, unknown>>,
    booking: (bookingRow as Record<string, unknown> | undefined) ?? null,
  };
}

export async function listCustomerSiteVisits(customerId: number, query: ListSiteVisitsQuery) {
  const baseQuery = db('site_visits as sv')
    .join('leads as l', 'l.id', 'sv.lead_id')
    .join('projects as p', 'p.id', 'sv.project_id')
    .where('l.customer_id', customerId)
    .whereNull('l.deleted_at');

  if (query.search) {
    const pattern = `%${query.search}%`;
    baseQuery.where((qb) => {
      qb.whereILike('sv.site_visit_code', pattern)
        .orWhereILike('l.lead_code', pattern)
        .orWhereILike('p.name', pattern);
    });
  }
  if (query.status) {
    baseQuery.where('sv.status', query.status);
  }
  if (query.project_id) {
    baseQuery.where('sv.project_id', query.project_id);
  }
  if (query.date_from) {
    baseQuery.whereRaw('sv.scheduled_date >= ?', [query.date_from]);
  }
  if (query.date_to) {
    baseQuery.whereRaw('sv.scheduled_date <= ?', [query.date_to]);
  }

  const orderCol = query.sort_by === 'scheduled_date' ? 'sv.scheduled_date' : 'sv.created_at';
  const offset = (query.page - 1) * query.limit;

  const [countRow, rows] = await Promise.all([
    baseQuery.clone().count('* as cnt').first(),
    baseQuery
      .clone()
      .select(
        'sv.id',
        'sv.site_visit_code',
        'sv.scheduled_date',
        'sv.scheduled_time',
        'sv.status',
        'sv.requested_at',
        'sv.created_at',
        'l.id as lead_id',
        'l.lead_code',
        'p.id as project_id',
        'p.name as project_name',
      )
      .orderBy(orderCol, query.sort_order)
      .limit(query.limit)
      .offset(offset),
  ]);

  return {
    rows: rows as Array<Record<string, unknown>>,
    total: Number((countRow as { cnt?: string | number } | undefined)?.cnt ?? 0),
  };
}

export async function findSiteVisitOwnershipAndDetail(siteVisitId: number) {
  const row = await db('site_visits as sv')
    .join('leads as l', 'l.id', 'sv.lead_id')
    .join('projects as p', 'p.id', 'sv.project_id')
    .leftJoin('users as u', 'u.id', 'sv.assigned_sales_executive')
    .where('sv.id', siteVisitId)
    .whereNull('l.deleted_at')
    .select(
      'sv.id',
      'sv.site_visit_code',
      'sv.scheduled_date',
      'sv.scheduled_time',
      'sv.status',
      'sv.requested_at',
      'sv.customer_notes',
      'sv.feedback',
      'sv.assigned_sales_executive',
      'l.id as lead_id',
      'l.lead_code',
      'l.customer_id',
      'p.id as project_id',
      'p.project_code',
      'p.name as project_name',
      'p.location as project_location',
      'p.latitude',
      'p.longitude',
      'u.first_name as executive_first_name',
    )
    .first();

  if (!row) return null;

  const historyRows = (await db('site_visit_status_history')
    .where('site_visit_id', siteVisitId)
    .orderBy('created_at', 'asc')
    .select('to_status', 'created_at')) as Array<Record<string, unknown>>;

  return {
    visit: row as Record<string, unknown>,
    history: historyRows,
  };
}
