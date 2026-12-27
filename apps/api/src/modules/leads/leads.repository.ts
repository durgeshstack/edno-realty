import type { Knex } from 'knex';
import {
  LEAD_TERMINAL_STATUSES,
  type LeadCityRef,
  type LeadCommunicationItem,
  type LeadDuplicateQueueItem,
  type LeadFilterOption,
  type LeadFollowupItem,
  type LeadSiteVisitItem,
  type LeadTimelineEvent,
} from '@real-estate/shared';
import type { LeadDuplicateQueueQueryInput, LeadListQueryInput } from '@real-estate/validation';
import { db } from '../../core/database/index.js';
import { ALL_ASSIGNABLE_LEAD_ROLES } from './leads.constants.js';
import type { LeadEmployeeTargetRow, LeadRowRaw } from './leads.types.js';

function toNum(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export class LeadsRepository {
  constructor(private readonly database: Knex = db) {}

  async getCityAdminScope(userId: number): Promise<LeadCityRef | null> {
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

  async getFilterOptions(cityId: number): Promise<{
    projects: LeadFilterOption[];
    employees: Array<{ id: number; name: string; role: string; role_slug: string }>;
    partners: LeadFilterOption[];
  }> {
    const [projectRows, employeeRows, partnerRows] = await Promise.all([
      this.database('projects')
        .where({ city_id: cityId })
        .whereNull('deleted_at')
        .orderBy('name', 'asc')
        .select('id', 'name', 'project_code'),
      this.database('users as u')
        .join('roles as r', 'r.slug', 'u.role_slug')
        .where('u.city_id', cityId)
        .where('u.role_category', 'internal')
        .whereIn('u.role_slug', [...ALL_ASSIGNABLE_LEAD_ROLES])
        .where('u.status', 'active')
        .whereNull('u.deleted_at')
        .orderBy('u.first_name', 'asc')
        .select('u.id', 'u.first_name', 'u.last_name', 'r.name as role_name', 'u.role_slug'),
      this.database('partners as p')
        .join('partner_city_mappings as pcm', 'pcm.partner_id', 'p.id')
        .where('pcm.city_id', cityId)
        .whereNull('p.deleted_at')
        .orderBy('p.name', 'asc')
        .distinct('p.id', 'p.name', 'p.partner_code'),
    ]);

    return {
      projects: projectRows.map((p) => ({
        id: Number(p.id),
        name: String(p.name),
        extra: p.project_code ? String(p.project_code) : undefined,
      })),
      employees: employeeRows.map((e) => ({
        id: Number(e.id),
        name: `${String(e.first_name)} ${String(e.last_name ?? '')}`.trim(),
        role: String(e.role_name),
        role_slug: String(e.role_slug),
      })),
      partners: partnerRows.map((pt) => ({
        id: Number(pt.id),
        name: String(pt.name),
        extra: pt.partner_code ? String(pt.partner_code) : undefined,
      })),
    };
  }

  private applyListFilters(
    qb: Knex.QueryBuilder,
    cityId: number,
    query: LeadListQueryInput,
  ): Knex.QueryBuilder {
    // Leads in 'call_center' queue are strictly hidden from City Admin and Sales roles
    // until transferred to 'sales' queue by a Call Center Executive.
    qb.where('l.city_id', cityId)
      .where('l.assignment_queue', 'sales')
      .whereNull('l.deleted_at');

    if (!query.show_terminal && query.status === 'all') {
      qb.whereNotIn('l.status', [...LEAD_TERMINAL_STATUSES]);
    }

    if (query.status !== 'all') {
      qb.where('l.status', query.status);
    }

    if (query.source !== 'all') {
      qb.where('l.source', query.source);
    }

    if (query.project_id) {
      qb.where('l.project_id', query.project_id);
    }

    if (query.assigned_to) {
      qb.where('l.current_assigned_to', query.assigned_to);
    }

    if (query.partner_id) {
      qb.where('l.source_partner_id', query.partner_id);
    }

    if (query.duplicate_status !== 'all') {
      qb.where('l.duplicate_status', query.duplicate_status);
    }

    if (query.date_from) {
      qb.where('l.created_at', '>=', `${query.date_from}T00:00:00.000Z`);
    }

    if (query.date_to) {
      qb.where('l.created_at', '<=', `${query.date_to}T23:59:59.999Z`);
    }

    if (query.sla_breached !== undefined) {
      if (query.sla_breached) {
        qb.whereExists((sub) => {
          sub
            .select(this.database.raw('1'))
            .from('lead_assignments as la_sla')
            .whereRaw('la_sla.lead_id = l.id')
            .where('la_sla.sla_breached', true);
        });
      } else {
        qb.whereNotExists((sub) => {
          sub
            .select(this.database.raw('1'))
            .from('lead_assignments as la_sla')
            .whereRaw('la_sla.lead_id = l.id')
            .where('la_sla.sla_breached', true);
        });
      }
    }

    if (query.search) {
      const term = `%${query.search}%`;
      qb.where((sub) => {
        sub
          .whereILike('l.lead_code', term)
          .orWhereILike('cu.first_name', term)
          .orWhereILike('cu.last_name', term)
          .orWhereILike('cu.mobile', term);
      });
    }

    return qb;
  }

  async listLeads(
    cityId: number,
    query: LeadListQueryInput,
  ): Promise<{ rows: LeadRowRaw[]; total: number }> {
    const countQuery = this.database('leads as l').join('customers as cu', 'cu.id', 'l.customer_id');
    this.applyListFilters(countQuery, cityId, query);
    const countRes = await countQuery.count('* as total').first();
    const total = toNum(countRes?.total);

    const sortColumnMap: Record<LeadListQueryInput['sort_by'], string> = {
      created_at: 'l.created_at',
      status: 'l.status',
      lead_code: 'l.lead_code',
    };
    const sortCol = sortColumnMap[query.sort_by] ?? 'l.created_at';
    const sortDir = query.sort_order === 'asc' ? 'asc' : 'desc';
    const offset = (query.page - 1) * query.limit;

    const dataQuery = this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .join('cities as ci', 'ci.id', 'l.city_id')
      .leftJoin('projects as pr', 'pr.id', 'l.project_id')
      .leftJoin('builders as bu', 'bu.id', 'pr.builder_id')
      .leftJoin('partners as pa', 'pa.id', 'l.source_partner_id')
      .leftJoin('users as u', 'u.id', 'l.current_assigned_to')
      .leftJoin('roles as r', 'r.slug', 'u.role_slug');

    this.applyListFilters(dataQuery, cityId, query);

    const rows = await dataQuery
      .orderBy(sortCol, sortDir)
      .orderBy('l.id', 'desc')
      .limit(query.limit)
      .offset(offset)
      .select(
        'l.id',
        'l.lead_code',
        'l.customer_id',
        'cu.customer_code',
        this.database.raw("NULLIF(TRIM(COALESCE(cu.first_name, '') || ' ' || COALESCE(cu.last_name, '')), '') as customer_name"),
        'cu.mobile as customer_mobile',
        'cu.email as customer_email',
        'l.project_id',
        'pr.project_code',
        'pr.name as project_name',
        'pr.builder_id',
        'bu.name as builder_name',
        'l.city_id',
        'ci.name as city_name',
        'l.source',
        'l.source_partner_id',
        'pa.partner_code',
        'pa.name as partner_name',
        'l.source_referral_code',
        'l.status',
        'l.current_assigned_to',
        'u.employee_code as assigned_employee_code',
        'u.first_name as assigned_first_name',
        'u.last_name as assigned_last_name',
        'r.name as assigned_role_name',
        'u.role_slug as assigned_role_slug',
        'u.email as assigned_email',
        'u.mobile as assigned_mobile',
        'l.assignment_queue',
        'l.duplicate_of_lead_id',
        'l.duplicate_status',
        'l.attribution_type',
        'l.attribution_locked_until',
        'l.notes',
        'l.created_at',
        'l.updated_at',
        this.database.raw(
          'EXISTS (SELECT 1 FROM lead_assignments la WHERE la.lead_id = l.id AND la.sla_breached = TRUE) as sla_breached',
        ),
      );

    return { rows: rows as LeadRowRaw[], total };
  }

  async getLeadDetailRaw(cityId: number, leadId: number): Promise<LeadRowRaw | null> {
    const row = await this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .join('cities as ci', 'ci.id', 'l.city_id')
      .leftJoin('projects as pr', 'pr.id', 'l.project_id')
      .leftJoin('builders as bu', 'bu.id', 'pr.builder_id')
      .leftJoin('partners as pa', 'pa.id', 'l.source_partner_id')
      .leftJoin('users as u', 'u.id', 'l.current_assigned_to')
      .leftJoin('roles as r', 'r.slug', 'u.role_slug')
      .leftJoin('leads as dup', 'dup.id', 'l.duplicate_of_lead_id')
      .where('l.id', leadId)
      .where('l.city_id', cityId)
      .where('l.assignment_queue', 'sales')
      .whereNull('l.deleted_at')
      .select(
        'l.id',
        'l.lead_code',
        'l.customer_id',
        'cu.customer_code',
        this.database.raw("NULLIF(TRIM(COALESCE(cu.first_name, '') || ' ' || COALESCE(cu.last_name, '')), '') as customer_name"),
        'cu.mobile as customer_mobile',
        'cu.email as customer_email',
        'l.project_id',
        'pr.project_code',
        'pr.name as project_name',
        'pr.builder_id',
        'bu.name as builder_name',
        'l.city_id',
        'ci.name as city_name',
        'l.source',
        'l.source_partner_id',
        'pa.partner_code',
        'pa.name as partner_name',
        'l.source_referral_code',
        'l.status',
        'l.current_assigned_to',
        'u.employee_code as assigned_employee_code',
        'u.first_name as assigned_first_name',
        'u.last_name as assigned_last_name',
        'r.name as assigned_role_name',
        'u.role_slug as assigned_role_slug',
        'u.email as assigned_email',
        'u.mobile as assigned_mobile',
        'l.assignment_queue',
        'l.duplicate_of_lead_id',
        'dup.lead_code as duplicate_of_lead_code',
        'l.duplicate_status',
        'l.attribution_type',
        'l.attribution_locked_until',
        'l.notes',
        'l.created_at',
        'l.updated_at',
        this.database.raw(
          'EXISTS (SELECT 1 FROM lead_assignments la WHERE la.lead_id = l.id AND la.sla_breached = TRUE) as sla_breached',
        ),
        this.database.raw(
          '(SELECT la.action_deadline FROM lead_assignments la WHERE la.lead_id = l.id ORDER BY la.created_at DESC LIMIT 1) as action_deadline',
        ),
        this.database.raw(
          "(SELECT lf.created_at FROM lead_followups lf WHERE lf.lead_id = l.id ORDER BY lf.created_at ASC LIMIT 1) as first_call_completed_at",
        ),
        this.database.raw(
          '(SELECT COUNT(*)::int FROM lead_assignments la WHERE la.lead_id = l.id AND la.reassigned_at IS NOT NULL) as reassigned_count',
        ),
        this.database.raw(
          '(SELECT COUNT(*)::int FROM lead_assignments la WHERE la.lead_id = l.id AND la.escalated_at IS NOT NULL) as escalated_count',
        ),
      )
      .first();

    return (row as LeadRowRaw | undefined) ?? null;
  }

  async getLeadBookingSummary(leadId: number) {
    const row = await this.database('bookings')
      .where({ lead_id: leadId })
      .orderBy('created_at', 'desc')
      .select('id', 'booking_code', 'status', 'booking_date', 'booking_amount', 'total_value', 'agreement_value')
      .first();
    if (!row) return null;
    return {
      id: Number(row.id),
      booking_code: String(row.booking_code),
      status: String(row.status),
      booking_date: String(row.booking_date).slice(0, 10),
      booking_amount: row.booking_amount !== null ? Number(row.booking_amount) : null,
      total_value: row.total_value !== null ? Number(row.total_value) : null,
      agreement_value: row.agreement_value !== null ? Number(row.agreement_value) : null,
    };
  }

  async getLeadFollowups(leadId: number): Promise<LeadFollowupItem[]> {
    const rows = await this.database('lead_followups as lf')
      .leftJoin('users as u', 'u.id', 'lf.user_id')
      .where('lf.lead_id', leadId)
      .orderBy('lf.created_at', 'desc')
      .select(
        'lf.id',
        'lf.type',
        'lf.outcome',
        'lf.notes',
        'lf.next_followup_at',
        'lf.created_at',
        'u.id as user_id',
        'u.first_name',
        'u.last_name',
      );

    return rows.map((r) => ({
      id: Number(r.id),
      type: String(r.type),
      outcome: r.outcome ? String(r.outcome) : null,
      notes: r.notes ? String(r.notes) : null,
      next_followup_at: r.next_followup_at ? new Date(String(r.next_followup_at)).toISOString() : null,
      user: r.user_id
        ? {
            id: Number(r.user_id),
            name: `${String(r.first_name)} ${String(r.last_name ?? '')}`.trim(),
          }
        : null,
      created_at: new Date(String(r.created_at)).toISOString(),
    }));
  }

  async getLeadSiteVisits(leadId: number): Promise<LeadSiteVisitItem[]> {
    const rows = await this.database('site_visits as sv')
      .leftJoin('users as u', 'u.id', 'sv.assigned_sales_executive')
      .where('sv.lead_id', leadId)
      .orderBy('sv.scheduled_date', 'desc')
      .orderBy('sv.created_at', 'desc')
      .select(
        'sv.id',
        'sv.site_visit_code',
        'sv.scheduled_date',
        'sv.scheduled_time',
        'sv.status',
        'sv.feedback',
        'sv.created_at',
        'u.id as exec_id',
        'u.first_name',
        'u.last_name',
      );

    return rows.map((r) => ({
      id: Number(r.id),
      site_visit_code: String(r.site_visit_code),
      scheduled_date: String(r.scheduled_date).slice(0, 10),
      scheduled_time: r.scheduled_time ? String(r.scheduled_time).slice(0, 5) : null,
      assigned_sales_executive: r.exec_id
        ? {
            id: Number(r.exec_id),
            name: `${String(r.first_name)} ${String(r.last_name ?? '')}`.trim(),
          }
        : null,
      status: String(r.status),
      feedback: r.feedback ? String(r.feedback) : null,
      created_at: new Date(String(r.created_at)).toISOString(),
    }));
  }

  async getLeadCommunications(leadId: number): Promise<LeadCommunicationItem[]> {
    const rows = await this.database('communications as c')
      .leftJoin('users as u', 'u.id', 'c.user_id')
      .where('c.entity_type', 'lead')
      .where('c.entity_id', leadId)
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
        ? {
            id: Number(r.user_id),
            name: `${String(r.first_name)} ${String(r.last_name ?? '')}`.trim(),
          }
        : null,
      created_at: new Date(String(r.created_at)).toISOString(),
    }));
  }

  async getLeadTimelineEvents(leadId: number, leadRaw: LeadRowRaw): Promise<LeadTimelineEvent[]> {
    const [assignments, statusHistory, followups, siteVisits, bookings] = await Promise.all([
      this.database('lead_assignments as la')
        .leftJoin('users as to_u', 'to_u.id', 'la.assigned_to')
        .leftJoin('users as by_u', 'by_u.id', 'la.assigned_by')
        .where('la.lead_id', leadId)
        .select(
          'la.id',
          'la.assignment_type',
          'la.reassign_reason',
          'la.created_at',
          'to_u.first_name as to_first',
          'to_u.last_name as to_last',
          'by_u.id as by_id',
          'by_u.first_name as by_first',
          'by_u.last_name as by_last',
        ),
      this.database('lead_status_history as lsh')
        .leftJoin('users as u', 'u.id', 'lsh.changed_by')
        .where('lsh.lead_id', leadId)
        .select(
          'lsh.from_status',
          'lsh.to_status',
          'lsh.notes',
          'lsh.created_at',
          'u.id as user_id',
          'u.first_name',
          'u.last_name',
        ),
      this.database('lead_followups as lf')
        .leftJoin('users as u', 'u.id', 'lf.user_id')
        .where('lf.lead_id', leadId)
        .select(
          'lf.type',
          'lf.outcome',
          'lf.notes',
          'lf.created_at',
          'u.id as user_id',
          'u.first_name',
          'u.last_name',
        ),
      this.database('site_visits as sv')
        .leftJoin('users as u', 'u.id', 'sv.assigned_sales_executive')
        .where('sv.lead_id', leadId)
        .select(
          'sv.site_visit_code',
          'sv.scheduled_date',
          'sv.status',
          'sv.feedback',
          'sv.created_at',
          'sv.updated_at',
          'u.id as user_id',
          'u.first_name',
          'u.last_name',
        ),
      this.database('bookings as bk')
        .leftJoin('users as u', 'u.id', 'bk.created_by')
        .where('bk.lead_id', leadId)
        .select(
          'bk.booking_code',
          'bk.status',
          'bk.created_at',
          'u.id as user_id',
          'u.first_name',
          'u.last_name',
        ),
    ]);

    const events: LeadTimelineEvent[] = [
      {
        type: 'lead_created',
        timestamp: new Date(leadRaw.created_at).toISOString(),
        actor: leadRaw.partner_name
          ? { type: 'partner', id: leadRaw.source_partner_id, name: leadRaw.partner_name }
          : { type: 'system', name: leadRaw.source },
        description: leadRaw.partner_name
          ? `Lead created (from Partner ${leadRaw.partner_name})`
          : `Lead created (Source: ${leadRaw.source})`,
      },
    ];

    for (const a of assignments) {
      const toName = `${String(a.to_first ?? '')} ${String(a.to_last ?? '')}`.trim() || 'Employee';
      const byName = a.by_id
        ? `${String(a.by_first ?? '')} ${String(a.by_last ?? '')}`.trim()
        : 'Auto-assign';
      const actionLabel =
        a.assignment_type === 'transfer'
          ? `Transferred to ${toName}`
          : a.assignment_type === 'reassign'
            ? `Reassigned to ${toName}`
            : `Assigned to ${toName}`;
      events.push({
        type: a.assignment_type === 'transfer' ? 'lead_transferred' : 'lead_assigned',
        timestamp: new Date(String(a.created_at)).toISOString(),
        actor: a.by_id
          ? { type: 'user', id: Number(a.by_id), name: byName }
          : { type: 'system', name: 'Auto-assign' },
        description: a.reassign_reason ? `${actionLabel} — ${String(a.reassign_reason)}` : actionLabel,
      });
    }

    for (const s of statusHistory) {
      const byName = s.user_id
        ? `${String(s.first_name ?? '')} ${String(s.last_name ?? '')}`.trim()
        : 'System';
      const desc = `Status changed${s.from_status ? ` from ${String(s.from_status)}` : ''} to ${String(s.to_status)}${s.notes ? ` — ${String(s.notes)}` : ''}`;
      events.push({
        type: 'status_changed',
        timestamp: new Date(String(s.created_at)).toISOString(),
        actor: s.user_id
          ? { type: 'user', id: Number(s.user_id), name: byName }
          : { type: 'system', name: 'System' },
        description: desc,
      });
    }

    for (const f of followups) {
      const byName = f.user_id
        ? `${String(f.first_name ?? '')} ${String(f.last_name ?? '')}`.trim()
        : 'Agent';
      events.push({
        type: 'follow_up',
        timestamp: new Date(String(f.created_at)).toISOString(),
        actor: f.user_id
          ? { type: 'user', id: Number(f.user_id), name: byName }
          : { type: 'system', name: 'System' },
        description: `Follow-up (${String(f.type)})${f.outcome ? ` — ${String(f.outcome)}` : ''}${f.notes ? `: ${String(f.notes)}` : ''}`,
      });
    }

    for (const sv of siteVisits) {
      const execName = sv.user_id
        ? `${String(sv.first_name ?? '')} ${String(sv.last_name ?? '')}`.trim()
        : 'Sales Executive';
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
      const byName = bk.user_id
        ? `${String(bk.first_name ?? '')} ${String(bk.last_name ?? '')}`.trim()
        : 'System';
      events.push({
        type: 'booking_created',
        timestamp: new Date(String(bk.created_at)).toISOString(),
        actor: bk.user_id
          ? { type: 'user', id: Number(bk.user_id), name: byName }
          : { type: 'system', name: 'System' },
        description: `Booking ${String(bk.booking_code)} (${String(bk.status)})`,
      });
    }

    events.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    return events;
  }

  async getEmployeeTarget(employeeId: number): Promise<LeadEmployeeTargetRow | null> {
    const row = await this.database('users as u')
      .leftJoin('roles as r', 'r.slug', 'u.role_slug')
      .where('u.id', employeeId)
      .whereNull('u.deleted_at')
      .select(
        'u.id',
        'u.first_name',
        'u.last_name',
        'u.city_id',
        'u.role_category',
        'u.role_slug',
        'r.name as role_name',
        'u.status',
      )
      .first();

    if (!row) return null;
    return {
      id: Number(row.id),
      first_name: String(row.first_name),
      last_name: row.last_name ? String(row.last_name) : null,
      city_id: row.city_id !== null && row.city_id !== undefined ? Number(row.city_id) : null,
      role_category: String(row.role_category),
      role_slug: String(row.role_slug),
      role_name: String(row.role_name ?? row.role_slug),
      status: String(row.status),
    };
  }

  async listDuplicateQueue(
    cityId: number,
    query: LeadDuplicateQueueQueryInput,
  ): Promise<{ items: LeadDuplicateQueueItem[]; total: number }> {
    const baseCount = this.database('leads as l')
      .where('l.city_id', cityId)
      .where('l.duplicate_status', 'pending_review')
      .whereNull('l.deleted_at');

    if (query.date_from) {
      baseCount.where('l.created_at', '>=', `${query.date_from}T00:00:00.000Z`);
    }
    if (query.date_to) {
      baseCount.where('l.created_at', '<=', `${query.date_to}T23:59:59.999Z`);
    }

    const countRes = await baseCount.count('* as total').first();
    const total = toNum(countRes?.total);

    const offset = (query.page - 1) * query.limit;
    const rowsQuery = this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as pr', 'pr.id', 'l.project_id')
      .leftJoin('partners as pa', 'pa.id', 'l.source_partner_id')
      .leftJoin('leads as orig', 'orig.id', 'l.duplicate_of_lead_id')
      .leftJoin('partners as opa', 'opa.id', 'orig.source_partner_id')
      .where('l.city_id', cityId)
      .where('l.duplicate_status', 'pending_review')
      .whereNull('l.deleted_at');

    if (query.date_from) {
      rowsQuery.where('l.created_at', '>=', `${query.date_from}T00:00:00.000Z`);
    }
    if (query.date_to) {
      rowsQuery.where('l.created_at', '<=', `${query.date_to}T23:59:59.999Z`);
    }

    const rows = await rowsQuery
      .orderBy('l.created_at', 'desc')
      .limit(query.limit)
      .offset(offset)
      .select(
        'l.id',
        'l.lead_code',
        'l.duplicate_status',
        'l.created_at as flagged_at',
        this.database.raw("NULLIF(TRIM(COALESCE(cu.first_name, '') || ' ' || COALESCE(cu.last_name, '')), '') as customer_name"),
        'cu.mobile as customer_mobile',
        'pr.id as project_id',
        'pr.name as project_name',
        'pa.id as partner_id',
        'pa.name as partner_name',
        'orig.id as orig_id',
        'orig.lead_code as orig_code',
        'orig.created_at as orig_created_at',
        'opa.id as orig_partner_id',
        'opa.name as orig_partner_name',
      );

    const origIds = rows.map((r) => r.orig_id).filter(Boolean).map(Number);
    const bookingsByLead = new Map<number, { booking_code: string; status: string }>();
    if (origIds.length > 0) {
      const bookingRows = await this.database('bookings')
        .whereIn('lead_id', origIds)
        .orderBy('created_at', 'desc')
        .select('lead_id', 'booking_code', 'status');
      for (const b of bookingRows) {
        const lid = Number(b.lead_id);
        if (!bookingsByLead.has(lid)) {
          bookingsByLead.set(lid, {
            booking_code: String(b.booking_code),
            status: String(b.status),
          });
        }
      }
    }

    const items: LeadDuplicateQueueItem[] = rows.map((r) => ({
      id: Number(r.id),
      lead_code: String(r.lead_code),
      customer: {
        name: String(r.customer_name),
        mobile: String(r.customer_mobile),
      },
      project: r.project_id
        ? { id: Number(r.project_id), name: String(r.project_name) }
        : null,
      source_partner: r.partner_id
        ? { id: Number(r.partner_id), name: String(r.partner_name) }
        : null,
      duplicate_of: r.orig_id
        ? {
            id: Number(r.orig_id),
            lead_code: String(r.orig_code),
            source_partner: r.orig_partner_id
              ? { id: Number(r.orig_partner_id), name: String(r.orig_partner_name) }
              : null,
            created_at: new Date(String(r.orig_created_at)).toISOString(),
          }
        : null,
      duplicate_status: String(r.duplicate_status),
      flagged_at: new Date(String(r.flagged_at)).toISOString(),
      existing_booking: r.orig_id ? (bookingsByLead.get(Number(r.orig_id)) ?? null) : null,
    }));

    return { items, total };
  }

  async getStats(cityId: number): Promise<{
    total_leads: number;
    by_status: Record<string, number>;
    by_source: Record<string, number>;
    sla_breached_count: number;
    duplicate_pending_count: number;
  }> {
    const [totalRow, statusRows, sourceRows, slaRow, dupRow] = await Promise.all([
      this.database('leads')
        .where({ city_id: cityId, assignment_queue: 'sales' })
        .whereNull('deleted_at')
        .count('* as cnt')
        .first(),
      this.database('leads')
        .where({ city_id: cityId, assignment_queue: 'sales' })
        .whereNull('deleted_at')
        .groupBy('status')
        .select('status', this.database.raw('COUNT(*)::int as cnt')),
      this.database('leads')
        .where({ city_id: cityId, assignment_queue: 'sales' })
        .whereNull('deleted_at')
        .groupBy('source')
        .select('source', this.database.raw('COUNT(*)::int as cnt')),
      this.database('leads as l')
        .where('l.city_id', cityId)
        .where('l.assignment_queue', 'sales')
        .whereNull('l.deleted_at')
        .whereExists((sub) => {
          sub
            .select(this.database.raw('1'))
            .from('lead_assignments as la')
            .whereRaw('la.lead_id = l.id')
            .where('la.sla_breached', true);
        })
        .count('* as cnt')
        .first(),
      this.database('leads')
        .where({ city_id: cityId, duplicate_status: 'pending_review' })
        .whereNull('deleted_at')
        .count('* as cnt')
        .first(),
    ]);

    const by_status: Record<string, number> = {};
    for (const r of statusRows) {
      by_status[String(r.status)] = toNum(r.cnt);
    }
    const by_source: Record<string, number> = {};
    for (const r of sourceRows) {
      by_source[String(r.source)] = toNum(r.cnt);
    }

    return {
      total_leads: toNum(totalRow?.cnt),
      by_status,
      by_source,
      sla_breached_count: toNum(slaRow?.cnt),
      duplicate_pending_count: toNum(dupRow?.cnt),
    };
  }
}

export const leadsRepository = new LeadsRepository();
