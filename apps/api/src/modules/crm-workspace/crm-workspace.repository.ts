import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import { SOURCE_PRIORITY_ORDER, CRM_SLA_TARGET_MINUTES } from './crm-workspace.constants.js';
import type {
  CrmBookingWatchItem,
  CrmCommunicationItem,
  CrmLeadItem,
  CrmProjectFunnelItem,
  CrmSiteVisitItem,
  CrmTeamMember,
  CrmUnitRef,
} from './crm-workspace.types.js';

function maskMobile(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (s.length < 4) return '••••';
  return `${s.slice(0, 5)} •••${s.slice(-2)}`;
}

function toIso(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function daysRemaining(iso: string | null): number {
  if (!iso) return 0;
  const diff = new Date(iso).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (24 * 60 * 60 * 1000)));
}

function minutesElapsed(createdIso: string | null): number {
  if (!createdIso) return 0;
  const diff = Date.now() - new Date(createdIso).getTime();
  return Math.max(0, Math.floor(diff / 60_000));
}

export class CrmWorkspaceRepository {
  constructor(private readonly database: Knex = db) {}

  async getActorProfile(userId: number) {
    return this.database('users as u')
      .leftJoin('cities as c', 'c.id', 'u.city_id')
      .leftJoin('states as s', 's.id', 'c.state_id')
      .where('u.id', userId)
      .whereNull('u.deleted_at')
      .select(
        'u.id',
        'u.email',
        'u.first_name',
        'u.last_name',
        'u.role_slug',
        'u.city_id',
        'c.name as city_name',
        's.code as state_code',
      )
      .first();
  }

  async findLeadById(leadId: number, trx: Knex = this.database) {
    return trx('leads').where({ id: leadId }).whereNull('deleted_at').first();
  }

  async findUserById(userId: number, trx: Knex = this.database) {
    return trx('users as u')
      .join('roles as r', 'r.id', 'u.role_id')
      .where('u.id', userId)
      .whereNull('u.deleted_at')
      .select(
        'u.id',
        'u.first_name',
        'u.last_name',
        'u.city_id',
        'u.status',
        'r.slug as role_slug',
        'r.name as role_name',
      )
      .first();
  }

  async listLeads(params: {
    cityId: number | null;
    queue?: 'call_center' | 'sales';
    assignedToOrUnassigned?: number;
    assignedToOnly?: number;
    projectId?: number;
    builderId?: number;
    source?: string;
    sinceIso?: string;
    limit?: number;
  }): Promise<CrmLeadItem[]> {
    const qb = this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .join('cities as c', 'c.id', 'l.city_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .leftJoin('builders as b', 'b.id', 'p.builder_id')
      .leftJoin('partners as pt', 'pt.id', 'l.source_partner_id')
      .leftJoin('users as u', 'u.id', 'l.current_assigned_to')
      .whereNull('l.deleted_at');

    if (params.cityId !== null) qb.where('l.city_id', params.cityId);
    if (params.queue) qb.where('l.assignment_queue', params.queue);
    if (params.assignedToOnly) {
      qb.where('l.current_assigned_to', params.assignedToOnly);
    } else if (params.assignedToOrUnassigned) {
      qb.where((sub) => {
        sub
          .where('l.current_assigned_to', params.assignedToOrUnassigned)
          .orWhereNull('l.current_assigned_to');
      });
    }
    if (params.projectId) qb.where('l.project_id', params.projectId);
    if (params.builderId) qb.where('p.builder_id', params.builderId);
    if (params.source && params.source !== 'all') qb.where('l.source', params.source);
    if (params.sinceIso) qb.where('l.created_at', '>=', params.sinceIso);

    const rows = await qb
      .select(
        'l.*',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'cu.mobile as cust_mobile',
        'cu.email as cust_email',
        'p.name as project_name',
        'p.location as project_location',
        'b.id as builder_id',
        'b.name as builder_name',
        'c.name as city_name',
        'pt.partner_code',
        'pt.name as partner_name',
        'u.first_name as exec_first',
        'u.last_name as exec_last',
        'u.role_slug as exec_role_slug',
      )
      .orderBy('l.created_at', 'desc')
      .limit(params.limit ?? 100);

    const leadIds = rows.map((r) => Number(r.id));
    const [latestAssignments, nextFollowups, latestBookings] =
      leadIds.length > 0
        ? await Promise.all([
            this.database('lead_assignments')
              .whereIn('lead_id', leadIds)
              .whereNull('reassigned_at')
              .orderBy('created_at', 'desc')
              .select('lead_id', 'action_deadline', 'sla_breached'),
            this.database('lead_followups')
              .whereIn('lead_id', leadIds)
              .whereNotNull('next_followup_at')
              .orderBy('next_followup_at', 'asc')
              .select('lead_id', 'next_followup_at'),
            this.database('bookings as bk')
              .join('units as un', 'un.id', 'bk.unit_id')
              .whereIn('bk.lead_id', leadIds)
              .orderBy('bk.created_at', 'desc')
              .select(
                'bk.id',
                'bk.lead_id',
                'bk.booking_code',
                'bk.status',
                'bk.unit_id',
                'un.unit_number',
                'bk.total_value',
                'bk.agreement_value',
                'bk.booking_amount',
                'bk.builder_confirmed_at',
                'bk.crm_verified_at',
              ),
          ])
        : [[], [], []];

    const assignmentMap = new Map<number, { deadline: string | null; breached: boolean }>();
    for (const a of latestAssignments) {
      const lid = Number(a.lead_id);
      if (!assignmentMap.has(lid)) {
        assignmentMap.set(lid, {
          deadline: toIso(a.action_deadline),
          breached: Boolean(a.sla_breached),
        });
      }
    }

    const followupMap = new Map<number, string>();
    for (const f of nextFollowups) {
      const lid = Number(f.lead_id);
      const dt = toIso(f.next_followup_at);
      if (!followupMap.has(lid) && dt) followupMap.set(lid, dt);
    }

    const bookingMap = new Map<number, CrmLeadItem['latest_booking']>();
    for (const bk of latestBookings) {
      const lid = Number(bk.lead_id);
      if (!bookingMap.has(lid)) {
        bookingMap.set(lid, {
          id: Number(bk.id),
          booking_code: String(bk.booking_code),
          status: String(bk.status),
          unit_id: Number(bk.unit_id),
          unit_number: String(bk.unit_number),
          total_value: Number(bk.total_value ?? 0),
          agreement_value: Number(bk.agreement_value ?? 0),
          booking_amount: Number(bk.booking_amount ?? 0),
          builder_confirmed_at: toIso(bk.builder_confirmed_at),
          crm_verified_at: toIso(bk.crm_verified_at),
        });
      }
    }

    return rows
      .map((r) => {
        const lid = Number(r.id);
        const source = String(r.source ?? 'customer_portal');
        const prio = SOURCE_PRIORITY_ORDER[source] ?? { rank: 5, label: 'P5: Walk-in' };
        const createdIso = toIso(r.created_at) ?? new Date().toISOString();
        const lockIso = toIso(r.attribution_locked_until);
        const assignInfo = assignmentMap.get(lid);
        const elapsed = minutesElapsed(createdIso);
        const isFreshOpen = r.status === 'new' || r.status === 'assigned';
        const breached = Boolean(assignInfo?.breached || (isFreshOpen && elapsed >= CRM_SLA_TARGET_MINUTES));

        return {
          id: lid,
          lead_code: String(r.lead_code),
          status: String(r.status),
          assignment_queue: r.assignment_queue ? String(r.assignment_queue) : null,
          source,
          source_priority_rank: prio.rank,
          source_priority_label: prio.label,
          customer: {
            id: Number(r.customer_id),
            name: `${String(r.cust_first ?? '')} ${String(r.cust_last ?? '')}`.trim() || 'Customer',
            mobile_masked: maskMobile(r.cust_mobile),
            email: r.cust_email ? String(r.cust_email) : null,
          },
          project: r.project_id
            ? {
                id: Number(r.project_id),
                name: String(r.project_name ?? 'Project'),
                location: r.project_location ? String(r.project_location) : null,
                builder_id: r.builder_id ? Number(r.builder_id) : null,
                builder_name: r.builder_name ? String(r.builder_name) : null,
              }
            : null,
          city: {
            id: Number(r.city_id),
            name: String(r.city_name ?? ''),
          },
          partner: r.source_partner_id
            ? {
                id: Number(r.source_partner_id),
                partner_code: String(r.partner_code ?? ''),
                name: String(r.partner_name ?? 'Partner'),
              }
            : null,
          attribution_type: r.attribution_type ? String(r.attribution_type) : null,
          attribution_locked_until: lockIso,
          lock_days_remaining: daysRemaining(lockIso),
          duplicate_status: r.duplicate_status ? String(r.duplicate_status) : 'none',
          duplicate_of_lead_id: r.duplicate_of_lead_id ? Number(r.duplicate_of_lead_id) : null,
          assigned_to: r.current_assigned_to
            ? {
                id: Number(r.current_assigned_to),
                name: `${String(r.exec_first ?? '')} ${String(r.exec_last ?? '')}`.trim() || 'Executive',
                role_slug: String(r.exec_role_slug ?? ''),
              }
            : null,
          notes: r.notes ? String(r.notes) : null,
          sla_minutes_elapsed: elapsed,
          sla_breached: breached,
          action_deadline: assignInfo?.deadline ?? null,
          next_followup_at: followupMap.get(lid) ?? null,
          latest_booking: bookingMap.get(lid) ?? null,
          created_at: createdIso,
          updated_at: toIso(r.updated_at) ?? createdIso,
        };
      })
      .sort((a, b) => a.source_priority_rank - b.source_priority_rank || b.id - a.id);
  }

  async listTeamMembers(params: {
    cityId: number | null;
    roles: readonly string[];
  }): Promise<CrmTeamMember[]> {
    const qb = this.database('users as u')
      .join('roles as r', 'r.id', 'u.role_id')
      .whereNull('u.deleted_at')
      .whereIn('r.slug', [...params.roles])
      .where('u.status', 'active');

    if (params.cityId !== null) qb.where('u.city_id', params.cityId);

    const users = await qb
      .select(
        'u.id',
        'u.employee_code',
        'u.first_name',
        'u.last_name',
        'r.slug as role_slug',
        'r.name as role_name',
        'u.status',
      )
      .orderBy('u.first_name', 'asc');

    if (users.length === 0) return [];
    const userIds = users.map((u) => Number(u.id));

    const [leadRows, followupRows, visitRows, bookingRows] = await Promise.all([
      this.database('leads')
        .whereIn('current_assigned_to', userIds)
        .whereNull('deleted_at')
        .select('current_assigned_to', 'status'),
      this.database('lead_followups')
        .whereIn('user_id', userIds)
        .select('user_id', 'next_followup_at'),
      this.database('site_visits')
        .whereIn('assigned_sales_executive', userIds)
        .select('assigned_sales_executive', 'status'),
      this.database('bookings')
        .whereIn('sales_exec_id', userIds)
        .select('sales_exec_id', 'status'),
    ]);

    const nowMs = Date.now();
    return users.map((u) => {
      const uid = Number(u.id);
      const uLeads = leadRows.filter((l) => Number(l.current_assigned_to) === uid);
      const activeLeads = uLeads.filter(
        (l) => !['lost', 'cancelled', 'invalid', 'duplicate', 'not_interested'].includes(String(l.status)),
      ).length;
      const qualified = uLeads.filter((l) =>
        ['interested', 'site_visit_scheduled', 'site_visit_completed', 'booking_completed', 'booking_verified'].includes(
          String(l.status),
        ),
      ).length;

      const uFollowups = followupRows.filter((f) => Number(f.user_id) === uid);
      const overdue = uFollowups.filter((f) => {
        if (!f.next_followup_at) return false;
        return new Date(String(f.next_followup_at)).getTime() < nowMs;
      }).length;

      const visitsCompleted = visitRows.filter(
        (v) => Number(v.assigned_sales_executive) === uid && String(v.status) === 'completed',
      ).length;

      const bookingsCount = bookingRows.filter(
        (b) => Number(b.sales_exec_id) === uid && !['cancelled', 'rejected'].includes(String(b.status)),
      ).length;

      const denom = Math.max(1, uLeads.length);
      const slaPct = Math.max(0, Math.min(100, Number((((denom - overdue) / denom) * 100).toFixed(1))));

      return {
        id: uid,
        employee_code: String(u.employee_code),
        name: `${String(u.first_name ?? '')} ${String(u.last_name ?? '')}`.trim() || 'Executive',
        role_slug: String(u.role_slug),
        role_name: String(u.role_name),
        status: String(u.status),
        active_leads_count: activeLeads,
        followups_count: uFollowups.length,
        qualified_count: qualified,
        visits_completed: visitsCompleted,
        bookings_count: bookingsCount,
        overdue_followups: overdue,
        sla_adherence_pct: slaPct,
      };
    });
  }

  async listSiteVisits(params: {
    cityId: number | null;
    assignedExecOnly?: number;
    limit?: number;
  }): Promise<CrmSiteVisitItem[]> {
    const qb = this.database('site_visits as sv')
      .join('leads as l', 'l.id', 'sv.lead_id')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .join('projects as p', 'p.id', 'sv.project_id')
      .leftJoin('users as u', 'u.id', 'sv.assigned_sales_executive')
      .whereNull('l.deleted_at');

    if (params.cityId !== null) qb.where('l.city_id', params.cityId);
    if (params.assignedExecOnly) qb.where('sv.assigned_sales_executive', params.assignedExecOnly);

    const rows = await qb
      .select(
        'sv.*',
        'l.lead_code',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'cu.mobile as cust_mobile',
        'p.name as project_name',
        'p.location as project_location',
        'u.first_name as exec_first',
        'u.last_name as exec_last',
      )
      .orderBy('sv.scheduled_date', 'asc')
      .orderBy('sv.id', 'desc')
      .limit(params.limit ?? 50);

    return rows.map((r) => ({
      id: Number(r.id),
      site_visit_code: String(r.site_visit_code),
      lead_id: Number(r.lead_id),
      lead_code: String(r.lead_code),
      customer_name: `${String(r.cust_first ?? '')} ${String(r.cust_last ?? '')}`.trim() || 'Customer',
      customer_mobile_masked: maskMobile(r.cust_mobile),
      project_id: Number(r.project_id),
      project_name: String(r.project_name),
      project_location: r.project_location ? String(r.project_location) : null,
      scheduled_date:
        r.scheduled_date instanceof Date
          ? r.scheduled_date.toISOString().slice(0, 10)
          : String(r.scheduled_date).slice(0, 10),
      scheduled_time: r.scheduled_time ? String(r.scheduled_time).slice(0, 5) : null,
      status: String(r.status),
      feedback: r.feedback ? String(r.feedback) : null,
      assigned_exec_id: r.assigned_sales_executive ? Number(r.assigned_sales_executive) : null,
      assigned_exec_name: r.exec_first
        ? `${String(r.exec_first ?? '')} ${String(r.exec_last ?? '')}`.trim()
        : null,
    }));
  }

  async listAvailableUnits(projectIds: number[]): Promise<CrmUnitRef[]> {
    if (projectIds.length === 0) return [];
    const rows = await this.database('units')
      .whereIn('project_id', projectIds)
      .whereIn('status', ['available', 'on_hold'])
      .whereNull('deleted_at')
      .orderBy('price', 'asc')
      .limit(100);

    return rows.map((u) => ({
      id: Number(u.id),
      project_id: Number(u.project_id),
      unit_number: String(u.unit_number),
      floor: u.floor ? String(u.floor) : null,
      unit_type: String(u.unit_type ?? 'Unit'),
      area_sqft: Number(u.area_sqft ?? 0),
      price: Number(u.price ?? 0),
      status: String(u.status),
    }));
  }

  async listLeadCommunications(leadIds: number[], limit = 40): Promise<CrmCommunicationItem[]> {
    if (leadIds.length === 0) return [];
    const rows = await this.database('communications as c')
      .join('leads as l', 'l.id', 'c.entity_id')
      .leftJoin('users as u', 'u.id', 'c.user_id')
      .where('c.entity_type', 'lead')
      .whereIn('c.entity_id', leadIds)
      .orderBy('c.created_at', 'desc')
      .limit(limit)
      .select(
        'c.*',
        'l.lead_code',
        'u.first_name as user_first',
        'u.last_name as user_last',
      );

    return rows.map((r) => ({
      id: Number(r.id),
      lead_id: Number(r.entity_id),
      lead_code: String(r.lead_code),
      channel: String(r.channel),
      direction: String(r.direction),
      content: r.content ? String(r.content) : null,
      duration: r.duration !== null && r.duration !== undefined ? Number(r.duration) : null,
      status: r.status ? String(r.status) : null,
      user_name: r.user_first
        ? `${String(r.user_first ?? '')} ${String(r.user_last ?? '')}`.trim()
        : null,
      created_at: toIso(r.created_at) ?? new Date().toISOString(),
    }));
  }

  async listBookingsWatch(cityId: number | null): Promise<CrmBookingWatchItem[]> {
    const qb = this.database('bookings as bk')
      .join('projects as p', 'p.id', 'bk.project_id')
      .join('units as u', 'u.id', 'bk.unit_id')
      .join('customers as cu', 'cu.id', 'bk.customer_id')
      .leftJoin('partners as pt', 'pt.id', 'bk.partner_id');

    if (cityId !== null) qb.where('p.city_id', cityId);

    const rows = await qb
      .select(
        'bk.*',
        'p.name as project_name',
        'u.unit_number',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'pt.partner_code',
      )
      .orderBy('bk.updated_at', 'desc')
      .limit(60);

    return rows.map((r) => ({
      id: Number(r.id),
      booking_code: String(r.booking_code),
      status: String(r.status),
      project_name: String(r.project_name),
      unit_number: String(r.unit_number),
      customer_name: `${String(r.cust_first ?? '')} ${String(r.cust_last ?? '')}`.trim() || 'Customer',
      partner_code: r.partner_code ? String(r.partner_code) : null,
      total_value: Number(r.total_value ?? 0),
      commission_amount: Number(r.commission_amount ?? 0),
      clawback_status: String(r.clawback_status ?? 'none'),
      cancellation_reason: r.cancellation_reason ? String(r.cancellation_reason) : null,
      builder_confirmed_at: toIso(r.builder_confirmed_at),
      crm_verified_at: toIso(r.crm_verified_at),
      updated_at: toIso(r.updated_at) ?? new Date().toISOString(),
    }));
  }

  async listProjectFunnel(cityId: number | null): Promise<CrmProjectFunnelItem[]> {
    const pqb = this.database('projects as p')
      .leftJoin('builders as b', 'b.id', 'p.builder_id')
      .whereNull('p.deleted_at');
    if (cityId !== null) pqb.where('p.city_id', cityId);

    const projects = await pqb.select('p.id', 'p.name', 'b.name as builder_name').limit(12);
    if (projects.length === 0) return [];
    const pids = projects.map((p) => Number(p.id));

    const [leads, visits, bookings] = await Promise.all([
      this.database('leads').whereIn('project_id', pids).whereNull('deleted_at').select('project_id'),
      this.database('site_visits').whereIn('project_id', pids).select('project_id'),
      this.database('bookings')
        .whereIn('project_id', pids)
        .whereNotIn('status', ['cancelled', 'rejected'])
        .select('project_id', 'partner_id'),
    ]);

    return projects
      .map((p) => {
        const pid = Number(p.id);
        const pBookings = bookings.filter((b) => Number(b.project_id) === pid);
        return {
          project_id: pid,
          project_name: String(p.name),
          builder_name: p.builder_name ? String(p.builder_name) : null,
          leads_count: leads.filter((l) => Number(l.project_id) === pid).length,
          visits_count: visits.filter((v) => Number(v.project_id) === pid).length,
          bookings_count: pBookings.length,
          partner_bookings_count: pBookings.filter((b) => b.partner_id !== null).length,
        };
      })
      .sort((a, b) => b.bookings_count - a.bookings_count || b.leads_count - a.leads_count);
  }

  async listCityFilterOptions(cityId: number | null) {
    const pqb = this.database('projects').whereNull('deleted_at').select('id', 'name', 'builder_id');
    const bqb = this.database('builders').whereNull('deleted_at').select('id', 'name');
    if (cityId !== null) pqb.where('city_id', cityId);
    const [projects, builders] = await Promise.all([pqb.orderBy('name', 'asc'), bqb.orderBy('name', 'asc')]);
    return {
      projects: projects.map((p) => ({ id: Number(p.id), name: String(p.name) })),
      builders: builders.map((b) => ({ id: Number(b.id), name: String(b.name) })),
    };
  }
}

export const crmWorkspaceRepository = new CrmWorkspaceRepository();
