import type { Knex } from 'knex';
import { db, withTransaction } from '../../core/database/index.js';
import { emailService } from '../../core/email/index.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { logAudit } from '../audit/audit.service.js';
import { findCallCenterUsersInCity } from '../admin-users/user-cities.helper.js';
import type { CceScope } from '../cc-executive-dashboard/cc-executive-dashboard.service.js';
import { scheduleSiteVisitWithAutoSe } from '../site-visits/schedule-site-visit.helper.js';
import {
  computeFollowupDue,
  computeSlaStatus,
  formatCallDuration,
  maskMobileNumber,
} from '../cc-manager-leads/cc-manager-leads.repository.js';
import {
  CCE_ALLOWED_STATUS_SET,
  CCE_ALLOWED_STATUSES,
  CCE_CALL_BLOCKED_TERMINAL_STATUSES,
  CCE_LEADS_AT_RISK_MINUTES,
  CCE_SOURCE_DISPLAY,
  CCE_STATUS_DISPLAY,
  CCE_TERMINAL_REASON_STATUSES,
} from './cc-executive-leads.constants.js';
import type { CceLeadsListQuery } from './cc-executive-leads.schema.js';

interface AuditMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function fullName(first: unknown, last: unknown, fallback = 'Customer'): string {
  return `${String(first ?? '')} ${String(last ?? '')}`.trim() || fallback;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function deriveCallStatus(
  outcome: 'connected' | 'no_answer' | 'busy' | 'wrong_number',
  subOutcome?: string,
): string {
  if (outcome === 'connected') {
    if (subOutcome === 'interested') return 'interested';
    if (subOutcome === 'not_interested') return 'not_interested';
    if (subOutcome === 'follow_up_needed') return 'follow_up';
    if (subOutcome === 'site_visit_requested') return 'interested';
    return 'first_call_completed';
  }
  if (outcome === 'wrong_number') return 'invalid';
  return 'follow_up';
}

export class CcExecutiveLeadsService {
  constructor(private readonly database: Knex = db) {}

  private async invalidateCache(execId: number) {
    try {
      await cacheInvalidatePattern(`cce:dash:${execId}:*`);
    } catch {
      // Non-fatal
    }
  }

  private getScopeCityIds(scope: CceScope): number[] {
    return scope.cityIds && scope.cityIds.length > 0 ? scope.cityIds : [scope.cityId];
  }

  async assertOwnLead(leadId: number, scope: CceScope, trx: Knex = this.database) {
    const lead = await trx('leads').where({ id: leadId }).whereNull('deleted_at').first();
    if (!lead) throw new NotFoundError('Lead not found');
    const cityIds = this.getScopeCityIds(scope);
    if (!cityIds.includes(Number(lead.city_id)) || Number(lead.current_assigned_to) !== scope.execId) {
      throw new ForbiddenError('You do not have access to this lead');
    }
    return lead;
  }

  async listPoolLeads(scope: CceScope, query: CceLeadsListQuery) {
    const cityIds = this.getScopeCityIds(scope);
    const applyPoolFilters = (qb: Knex.QueryBuilder) => {
      qb.whereIn('l.city_id', cityIds)
        .where('l.assignment_queue', 'call_center')
        .whereNull('l.current_assigned_to')
        .where('l.duplicate_status', '!=', 'pending_review')
        .whereNull('l.deleted_at');

      if (query.search && query.search.trim()) {
        const term = `%${query.search.trim()}%`;
        qb.where((sub) => {
          sub
            .whereILike('l.lead_code', term)
            .orWhereILike('cu.first_name', term)
            .orWhereILike('cu.last_name', term)
            .orWhereILike('p.name', term);
        });
      }
      if (query.source && query.source !== 'all') qb.where('l.source', query.source);
      if (query.project_id) qb.where('l.project_id', query.project_id);
    };

    const countQb = this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id');
    applyPoolFilters(countQb);
    const countRow = await countQb.count<{ count: string }[]>('l.id as count').first();
    const total = num(countRow?.count);

    const listQb = this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id');
    applyPoolFilters(listQb);
    const rows = await listQb
      .select(
        'l.id',
        'l.lead_code',
        'l.status',
        'l.source',
        'l.created_at',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'cu.mobile as cust_mobile',
        'p.id as project_id',
        'p.name as project_name',
      )
      .orderBy('l.created_at', 'desc')
      .orderBy('l.id', 'desc')
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    return {
      data: rows.map((r) => {
        const source = String(r.source ?? 'customer_portal');
        const status = String(r.status);
        return {
          id: num(r.id),
          lead_code: String(r.lead_code),
          customer: {
            name: fullName(r.cust_first, r.cust_last),
            mobile: maskMobileNumber(r.cust_mobile),
          },
          project: r.project_id
          ? {
              id: num(r.project_id),
              name: String(r.project_name),
              billing_model: r.project_billing_model === 'lead_sale' ? 'lead_sale' : 'commission',
              lead_price:
                r.project_lead_price !== null && r.project_lead_price !== undefined
                  ? num(r.project_lead_price)
                  : null,
            }
          : null,
          source,
          source_display: CCE_SOURCE_DISPLAY[source] ?? source.replace(/_/g, ' '),
          status,
          status_display: CCE_STATUS_DISPLAY[status] ?? status,
          created_at: toIso(r.created_at) ?? new Date().toISOString(),
        };
      }),
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async claimLead(leadId: number, scope: CceScope, meta: AuditMeta) {
    const res = await withTransaction(async (trx) => {
      const lead = await trx('leads')
        .where({ id: leadId })
        .whereNull('deleted_at')
        .forUpdate()
        .first();

      if (!lead) throw new NotFoundError('Lead not found');
      const cityIds = this.getScopeCityIds(scope);
      if (!cityIds.includes(Number(lead.city_id)) || String(lead.assignment_queue) !== 'call_center') {
        throw new ForbiddenError('This lead is not available in your assigned city call center pool.');
      }
      if (String(lead.duplicate_status) === 'pending_review') {
        throw new ConflictError('This lead is pending duplicate review and cannot be picked yet.');
      }
      if (lead.current_assigned_to !== null) {
        throw new ConflictError('This lead has already been picked by another executive.');
      }

      const deadline = new Date(Date.now() + 30 * 60 * 1000);
      await trx('leads').where({ id: leadId }).update({
        current_assigned_to: scope.execId,
        status: 'assigned',
        updated_at: trx.fn.now(),
      });

      await trx('lead_assignments').insert({
        lead_id: leadId,
        assigned_to: scope.execId,
        assigned_by: scope.execId,
        assignment_type: 'pool_claim',
        action_deadline: deadline,
        sla_breached: false,
      });

      await trx('lead_status_history').insert({
        lead_id: leadId,
        from_status: String(lead.status),
        to_status: 'assigned',
        changed_by: scope.execId,
        notes: `Picked from Lead Pool by ${scope.name}`,
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: scope.cityId,
          action: 'pool_claim',
          old_value: { current_assigned_to: null, status: String(lead.status) },
          new_value: { current_assigned_to: scope.execId, status: 'assigned' },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        id: leadId,
        lead_code: String(lead.lead_code),
        status: 'assigned',
        message: `Lead ${String(lead.lead_code)} picked successfully. Added to My Leads.`,
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async listLeads(scope: CceScope, query: CceLeadsListQuery, exportAll = false) {
    const latestAssign = this.database('lead_assignments as la1')
      .distinctOn('la1.lead_id')
      .select('la1.lead_id', 'la1.action_deadline', 'la1.sla_breached')
      .orderBy('la1.lead_id', 'asc')
      .orderBy('la1.created_at', 'desc')
      .as('la');
    const nextFu = this.database('lead_followups as lf1')
      .whereNull('lf1.outcome')
      .whereNotNull('lf1.next_followup_at')
      .groupBy('lf1.lead_id')
      .select('lf1.lead_id', this.database.raw('MIN(lf1.next_followup_at) as next_followup_at'))
      .as('nf');

    const applyFilters = (qb: Knex.QueryBuilder) => {
      qb.where('l.current_assigned_to', scope.execId)
        .whereIn('l.city_id', this.getScopeCityIds(scope))
        .where('l.assignment_queue', 'call_center')
        .whereNull('l.deleted_at');

      if (query.search && query.search.trim()) {
        const term = `%${query.search.trim()}%`;
        qb.where((sub) => {
          sub
            .whereILike('l.lead_code', term)
            .orWhereILike('cu.first_name', term)
            .orWhereILike('cu.last_name', term)
            .orWhereILike('cu.mobile', term);
        });
      }
      if (query.status && query.status !== 'all') qb.where('l.status', query.status);
      if (query.source && query.source !== 'all') qb.where('l.source', query.source);
      if (query.project_id) qb.where('l.project_id', query.project_id);
      if (query.date_from) qb.where('l.created_at', '>=', `${query.date_from}T00:00:00.000Z`);
      if (query.date_to) qb.where('l.created_at', '<=', `${query.date_to}T23:59:59.999Z`);
      if (query.sla === 'breached') {
        qb.where((sub) => sub.where('la.sla_breached', true).orWhereRaw('la.action_deadline < NOW()'));
      } else if (query.sla === 'at_risk') {
        qb.whereRaw(
          `COALESCE(la.sla_breached, FALSE) = FALSE AND la.action_deadline BETWEEN NOW() AND NOW() + (? * INTERVAL '1 minute')`,
          [CCE_LEADS_AT_RISK_MINUTES],
        );
      } else if (query.sla === 'on_track') {
        qb.whereRaw(
          `COALESCE(la.sla_breached, FALSE) = FALSE AND (la.action_deadline IS NULL OR la.action_deadline > NOW() + (? * INTERVAL '1 minute'))`,
          [CCE_LEADS_AT_RISK_MINUTES],
        );
      }
      if (query.followup_due === 'overdue') {
        qb.whereRaw('nf.next_followup_at < NOW()');
      } else if (query.followup_due === 'today') {
        qb.whereRaw(
          `(nf.next_followup_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date AND nf.next_followup_at >= NOW()`,
        );
      } else if (query.followup_due === 'tomorrow') {
        qb.whereRaw(
          `(nf.next_followup_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 1`,
        );
      } else if (query.followup_due === 'upcoming') {
        qb.whereRaw('nf.next_followup_at >= NOW()');
      } else if (query.followup_due === 'none') {
        qb.whereNull('nf.next_followup_at');
      }
    };

    const kpiRow = await this.database('leads as l')
      .leftJoin(latestAssign, 'la.lead_id', 'l.id')
      .leftJoin(nextFu, 'nf.lead_id', 'l.id')
      .where('l.current_assigned_to', scope.execId)
      .whereIn('l.city_id', this.getScopeCityIds(scope))
      .where('l.assignment_queue', 'call_center')
      .whereNull('l.deleted_at')
      .select(
        this.database.raw('COUNT(*)::int as total'),
        this.database.raw(`COUNT(*) FILTER (WHERE l.status IN ('new','assigned'))::int as new_count`),
        this.database.raw(`COUNT(*) FILTER (WHERE nf.next_followup_at IS NOT NULL)::int as followup_due`),
        this.database.raw(
          `COUNT(*) FILTER (WHERE COALESCE(la.sla_breached, FALSE) = TRUE OR la.action_deadline < NOW())::int as sla_breached`,
        ),
        this.database.raw(`COUNT(*) FILTER (WHERE nf.next_followup_at < NOW())::int as overdue`),
        this.database.raw(`COUNT(*) FILTER (WHERE l.status = 'interested')::int as interested`),
      )
      .first();

    const countQb = this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin(latestAssign, 'la.lead_id', 'l.id')
      .leftJoin(nextFu, 'nf.lead_id', 'l.id');
    applyFilters(countQb);
    const countRow = await countQb.count<{ count: string }[]>('l.id as count').first();
    const total = num(countRow?.count);

    const sortCol =
      query.sort_by === 'action_deadline'
        ? 'la.action_deadline'
        : query.sort_by === 'next_followup_at'
          ? 'nf.next_followup_at'
          : query.sort_by === 'status'
            ? 'l.status'
            : 'l.created_at';
    const sortDir = query.sort_order === 'asc' ? 'asc' : 'desc';

    const listQb = this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .leftJoin(latestAssign, 'la.lead_id', 'l.id')
      .leftJoin(nextFu, 'nf.lead_id', 'l.id');
    applyFilters(listQb);
    listQb
      .select(
        'l.id',
        'l.lead_code',
        'l.status',
        'l.source',
        'l.created_at',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'cu.mobile as cust_mobile',
        'p.id as project_id',
        'p.name as project_name',
        'p.billing_model as project_billing_model',
        'p.lead_price as project_lead_price',
        'la.action_deadline',
        'la.sla_breached',
        'nf.next_followup_at',
      )
      .orderByRaw(`${sortCol} ${sortDir} NULLS LAST`)
      .orderBy('l.id', 'desc');

    if (exportAll) listQb.limit(5000);
    else listQb.limit(query.limit).offset((query.page - 1) * query.limit);

    const rows = await listQb;
    const nowMs = Date.now();

    const data = rows.map((r) => {
      const source = String(r.source ?? 'customer_portal');
      const status = String(r.status);
      const deadlineIso = toIso(r.action_deadline);
      const nextIso = toIso(r.next_followup_at);
      return {
        id: num(r.id),
        lead_code: String(r.lead_code),
        customer: {
          name: fullName(r.cust_first, r.cust_last),
          mobile: String(r.cust_mobile ?? '').trim(),
        },
        project: r.project_id
          ? {
              id: num(r.project_id),
              name: String(r.project_name),
              billing_model: r.project_billing_model === 'lead_sale' ? 'lead_sale' : 'commission',
              lead_price:
                r.project_lead_price !== null && r.project_lead_price !== undefined
                  ? num(r.project_lead_price)
                  : null,
            }
          : null,
        source,
        source_display: CCE_SOURCE_DISPLAY[source] ?? source.replace(/_/g, ' '),
        status,
        status_display: CCE_STATUS_DISPLAY[status] ?? status,
        sla: {
          status: computeSlaStatus(Boolean(r.sla_breached), deadlineIso, status, nowMs),
          deadline: deadlineIso,
          breached: Boolean(r.sla_breached),
        },
        next_followup_at: nextIso,
        followup_due: computeFollowupDue(nextIso, nowMs),
        created_at: toIso(r.created_at) ?? new Date().toISOString(),
      };
    });

    return {
      data,
      kpis: {
        total: num(kpiRow?.total),
        new_count: num(kpiRow?.new_count),
        followup_due: num(kpiRow?.followup_due),
        sla_breached: num(kpiRow?.sla_breached),
        overdue: num(kpiRow?.overdue),
        interested: num(kpiRow?.interested),
      },
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getFilters(scope: CceScope) {
    const projectRows = await this.database('leads as l')
      .join('projects as p', 'p.id', 'l.project_id')
      .where('l.current_assigned_to', scope.execId)
      .whereIn('l.city_id', this.getScopeCityIds(scope))
      .whereNull('l.deleted_at')
      .distinct('p.id', 'p.name')
      .orderBy('p.name', 'asc');

    return {
      statuses: ['new', 'assigned', ...CCE_ALLOWED_STATUSES].map((v) => ({
        value: v,
        label: CCE_STATUS_DISPLAY[v] ?? v,
      })),
      update_statuses: CCE_ALLOWED_STATUSES.map((v) => ({
        value: v,
        label: CCE_STATUS_DISPLAY[v] ?? v,
      })),
      sources: Object.entries(CCE_SOURCE_DISPLAY).map(([value, label]) => ({ value, label })),
      sla_options: [
        { value: 'breached', label: 'SLA Breached' },
        { value: 'at_risk', label: 'At Risk' },
        { value: 'on_track', label: 'On Track' },
      ],
      followup_options: [
        { value: 'overdue', label: 'Overdue' },
        { value: 'today', label: 'Today' },
        { value: 'upcoming', label: 'Upcoming' },
        { value: 'none', label: 'No Follow-up' },
      ],
      projects: projectRows.map((p) => ({ id: num(p.id), name: String(p.name) })),
    };
  }

  async getLeadDetail(leadId: number, scope: CceScope) {
    await this.assertOwnLead(leadId, scope);
    const r = await this.database('leads as l')
      .join('customers as cu', 'cu.id', 'l.customer_id')
      .leftJoin('projects as p', 'p.id', 'l.project_id')
      .leftJoin('builders as b', 'b.id', 'p.builder_id')
      .where('l.id', leadId)
      .select(
        'l.id',
        'l.lead_code',
        'l.status',
        'l.source',
        'l.notes',
        'l.assignment_queue',
        'l.created_at',
        'l.updated_at',
        'cu.id as cust_id',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'cu.mobile as cust_mobile',
        'cu.email as cust_email',
        'p.id as project_id',
        'p.name as project_name',
        'p.location as project_location',
        'p.billing_model as project_billing_model',
        'p.lead_price as project_lead_price',
        'b.id as builder_id',
        'b.name as builder_name',
      )
      .first();
    if (!r) throw new NotFoundError('Lead not found');

    const [latestAssign, nextFu, callsCount, fusCount, visitsCount] = await Promise.all([
      this.database('lead_assignments')
        .where({ lead_id: leadId })
        .orderBy('created_at', 'desc')
        .select('action_deadline', 'sla_breached', 'escalated_at')
        .first(),
      this.database('lead_followups')
        .where({ lead_id: leadId, user_id: scope.execId })
        .whereNull('outcome')
        .whereNotNull('next_followup_at')
        .orderBy('next_followup_at', 'asc')
        .select('next_followup_at')
        .first(),
      this.database('communications')
        .where({ entity_type: 'lead', entity_id: leadId, channel: 'call', user_id: scope.execId })
        .count<{ count: string }[]>('id as count')
        .first(),
      this.database('lead_followups')
        .where({ lead_id: leadId, user_id: scope.execId })
        .count<{ count: string }[]>('id as count')
        .first(),
      this.database('site_visits')
        .where({ lead_id: leadId })
        .count<{ count: string }[]>('id as count')
        .first(),
    ]);

    const status = String(r.status);
    const source = String(r.source ?? 'customer_portal');
    const dlIso = toIso(latestAssign?.action_deadline);
    const nfIso = toIso(nextFu?.next_followup_at);
    const isTerminal = CCE_CALL_BLOCKED_TERMINAL_STATUSES.has(status);
    const nowMs = Date.now();

    return {
      id: num(r.id),
      lead_code: String(r.lead_code),
      status,
      status_display: CCE_STATUS_DISPLAY[status] ?? status,
      source,
      source_display: CCE_SOURCE_DISPLAY[source] ?? source.replace(/_/g, ' '),
      notes: r.notes ? String(r.notes) : null,
      assignment_queue: r.assignment_queue ? String(r.assignment_queue) : null,
      customer: {
        id: num(r.cust_id),
        name: fullName(r.cust_first, r.cust_last),
        mobile: String(r.cust_mobile ?? ''),
        email: r.cust_email ? String(r.cust_email) : null,
      },
      project: r.project_id
        ? {
            id: num(r.project_id),
            name: String(r.project_name),
            location: r.project_location ? String(r.project_location) : null,
            billing_model: r.project_billing_model === 'lead_sale' ? 'lead_sale' : 'commission',
            lead_price:
              r.project_lead_price !== null && r.project_lead_price !== undefined
                ? num(r.project_lead_price)
                : null,
            builder: r.builder_id ? { id: num(r.builder_id), name: String(r.builder_name) } : null,
          }
        : null,
      assigned_to: { id: scope.execId, employee_code: scope.employeeCode, name: scope.name },
      sla: {
        status: computeSlaStatus(Boolean(latestAssign?.sla_breached), dlIso, status, nowMs),
        deadline: dlIso,
        breached: Boolean(latestAssign?.sla_breached),
        escalated_at: toIso(latestAssign?.escalated_at),
      },
      next_followup: { due_at: nfIso, due_status: computeFollowupDue(nfIso, nowMs) },
      calls_count: num(callsCount?.count),
      followups_count: num(fusCount?.count),
      site_visits_count: num(visitsCount?.count),
      actions_available: {
        can_call: !isTerminal,
        can_change_status: !isTerminal,
        can_schedule_followup: !isTerminal,
        can_escalate: true,
        can_reassign: false,
        can_transfer_to_sales: false,
      },
      created_at: toIso(r.created_at) ?? new Date().toISOString(),
      updated_at: toIso(r.updated_at) ?? new Date().toISOString(),
    };
  }

  async logCall(
    leadId: number,
    input: {
      outcome: 'connected' | 'no_answer' | 'busy' | 'wrong_number';
      sub_outcome?: string;
      notes: string;
      duration_seconds?: number;
      next_followup_at?: string;
      followup_type?: string;
    },
    scope: CceScope,
    meta: AuditMeta,
  ) {
    if (input.outcome === 'connected') {
      if (!input.sub_outcome) throw new ValidationError('Outcome detail is required for connected calls.');
      if (input.notes.trim().length < 10) {
        throw new ValidationError('Notes (min 10 characters) are required for connected calls.');
      }
    }

    let parsedNext: Date | null = null;
    if (input.next_followup_at) {
      parsedNext = new Date(input.next_followup_at);
      if (Number.isNaN(parsedNext.getTime()) || parsedNext.getTime() <= Date.now()) {
        throw new ValidationError('Next follow-up must be a future date and time.');
      }
      if (!input.followup_type) {
        throw new ValidationError('Follow-up type is required when scheduling a follow-up.');
      }
    }

    const res = await withTransaction(async (trx) => {
      const lead = await this.assertOwnLead(leadId, scope, trx);
      const oldStatus = String(lead.status);
      if (CCE_CALL_BLOCKED_TERMINAL_STATUSES.has(oldStatus)) {
        throw new ConflictError(`Cannot log call for lead in terminal status "${oldStatus}".`);
      }

      const content =
        input.notes.trim() ||
        `Call ${input.outcome.replace(/_/g, ' ')}${input.sub_outcome ? ` — ${input.sub_outcome.replace(/_/g, ' ')}` : ''}`;

      const [commRow] = await trx('communications')
        .insert({
          entity_type: 'lead',
          entity_id: leadId,
          channel: 'call',
          direction: 'outbound',
          content,
          duration: input.duration_seconds ?? null,
          status: input.outcome === 'connected' ? 'completed' : input.outcome,
          user_id: scope.execId,
        })
        .returning('id');

      const newStatus = deriveCallStatus(input.outcome, input.sub_outcome);
      await trx('leads').where({ id: leadId }).update({
        status: newStatus,
        updated_at: trx.fn.now(),
      });

      if (newStatus !== oldStatus) {
        await trx('lead_status_history').insert({
          lead_id: leadId,
          from_status: oldStatus,
          to_status: newStatus,
          changed_by: scope.execId,
          notes: content,
        });
      }

      // First call completion clears SLA deadline (BR-9)
      if (oldStatus === 'assigned') {
        const latestAssign = await trx('lead_assignments')
          .where({ lead_id: leadId })
          .orderBy('created_at', 'desc')
          .select('id')
          .first();
        if (latestAssign) {
          await trx('lead_assignments').where({ id: latestAssign.id }).update({
            action_deadline: null,
            sla_breached: false,
          });
        }
      }

      // Mark previous pending follow-up outcome
      await trx('lead_followups')
        .where({ lead_id: leadId, user_id: scope.execId })
        .whereNull('outcome')
        .update({ outcome: input.sub_outcome ?? input.outcome });

      let scheduledFollowup: { id: number; next_followup_at: string; type: string } | null = null;
      if (parsedNext) {
        const [fuRow] = await trx('lead_followups')
          .insert({
            lead_id: leadId,
            user_id: scope.execId,
            type: input.followup_type ?? 'call',
            notes: content,
            next_followup_at: parsedNext,
          })
          .returning('id');
        scheduledFollowup = {
          id: num(fuRow?.id),
          next_followup_at: parsedNext.toISOString(),
          type: input.followup_type ?? 'call',
        };
      }

      // Notify Call Center Manager (fallback City Admin → Super Admin) when customer requests a site visit
      if (input.outcome === 'connected' && input.sub_outcome === 'site_visit_requested') {
        const leadCityId = Number(lead.city_id);
        let notifyIds = await findCallCenterUsersInCity(trx, leadCityId, ['call_center_manager']);
        if (notifyIds.length === 0) {
          const cityAdmins = await trx('users')
            .where({ city_id: leadCityId, role_slug: 'city_admin', status: 'active' })
            .whereNull('deleted_at')
            .pluck<{ id: number | string }[]>('id');
          notifyIds = cityAdmins.map((id) => Number(id));
        }
        if (notifyIds.length === 0) {
          const superAdmins = await trx('users')
            .where({ role_slug: 'super_admin', status: 'active' })
            .whereNull('deleted_at')
            .pluck<{ id: number | string }[]>('id');
          notifyIds = superAdmins.map((id) => Number(id));
        }
        if (notifyIds.length > 0) {
          await trx('notifications').insert(
            notifyIds.map((userId) => ({
              user_id: userId,
              recipient_type: 'user',
              recipient_id: userId,
              channel: 'in_app',
              type: 'site_visit_handoff_requested',
              title: `Site visit requested (${String(lead.lead_code)})`,
              message: `${scope.name} logged a site visit request on ${String(lead.lead_code)}. Ready for Sales handoff.`,
              reference_type: 'lead',
              reference_id: leadId,
              is_read: false,
            })),
          );
        }
      }

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: scope.cityId,
          action: 'call_logged',
          old_value: { status: oldStatus },
          new_value: {
            outcome: input.outcome,
            sub_outcome: input.sub_outcome ?? null,
            status: newStatus,
            follow_up_scheduled: Boolean(scheduledFollowup),
          },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        call_id: num(commRow?.id),
        lead_id: leadId,
        outcome: input.outcome,
        sub_outcome: input.sub_outcome ?? null,
        status_updated_to: newStatus,
        status_changed: newStatus !== oldStatus,
        follow_up_scheduled: scheduledFollowup,
        message: scheduledFollowup
          ? 'Call logged. Status updated. Follow-up scheduled.'
          : 'Call logged. Status updated.',
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async updateStatus(
    leadId: number,
    input: { status: string; reason?: string },
    scope: CceScope,
    meta: AuditMeta,
  ) {
    if (!CCE_ALLOWED_STATUS_SET.has(input.status)) {
      throw new BadRequestError('CC Executive cannot set this status.');
    }
    if (CCE_TERMINAL_REASON_STATUSES.has(input.status) && (!input.reason || input.reason.trim().length < 10)) {
      throw new ValidationError('Reason (10–500 characters) is required for terminal statuses.');
    }

    const res = await withTransaction(async (trx) => {
      const lead = await this.assertOwnLead(leadId, scope, trx);
      const fromStatus = String(lead.status);
      const reasonText = input.reason?.trim() || `Status updated to ${input.status}`;
      const changedAt = new Date();

      await trx('leads').where({ id: leadId }).update({
        status: input.status,
        updated_at: changedAt,
      });
      await trx('lead_status_history').insert({
        lead_id: leadId,
        from_status: fromStatus,
        to_status: input.status,
        changed_by: scope.execId,
        notes: reasonText,
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: scope.cityId,
          action: 'status_change',
          old_value: { status: fromStatus },
          new_value: { status: input.status, reason: reasonText },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        id: leadId,
        from_status: fromStatus,
        to_status: input.status,
        reason: reasonText,
        changed_at: changedAt.toISOString(),
        message: 'Status updated',
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async scheduleFollowup(
    leadId: number,
    input: { date: string; time: string; type: string; notes?: string },
    scope: CceScope,
    meta: AuditMeta,
  ) {
    const dt = new Date(`${input.date}T${input.time}:00+05:30`);
    if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
      throw new ValidationError('Follow-up date and time must be in the future.');
    }

    const res = await withTransaction(async (trx) => {
      const lead = await this.assertOwnLead(leadId, scope, trx);
      if (CCE_CALL_BLOCKED_TERMINAL_STATUSES.has(String(lead.status))) {
        throw new ConflictError('Cannot schedule follow-up for a closed/terminal lead.');
      }

      const [row] = await trx('lead_followups')
        .insert({
          lead_id: leadId,
          user_id: scope.execId,
          type: input.type,
          notes: input.notes?.trim() || null,
          next_followup_at: dt,
        })
        .returning('id');

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: scope.cityId,
          action: 'followup_scheduled',
          old_value: null,
          new_value: { type: input.type, next_followup_at: dt.toISOString() },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        id: num(row?.id),
        lead_id: leadId,
        type: input.type,
        next_followup_at: dt.toISOString(),
        message: 'Follow-up scheduled',
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async escalateLead(
    leadId: number,
    input: { reason: string },
    scope: CceScope,
    meta: AuditMeta,
  ) {
    const res = await withTransaction(async (trx) => {
      const lead = await this.assertOwnLead(leadId, scope, trx);
      const execRow = await trx('users').where({ id: scope.execId }).select('manager_id').first();
      const mgr = execRow?.manager_id
        ? await trx('users').where({ id: execRow.manager_id, status: 'active' }).whereNull('deleted_at').first()
        : await trx('users')
            .where({ city_id: scope.cityId, role_slug: 'call_center_manager', status: 'active' })
            .whereNull('deleted_at')
            .first();

      const mgrId = mgr ? num(mgr.id) : null;
      const mgrName = mgr ? fullName(mgr.first_name, mgr.last_name, 'CC Manager') : 'CC Manager';
      const escalatedAt = new Date();

      const latest = await trx('lead_assignments')
        .where({ lead_id: leadId })
        .orderBy('created_at', 'desc')
        .select('id')
        .first();
      if (latest) {
        await trx('lead_assignments').where({ id: latest.id }).update({
          escalated_at: escalatedAt,
          escalated_to: mgrId,
        });
      }

      if (mgrId) {
        await trx('notifications').insert({
          user_id: mgrId,
          recipient_type: 'user',
          recipient_id: mgrId,
          channel: 'in_app',
          type: 'lead_escalated',
          title: `Lead ${String(lead.lead_code)} escalated by ${scope.name}`,
          message: input.reason,
          reference_type: 'lead',
          reference_id: leadId,
          is_read: false,
        });
        if (mgr?.email) {
          await emailService
            .queueEmailSafe({
              to: String(mgr.email),
              subject: `Lead escalated: ${String(lead.lead_code)}`,
              text: `${scope.name} escalated lead ${String(lead.lead_code)}. Reason: ${input.reason}`,
              html: `<p><strong>${scope.name}</strong> escalated lead <strong>${String(lead.lead_code)}</strong>.</p><p>Reason: ${input.reason}</p>`,
            })
            .catch(() => undefined);
        }
      }

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: scope.cityId,
          action: 'escalate',
          old_value: null,
          new_value: { escalated_to: mgrId, reason: input.reason },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        id: leadId,
        escalated_to: mgrId ? { id: mgrId, name: mgrName, role: 'Call Center Manager' } : null,
        escalated_at: escalatedAt.toISOString(),
        message: 'Lead escalated to CC Manager',
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async getLeadCalls(leadId: number, scope: CceScope) {
    await this.assertOwnLead(leadId, scope);
    const rows = await this.database('communications')
      .where({ entity_type: 'lead', entity_id: leadId, channel: 'call', user_id: scope.execId })
      .orderBy('created_at', 'desc');
    return {
      lead_id: leadId,
      total: rows.length,
      calls: rows.map((r) => ({
        id: num(r.id),
        channel: String(r.channel),
        direction: String(r.direction),
        content: r.content ? String(r.content) : null,
        duration: r.duration !== null && r.duration !== undefined ? num(r.duration) : null,
        duration_formatted: formatCallDuration(r.duration !== null ? num(r.duration) : null),
        status: r.status ? String(r.status) : null,
        created_at: toIso(r.created_at) ?? new Date().toISOString(),
      })),
    };
  }

  async getLeadFollowups(leadId: number, scope: CceScope) {
    await this.assertOwnLead(leadId, scope);
    const rows = await this.database('lead_followups')
      .where({ lead_id: leadId, user_id: scope.execId })
      .orderBy('created_at', 'desc');
    return {
      lead_id: leadId,
      total: rows.length,
      followups: rows.map((r) => ({
        id: num(r.id),
        type: String(r.type),
        outcome: r.outcome ? String(r.outcome) : null,
        notes: r.notes ? String(r.notes) : null,
        next_followup_at: toIso(r.next_followup_at),
        created_at: toIso(r.created_at) ?? new Date().toISOString(),
      })),
    };
  }

  async getLeadSiteVisits(leadId: number, scope: CceScope) {
    await this.assertOwnLead(leadId, scope);
    const rows = await this.database('site_visits')
      .where({ lead_id: leadId })
      .orderBy('created_at', 'desc')
      .select('id', 'site_visit_code', 'scheduled_date', 'scheduled_time', 'status', 'feedback', 'created_at');
    return {
      lead_id: leadId,
      total: rows.length,
      site_visits: rows.map((sv) => ({
        id: num(sv.id),
        site_visit_code: String(sv.site_visit_code),
        scheduled_date:
          sv.scheduled_date instanceof Date
            ? sv.scheduled_date.toISOString().slice(0, 10)
            : String(sv.scheduled_date).slice(0, 10),
        scheduled_time: sv.scheduled_time ? String(sv.scheduled_time).slice(0, 5) : null,
        status: String(sv.status),
        feedback: sv.feedback ? String(sv.feedback) : null,
        created_at: toIso(sv.created_at) ?? new Date().toISOString(),
      })),
    };
  }

  async getLeadTimeline(leadId: number, scope: CceScope) {
    const lead = await this.assertOwnLead(leadId, scope);
    const [assigns, statuses, followups] = await Promise.all([
      this.database('lead_assignments').where({ lead_id: leadId, assigned_to: scope.execId }).select('created_at', 'assignment_type'),
      this.database('lead_status_history').where({ lead_id: leadId, changed_by: scope.execId }).select('from_status', 'to_status', 'notes', 'created_at'),
      this.database('lead_followups').where({ lead_id: leadId, user_id: scope.execId }).select('type', 'outcome', 'notes', 'created_at'),
    ]);

    const events: Array<{ date: string; timestamp: string; event: string }> = [];
    const createdIso = toIso(lead.created_at) ?? new Date().toISOString();
    const srcLabel = CCE_SOURCE_DISPLAY[String(lead.source)] ?? String(lead.source ?? 'direct');
    events.push({ date: createdIso.slice(0, 10), timestamp: createdIso, event: `Lead created (${srcLabel})` });

    for (const a of assigns) {
      const ts = toIso(a.created_at) ?? createdIso;
      events.push({ date: ts.slice(0, 10), timestamp: ts, event: `Assigned to you (${scope.name})` });
    }
    for (const s of statuses) {
      const ts = toIso(s.created_at) ?? createdIso;
      events.push({
        date: ts.slice(0, 10),
        timestamp: ts,
        event: `Status: ${CCE_STATUS_DISPLAY[String(s.from_status ?? '')] ?? s.from_status ?? '—'} → ${CCE_STATUS_DISPLAY[String(s.to_status)] ?? s.to_status}`,
      });
    }
    for (const f of followups) {
      const ts = toIso(f.created_at) ?? createdIso;
      events.push({
        date: ts.slice(0, 10),
        timestamp: ts,
        event: `${String(f.type)} follow-up${f.outcome ? ` — ${String(f.outcome).replace(/_/g, ' ')}` : ''}`,
      });
    }

    return {
      lead_id: leadId,
      events: events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    };
  }

  async exportLeadsExcel(scope: CceScope, query: CceLeadsListQuery, meta: AuditMeta) {
    const { data } = await this.listLeads(scope, query, true);
    const headers = ['Lead Code', 'Customer', 'Mobile', 'Project', 'Source', 'Status', 'SLA', 'Follow-up Due', 'Created At'];
    const headerRow = `<Row>${headers.map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`).join('')}</Row>`;
    const bodyRows = data
      .map((item) => {
        const vals = [
          item.lead_code,
          item.customer.name,
          item.customer.mobile,
          item.project?.name ?? '',
          item.source_display,
          item.status_display,
          item.sla.status,
          item.next_followup_at ? item.next_followup_at.slice(0, 16).replace('T', ' ') : '—',
          item.created_at.slice(0, 16).replace('T', ' '),
        ];
        return `<Row>${vals.map((v) => `<Cell><Data ss:Type="String">${escapeXml(v)}</Data></Cell>`).join('')}</Row>`;
      })
      .join('');

    const xml =
      `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>` +
      `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">` +
      `<Worksheet ss:Name="My Leads"><Table>${headerRow}${bodyRows}</Table></Worksheet></Workbook>`;
    const buffer = Buffer.from(xml, 'utf-8');
    const safeCity = scope.cityName.replace(/[^A-Za-z0-9_-]/g, '_');
    const fileName = `MyLeads_CC_${safeCity}_${new Date().toISOString().slice(0, 10)}.xlsx`;

    await logAudit({
      user_type: 'user',
      user_id: scope.execId,
      entity_type: 'report_export',
      entity_id: scope.execId,
      entity_label: fileName,
      city_id: scope.cityId,
      action: 'export',
      old_value: null,
      new_value: { file_name: fileName, row_count: data.length },
      ip_address: meta.ipAddress,
      user_agent: meta.userAgent,
    });

    return {
      fileName,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer,
    };
  }

  async scheduleSiteVisit(
    leadId: number,
    input: {
      project_id?: number;
      date: string;
      time: string;
      notes?: string;
      sales_executive_id?: number | null;
    },
    scope: CceScope,
    meta: AuditMeta,
  ) {
    await this.assertOwnLead(leadId, scope);
    const res = await scheduleSiteVisitWithAutoSe({
      leadId,
      projectId: input.project_id ?? null,
      scheduledDate: input.date,
      scheduledTime: input.time,
      notes: input.notes ?? null,
      salesExecutiveId: input.sales_executive_id ?? null,
      actor: {
        userType: 'user',
        userId: scope.execId,
        auditUserId: scope.execId,
        label: scope.name,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    await this.invalidateCache(scope.execId);
    return res;
  }

  async listSalesExecutivesForLead(leadId: number, scope: CceScope) {
    const lead = await this.assertOwnLead(leadId, scope);
    const leadCityId = Number(lead.city_id);

    const rows = await this.database('users')
      .where({ city_id: leadCityId, role_slug: 'sales_executive', status: 'active' })
      .whereNull('deleted_at')
      .orderBy('first_name', 'asc')
      .select('id', 'employee_code', 'first_name', 'last_name', 'email');

    return rows.map((r) => ({
      id: num(r.id),
      employee_code: String(r.employee_code ?? ''),
      name: fullName(r.first_name, r.last_name, 'Sales Executive'),
      email: String(r.email ?? ''),
    }));
  }

  async transferToSales(
    leadId: number,
    input: { sales_executive_id?: number | null; reason?: string; notes?: string },
    scope: CceScope,
    meta: AuditMeta,
  ) {
    const res = await withTransaction(async (trx) => {
      const lead = await this.assertOwnLead(leadId, scope, trx);
      if (String(lead.assignment_queue) === 'sales') {
        throw new ConflictError('Lead is already in the sales queue.');
      }
      if (CCE_CALL_BLOCKED_TERMINAL_STATUSES.has(String(lead.status))) {
        throw new ValidationError(`Cannot transfer a lead in terminal status '${String(lead.status)}'.`);
      }

      const leadCityId = Number(lead.city_id);
      const reasonText = (input.reason || input.notes || 'Qualified and transferred to Sales Executive').trim();

      const findEligibleSalesExecs = async () =>
        trx('users as u')
          .leftJoin('user_cities as uc', 'uc.user_id', 'u.id')
          .where('u.role_slug', 'sales_executive')
          .where('u.status', 'active')
          .whereNull('u.deleted_at')
          .where((qb) => {
            qb.where('u.city_id', leadCityId).orWhere('uc.city_id', leadCityId);
          })
          .distinct('u.id', 'u.first_name', 'u.last_name')
          .orderBy('u.id', 'asc');

      let assignedSeId: number | null = null;
      let seName: string | null = null;
      let assignmentMode: 'manual' | 'round_robin' | 'unassigned' = 'manual';
      let assignmentType = 'cce_to_sales_transfer';

      if (input.sales_executive_id) {
        const eligible = await findEligibleSalesExecs();
        const matched = eligible.find((u) => Number(u.id) === input.sales_executive_id);
        if (!matched) {
          throw new ValidationError('Selected Sales Executive is not active in this lead’s city.');
        }
        assignedSeId = Number(matched.id);
        seName = fullName(matched.first_name, matched.last_name, 'Sales Executive');
        assignmentMode = 'manual';
        assignmentType = 'cce_to_sales_transfer';
      } else {
        // Auto-assign via atomic city round-robin cursor
        const eligible = await findEligibleSalesExecs();
        if (eligible.length > 0) {
          await trx('city_round_robin_cursors')
            .insert({ city_id: leadCityId, last_assigned_user_id: null, last_sales_executive_id: null })
            .onConflict('city_id')
            .ignore();

          const cursor = await trx('city_round_robin_cursors')
            .where({ city_id: leadCityId })
            .forUpdate()
            .first();

          const lastSeId = cursor?.last_sales_executive_id
            ? Number(cursor.last_sales_executive_id)
            : null;
          const activeIds = eligible.map((u) => Number(u.id));
          const lastIdx = lastSeId !== null ? activeIds.indexOf(lastSeId) : -1;
          const nextIdx = lastIdx >= 0 ? (lastIdx + 1) % eligible.length : 0;
          const chosen = eligible[nextIdx]!;

          assignedSeId = Number(chosen.id);
          seName = fullName(chosen.first_name, chosen.last_name, 'Sales Executive');
          assignmentMode = 'round_robin';
          assignmentType = 'cce_to_sales_round_robin';

          await trx('city_round_robin_cursors')
            .where({ city_id: leadCityId })
            .update({
              last_sales_executive_id: assignedSeId,
              updated_at: trx.fn.now(),
            });
        } else {
          // Option B: No active SE in this city -> move to sales queue unassigned & notify managers/admins
          assignedSeId = null;
          seName = null;
          assignmentMode = 'unassigned';
          assignmentType = 'cce_to_sales_unassigned';
        }
      }

      await trx('leads').where({ id: leadId }).update({
        assignment_queue: 'sales',
        current_assigned_to: assignedSeId,
        updated_at: trx.fn.now(),
      });

      if (assignedSeId !== null) {
        await trx('lead_assignments').insert({
          lead_id: leadId,
          assigned_to: assignedSeId,
          assigned_by: scope.execId,
          assignment_type: assignmentType,
          action_deadline: new Date(Date.now() + 2 * 60 * 60 * 1000),
          sla_breached: false,
        });
      }

      const historyNote =
        assignmentMode === 'unassigned'
          ? `Transferred to Sales queue (unassigned — no active Sales Executive in city) by ${scope.name}. ${reasonText}`
          : assignmentMode === 'round_robin'
            ? `Transferred to Sales Executive ${seName} (auto round-robin) by ${scope.name}. ${reasonText}`
            : `Transferred to Sales Executive ${seName} by ${scope.name}. ${reasonText}`;

      await trx('lead_status_history').insert({
        lead_id: leadId,
        from_status: String(lead.status),
        to_status: String(lead.status),
        changed_by: scope.execId,
        notes: historyNote,
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: leadCityId,
          action: assignmentType,
          old_value: { assignment_queue: 'call_center', current_assigned_to: scope.execId },
          new_value: {
            assignment_queue: 'sales',
            current_assigned_to: assignedSeId,
            sales_executive_name: seName,
            assignment_mode: assignmentMode,
            reason: reasonText,
          },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      // Notify assigned SE (if any), Sales Manager(s), and City Admin(s) of the lead's city
      const [salesManagers, cityAdmins] = await Promise.all([
        trx('users')
          .where({ city_id: leadCityId, role_slug: 'sales_manager', status: 'active' })
          .whereNull('deleted_at')
          .pluck<{ id: number | string }[]>('id'),
        trx('users')
          .where({ city_id: leadCityId, role_slug: 'city_admin', status: 'active' })
          .whereNull('deleted_at')
          .pluck<{ id: number | string }[]>('id'),
      ]);

      let fallbackSuperAdmins: Array<{ id: number | string }> = [];
      if (assignmentMode === 'unassigned' && salesManagers.length === 0 && cityAdmins.length === 0) {
        fallbackSuperAdmins = await trx('users')
          .where({ role_slug: 'super_admin', status: 'active' })
          .whereNull('deleted_at')
          .pluck<{ id: number | string }[]>('id');
      }

      const recipientIds = Array.from(
        new Set([
          ...(assignedSeId !== null ? [assignedSeId] : []),
          ...salesManagers.map((id) => Number(id)),
          ...cityAdmins.map((id) => Number(id)),
          ...fallbackSuperAdmins.map((id) => Number(id)),
        ]),
      );

      if (recipientIds.length > 0) {
        const notifMessage =
          assignmentMode === 'unassigned'
            ? `${scope.name} transferred lead ${String(lead.lead_code)} to the Sales queue (unassigned — no active Sales Executive in city).`
            : assignmentMode === 'round_robin'
              ? `${scope.name} transferred lead ${String(lead.lead_code)} to ${seName} via auto round-robin.`
              : `${scope.name} transferred lead ${String(lead.lead_code)} directly to ${seName}.`;

        await trx('notifications').insert(
          recipientIds.map((uid) => ({
            user_id: uid,
            recipient_type: 'user',
            recipient_id: uid,
            channel: 'in_app',
            type:
              assignmentMode === 'unassigned'
                ? 'lead_transferred_to_sales_unassigned'
                : 'lead_transferred_to_sales',
            title:
              assignmentMode === 'unassigned'
                ? `Unassigned Sales Lead (${String(lead.lead_code)})`
                : `Lead transferred to Sales (${String(lead.lead_code)})`,
            message: notifMessage,
            reference_type: 'lead',
            reference_id: leadId,
            data: JSON.stringify({
              lead_code: String(lead.lead_code),
              sales_executive_id: assignedSeId,
              sales_executive_name: seName,
              assignment_mode: assignmentMode,
            }),
          })),
        );
      }

      const message =
        assignmentMode === 'unassigned'
          ? `Lead ${String(lead.lead_code)} moved to Sales queue (unassigned — no active Sales Executive in this city). City Admin has been notified.`
          : assignmentMode === 'round_robin'
            ? `Lead ${String(lead.lead_code)} auto-assigned to ${seName} (Round-Robin).`
            : `Lead ${String(lead.lead_code)} transferred to ${seName}.`;

      return {
        id: leadId,
        lead_code: String(lead.lead_code),
        assignment_queue: 'sales',
        assigned_to: assignedSeId,
        assigned_name: seName,
        assignment_mode: assignmentMode,
        message,
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }

  async transferToBuilder(
    leadId: number,
    input: { notes?: string },
    scope: CceScope,
    meta: AuditMeta,
  ) {
    const res = await withTransaction(async (trx) => {
      const lead = await this.assertOwnLead(leadId, scope, trx);
      if (String(lead.assignment_queue) === 'builder') {
        throw new ConflictError('Lead has already been transferred to the Builder.');
      }
      if (String(lead.assignment_queue) === 'sales') {
        throw new ConflictError('Lead is already in the sales queue.');
      }
      if (CCE_CALL_BLOCKED_TERMINAL_STATUSES.has(String(lead.status))) {
        throw new ValidationError(
          `Cannot transfer a lead in terminal status '${String(lead.status)}'.`,
        );
      }

      const project = await trx('projects')
        .where({ id: Number(lead.project_id) })
        .whereNull('deleted_at')
        .first();
      if (!project) {
        throw new NotFoundError('Associated project not found.');
      }
      if (project.billing_model !== 'lead_sale') {
        throw new ValidationError(
          'Direct transfer to Builder is only allowed for Lead Sale projects. Please transfer this lead to a Sales Executive.',
        );
      }
      const leadPrice = Number(project.lead_price ?? 0);
      if (!Number.isFinite(leadPrice) || leadPrice <= 0) {
        throw new ValidationError(
          'This Lead Sale project does not have a valid Price per Qualified Lead configured.',
        );
      }

      const notesText = (input.notes || 'Qualified and transferred directly to Builder').trim();
      const leadCityId = Number(lead.city_id);
      const builderId = Number(project.builder_id);

      await trx('leads').where({ id: leadId }).update({
        assignment_queue: 'builder',
        current_assigned_to: null,
        updated_at: trx.fn.now(),
      });

      await trx('lead_assignments').insert({
        lead_id: leadId,
        assigned_to: scope.execId,
        assigned_by: scope.execId,
        assignment_type: 'cce_to_builder_transfer',
        action_deadline: null,
        sla_breached: false,
      });

      await trx('lead_status_history').insert({
        lead_id: leadId,
        from_status: String(lead.status),
        to_status: String(lead.status),
        changed_by: scope.execId,
        notes: `Transferred directly to Builder (${String(project.name)}) by ${scope.name} — ₹${leadPrice} lead sale charge. ${notesText}`,
      });

      // Idempotent billable charge (UNIQUE lead_id prevents double billing).
      // Option B: No partner commission is created for lead_sale projects.
      await trx('builder_lead_sales')
        .insert({
          builder_id: builderId,
          project_id: Number(project.id),
          lead_id: leadId,
          unit_price_snapshot: leadPrice,
          status: 'pending',
          delivered_by: scope.execId,
          delivered_at: trx.fn.now(),
          notes: notesText,
        })
        .onConflict('lead_id')
        .ignore();

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: leadCityId,
          action: 'cce_to_builder_transfer',
          old_value: { assignment_queue: 'call_center', current_assigned_to: scope.execId },
          new_value: {
            assignment_queue: 'builder',
            current_assigned_to: null,
            builder_id: builderId,
            project_id: Number(project.id),
            unit_price_snapshot: leadPrice,
            notes: notesText,
          },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      // Notify builder in-app
      await trx('notifications').insert({
        user_id: null,
        recipient_type: 'builder',
        recipient_id: builderId,
        channel: 'in_app',
        type: 'lead_delivered_to_builder',
        title: `New Qualified Lead Delivered (${String(lead.lead_code)})`,
        message: `Qualified lead ${String(lead.lead_code)} for ${String(project.name)} has been delivered (₹${leadPrice.toLocaleString('en-IN')}).`,
        reference_type: 'lead',
        reference_id: leadId,
        data: JSON.stringify({
          lead_code: String(lead.lead_code),
          project_id: Number(project.id),
          project_name: String(project.name),
          unit_price_snapshot: leadPrice,
          action_url: '/builder/lead-charges',
        }),
      });

      return {
        id: leadId,
        lead_code: String(lead.lead_code),
        assignment_queue: 'builder',
        builder_id: builderId,
        unit_price_snapshot: leadPrice,
        message: `Lead ${String(lead.lead_code)} transferred to Builder (₹${leadPrice.toLocaleString('en-IN')} charge recorded).`,
      };
    });

    await this.invalidateCache(scope.execId);
    return res;
  }
}

export const ccExecutiveLeadsService = new CcExecutiveLeadsService();
