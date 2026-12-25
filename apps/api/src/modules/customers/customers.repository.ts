import type { Knex } from 'knex';
import type {
  CustomerBookingItem,
  CustomerCityRef,
  CustomerCommunicationItem,
  CustomerEditHistoryItem,
  CustomerLeadItem,
  CustomerTimelineEvent,
} from '@real-estate/shared';
import type { CustomerListQueryInput } from '@real-estate/validation';
import { db } from '../../core/database/index.js';
import type { CustomerRowRaw } from './customers.types.js';

function toNum(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function fullName(first: unknown, last: unknown): string {
  return `${String(first ?? '')} ${String(last ?? '')}`.trim();
}

export class CustomersRepository {
  constructor(private readonly database: Knex = db) {}

  async getCityAdminScope(userId: number): Promise<CustomerCityRef | null> {
    const row = await this.database('users as u')
      .join('cities as c', 'c.id', 'u.city_id')
      .leftJoin('states as s', 's.id', 'c.state_id')
      .where('u.id', userId)
      .where('u.role_slug', 'city_admin')
      .where('u.status', 'active')
      .whereNull('u.deleted_at')
      .where('c.status', 'active')
      .whereNull('c.deleted_at')
      .select('c.id', 'c.name', 's.code as state_code')
      .first();

    if (!row) return null;
    return {
      id: Number(row.id),
      name: String(row.name),
      state_code: row.state_code ? String(row.state_code) : undefined,
    };
  }

  async getPartnerOptions(cityId: number): Promise<Array<{ id: number; name: string }>> {
    const rows = await this.database('partners as p')
      .join('partner_city_mappings as pcm', 'pcm.partner_id', 'p.id')
      .where('pcm.city_id', cityId)
      .whereNull('p.deleted_at')
      .orderBy('p.name', 'asc')
      .distinct('p.id', 'p.name');
    return rows.map((p) => ({ id: Number(p.id), name: String(p.name) }));
  }

  private applyListFilters(
    qb: Knex.QueryBuilder,
    cityId: number,
    query: CustomerListQueryInput,
  ): Knex.QueryBuilder {
    qb.where('cu.city_id', cityId).whereNull('cu.deleted_at');

    if (query.source !== 'all') {
      qb.where('cu.source', query.source);
    }
    if (query.partner_id) {
      qb.where('cu.source_partner_id', query.partner_id);
    }
    if (query.attribution_type !== 'all') {
      qb.where('cu.attribution_type', query.attribution_type);
    }
    if (query.consent_given === 'true') {
      qb.where('cu.consent_given', true);
    } else if (query.consent_given === 'false') {
      qb.where('cu.consent_given', false);
    }
    if (query.status !== 'all') {
      qb.where('cu.status', query.status);
    }
    if (query.date_from) {
      qb.where('cu.created_at', '>=', `${query.date_from}T00:00:00.000Z`);
    }
    if (query.date_to) {
      qb.where('cu.created_at', '<=', `${query.date_to}T23:59:59.999Z`);
    }
    if (query.search) {
      const term = `%${query.search}%`;
      qb.where((sub) => {
        sub
          .whereILike('cu.customer_code', term)
          .orWhereILike('cu.first_name', term)
          .orWhereILike('cu.last_name', term)
          .orWhereILike('cu.mobile', term)
          .orWhereILike('cu.email', term);
      });
    }
    return qb;
  }

  async listCustomers(
    cityId: number,
    query: CustomerListQueryInput,
  ): Promise<{ rows: CustomerRowRaw[]; total: number }> {
    const countQuery = this.database('customers as cu');
    this.applyListFilters(countQuery, cityId, query);
    const countRes = await countQuery.count('* as total').first();
    const total = toNum(countRes?.total);

    const sortDir = query.sort_order === 'asc' ? 'asc' : 'desc';
    const offset = (query.page - 1) * query.limit;

    const dataQuery = this.database('customers as cu')
      .leftJoin('partners as pa', 'pa.id', 'cu.source_partner_id')
      .leftJoin('cities as ci', 'ci.id', 'cu.city_id')
      .leftJoin('states as st', 'st.id', 'ci.state_id');

    this.applyListFilters(dataQuery, cityId, query);

    if (query.sort_by === 'name') {
      dataQuery.orderBy('cu.first_name', sortDir).orderBy('cu.last_name', sortDir);
    } else if (query.sort_by === 'last_login_at') {
      dataQuery.orderByRaw(`cu.last_login_at ${sortDir} NULLS LAST`);
    } else {
      dataQuery.orderBy('cu.created_at', sortDir);
    }

    const rows = await dataQuery
      .orderBy('cu.id', 'desc')
      .limit(query.limit)
      .offset(offset)
      .select(
        'cu.id',
        'cu.customer_code',
        'cu.first_name',
        'cu.last_name',
        'cu.email',
        'cu.mobile',
        'cu.email_verified',
        'cu.mobile_verified',
        'cu.city_id',
        'ci.name as city_name',
        'st.code as state_code',
        'cu.address',
        'cu.source',
        'cu.source_partner_id',
        'pa.name as partner_name',
        'pa.partner_code',
        'cu.source_referral_code',
        'cu.attribution_type',
        'cu.attribution_locked_until',
        'cu.consent_given',
        'cu.consent_at',
        'cu.consent_ip',
        'cu.status',
        'cu.last_login_at',
        'cu.created_at',
        'cu.updated_at',
        this.database.raw(
          '(SELECT COUNT(*)::int FROM leads l WHERE l.customer_id = cu.id AND l.deleted_at IS NULL) as leads_count',
        ),
        this.database.raw(
          '(SELECT COUNT(*)::int FROM bookings bk WHERE bk.customer_id = cu.id) as bookings_count',
        ),
        this.database.raw(
          "(SELECT COALESCE(SUM(bk.total_value), 0)::numeric FROM bookings bk WHERE bk.customer_id = cu.id AND bk.status IN ('confirmed', 'builder_confirmed', 'crm_verified', 'pending')) as total_value",
        ),
      );

    return { rows: rows as CustomerRowRaw[], total };
  }

  async getCustomerDetailRaw(cityId: number, customerId: number): Promise<CustomerRowRaw | null> {
    const row = await this.database('customers as cu')
      .leftJoin('partners as pa', 'pa.id', 'cu.source_partner_id')
      .leftJoin('cities as ci', 'ci.id', 'cu.city_id')
      .leftJoin('states as st', 'st.id', 'ci.state_id')
      .where('cu.id', customerId)
      .where('cu.city_id', cityId)
      .whereNull('cu.deleted_at')
      .select(
        'cu.id',
        'cu.customer_code',
        'cu.first_name',
        'cu.last_name',
        'cu.email',
        'cu.mobile',
        'cu.email_verified',
        'cu.mobile_verified',
        'cu.city_id',
        'ci.name as city_name',
        'st.code as state_code',
        'cu.address',
        'cu.source',
        'cu.source_partner_id',
        'pa.name as partner_name',
        'pa.partner_code',
        'cu.source_referral_code',
        'cu.attribution_type',
        'cu.attribution_locked_until',
        'cu.consent_given',
        'cu.consent_at',
        'cu.consent_ip',
        'cu.status',
        'cu.last_login_at',
        'cu.created_at',
        'cu.updated_at',
      )
      .first();

    return (row as CustomerRowRaw | undefined) ?? null;
  }

  async getCustomerLeads(customerId: number): Promise<CustomerLeadItem[]> {
    const rows = await this.database('leads as l')
      .leftJoin('projects as pr', 'pr.id', 'l.project_id')
      .leftJoin('partners as pa', 'pa.id', 'l.source_partner_id')
      .leftJoin('users as u', 'u.id', 'l.current_assigned_to')
      .where('l.customer_id', customerId)
      .whereNull('l.deleted_at')
      .orderBy('l.created_at', 'desc')
      .select(
        'l.id',
        'l.lead_code',
        'l.status',
        'l.source',
        'l.created_at',
        'l.updated_at',
        'pr.id as project_id',
        'pr.name as project_name',
        'pa.id as partner_id',
        'pa.name as partner_name',
        'u.id as assigned_id',
        'u.first_name as assigned_first',
        'u.last_name as assigned_last',
      );

    return rows.map((r) => ({
      id: Number(r.id),
      lead_code: String(r.lead_code),
      status: String(r.status),
      project: r.project_id
        ? { id: Number(r.project_id), name: String(r.project_name) }
        : null,
      source: String(r.source),
      source_partner: r.partner_id
        ? { id: Number(r.partner_id), name: String(r.partner_name) }
        : null,
      assigned_to: r.assigned_id
        ? {
            id: Number(r.assigned_id),
            name: fullName(r.assigned_first, r.assigned_last),
          }
        : null,
      created_at: new Date(String(r.created_at)).toISOString(),
      updated_at: new Date(String(r.updated_at)).toISOString(),
    }));
  }

  async getCustomerBookings(customerId: number): Promise<CustomerBookingItem[]> {
    const rows = await this.database('bookings as bk')
      .leftJoin('projects as pr', 'pr.id', 'bk.project_id')
      .leftJoin('units as u', 'u.id', 'bk.unit_id')
      .leftJoin('partners as pa', 'pa.id', 'bk.partner_id')
      .where('bk.customer_id', customerId)
      .orderBy('bk.created_at', 'desc')
      .select(
        'bk.id',
        'bk.booking_code',
        'bk.status',
        'bk.booking_date',
        'bk.booking_amount',
        'bk.total_value',
        'bk.agreement_value',
        'bk.created_at',
        'pr.id as project_id',
        'pr.name as project_name',
        'u.id as unit_id',
        'u.unit_number',
        'u.unit_type',
        'pa.id as partner_id',
        'pa.name as partner_name',
      );

    return rows.map((r) => ({
      id: Number(r.id),
      booking_code: String(r.booking_code),
      status: String(r.status),
      project: r.project_id
        ? { id: Number(r.project_id), name: String(r.project_name) }
        : null,
      unit: r.unit_id
        ? {
            id: Number(r.unit_id),
            unit_number: String(r.unit_number),
            unit_type: r.unit_type ? String(r.unit_type) : null,
          }
        : null,
      partner: r.partner_id
        ? { id: Number(r.partner_id), name: String(r.partner_name) }
        : null,
      booking_date: String(r.booking_date).slice(0, 10),
      booking_amount: r.booking_amount !== null ? Number(r.booking_amount) : null,
      total_value: r.total_value !== null ? Number(r.total_value) : null,
      agreement_value: r.agreement_value !== null ? Number(r.agreement_value) : null,
      created_at: new Date(String(r.created_at)).toISOString(),
    }));
  }

  async getCustomerCommunications(customerId: number): Promise<CustomerCommunicationItem[]> {
    const leadIdsRows = await this.database('leads')
      .where({ customer_id: customerId })
      .whereNull('deleted_at')
      .select('id');
    const leadIds = leadIdsRows.map((l) => Number(l.id));

    const rows = await this.database('communications as c')
      .leftJoin('users as u', 'u.id', 'c.user_id')
      .where((sub) => {
        sub.where((q) => q.where('c.entity_type', 'customer').where('c.entity_id', customerId));
        if (leadIds.length > 0) {
          sub.orWhere((q) => q.where('c.entity_type', 'lead').whereIn('c.entity_id', leadIds));
        }
      })
      .orderBy('c.created_at', 'desc')
      .select(
        'c.id',
        'c.channel',
        'c.direction',
        'c.content',
        'c.duration',
        'c.recording_url',
        'c.status',
        'c.created_at',
        'u.id as user_id',
        'u.first_name',
        'u.last_name',
      );

    return rows.map((r) => ({
      id: Number(r.id),
      channel: String(r.channel),
      direction: String(r.direction),
      content: r.content ? String(r.content) : null,
      duration_seconds: r.duration !== null && r.duration !== undefined ? Number(r.duration) : null,
      recording_url: r.recording_url ? String(r.recording_url) : null,
      status: r.status ? String(r.status) : null,
      user: r.user_id
        ? { id: Number(r.user_id), name: fullName(r.first_name, r.last_name) }
        : null,
      created_at: new Date(String(r.created_at)).toISOString(),
    }));
  }

  async getCompletedSiteVisitsCount(customerId: number): Promise<number> {
    const row = await this.database('site_visits as sv')
      .join('leads as l', 'l.id', 'sv.lead_id')
      .where('l.customer_id', customerId)
      .where('sv.status', 'completed')
      .count('* as cnt')
      .first();
    return toNum(row?.cnt);
  }

  async getEditHistory(customerId: number): Promise<CustomerEditHistoryItem[]> {
    const rows = await this.database('customer_edit_history as ceh')
      .leftJoin('users as u', 'u.id', 'ceh.edited_by')
      .where('ceh.customer_id', customerId)
      .orderBy('ceh.created_at', 'desc')
      .orderBy('ceh.id', 'desc')
      .select(
        'ceh.id',
        'ceh.field_name',
        'ceh.old_value',
        'ceh.new_value',
        'ceh.edit_reason',
        'ceh.created_at',
        'u.id as user_id',
        'u.first_name',
        'u.last_name',
      );

    return rows.map((r) => ({
      id: Number(r.id),
      field_name: String(r.field_name),
      old_value: r.old_value !== null ? String(r.old_value) : null,
      new_value: r.new_value !== null ? String(r.new_value) : null,
      edit_reason: String(r.edit_reason),
      edited_by: r.user_id
        ? { id: Number(r.user_id), name: fullName(r.first_name, r.last_name) }
        : null,
      created_at: new Date(String(r.created_at)).toISOString(),
    }));
  }

  async getTimelineEvents(
    customerId: number,
    custRaw: CustomerRowRaw,
  ): Promise<CustomerTimelineEvent[]> {
    const [leads, bookings, siteVisits] = await Promise.all([
      this.getCustomerLeads(customerId),
      this.getCustomerBookings(customerId),
      this.database('site_visits as sv')
        .join('leads as l', 'l.id', 'sv.lead_id')
        .leftJoin('users as u', 'u.id', 'sv.assigned_sales_executive')
        .where('l.customer_id', customerId)
        .select(
          'sv.site_visit_code',
          'sv.status',
          'sv.scheduled_date',
          'sv.feedback',
          'sv.created_at',
          'u.id as user_id',
          'u.first_name',
          'u.last_name',
        ),
    ]);

    const events: CustomerTimelineEvent[] = [
      {
        type: 'customer_created',
        timestamp: new Date(custRaw.created_at).toISOString(),
        actor: custRaw.partner_name
          ? { type: 'partner', id: custRaw.source_partner_id, name: custRaw.partner_name }
          : { type: 'system', name: custRaw.source },
        description: custRaw.partner_name
          ? `Customer created from partner submission (${custRaw.partner_name})`
          : `Customer created (${custRaw.source})`,
      },
    ];

    for (const l of leads) {
      events.push({
        type: 'lead_created',
        timestamp: l.created_at,
        actor: l.source_partner
          ? { type: 'partner', id: l.source_partner.id, name: l.source_partner.name }
          : { type: 'system', name: l.source },
        description: `Lead ${l.lead_code} created${l.project ? ` for ${l.project.name}` : ''}`,
      });
    }

    for (const sv of siteVisits) {
      const execName = sv.user_id ? fullName(sv.first_name, sv.last_name) : 'Sales Executive';
      events.push({
        type: sv.status === 'completed' ? 'site_visit_completed' : 'site_visit_scheduled',
        timestamp: new Date(String(sv.created_at)).toISOString(),
        actor: sv.user_id
          ? { type: 'user', id: Number(sv.user_id), name: execName }
          : { type: 'system', name: 'System' },
        description:
          sv.status === 'completed'
            ? `Site visit ${String(sv.site_visit_code)} completed${sv.feedback ? ` — ${String(sv.feedback)}` : ''}`
            : `Site visit ${String(sv.site_visit_code)} scheduled for ${String(sv.scheduled_date).slice(0, 10)}`,
      });
    }

    for (const bk of bookings) {
      events.push({
        type: bk.status === 'confirmed' ? 'booking_confirmed' : 'booking_created',
        timestamp: bk.created_at,
        actor: { type: 'system', name: 'Booking Workflow' },
        description: `Booking ${bk.booking_code} (${bk.status})${bk.project ? ` · ${bk.project.name}` : ''}`,
      });
    }

    events.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    return events;
  }

  async getStats(cityId: number) {
    const [totalRow, monthNewRow, activeRow, bookedRow, sourceRows, attrRows, consentRows] =
      await Promise.all([
        this.database('customers')
          .where({ city_id: cityId })
          .whereNull('deleted_at')
          .count('* as cnt')
          .first(),
        this.database('customers')
          .where({ city_id: cityId })
          .whereNull('deleted_at')
          .whereRaw("created_at >= date_trunc('month', NOW())")
          .count('* as cnt')
          .first(),
        this.database('customers')
          .where({ city_id: cityId, status: 'active' })
          .whereNull('deleted_at')
          .count('* as cnt')
          .first(),
        this.database('customers as cu')
          .where('cu.city_id', cityId)
          .whereNull('cu.deleted_at')
          .whereExists((sub) => {
            sub
              .select(this.database.raw('1'))
              .from('bookings as bk')
              .whereRaw('bk.customer_id = cu.id')
              .where('bk.status', 'confirmed');
          })
          .count('* as cnt')
          .first(),
        this.database('customers')
          .where({ city_id: cityId })
          .whereNull('deleted_at')
          .groupBy('source')
          .select('source', this.database.raw('COUNT(*)::int as cnt')),
        this.database('customers')
          .where({ city_id: cityId })
          .whereNull('deleted_at')
          .groupBy('attribution_type')
          .select('attribution_type', this.database.raw('COUNT(*)::int as cnt')),
        this.database('customers')
          .where({ city_id: cityId })
          .whereNull('deleted_at')
          .groupBy('consent_given')
          .select('consent_given', this.database.raw('COUNT(*)::int as cnt')),
      ]);

    const total = toNum(totalRow?.cnt);
    const withBooking = toNum(bookedRow?.cnt);
    const by_source: Record<string, number> = {};
    for (const r of sourceRows) by_source[String(r.source)] = toNum(r.cnt);
    const by_attribution: Record<string, number> = {};
    for (const r of attrRows) by_attribution[String(r.attribution_type ?? 'company')] = toNum(r.cnt);
    let consent_given = 0;
    let consent_pending = 0;
    for (const r of consentRows) {
      if (r.consent_given) consent_given = toNum(r.cnt);
      else consent_pending = toNum(r.cnt);
    }

    return {
      total_customers: total,
      this_month: {
        new_customers: toNum(monthNewRow?.cnt),
        active_customers: toNum(activeRow?.cnt),
        customers_with_booking: withBooking,
        conversion_percent: total > 0 ? Number(((withBooking / total) * 100).toFixed(2)) : 0,
      },
      by_source,
      by_attribution,
      consent_given,
      consent_pending,
    };
  }
}

export const customersRepository = new CustomersRepository();
