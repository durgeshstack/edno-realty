import { withTransaction } from '../../core/database/index.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import { cacheInvalidatePattern, getRedisClient } from '../../core/redis/index.js';
import { logAudit } from '../audit/audit.service.js';
import {
  calcCcmDeltaPercent,
  getCcmPreviousPeriod,
} from '../cc-manager-dashboard/cc-manager-dashboard.service.js';
import { SE_CACHE_TTL } from './sales-executive-dashboard.constants.js';
import {
  salesExecutiveDashboardRepository,
  type SalesExecutiveDashboardRepository,
} from './sales-executive-dashboard.repository.js';

export interface SeScope {
  execId: number;
  name: string;
  employeeCode: string;
  role: string;
  cityId: number;
  cityName: string;
  stateCode: string | null;
  managerId: number | null;
}

async function withSeCache<T>(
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

export class SalesExecutiveDashboardService {
  constructor(
    private readonly repo: SalesExecutiveDashboardRepository = salesExecutiveDashboardRepository,
  ) {}

  private key(scope: SeScope, widget: string, suffix = '') {
    return `se:dash:${scope.execId}:${scope.cityId}:${widget}${suffix ? `:${suffix}` : ''}`;
  }

  async resolveScope(authUser: { sub: string; role: string }): Promise<SeScope> {
    const userId = Number(authUser.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new ForbiddenError('Invalid user session');
    }
    if (authUser.role !== 'sales_executive') {
      throw new ForbiddenError('Only Sales Executives can access this dashboard');
    }
    const row = await this.repo.getExecutiveProfile(userId);
    if (!row || row.status !== 'active') {
      throw new ForbiddenError('Sales Executive account is not active');
    }
    if (row.city_id === null || row.city_id === undefined || row.city_status !== 'active') {
      throw new ForbiddenError('Account must be assigned to an active city');
    }

    return {
      execId: Number(row.id),
      name: `${String(row.first_name ?? '')} ${String(row.last_name ?? '')}`.trim() || 'Executive',
      employeeCode: String(row.employee_code ?? ''),
      role: String(row.role_slug ?? authUser.role),
      cityId: Number(row.city_id),
      cityName: String(row.city_name ?? 'Assigned City'),
      stateCode: row.state_code ? String(row.state_code) : null,
      managerId: row.manager_id ? Number(row.manager_id) : null,
    };
  }

  async getSummary(scope: SeScope, from: string, to: string, bypassCache: boolean) {
    const data = await withSeCache(
      this.key(scope, 'summary', `${from}:${to}`),
      SE_CACHE_TTL.SUMMARY,
      bypassCache,
      async () => {
        const prev = getCcmPreviousPeriod(from, to);
        const [cur, previous, pending] = await Promise.all([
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
              total: cur.my_leads,
              previous_total: previous.my_leads,
              delta_percent: calcCcmDeltaPercent(cur.my_leads, previous.my_leads),
            },
            site_visits_scheduled: {
              total: cur.site_visits_scheduled,
              previous_total: previous.site_visits_scheduled,
              delta_percent: calcCcmDeltaPercent(
                cur.site_visits_scheduled,
                previous.site_visits_scheduled,
              ),
            },
            site_visits_completed: {
              total: cur.site_visits_completed,
              previous_total: previous.site_visits_completed,
              delta_percent: calcCcmDeltaPercent(
                cur.site_visits_completed,
                previous.site_visits_completed,
              ),
            },
            bookings_created: {
              total: cur.bookings_created,
              previous_total: previous.bookings_created,
              delta_percent: calcCcmDeltaPercent(cur.bookings_created, previous.bookings_created),
            },
            bookings_confirmed: {
              total: cur.bookings_confirmed,
              previous_total: previous.bookings_confirmed,
              delta_percent: calcCcmDeltaPercent(
                cur.bookings_confirmed,
                previous.bookings_confirmed,
              ),
            },
            revenue_confirmed: {
              total: cur.revenue_confirmed,
              previous_total: previous.revenue_confirmed,
              delta_percent: calcCcmDeltaPercent(
                cur.revenue_confirmed,
                previous.revenue_confirmed,
              ),
            },
          },
          pending_actions: pending,
          generated_at: new Date().toISOString(),
          cache_ttl_seconds: SE_CACHE_TTL.SUMMARY,
        };
      },
    );

    return { ...data, refreshed_manually: bypassCache };
  }

  async getTodaySiteVisits(scope: SeScope, bypassCache: boolean) {
    return withSeCache(
      this.key(scope, 'today-sv'),
      SE_CACHE_TTL.TODAY_SITE_VISITS,
      bypassCache,
      () => this.repo.getTodaySiteVisits(scope.execId),
    );
  }

  async getUpcomingSiteVisits(scope: SeScope, bypassCache: boolean) {
    return withSeCache(
      this.key(scope, 'upcoming-sv'),
      SE_CACHE_TTL.UPCOMING_SITE_VISITS,
      bypassCache,
      () => this.repo.getUpcomingSiteVisits(scope.execId),
    );
  }

  async getNewLeads(scope: SeScope, bypassCache: boolean) {
    return withSeCache(
      this.key(scope, 'new-leads'),
      SE_CACHE_TTL.NEW_LEADS,
      bypassCache,
      () => this.repo.getNewLeads(scope.execId, scope.cityId),
    );
  }

  async getBookingsInProgress(scope: SeScope, bypassCache: boolean) {
    return withSeCache(
      this.key(scope, 'bookings-progress'),
      SE_CACHE_TTL.BOOKINGS_IN_PROGRESS,
      bypassCache,
      () => this.repo.getBookingsInProgress(scope.execId),
    );
  }

  async getStatusBreakdown(scope: SeScope, bypassCache: boolean) {
    return withSeCache(
      this.key(scope, 'status-breakdown'),
      SE_CACHE_TTL.STATUS_BREAKDOWN,
      bypassCache,
      () => this.repo.getStatusBreakdown(scope.execId, scope.cityId),
    );
  }

  async getPerformance(scope: SeScope, from: string, to: string, bypassCache: boolean) {
    return withSeCache(
      this.key(scope, 'performance', `${from}:${to}`),
      SE_CACHE_TTL.PERFORMANCE,
      bypassCache,
      () => this.repo.getPerformance(scope.execId, scope.cityId, from, to),
    );
  }

  async getActivityFeed(scope: SeScope, bypassCache: boolean) {
    return withSeCache(
      this.key(scope, 'activity'),
      SE_CACHE_TTL.ACTIVITY_FEED,
      bypassCache,
      () => this.repo.getActivityFeed(scope.execId),
    );
  }

  async completeSiteVisit(
    scope: SeScope,
    siteVisitId: number,
    input: { outcome: string; feedback: string; next_step: string },
    meta: { ipAddress: string | null; userAgent: string | null },
  ) {
    const result = await withTransaction(async (trx) => {
      const sv = await trx('site_visits').where({ id: siteVisitId }).first();
      if (!sv) throw new NotFoundError('Site visit not found');
      if (Number(sv.assigned_sales_executive) !== scope.execId) {
        throw new ForbiddenError('You can only complete your own site visits');
      }
      if (sv.status !== 'scheduled') {
        throw new ConflictError(`Cannot complete site visit in status "${String(sv.status)}"`);
      }

      const fullFeedback = `[${input.outcome.replace(/_/g, ' ')}] ${input.feedback}`;
      await trx('site_visits').where({ id: siteVisitId }).update({
        status: 'completed',
        feedback: fullFeedback,
        updated_at: trx.fn.now(),
      });

      const lead = await trx('leads').where({ id: sv.lead_id }).whereNull('deleted_at').first();
      if (lead && String(lead.status) !== 'site_visit_completed') {
        await trx('leads').where({ id: lead.id }).update({
          status: 'site_visit_completed',
          updated_at: trx.fn.now(),
        });
        await trx('lead_status_history').insert({
          lead_id: lead.id,
          from_status: String(lead.status),
          to_status: 'site_visit_completed',
          changed_by: scope.execId,
          notes: fullFeedback,
        });
      }

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.execId,
          entity_type: 'site_visit',
          entity_id: siteVisitId,
          entity_label: String(sv.site_visit_code),
          city_id: scope.cityId,
          action: 'complete',
          old_value: { status: String(sv.status) },
          new_value: {
            status: 'completed',
            outcome: input.outcome,
            next_step: input.next_step,
          },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        id: siteVisitId,
        site_visit_code: String(sv.site_visit_code),
        status: 'completed',
        lead_id: Number(sv.lead_id),
        message: 'Site visit completed.',
      };
    });

    try {
      await cacheInvalidatePattern(`se:dash:${scope.execId}:*`);
    } catch {
      // Non-fatal
    }
    return result;
  }
}

export const salesExecutiveDashboardService = new SalesExecutiveDashboardService();
