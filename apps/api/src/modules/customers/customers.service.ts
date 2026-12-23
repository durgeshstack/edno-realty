import {
  CUSTOMER_LOCKED_FIELDS,
  LEAD_TERMINAL_STATUSES,
  type CustomerBookingItem,
  type CustomerCityRef,
  type CustomerCommunicationItem,
  type CustomerDetailRecord,
  type CustomerEditHistoryItem,
  type CustomerLeadItem,
  type CustomerListItem,
  type CustomerListResponse,
  type CustomerStatsResponse,
  type CustomerTimelineEvent,
  type CustomerUpdateResponse,
} from '@real-estate/shared';
import type {
  CustomerListQueryInput,
  CustomerTimelineQueryInput,
  UpdateCustomerInput,
} from '@real-estate/validation';
import { withTransaction } from '../../core/database/index.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../core/errors/index.js';
import { logAudit } from '../audit/audit.service.js';
import { customersRepository, type CustomersRepository } from './customers.repository.js';
import type { CustomerActor, CustomerRowRaw } from './customers.types.js';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function toIso(val: unknown): string {
  return new Date(String(val)).toISOString();
}

export function maskCustomerMobile(mobile: string | null | undefined): string {
  if (!mobile) return '—';
  const cleaned = String(mobile).trim();
  if (cleaned.length < 6) return '****';
  return `${cleaned.slice(0, 5)}****${cleaned.slice(-1)}`;
}

function mapCustomerListRow(row: CustomerRowRaw, maskPii: boolean): CustomerListItem {
  const first = String(row.first_name ?? '').trim();
  const last = String(row.last_name ?? '').trim();
  const full = `${first} ${last}`.trim() || String(row.customer_code);
  const rawMobile = row.mobile ? String(row.mobile) : '';

  return {
    id: Number(row.id),
    customer_code: String(row.customer_code),
    first_name: first,
    last_name: last,
    full_name: full,
    mobile: maskPii ? maskCustomerMobile(rawMobile) : rawMobile,
    email: row.email ? String(row.email) : null,
    source: String(row.source),
    source_partner: row.source_partner_id
      ? {
          id: Number(row.source_partner_id),
          name: String(row.partner_name),
          partner_code: row.partner_code ? String(row.partner_code) : null,
        }
      : null,
    attribution_type: String(row.attribution_type ?? 'company'),
    attribution_locked_until: row.attribution_locked_until ? toIso(row.attribution_locked_until) : null,
    consent_given: Boolean(row.consent_given),
    status: String(row.status),
    leads_count: Number(row.leads_count ?? 0),
    bookings_count: Number(row.bookings_count ?? 0),
    total_value: Number(row.total_value ?? 0),
    created_at: toIso(row.created_at),
    last_login_at: row.last_login_at ? toIso(row.last_login_at) : null,
  };
}

function buildCustomersExcelXml(rows: CustomerListItem[], cityName: string): Buffer {
  const headers = [
    'Customer Code',
    'Name',
    'Email',
    'Mobile',
    'Source',
    'Partner',
    'Attribution Type',
    'Consent',
    'Status',
    'Total Leads',
    'Total Bookings',
    'Total Value',
    'Created At',
    'Last Login',
  ];
  const headerXml = headers
    .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('');

  const dataXml = rows
    .map((c) => {
      const cells = [
        c.customer_code,
        c.full_name,
        c.email ?? '—',
        c.mobile,
        c.source,
        c.source_partner?.name ?? '—',
        c.attribution_type,
        c.consent_given ? 'Yes' : 'No',
        c.status,
        c.leads_count,
        c.bookings_count,
        c.total_value,
        c.created_at,
        c.last_login_at ?? 'Never',
      ]
        .map((cell) => `<Cell><Data ss:Type="String">${escapeXml(String(cell))}</Data></Cell>`)
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="${escapeXml(`Customers ${cityName}`)}"><Table><Row>${headerXml}</Row>${dataXml}</Table></Worksheet>
</Workbook>`;

  return Buffer.from(xml, 'utf8');
}

export class CustomersService {
  constructor(private readonly repo: CustomersRepository = customersRepository) {}

  private async resolveCityScope(actorId: number): Promise<CustomerCityRef> {
    const city = await this.repo.getCityAdminScope(actorId);
    if (!city) {
      throw new ForbiddenError('City Admin must be assigned to an active city');
    }
    return city;
  }

  async list(actorId: number, query: CustomerListQueryInput): Promise<CustomerListResponse> {
    const city = await this.resolveCityScope(actorId);
    const [{ rows, total }, partners] = await Promise.all([
      this.repo.listCustomers(city.id, query),
      this.repo.getPartnerOptions(city.id),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / query.limit));

    return {
      data: rows.map((r) => mapCustomerListRow(r, true)),
      city,
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: totalPages,
      },
      filters: {
        source: query.source,
        attribution_type: query.attribution_type,
        consent_given: query.consent_given,
      },
      options: { partners },
    };
  }

  async getById(actorId: number, customerId: number): Promise<CustomerDetailRecord> {
    const city = await this.resolveCityScope(actorId);
    const row = await this.repo.getCustomerDetailRaw(city.id, customerId);
    if (!row) {
      throw new NotFoundError('Customer not found in your city');
    }

    const [leads, bookings, communications, siteVisitsCompleted, timelineEvents] =
      await Promise.all([
        this.repo.getCustomerLeads(customerId),
        this.repo.getCustomerBookings(customerId),
        this.repo.getCustomerCommunications(customerId),
        this.repo.getCompletedSiteVisitsCount(customerId),
        this.repo.getTimelineEvents(customerId, row),
      ]);

    const activeLeads = leads.filter(
      (l) => !(LEAD_TERMINAL_STATUSES as readonly string[]).includes(l.status),
    ).length;
    const confirmedBookings = bookings.filter((b) => b.status === 'confirmed').length;
    const totalBusinessValue = bookings
      .filter((b) => b.status === 'confirmed')
      .reduce((sum, b) => sum + Number(b.total_value ?? 0), 0);

    const first = String(row.first_name ?? '').trim();
    const last = String(row.last_name ?? '').trim();
    const full = `${first} ${last}`.trim() || String(row.customer_code);

    return {
      id: Number(row.id),
      customer_code: String(row.customer_code),
      first_name: first,
      last_name: last,
      full_name: full,
      email: row.email ? String(row.email) : null,
      mobile: String(row.mobile ?? ''),
      email_verified: Boolean(row.email_verified),
      mobile_verified: Boolean(row.mobile_verified),
      city,
      address: row.address ? String(row.address) : null,
      source: String(row.source),
      source_partner: row.source_partner_id
        ? {
            id: Number(row.source_partner_id),
            name: String(row.partner_name),
            partner_code: row.partner_code ? String(row.partner_code) : null,
            referral_code: row.source_referral_code ? String(row.source_referral_code) : null,
          }
        : null,
      source_referral_code: row.source_referral_code ? String(row.source_referral_code) : null,
      attribution_type: String(row.attribution_type ?? 'company'),
      attribution_locked_until: row.attribution_locked_until ? toIso(row.attribution_locked_until) : null,
      consent_given: Boolean(row.consent_given),
      consent_at: row.consent_at ? toIso(row.consent_at) : null,
      consent_ip: row.consent_ip ? String(row.consent_ip) : null,
      status: String(row.status),
      last_login_at: row.last_login_at ? toIso(row.last_login_at) : null,
      created_at: toIso(row.created_at),
      updated_at: toIso(row.updated_at),
      summary: {
        total_leads: leads.length,
        active_leads: activeLeads,
        total_bookings: bookings.length,
        confirmed_bookings: confirmedBookings,
        total_business_value: totalBusinessValue,
        total_communications: communications.length,
        site_visits_completed: siteVisitsCompleted,
      },
      leads,
      bookings,
      communications_summary: {
        total: communications.length,
        calls: communications.filter((c) => c.channel === 'call').length,
        sms: communications.filter((c) => c.channel === 'sms').length,
        whatsapp: communications.filter((c) => c.channel === 'whatsapp').length,
        email: communications.filter((c) => c.channel === 'email').length,
        last_contact_at: communications[0]?.created_at ?? null,
      },
      timeline_preview: timelineEvents.slice(-8).map((ev) => ({
        date: ev.timestamp.slice(0, 10),
        event: ev.description,
      })),
      actions_available: {
        can_edit: true,
        can_create_lead: false,
        can_delete: false,
        can_change_attribution: false,
      },
    };
  }

  async update(
    actor: CustomerActor,
    customerId: number,
    input: UpdateCustomerInput,
    rawBody?: Record<string, unknown>,
  ): Promise<CustomerUpdateResponse> {
    const city = await this.resolveCityScope(actor.id);

    if (rawBody) {
      const attemptedLocked = CUSTOMER_LOCKED_FIELDS.filter((f) => f in rawBody);
      if (attemptedLocked.length > 0) {
        throw new ForbiddenError(`Cannot edit locked fields: ${attemptedLocked.join(', ')}`);
      }
    }

    const normalizedEmail = input.email ? input.email.trim().toLowerCase() : null;
    const normalizedMobile = input.mobile.trim();
    const normalizedAddress = input.address ? input.address.trim() : null;
    const normalizedFirst = input.first_name.trim();
    const normalizedLast = input.last_name.trim();

    return withTransaction(async (trx) => {
      const existing = await trx('customers')
        .where({ id: customerId, city_id: city.id })
        .whereNull('deleted_at')
        .first();

      if (!existing) {
        throw new NotFoundError('Customer not found in your city');
      }

      if (normalizedEmail) {
        const dupEmail = await trx('customers')
          .whereRaw('LOWER(email) = ?', [normalizedEmail])
          .whereNot({ id: customerId })
          .whereNull('deleted_at')
          .first();
        if (dupEmail) {
          throw new ConflictError('A customer with this email already exists');
        }
      }

      const dupMobile = await trx('customers')
        .where({ mobile: normalizedMobile })
        .whereNot({ id: customerId })
        .whereNull('deleted_at')
        .first();
      if (dupMobile) {
        throw new ConflictError('A customer with this mobile number already exists');
      }

      const trackedChanges: Array<{ field: string; oldVal: string | null; newVal: string | null }> =
        [];

      const compareAndTrack = (field: string, oldRaw: unknown, newVal: string | null) => {
        const oldVal = oldRaw !== null && oldRaw !== undefined ? String(oldRaw) : null;
        if ((oldVal ?? '') !== (newVal ?? '')) {
          trackedChanges.push({ field, oldVal, newVal });
        }
      };

      compareAndTrack('first_name', existing.first_name, normalizedFirst);
      compareAndTrack('last_name', existing.last_name, normalizedLast);
      compareAndTrack('email', existing.email, normalizedEmail);
      compareAndTrack('mobile', existing.mobile, normalizedMobile);
      compareAndTrack('address', existing.address, normalizedAddress);

      const now = new Date();
      await trx('customers').where({ id: customerId }).update({
        first_name: normalizedFirst,
        last_name: normalizedLast,
        email: normalizedEmail,
        mobile: normalizedMobile,
        address: normalizedAddress,
        updated_at: now,
      });

      const editHistoryIds: number[] = [];
      for (const ch of trackedChanges) {
        const [inserted] = await trx('customer_edit_history')
          .insert({
            customer_id: customerId,
            field_name: ch.field,
            old_value: ch.oldVal,
            new_value: ch.newVal,
            edit_reason: input.edit_reason,
            edited_by: actor.id,
          })
          .returning('id');
        if (inserted?.id) {
          editHistoryIds.push(Number(inserted.id));
        }
      }

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.id,
          entity_type: 'customer',
          entity_id: customerId,
          entity_label: String(existing.customer_code),
          city_id: city.id,
          action: 'update',
          old_value: Object.fromEntries(trackedChanges.map((c) => [c.field, c.oldVal])),
          new_value: {
            ...Object.fromEntries(trackedChanges.map((c) => [c.field, c.newVal])),
            edit_reason: input.edit_reason,
            summary: `Updated ${trackedChanges.map((c) => c.field).join(', ') || 'customer'} (${existing.customer_code})`,
          },
          ip_address: actor.ip ?? null,
          user_agent: actor.userAgent ?? null,
          impersonator_id: actor.impersonatorId ?? null,
        },
        trx,
      );

      return {
        id: customerId,
        updated_fields: trackedChanges.map((c) => c.field),
        edit_history_ids: editHistoryIds,
        updated_at: now.toISOString(),
        message: 'Customer contact info updated. Edit logged.',
      };
    });
  }

  async getTimeline(
    actorId: number,
    customerId: number,
    query: CustomerTimelineQueryInput,
  ): Promise<{
    customer_id: number;
    customer_code: string;
    total_events: number;
    events: CustomerTimelineEvent[];
    pagination: {
      current_page: number;
      per_page: number;
      total: number;
      total_pages: number;
    };
  }> {
    const city = await this.resolveCityScope(actorId);
    const row = await this.repo.getCustomerDetailRaw(city.id, customerId);
    if (!row) {
      throw new NotFoundError('Customer not found in your city');
    }

    const allEvents = await this.repo.getTimelineEvents(customerId, row);
    const total = allEvents.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const start = (query.page - 1) * query.limit;
    const events = allEvents.slice(start, start + query.limit);

    return {
      customer_id: customerId,
      customer_code: String(row.customer_code),
      total_events: total,
      events,
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: totalPages,
      },
    };
  }

  async getLeads(
    actorId: number,
    customerId: number,
  ): Promise<{ customer_id: number; leads: CustomerLeadItem[]; total: number }> {
    const city = await this.resolveCityScope(actorId);
    const row = await this.repo.getCustomerDetailRaw(city.id, customerId);
    if (!row) throw new NotFoundError('Customer not found in your city');
    const leads = await this.repo.getCustomerLeads(customerId);
    return { customer_id: customerId, leads, total: leads.length };
  }

  async getBookings(
    actorId: number,
    customerId: number,
  ): Promise<{ customer_id: number; bookings: CustomerBookingItem[]; total: number }> {
    const city = await this.resolveCityScope(actorId);
    const row = await this.repo.getCustomerDetailRaw(city.id, customerId);
    if (!row) throw new NotFoundError('Customer not found in your city');
    const bookings = await this.repo.getCustomerBookings(customerId);
    return { customer_id: customerId, bookings, total: bookings.length };
  }

  async getCommunications(
    actorId: number,
    customerId: number,
  ): Promise<{
    customer_id: number;
    total: number;
    communications: CustomerCommunicationItem[];
  }> {
    const city = await this.resolveCityScope(actorId);
    const row = await this.repo.getCustomerDetailRaw(city.id, customerId);
    if (!row) throw new NotFoundError('Customer not found in your city');
    const communications = await this.repo.getCustomerCommunications(customerId);
    return { customer_id: customerId, total: communications.length, communications };
  }

  async getEditHistory(
    actorId: number,
    customerId: number,
  ): Promise<{ customer_id: number; edit_history: CustomerEditHistoryItem[] }> {
    const city = await this.resolveCityScope(actorId);
    const row = await this.repo.getCustomerDetailRaw(city.id, customerId);
    if (!row) throw new NotFoundError('Customer not found in your city');
    const edit_history = await this.repo.getEditHistory(customerId);
    return { customer_id: customerId, edit_history };
  }

  async getStats(actorId: number): Promise<CustomerStatsResponse> {
    const city = await this.resolveCityScope(actorId);
    const stats = await this.repo.getStats(city.id);
    return { city_id: city.id, ...stats };
  }

  async exportExcel(
    actor: CustomerActor,
    query: CustomerListQueryInput,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const city = await this.resolveCityScope(actor.id);
    const { rows } = await this.repo.listCustomers(city.id, {
      ...query,
      page: 1,
      limit: 5000,
    });
    const items = rows.map((r) => mapCustomerListRow(r, false));

    await logAudit({
      user_type: 'user',
      user_id: actor.id,
      entity_type: 'report_export',
      entity_id: city.id,
      entity_label: `Customers_${city.name}`,
      city_id: city.id,
      action: 'export',
      old_value: null,
      new_value: {
        exported_count: items.length,
        summary: `Exported ${items.length} customers for ${city.name}`,
      },
      ip_address: actor.ip ?? null,
      user_agent: actor.userAgent ?? null,
      impersonator_id: actor.impersonatorId ?? null,
    });

    const dateStr = new Date().toISOString().slice(0, 10);
    const safeCity = city.name.replaceAll(/[^a-zA-Z0-9_-]/g, '_');
    return {
      buffer: buildCustomersExcelXml(items, city.name),
      fileName: `Customers_${safeCity}_${dateStr}.xls`,
    };
  }
}

export const customersService = new CustomersService();
