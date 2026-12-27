import { withTransaction } from '../../core/database/index.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import { cacheInvalidatePattern, getRedisClient } from '../../core/redis/index.js';
import { logAudit } from '../audit/audit.service.js';
import { getUserCities } from '../admin-users/user-cities.helper.js';
import {
  CCM_CACHE_TTL,
  CCM_MAX_DATE_RANGE_DAYS,
} from './cc-manager-dashboard.constants.js';
import {
  ccManagerDashboardRepository,
  toDateBounds,
  type CcManagerDashboardRepository,
} from './cc-manager-dashboard.repository.js';
import type {
  CcmActivityFeedResponse,
  CcmFollowupStatusResponse,
  CcmLeadQueueResponse,
  CcmQuickAssignResult,
  CcmScope,
  CcmSummaryResponse,
  CcmTeamCapacityResponse,
  CcmTeamPerformanceResponse,
  CcmTopPerformersResponse,
} from './cc-manager-dashboard.types.js';

export function getDefaultCcmDateRange(): { from: string; to: string } {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  return {
    from: `${y}-${m}-01`,
    to: now.toISOString().slice(0, 10),
  };
}

export function validateCcmDateRange(fromRaw?: string, toRaw?: string): { from: string; to: string } {
  const defaults = getDefaultCcmDateRange();
  const from = fromRaw || defaults.from;
  const to = toRaw || defaults.to;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    throw new ValidationError('Invalid date format. Use YYYY-MM-DD.');
  }

  const fromMs = Date.parse(`${from}T00:00:00Z`);
  const toMs = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) {
    throw new ValidationError('Invalid calendar date provided.');
  }
  if (fromMs > toMs) {
    throw new ValidationError('Start date cannot be after end date.');
  }
  const days = Math.floor((toMs - fromMs) / (24 * 60 * 60 * 1000)) + 1;
  if (days > CCM_MAX_DATE_RANGE_DAYS) {
    throw new ValidationError('Date range cannot exceed 2 years.');
  }
  return { from, to };
}

export function getCcmPreviousPeriod(from: string, to: string): { from: string; to: string } {
  const fromDate = new Date(`${from}T00:00:00Z`);
  const toDate = new Date(`${to}T00:00:00Z`);
  const rangeDays = Math.floor((toDate.getTime() - fromDate.getTime()) / (24 * 60 * 60 * 1000)) + 1;
  const prevTo = new Date(fromDate.getTime() - 24 * 60 * 60 * 1000);
  const prevFrom = new Date(prevTo.getTime() - (rangeDays - 1) * 24 * 60 * 60 * 1000);
  return {
    from: prevFrom.toISOString().slice(0, 10),
    to: prevTo.toISOString().slice(0, 10),
  };
}

export function calcCcmDeltaPercent(current: number, previous: number): number | null {
  if (previous === 0 && current === 0) return 0;
  if (previous === 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(2));
}

async function withCcmCache<T>(
  key: string,
  ttlSeconds: number,
  bypassCache: boolean,
  loader: () => Promise<T>,
): Promise<T> {
  if (!bypassCache) {
    try {
      const cached = await getRedisClient().get(key);
      if (cached) {
        return JSON.parse(cached) as T;
      }
    } catch {
      // Transparent DB fallback on Redis unavailability (CCM-01 §13)
    }
  }
  const data = await loader();
  try {
    await getRedisClient().set(key, JSON.stringify(data), 'EX', ttlSeconds);
  } catch {
    // Non-fatal cache write failure
  }
  return data;
}

export class CcManagerDashboardService {
  constructor(private readonly repo: CcManagerDashboardRepository = ccManagerDashboardRepository) {}

  private cacheKey(scope: CcmScope, widget: string, suffix = ''): string {
    return `ccm:dash:${scope.managerId}:${scope.cityId}:${widget}${suffix ? `:${suffix}` : ''}`;
  }

  async resolveScope(authUser: { sub: string; role: string }): Promise<CcmScope> {
    const userId = Number(authUser.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new ForbiddenError('Invalid user session');
    }
    if (authUser.role !== 'call_center_manager') {
      throw new ForbiddenError('Only Call Center Managers can access this dashboard');
    }

    const row = await this.repo.getManagerProfile(userId);
    if (!row || row.status !== 'active') {
      throw new ForbiddenError('Call Center Manager account is not active');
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

    const name = `${String(row.first_name ?? '')} ${String(row.last_name ?? '')}`.trim() || 'Manager';
    return {
      managerId: Number(row.id),
      managerName: name,
      employeeCode: String(row.employee_code ?? ''),
      role: String(row.role_slug ?? authUser.role),
      cityId: primary.id,
      cityIds: cities.map((c) => c.id),
      cities,
      cityName: cities.map((c) => c.name).join(', '),
      stateCode: primary.stateCode,
    };
  }

  async getSummary(
    scope: CcmScope,
    from: string,
    to: string,
    bypassCache: boolean,
  ): Promise<CcmSummaryResponse> {
    const key = this.cacheKey(scope, 'summary', `${from}:${to}`);
    const data = await withCcmCache<CcmSummaryResponse>(
      key,
      CCM_CACHE_TTL.SUMMARY,
      bypassCache,
      async () => {
        const previousPeriod = getCcmPreviousPeriod(from, to);
        const [settings, execs] = await Promise.all([
          this.repo.getLeadSettings(),
          this.repo.getTeamExecutives(scope.managerId, scope.cityId),
        ]);
        const teamIds = execs.map((e) => e.id);

        const [currentCounts, previousCounts, pendingSnap] = await Promise.all([
          this.repo.getPeriodKpiCounts(scope.cityId, teamIds, toDateBounds(from, to)),
          this.repo.getPeriodKpiCounts(
            scope.cityId,
            teamIds,
            toDateBounds(previousPeriod.from, previousPeriod.to),
          ),
          this.repo.getPendingAndSlaSnapshot(scope.cityId, teamIds),
        ]);

        return {
          manager: {
            id: scope.managerId,
            name: scope.managerName,
            employee_code: scope.employeeCode,
          },
          city: {
            id: scope.cityId,
            name: scope.cityName,
            state_code: scope.stateCode,
          },
          team_size: execs.length,
          sla_first_call_minutes: settings.slaFirstCallMinutes,
          max_per_executive: settings.maxPerExecutive,
          filters: {
            from,
            to,
            previous_period: previousPeriod,
          },
          kpi: {
            leads_assigned: {
              total: currentCounts.leads_assigned,
              previous_total: previousCounts.leads_assigned,
              delta_percent: calcCcmDeltaPercent(
                currentCounts.leads_assigned,
                previousCounts.leads_assigned,
              ),
            },
            contacted: {
              total: currentCounts.contacted,
              previous_total: previousCounts.contacted,
              delta_percent: calcCcmDeltaPercent(currentCounts.contacted, previousCounts.contacted),
            },
            interested: {
              total: currentCounts.interested,
              previous_total: previousCounts.interested,
              delta_percent: calcCcmDeltaPercent(
                currentCounts.interested,
                previousCounts.interested,
              ),
            },
            converted_to_site_visit: {
              total: currentCounts.converted_to_site_visit,
              previous_total: previousCounts.converted_to_site_visit,
              delta_percent: calcCcmDeltaPercent(
                currentCounts.converted_to_site_visit,
                previousCounts.converted_to_site_visit,
              ),
            },
            sla_breach: {
              total: currentCounts.sla_breach,
              previous_total: previousCounts.sla_breach,
              delta_percent: calcCcmDeltaPercent(
                currentCounts.sla_breach,
                previousCounts.sla_breach,
              ),
            },
            overdue_followup: {
              total: currentCounts.overdue_followup,
              previous_total: previousCounts.overdue_followup,
              delta_percent: calcCcmDeltaPercent(
                currentCounts.overdue_followup,
                previousCounts.overdue_followup,
              ),
            },
          },
          pending_actions: {
            unassigned_leads: pendingSnap.unassigned_leads,
            sla_breached: pendingSnap.sla_breached,
            overdue_followups: pendingSnap.overdue_followups,
            at_risk_sla: pendingSnap.at_risk_sla,
          },
          sla_monitor: {
            breached: pendingSnap.sla_breached,
            at_risk: pendingSnap.at_risk_sla,
            on_track: pendingSnap.on_track_sla,
          },
          generated_at: new Date().toISOString(),
          cache_ttl_seconds: CCM_CACHE_TTL.SUMMARY,
          refreshed_manually: bypassCache,
        };
      },
    );

    return bypassCache ? { ...data, refreshed_manually: true } : data;
  }

  async getLeadQueue(
    scope: CcmScope,
    from: string,
    to: string,
    bypassCache: boolean,
  ): Promise<CcmLeadQueueResponse> {
    const key = this.cacheKey(scope, 'lead-queue', `${from}:${to}`);
    return withCcmCache(key, CCM_CACHE_TTL.LEAD_QUEUE, bypassCache, async () => {
      const execs = await this.repo.getTeamExecutives(scope.managerId, scope.cityId);
      const breakdown = await this.repo.getLeadQueueBreakdown(
        scope.cityId,
        execs.map((e) => e.id),
        toDateBounds(from, to),
      );
      return {
        ...breakdown,
        generated_at: new Date().toISOString(),
        cache_ttl_seconds: CCM_CACHE_TTL.LEAD_QUEUE,
      };
    });
  }

  async getTeamPerformance(
    scope: CcmScope,
    from: string,
    to: string,
    bypassCache: boolean,
  ): Promise<CcmTeamPerformanceResponse> {
    const key = this.cacheKey(scope, 'team-performance', `${from}:${to}`);
    return withCcmCache(key, CCM_CACHE_TTL.TEAM_PERFORMANCE, bypassCache, async () => {
      const settings = await this.repo.getLeadSettings();
      const executives = await this.repo.getTeamPerformanceRows(
        scope.managerId,
        scope.cityId,
        toDateBounds(from, to),
        settings.maxPerExecutive,
      );
      return {
        date_range: { from, to },
        team_size: executives.length,
        executives,
        generated_at: new Date().toISOString(),
        cache_ttl_seconds: CCM_CACHE_TTL.TEAM_PERFORMANCE,
      };
    });
  }

  async getTeamCapacity(scope: CcmScope, bypassCache: boolean): Promise<CcmTeamCapacityResponse> {
    const key = this.cacheKey(scope, 'team-capacity');
    return withCcmCache(key, CCM_CACHE_TTL.TEAM_CAPACITY, bypassCache, async () => {
      const settings = await this.repo.getLeadSettings();
      const executives = await this.repo.getTeamCapacityRows(
        scope.managerId,
        scope.cityId,
        settings.maxPerExecutive,
      );
      const totalCapacity = executives.length * settings.maxPerExecutive;
      const totalActiveLeads = executives.reduce((sum, e) => sum + e.active_leads, 0);
      const teamCapacityPercent =
        totalCapacity > 0 ? Math.min(100, Math.round((totalActiveLeads / totalCapacity) * 100)) : 0;

      return {
        team_size: executives.length,
        max_per_executive: settings.maxPerExecutive,
        total_capacity: totalCapacity,
        total_active_leads: totalActiveLeads,
        team_capacity_percent: teamCapacityPercent,
        executives,
        generated_at: new Date().toISOString(),
        cache_ttl_seconds: CCM_CACHE_TTL.TEAM_CAPACITY,
      };
    });
  }

  async getTopPerformers(
    scope: CcmScope,
    from: string,
    to: string,
    bypassCache: boolean,
  ): Promise<CcmTopPerformersResponse> {
    const key = this.cacheKey(scope, 'top-performers', `${from}:${to}`);
    return withCcmCache(key, CCM_CACHE_TTL.TOP_PERFORMERS, bypassCache, async () => {
      const previousPeriod = getCcmPreviousPeriod(from, to);
      const execs = await this.repo.getTeamExecutives(scope.managerId, scope.cityId);
      const teamIds = execs.map((e) => e.id);
      const [currentMap, previousMap] = await Promise.all([
        this.repo.getConversionsByExecutive(scope.cityId, teamIds, toDateBounds(from, to)),
        this.repo.getConversionsByExecutive(
          scope.cityId,
          teamIds,
          toDateBounds(previousPeriod.from, previousPeriod.to),
        ),
      ]);

      const performers = execs
        .map((e) => {
          const conversions = currentMap.get(e.id) ?? 0;
          const previous = previousMap.get(e.id) ?? 0;
          return {
            id: e.id,
            name: e.name,
            conversions,
            previous,
            delta_percent: calcCcmDeltaPercent(conversions, previous),
          };
        })
        .sort((a, b) => b.conversions - a.conversions || a.name.localeCompare(b.name))
        .slice(0, 5)
        .map((p, idx) => ({ rank: idx + 1, ...p }));

      return {
        performers,
        generated_at: new Date().toISOString(),
        cache_ttl_seconds: CCM_CACHE_TTL.TOP_PERFORMERS,
      };
    });
  }

  async getFollowupStatus(
    scope: CcmScope,
    bypassCache: boolean,
  ): Promise<CcmFollowupStatusResponse> {
    const key = this.cacheKey(scope, 'followup-status');
    return withCcmCache(key, CCM_CACHE_TTL.FOLLOWUP_STATUS, bypassCache, async () => {
      const execs = await this.repo.getTeamExecutives(scope.managerId, scope.cityId);
      const data = await this.repo.getFollowupStatusData(
        scope.cityId,
        execs.map((e) => e.id),
      );
      return {
        ...data,
        generated_at: new Date().toISOString(),
        cache_ttl_seconds: CCM_CACHE_TTL.FOLLOWUP_STATUS,
      };
    });
  }

  async getActivityFeed(scope: CcmScope, bypassCache: boolean): Promise<CcmActivityFeedResponse> {
    const key = this.cacheKey(scope, 'activity-feed');
    return withCcmCache(key, CCM_CACHE_TTL.ACTIVITY_FEED, bypassCache, async () => {
      const execs = await this.repo.getTeamExecutives(scope.managerId, scope.cityId);
      const events = await this.repo.getActivityFeedEvents(
        scope.cityId,
        execs.map((e) => e.id),
      );
      return {
        events,
        total: events.length,
        generated_at: new Date().toISOString(),
        cache_ttl_seconds: CCM_CACHE_TTL.ACTIVITY_FEED,
      };
    });
  }

  async quickAssignLead(
    leadId: number,
    input: { assigned_to: number; reason?: string },
    scope: CcmScope,
    meta: { ipAddress: string | null; userAgent: string | null },
  ): Promise<CcmQuickAssignResult> {
    const settings = await this.repo.getLeadSettings();

    const result = await withTransaction(async (trx) => {
      const [lead, target] = await Promise.all([
        this.repo.findLeadForAssign(leadId, trx),
        this.repo.findTeamExecutiveForAssign(input.assigned_to, trx),
      ]);

      if (!lead) {
        throw new NotFoundError('Lead not found');
      }
      if (Number(lead.city_id) !== scope.cityId) {
        throw new ForbiddenError('Cannot assign leads outside your assigned city');
      }
      if (String(lead.assignment_queue) !== 'call_center') {
        throw new ForbiddenError('Only call center queue leads can be assigned from this dashboard');
      }
      if (!target || target.status !== 'active') {
        throw new ValidationError('Selected executive is not active');
      }
      // BR-21: cannot reassign to non-CC roles
      if (String(target.role_slug) !== 'call_center_executive') {
        throw new ValidationError('Leads can only be assigned to Call Center Executives');
      }
      // BR-18: only own city & own team executives
      if (Number(target.city_id) !== scope.cityId || Number(target.manager_id) !== scope.managerId) {
        throw new ForbiddenError('You can only assign leads to executives in your own team');
      }

      const activeBefore = await this.repo.countExecutiveActiveLeads(Number(target.id), trx);
      const isAlreadySame = Number(lead.current_assigned_to ?? 0) === Number(target.id);
      const projectedActive = isAlreadySame ? activeBefore : activeBefore + 1;
      const capacityWarning =
        projectedActive > settings.maxPerExecutive
          ? `Executive is at capacity (${activeBefore}/${settings.maxPerExecutive}). Assignment completed with override warning.`
          : projectedActive >= Math.ceil(settings.maxPerExecutive * 0.8)
            ? `Executive is nearing capacity (${projectedActive}/${settings.maxPerExecutive}).`
            : null;

      const prevAssignee = lead.current_assigned_to ? Number(lead.current_assigned_to) : null;
      const action: 'assign' | 'reassign' = prevAssignee ? 'reassign' : 'assign';
      const targetName =
        `${String(target.first_name ?? '')} ${String(target.last_name ?? '')}`.trim() || 'Executive';
      const reasonText = input.reason?.trim() || (prevAssignee ? 'Reassigned from dashboard' : 'Assigned from dashboard');
      const nextStatus = String(lead.status) === 'new' ? 'assigned' : String(lead.status);

      await trx('leads').where({ id: leadId }).update({
        current_assigned_to: Number(target.id),
        assignment_queue: 'call_center',
        status: nextStatus,
        updated_at: trx.fn.now(),
      });

      await trx('lead_assignments')
        .where({ lead_id: leadId })
        .whereNull('reassigned_at')
        .update({ reassigned_at: trx.fn.now(), reassign_reason: reasonText });

      await trx('lead_assignments').insert({
        lead_id: leadId,
        assigned_to: Number(target.id),
        assigned_by: scope.managerId,
        assignment_type: prevAssignee ? 'reassign' : 'manual',
        action_deadline: new Date(Date.now() + settings.slaFirstCallMinutes * 60 * 1000),
        reassign_reason: reasonText,
      });

      await trx('lead_status_history').insert({
        lead_id: leadId,
        from_status: String(lead.status),
        to_status: nextStatus,
        changed_by: scope.managerId,
        notes: `${prevAssignee ? 'Reassigned' : 'Assigned'} to ${targetName}: ${reasonText}`,
      });

      // BR-20: Notification to executive
      await trx('notifications').insert({
        user_id: Number(target.id),
        recipient_type: 'user',
        recipient_id: Number(target.id),
        channel: 'in_app',
        type: 'lead_assigned',
        title: `Lead ${String(lead.lead_code)} assigned to you`,
        message: `${scope.managerName} ${prevAssignee ? 'reassigned' : 'assigned'} lead ${String(lead.lead_code)} to you. Reason: ${reasonText}`,
        reference_type: 'lead',
        reference_id: leadId,
        data: JSON.stringify({ lead_id: leadId, lead_code: String(lead.lead_code), reason: reasonText }),
        is_read: false,
      });

      // BR-27: Audit log on reassign/assign (action 'reassign' per CCM-01 §12)
      await logAudit(
        {
          user_type: 'user',
          user_id: scope.managerId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: scope.cityId,
          action: 'reassign',
          old_value: { current_assigned_to: prevAssignee, status: String(lead.status) },
          new_value: {
            current_assigned_to: Number(target.id),
            status: nextStatus,
            reason: reasonText,
            capacity_warning: capacityWarning,
          },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        lead_id: leadId,
        lead_code: String(lead.lead_code),
        assigned_to: {
          id: Number(target.id),
          name: targetName,
          active_leads: projectedActive,
          max_capacity: settings.maxPerExecutive,
        },
        action,
        capacity_warning: capacityWarning,
      };
    });

    try {
      await cacheInvalidatePattern(`ccm:dash:${scope.managerId}:*`);
    } catch {
      // Cache invalidation failure is non-fatal
    }

    return result;
  }
}

export const ccManagerDashboardService = new CcManagerDashboardService();
