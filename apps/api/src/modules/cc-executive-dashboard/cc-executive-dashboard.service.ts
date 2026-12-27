import { withTransaction } from '../../core/database/index.js';
import { ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import { cacheInvalidatePattern, getRedisClient } from '../../core/redis/index.js';
import { logAudit } from '../audit/audit.service.js';
import { getUserCities } from '../admin-users/user-cities.helper.js';
import {
  calcCcmDeltaPercent,
  getCcmPreviousPeriod,
} from '../cc-manager-dashboard/cc-manager-dashboard.service.js';
import { CCE_CACHE_TTL } from './cc-executive-dashboard.constants.js';
import {
  ccExecutiveDashboardRepository,
  type CcExecutiveDashboardRepository,
} from './cc-executive-dashboard.repository.js';

export interface CceScope {
  execId: number;
  name: string;
  employeeCode: string;
  role: string;
  cityId: number;
  cityIds?: number[];
  cities?: Array<{ id: number; name: string; stateCode: string | null }>;
  cityName: string;
  stateCode: string | null;
}

async function withCceCache<T>(
  key: string,
  ttlSeconds: number,
  bypassCache: boolean,
  loader: () => Promise<T>,
): Promise<T> {
  if (!bypassCache) {
    try {
      const cached = await getRedisClient().get(key);
      if (cached) return JSON.parse(cached) as T;
    } catch {
      // Transparent DB fallback
    }
  }
  const data = await loader();
  try {
    await getRedisClient().set(key, JSON.stringify(data), 'EX', ttlSeconds);
  } catch {
    // Non-fatal
  }
  return data;
}

export class CcExecutiveDashboardService {
  constructor(private readonly repo: CcExecutiveDashboardRepository = ccExecutiveDashboardRepository) {}

  private key(scope: CceScope, widget: string, suffix = '') {
    return `cce:dash:${scope.execId}:${scope.cityId}:${widget}${suffix ? `:${suffix}` : ''}`;
  }

  async resolveScope(authUser: { sub: string; role: string }): Promise<CceScope> {
    const userId = Number(authUser.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new ForbiddenError('Invalid user session');
    }
    if (authUser.role !== 'call_center_executive') {
      throw new ForbiddenError('Only Call Center Executives can access this dashboard');
    }
    const row = await this.repo.getExecutiveProfile(userId);
    if (!row || row.status !== 'active') {
      throw new ForbiddenError('Call Center Executive account is not active');
    }
    if (row.city_id !== null && row.city_id !== undefined && row.city_status !== 'active') {
      throw new ForbiddenError('Account must be assigned to an active city');
    }
    const assignedCities = await getUserCities(undefined, userId);
    const hasMultiCities = assignedCities.length > 0;
    if (!hasMultiCities && (row.city_id === null || row.city_id === undefined || row.city_status !== 'active')) {
      throw new ForbiddenError('Account must be assigned to at least one active city');
    }

    const cities = hasMultiCities
      ? assignedCities.map((c) => ({ id: c.id, name: c.name, stateCode: c.state_code }))
      : [
          {
            id: Number(row.city_id),
            name: String(row.city_name ?? 'Assigned City'),
            stateCode: row.state_code ? String(row.state_code) : null,
          },
        ];
    const primary = cities[0]!;

    return {
      execId: Number(row.id),
      name: `${String(row.first_name ?? '')} ${String(row.last_name ?? '')}`.trim() || 'Executive',
      employeeCode: String(row.employee_code ?? ''),
      role: String(row.role_slug ?? authUser.role),
      cityId: primary.id,
      cityIds: cities.map((c) => c.id),
      cities,
      cityName: cities.map((c) => c.name).join(', '),
      stateCode: primary.stateCode,
    };
  }

  async getSummary(scope: CceScope, from: string, to: string, bypassCache: boolean) {
    const data = await withCceCache(
      this.key(scope, 'summary', `${from}:${to}`),
      CCE_CACHE_TTL.SUMMARY,
      bypassCache,
      async () => {
        const prev = getCcmPreviousPeriod(from, to);
        const [curCounts, prevCounts, pending] = await Promise.all([
          this.repo.getPeriodKpis(scope.execId, scope.cityId, from, to),
          this.repo.getPeriodKpis(scope.execId, scope.cityId, prev.from, prev.to),
          this.repo.getPendingActions(scope.execId, scope.cityId),
        ]);

        return {
          executive: { id: scope.execId, name: scope.name, employee_code: scope.employeeCode },
          city: { id: scope.cityId, name: scope.cityName, state_code: scope.stateCode },
          filters: { from, to, previous_period: prev },
          kpi: {
            my_leads: {
              total: curCounts.my_leads,
              previous_total: prevCounts.my_leads,
              delta_percent: calcCcmDeltaPercent(curCounts.my_leads, prevCounts.my_leads),
            },
            contacted: {
              total: curCounts.contacted,
              previous_total: prevCounts.contacted,
              delta_percent: calcCcmDeltaPercent(curCounts.contacted, prevCounts.contacted),
            },
            interested: {
              total: curCounts.interested,
              previous_total: prevCounts.interested,
              delta_percent: calcCcmDeltaPercent(curCounts.interested, prevCounts.interested),
            },
            converted_to_site_visit: {
              total: curCounts.converted_to_site_visit,
              previous_total: prevCounts.converted_to_site_visit,
              delta_percent: calcCcmDeltaPercent(
                curCounts.converted_to_site_visit,
                prevCounts.converted_to_site_visit,
              ),
            },
            sla_breach: {
              total: curCounts.sla_breach,
              previous_total: prevCounts.sla_breach,
              delta_percent: calcCcmDeltaPercent(curCounts.sla_breach, prevCounts.sla_breach),
            },
            followup_due: {
              total: curCounts.followup_due,
              previous_total: prevCounts.followup_due,
              delta_percent: calcCcmDeltaPercent(curCounts.followup_due, prevCounts.followup_due),
            },
          },
          pending_actions: pending,
          generated_at: new Date().toISOString(),
          cache_ttl_seconds: CCE_CACHE_TTL.SUMMARY,
          refreshed_manually: bypassCache,
        };
      },
    );
    return bypassCache ? { ...data, refreshed_manually: true } : data;
  }

  async getTodayFollowups(scope: CceScope, bypassCache: boolean) {
    return withCceCache(this.key(scope, 'today-followups'), CCE_CACHE_TTL.TODAY_FOLLOWUPS, bypassCache, () =>
      this.repo.getTodayFollowups(scope.execId, scope.cityId),
    );
  }

  async getNewLeads(scope: CceScope, bypassCache: boolean) {
    return withCceCache(this.key(scope, 'new-leads'), CCE_CACHE_TTL.NEW_LEADS, bypassCache, () =>
      this.repo.getNewLeadsFirstCall(scope.execId, scope.cityId),
    );
  }

  async getStatusBreakdown(scope: CceScope, bypassCache: boolean) {
    return withCceCache(
      this.key(scope, 'status-breakdown'),
      CCE_CACHE_TTL.STATUS_BREAKDOWN,
      bypassCache,
      () => this.repo.getStatusBreakdown(scope.execId, scope.cityId),
    );
  }

  async getSlaMonitor(scope: CceScope, bypassCache: boolean) {
    return withCceCache(this.key(scope, 'sla-monitor'), CCE_CACHE_TTL.SLA_MONITOR, bypassCache, () =>
      this.repo.getSlaMonitor(scope.execId, scope.cityId),
    );
  }

  async getPerformance(scope: CceScope, from: string, to: string, bypassCache: boolean) {
    return withCceCache(
      this.key(scope, 'performance', `${from}:${to}`),
      CCE_CACHE_TTL.PERFORMANCE,
      bypassCache,
      () => this.repo.getPerformance(scope.execId, scope.cityId, from, to),
    );
  }

  async getActivityFeed(scope: CceScope, bypassCache: boolean) {
    return withCceCache(
      this.key(scope, 'activity-feed'),
      CCE_CACHE_TTL.ACTIVITY_FEED,
      bypassCache,
      () => this.repo.getActivityFeed(scope.execId, scope.cityId),
    );
  }

  async logQuickCall(
    leadId: number,
    input: {
      call_outcome: string;
      outcome_detail: string;
      notes?: string;
      duration_seconds?: number;
      next_followup_at?: string;
    },
    scope: CceScope,
    meta: { ipAddress: string | null; userAgent: string | null },
  ) {
    const result = await withTransaction(async (trx) => {
      const lead = await trx('leads').where({ id: leadId }).whereNull('deleted_at').first();
      if (!lead) throw new NotFoundError('Lead not found');
      if (Number(lead.city_id) !== scope.cityId || Number(lead.current_assigned_to) !== scope.execId) {
        throw new ForbiddenError('You can only log calls for your own assigned leads');
      }

      const content =
        input.notes?.trim() ||
        `Call ${input.call_outcome.replace(/_/g, ' ')} — ${input.outcome_detail.replace(/_/g, ' ')}`;

      await trx('communications').insert({
        entity_type: 'lead',
        entity_id: leadId,
        channel: 'call',
        direction: 'outbound',
        content,
        duration: input.duration_seconds ?? null,
        status: input.call_outcome,
        user_id: scope.execId,
      });

      const parsedNext = input.next_followup_at ? new Date(input.next_followup_at) : null;
      const validNext = parsedNext && !Number.isNaN(parsedNext.getTime()) ? parsedNext : null;

      await trx('lead_followups').insert({
        lead_id: leadId,
        user_id: scope.execId,
        type: 'call',
        outcome: input.outcome_detail,
        notes: content,
        next_followup_at: validNext,
      });

      const prevStatus = String(lead.status);
      let nextStatus = prevStatus;
      if (input.call_outcome === 'connected') {
        if (input.outcome_detail === 'interested') nextStatus = 'interested';
        else if (input.outcome_detail === 'not_interested') nextStatus = 'not_interested';
        else if (input.outcome_detail === 'follow_up_needed') nextStatus = 'follow_up';
        else if (input.outcome_detail === 'site_visit_requested') nextStatus = 'site_visit_scheduled';
        else if (prevStatus === 'new' || prevStatus === 'assigned') nextStatus = 'first_call_completed';
      }

      if (nextStatus !== prevStatus) {
        await trx('leads').where({ id: leadId }).update({
          status: nextStatus,
          updated_at: trx.fn.now(),
        });
        await trx('lead_status_history').insert({
          lead_id: leadId,
          from_status: prevStatus,
          to_status: nextStatus,
          changed_by: scope.execId,
          notes: content,
        });
      } else {
        await trx('leads').where({ id: leadId }).update({ updated_at: trx.fn.now() });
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
          old_value: { status: prevStatus },
          new_value: {
            call_outcome: input.call_outcome,
            outcome_detail: input.outcome_detail,
            status: nextStatus,
            next_followup_at: validNext ? validNext.toISOString() : null,
          },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        lead_id: leadId,
        lead_code: String(lead.lead_code),
        status: nextStatus,
        followup_scheduled: Boolean(validNext),
        message: validNext ? 'Call logged. Follow-up scheduled.' : 'Call logged successfully.',
      };
    });

    try {
      await cacheInvalidatePattern(`cce:dash:${scope.execId}:*`);
    } catch {
      // Non-fatal
    }
    return result;
  }
}

export const ccExecutiveDashboardService = new CcExecutiveDashboardService();
