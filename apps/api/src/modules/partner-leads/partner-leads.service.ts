import crypto from 'node:crypto';
import type { Knex } from 'knex';
import { db, withTransaction } from '../../core/database/index.js';
import {
  AppError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';
import { logAudit } from '../audit/audit.service.js';
import type { PartnerScope } from '../partner-dashboard/partner-dashboard.service.js';
import {
  listLeadSiteVisitsLite,
  scheduleSiteVisitWithAutoSe,
} from '../site-visits/schedule-site-visit.helper.js';

export const PARTNER_LEAD_STATUS_LABELS: Record<string, string> = {
  new: 'New',
  assigned: 'Under Review',
  first_call_completed: 'Contacted',
  interested: 'Interested',
  not_interested: 'Not Interested',
  follow_up: 'Follow-up',
  site_visit_scheduled: 'Site Visit Scheduled',
  site_visit_completed: 'Site Visit Completed',
  booking_completed: 'Booking In Progress',
  booking_verified: 'Booking Confirmed',
  commission_received: 'Booking Confirmed',
  partner_paid: 'Commission Paid',
  lost: 'Lost',
  cancelled: 'Cancelled',
  duplicate: 'Duplicate',
  invalid: 'Invalid',
};

export function mapPartnerLeadStatus(status: string): string {
  return PARTNER_LEAD_STATUS_LABELS[status] ?? status.replace(/_/g, ' ');
}

export function maskPartnerLeadMobile(mobile: string): string {
  const clean = mobile.trim();
  if (clean.length < 6) return '*****';
  return `${clean.slice(0, 5)}****${clean.slice(-1)}`;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  return v ? String(v) : new Date().toISOString();
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export interface SubmitPartnerLeadInput {
  customer_name: string;
  customer_mobile: string;
  customer_email?: string | null;
  city_id: number;
  project_id: number;
  property_type?: string | null;
  budget_min?: number | null;
  budget_max?: number | null;
  preferred_location?: string | null;
  notes?: string | null;
  consent_given: boolean;
}

export async function listPartnerLeads(
  scope: PartnerScope,
  query: {
    search?: string;
    status?: string;
    project_id?: number;
    date_from?: string;
    date_to?: string;
    page: number;
    limit: number;
    sort_by: 'created_at' | 'status';
    sort_order: 'asc' | 'desc';
  },
) {
  const offset = (query.page - 1) * query.limit;

  const base = db('leads as l')
    .join('customers as c', 'c.id', 'l.customer_id')
    .leftJoin('projects as p', 'p.id', 'l.project_id')
    .where('l.source_partner_id', scope.id)
    .whereNull('l.deleted_at')
    .andWhere((qb) => {
      qb.whereNull('p.billing_model').orWhereNot('p.billing_model', 'lead_sale');
    });

  const apply = (qb: Knex.QueryBuilder) => {
    let q = qb;
    if (query.status && query.status !== 'all') {
      if (query.status === 'approved') {
        q = q.whereNot('l.duplicate_status', 'rejected').whereNotIn('l.status', ['duplicate', 'invalid']);
      } else {
        q = q.where('l.status', query.status);
      }
    }
    if (query.project_id) q = q.where('l.project_id', query.project_id);
    if (query.date_from) q = q.where('l.created_at', '>=', `${query.date_from}T00:00:00Z`);
    if (query.date_to) q = q.where('l.created_at', '<=', `${query.date_to}T23:59:59Z`);
    if (query.search?.trim()) {
      const safe = `%${query.search.trim()}%`;
      q = q.where((sub) => {
        sub
          .whereILike('l.lead_code', safe)
          .orWhereILike('c.first_name', safe)
          .orWhereILike('c.last_name', safe)
          .orWhereILike('c.mobile', safe);
      });
    }
    return q;
  };

  const countRow = await apply(base.clone()).count('* as cnt').first();
  const total = num(countRow?.cnt);

  const rows = await apply(base.clone())
    .select(
      'l.id',
      'l.lead_code',
      'l.status',
      'l.duplicate_status',
      'l.created_at',
      'l.updated_at',
      db.raw("NULLIF(TRIM(COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, '')), '') AS customer_name"),
      'c.mobile as customer_mobile',
      'p.id as project_id',
      'p.name as project_name',
    )
    .orderBy(`l.${query.sort_by}`, query.sort_order)
    .limit(query.limit)
    .offset(offset);

  return {
    data: rows.map((r: Record<string, unknown>) => ({
      id: Number(r.id),
      lead_code: String(r.lead_code),
      customer: {
        name: String(r.customer_name ?? 'Customer'),
        mobile: maskPartnerLeadMobile(String(r.customer_mobile ?? '')),
      },
      project: r.project_id
        ? { id: Number(r.project_id), name: String(r.project_name ?? 'Project') }
        : null,
      status: String(r.status),
      status_display: mapPartnerLeadStatus(String(r.status)),
      duplicate_status: String(r.duplicate_status ?? 'none'),
      submitted_at: toIso(r.created_at),
      updated_at: toIso(r.updated_at),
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
    },
  };
}

export async function getPartnerLeadStats(scope: PartnerScope) {
  const [totalRow, approvedRow, dupRow, rejectedRow, bookedRow, payableRow] = await Promise.all([
    db('leads').where({ source_partner_id: scope.id }).whereNull('deleted_at').count('* as cnt').first(),
    db('leads')
      .where({ source_partner_id: scope.id })
      .whereNull('deleted_at')
      .whereNot('duplicate_status', 'rejected')
      .whereNotIn('status', ['duplicate', 'invalid'])
      .count('* as cnt')
      .first(),
    db('leads')
      .where({ source_partner_id: scope.id, duplicate_status: 'pending_review' })
      .whereNull('deleted_at')
      .count('* as cnt')
      .first(),
    db('leads')
      .where({ source_partner_id: scope.id })
      .whereNull('deleted_at')
      .whereIn('status', ['duplicate', 'invalid'])
      .count('* as cnt')
      .first(),
    db('bookings').where({ partner_id: scope.id, status: 'confirmed' }).count('* as cnt').first(),
    db('partner_commissions').where({ partner_id: scope.id, status: 'payable' }).sum('total_amount as total').first(),
  ]);

  return {
    partner_id: scope.id,
    total_leads: num(totalRow?.cnt),
    approved_leads: num(approvedRow?.cnt),
    duplicate_pending: num(dupRow?.cnt),
    rejected_leads: num(rejectedRow?.cnt),
    bookings_confirmed: num(bookedRow?.cnt),
    commission_payable: num(payableRow?.total),
  };
}

export async function getPartnerLeadFilters(scope: PartnerScope) {
  const cities = await db('partner_city_mappings as pcm')
    .join('cities as c', 'c.id', 'pcm.city_id')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .where('pcm.partner_id', scope.id)
    .where('pcm.status', 'active')
    .where('c.status', 'active')
    .whereNull('c.deleted_at')
    .select('c.id', 'c.name', 's.code as state_code')
    .orderBy('c.name', 'asc');

  const cityIds = cities.map((c) => Number(c.id));
  const projects =
    cityIds.length > 0
      ? await db('projects')
          .whereIn('city_id', cityIds)
          .where({ status: 'published' })
          .whereNot('billing_model', 'lead_sale')
          .whereNull('deleted_at')
          .select('id', 'name', 'city_id')
          .orderBy('name', 'asc')
      : [];

  return {
    mapped_cities: cities.map((c) => ({
      id: Number(c.id),
      name: String(c.name),
      state_code: String(c.state_code ?? ''),
    })),
    projects_in_mapped_cities: projects.map((p) => ({
      id: Number(p.id),
      name: String(p.name),
      city_id: Number(p.city_id),
    })),
    statuses: [
      { value: 'new', label: 'New' },
      { value: 'assigned', label: 'Under Review' },
      { value: 'interested', label: 'Interested' },
      { value: 'not_interested', label: 'Not Interested' },
      { value: 'site_visit_scheduled', label: 'Site Visit Scheduled' },
      { value: 'site_visit_completed', label: 'Site Visit Completed' },
      { value: 'booking_completed', label: 'Booking In Progress' },
      { value: 'booking_verified', label: 'Booking Confirmed' },
      { value: 'partner_paid', label: 'Commission Paid' },
      { value: 'lost', label: 'Lost' },
      { value: 'cancelled', label: 'Cancelled' },
      { value: 'duplicate', label: 'Duplicate' },
      { value: 'invalid', label: 'Invalid' },
    ],
  };
}

export async function submitPartnerLead(
  scope: PartnerScope,
  input: SubmitPartnerLeadInput,
  ipAddress: string,
) {
  if (!input.consent_given) {
    throw new ValidationError('Customer contact consent is required.');
  }
  if (
    input.budget_min !== null &&
    input.budget_min !== undefined &&
    input.budget_max !== null &&
    input.budget_max !== undefined &&
    input.budget_min > input.budget_max
  ) {
    throw new ValidationError('Minimum budget cannot exceed maximum budget.');
  }

  // Verify city is actively mapped to this partner
  const mapping = await db('partner_city_mappings')
    .where({ partner_id: scope.id, city_id: input.city_id, status: 'active' })
    .first();
  if (!mapping) {
    throw new ForbiddenError('You can only submit leads in your mapped cities.');
  }

  // Verify project is published and in the selected city
  const project = await db('projects')
    .where({
      id: input.project_id,
      city_id: input.city_id,
      status: 'published',
    })
    .whereNull('deleted_at')
    .first();
  if (!project) {
    throw new ForbiddenError('Selected project is not published in this city.');
  }
  if (String(project.billing_model ?? 'commission') === 'lead_sale') {
    throw new ForbiddenError('Leads cannot be submitted for Lead Sale projects.');
  }

  // Rate limit: 50 leads/day per partner
  const todayStart = `${new Date().toISOString().slice(0, 10)}T00:00:00Z`;
  const todayCountRow = await db('leads')
    .where({ source_partner_id: scope.id })
    .where('created_at', '>=', todayStart)
    .count('* as cnt')
    .first();
  if (num(todayCountRow?.cnt) >= 50) {
    throw new AppError('Daily submission limit reached (50 leads/day). Try again tomorrow.', {
      statusCode: 429,
      code: 'RATE_LIMIT_EXCEEDED',
    });
  }

  const lockSetting = await db('settings').where({ key: 'lead.attribution_lock_days' }).first();
  const lockDays = num(lockSetting?.value ?? 90) || 90;
  const lockedUntil = new Date(Date.now() + lockDays * 24 * 60 * 60 * 1000);

  return withTransaction(async (trx) => {
    const cleanMobile = input.customer_mobile.trim();
    const existingLead = await trx('leads as l')
      .join('customers as c', 'c.id', 'l.customer_id')
      .where('c.mobile', cleanMobile)
      .where('l.project_id', input.project_id)
      .whereNull('l.deleted_at')
      .select('l.id', 'l.lead_code')
      .first();

    let customer = await trx('customers')
      .where({ mobile: cleanMobile })
      .whereNull('deleted_at')
      .first();

    if (!customer) {
      const nameParts = input.customer_name.trim().split(/\s+/);
      const firstName = nameParts[0] ?? input.customer_name.trim();
      const lastName = nameParts.slice(1).join(' ') || null;
      const customerCode = `CUST-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      const [createdCustomer] = await trx('customers')
        .insert({
          customer_code: customerCode,
          first_name: firstName,
          last_name: lastName,
          email: input.customer_email?.trim() || null,
          mobile: cleanMobile,
          city_id: input.city_id,
          source: 'partner',
          source_partner_id: scope.id,
          source_referral_code: scope.referral_code,
          attribution_type: 'partner',
          attribution_locked_until: lockedUntil,
          consent_given: true,
          consent_at: trx.fn.now(),
          consent_ip: ipAddress,
          status: 'active',
        })
        .returning('*');
      customer = createdCustomer;
    }

    const isDuplicate = Boolean(existingLead);
    const duplicateStatus = isDuplicate ? 'pending_review' : 'none';
    const leadCode = `LEAD-${Date.now().toString().slice(-6)}${crypto.randomInt(10, 99)}`;
    const noteParts = [
      input.property_type ? `Type: ${input.property_type}` : null,
      input.budget_min || input.budget_max
        ? `Budget: ₹${input.budget_min ?? 0} - ₹${input.budget_max ?? 0}`
        : null,
      input.preferred_location ? `Location: ${input.preferred_location}` : null,
      input.notes?.trim() || null,
    ].filter(Boolean);

    const [createdLead] = await trx('leads')
      .insert({
        lead_code: leadCode,
        customer_id: customer.id,
        project_id: input.project_id,
        city_id: input.city_id,
        source: 'partner',
        source_partner_id: scope.id,
        source_referral_code: scope.referral_code,
        attribution_type: 'partner',
        attribution_locked_until: lockedUntil,
        status: 'new',
        duplicate_status: duplicateStatus,
        duplicate_of_lead_id: existingLead ? existingLead.id : null,
        assignment_queue: 'call_center',
        notes: noteParts.join(' | ') || null,
      })
      .returning('*');

    await trx('lead_status_history').insert({
      lead_id: createdLead.id,
      to_status: 'new',
      notes: isDuplicate
        ? 'Submitted by partner (flagged for duplicate review)'
        : 'Submitted by partner',
    });

    if (isDuplicate) {
      try {
        const admins = await trx('users as u')
          .join('roles as r', 'r.id', 'u.role_id')
          .whereIn('r.slug', ['city_admin', 'call_center', 'super_admin'])
          .where('u.is_active', true)
          .andWhere((qb) => {
            qb.where('u.city_id', input.city_id).orWhere('r.slug', 'super_admin');
          })
          .select('u.id');
        if (admins.length > 0) {
          await trx('notifications').insert(
            admins.map((a: Record<string, unknown>) => ({
              user_id: Number(a.id),
              type: 'duplicate_lead_submitted',
              title: `Duplicate Lead Submitted: ${leadCode}`,
              message: `Partner ${scope.name} submitted a duplicate lead for ${String(project.name)}. Admin review required.`,
              reference_type: 'lead',
              reference_id: Number(createdLead.id),
            })),
          );
        }
      } catch {
        // Non-blocking notification
      }
    }

    await logAudit(
      {
        user_type: 'partner',
        user_id: scope.id,
        entity_type: 'lead',
        entity_id: Number(createdLead.id),
        entity_label: leadCode,
        city_id: input.city_id,
        action: 'create',
        old_value: null,
        new_value: {
          lead_code: leadCode,
          project_id: input.project_id,
          duplicate_status: duplicateStatus,
        },
        ip_address: ipAddress,
      },
      trx,
    );

    return {
      id: Number(createdLead.id),
      lead_code: leadCode,
      status: 'new',
      status_display: 'New',
      duplicate_status: duplicateStatus,
      ...(isDuplicate
        ? {
            duplicate_message:
              'This customer has been previously contacted for this project. Your lead has been submitted for admin review.',
          }
        : {}),
      project: { id: Number(project.id), name: String(project.name) },
      submitted_at: toIso(createdLead.created_at),
      message: isDuplicate
        ? 'Lead submitted for review (duplicate detected).'
        : 'Lead submitted successfully. Company team will contact the customer.',
    };
  });
}

export async function getPartnerLeadDetail(scope: PartnerScope, leadId: number) {
  const lead = await db('leads as l')
    .join('customers as c', 'c.id', 'l.customer_id')
    .leftJoin('projects as p', 'p.id', 'l.project_id')
    .leftJoin('builders as bl', 'bl.id', 'p.builder_id')
    .leftJoin('cities as ci', 'ci.id', 'l.city_id')
    .leftJoin('states as st', 'st.id', 'ci.state_id')
    .where('l.id', leadId)
    .whereNull('l.deleted_at')
    .andWhere((qb) => {
      qb.whereNull('p.billing_model').orWhereNot('p.billing_model', 'lead_sale');
    })
    .select(
      'l.*',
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
    )
    .first();

  if (!lead) throw new NotFoundError('Lead not found.');
  if (Number(lead.source_partner_id) !== scope.id) {
    throw new ForbiddenError("You don't have access to this lead.");
  }

  const [booking, commission, timeline] = await Promise.all([
    db('bookings as b')
      .leftJoin('units as u', 'u.id', 'b.unit_id')
      .where('b.lead_id', leadId)
      .select(
        'b.id',
        'b.booking_code',
        'b.booking_date',
        'b.status',
        'b.agreement_value',
        'u.unit_number',
        'u.unit_type',
        'u.area_sqft',
      )
      .orderBy('b.created_at', 'desc')
      .first(),
    db('partner_commissions as pc')
      .join('bookings as b', 'b.id', 'pc.booking_id')
      .where('b.lead_id', leadId)
      .where('pc.partner_id', scope.id)
      .select('pc.id', 'pc.total_amount', 'pc.status', 'pc.created_at')
      .orderBy('pc.created_at', 'desc')
      .first(),
    db('lead_status_history')
      .where({ lead_id: leadId })
      .orderBy('created_at', 'asc')
      .limit(20),
  ]);

  return {
    id: Number(lead.id),
    lead_code: String(lead.lead_code),
    status: String(lead.status),
    status_display: mapPartnerLeadStatus(String(lead.status)),
    duplicate_status: String(lead.duplicate_status ?? 'none'),
    customer: {
      name: String(lead.customer_name ?? 'Customer'),
      mobile: String(lead.customer_mobile ?? ''),
      email: lead.customer_email ? String(lead.customer_email) : null,
    },
    project: {
      id: Number(lead.project_id),
      project_code: String(lead.project_code ?? ''),
      name: String(lead.project_name ?? ''),
      builder: lead.builder_id ? { id: Number(lead.builder_id), name: String(lead.builder_name) } : null,
      city: { id: Number(lead.city_id), name: String(lead.city_name ?? ''), state_code: String(lead.state_code ?? '') },
      location: lead.project_location ? String(lead.project_location) : null,
    },
    submission: {
      submitted_at: toIso(lead.created_at),
      updated_at: toIso(lead.updated_at),
      source: 'partner',
      source_partner: {
        id: scope.id,
        partner_code: scope.partner_code,
        name: scope.name,
        referral_code: String(lead.source_referral_code ?? scope.referral_code),
      },
      attribution_type: String(lead.attribution_type ?? 'partner'),
      attribution_locked_until: lead.attribution_locked_until
        ? toIso(lead.attribution_locked_until)
        : null,
      notes: lead.notes ? String(lead.notes) : null,
    },
    booking: booking
      ? {
          id: Number(booking.id),
          booking_code: String(booking.booking_code),
          booking_date: booking.booking_date instanceof Date ? booking.booking_date.toISOString().slice(0, 10) : String(booking.booking_date),
          status: String(booking.status),
          status_display: String(booking.status).replace(/_/g, ' '),
          unit: {
            unit_number: String(booking.unit_number ?? '—'),
            unit_type: String(booking.unit_type ?? '—'),
            area_sqft: num(booking.area_sqft),
          },
          agreement_value: num(booking.agreement_value),
        }
      : null,
    commission: commission
      ? {
          id: Number(commission.id),
          amount: num(commission.total_amount),
          status: String(commission.status),
          status_display: String(commission.status).replace(/_/g, ' '),
          calculated_at: toIso(commission.created_at),
          view_details_link: '/partner/commissions',
        }
      : null,
    timeline_preview: timeline.map((t) => ({
      date: toIso(t.created_at).slice(0, 10),
      status: String(t.to_status),
      event: mapPartnerLeadStatus(String(t.to_status)),
    })),
    actions_available: {
      can_edit: false,
      can_delete: false,
      can_view_booking: Boolean(booking),
      can_view_commission: Boolean(commission),
    },
  };
}

export async function getPartnerLeadTimeline(scope: PartnerScope, leadId: number) {
  const lead = await db('leads')
    .select('id', 'lead_code', 'source_partner_id')
    .where({ id: leadId })
    .whereNull('deleted_at')
    .first();
  if (!lead) throw new NotFoundError('Lead not found.');
  if (Number(lead.source_partner_id) !== scope.id) {
    throw new ForbiddenError("You don't have access to this lead.");
  }

  const rows = await db('lead_status_history')
    .where({ lead_id: leadId })
    .orderBy('created_at', 'asc');

  return {
    lead_id: Number(lead.id),
    lead_code: String(lead.lead_code),
    total_events: rows.length,
    events: rows.map((r) => ({
      date: toIso(r.created_at).slice(0, 10),
      status: String(r.to_status),
      display: mapPartnerLeadStatus(String(r.to_status)),
    })),
  };
}

export async function listPartnerLeadSiteVisits(scope: PartnerScope, leadId: number) {
  const lead = await db('leads as l')
    .leftJoin('projects as p', 'p.id', 'l.project_id')
    .select('l.id', 'l.source_partner_id', 'p.billing_model')
    .where('l.id', leadId)
    .whereNull('l.deleted_at')
    .first();
  if (!lead) throw new NotFoundError('Lead not found.');
  if (Number(lead.source_partner_id) !== scope.id) {
    throw new ForbiddenError("You don't have access to this lead.");
  }
  if (String(lead.billing_model ?? '') === 'lead_sale') {
    throw new ForbiddenError('Site visits are not available for lead-sale projects.');
  }
  const site_visits = await listLeadSiteVisitsLite(leadId);
  return { lead_id: Number(lead.id), site_visits };
}

export async function schedulePartnerLeadSiteVisit(
  scope: PartnerScope,
  leadId: number,
  input: { date: string; time: string; notes?: string | null },
  meta: { ipAddress?: string | null; userAgent?: string | null },
) {
  const lead = await db('leads as l')
    .leftJoin('projects as p', 'p.id', 'l.project_id')
    .select('l.id', 'l.project_id', 'l.source_partner_id', 'p.billing_model')
    .where('l.id', leadId)
    .whereNull('l.deleted_at')
    .first();
  if (!lead) throw new NotFoundError('Lead not found.');
  if (Number(lead.source_partner_id) !== scope.id) {
    throw new ForbiddenError("You don't have access to this lead.");
  }
  if (String(lead.billing_model ?? '') === 'lead_sale') {
    throw new ForbiddenError('Site visits cannot be scheduled for lead-sale projects.');
  }
  return scheduleSiteVisitWithAutoSe({
    leadId,
    projectId: lead.project_id ? Number(lead.project_id) : null,
    scheduledDate: input.date,
    scheduledTime: input.time,
    notes: input.notes ?? null,
    actor: {
      userType: 'partner',
      userId: null,
      auditUserId: scope.id,
      label: `Partner ${scope.name}`,
    },
    ipAddress: meta.ipAddress ?? null,
    userAgent: meta.userAgent ?? null,
  });
}
