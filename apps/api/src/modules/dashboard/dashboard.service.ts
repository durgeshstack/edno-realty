import {
  DASHBOARD_CACHE_TTL,
  DASHBOARD_DATE_RANGE_OPTIONS,
  DASHBOARD_LEAD_SOURCE_OPTIONS,
  calcDashboardDelta,
  calcDashboardPercent,
  getDashboardPreviousPeriod,
  type DashboardActivityFeedResponse,
  type DashboardAlertsResponse,
  type DashboardCityPerformanceResponse,
  type DashboardCommissionResponse,
  type DashboardEmployeePerformanceResponse,
  type DashboardFilterOptionsResponse,
  type DashboardFinanceResponse,
  type DashboardLeadFunnelResponse,
  type DashboardSummaryResponse,
  type DashboardTopPartnersResponse,
} from '@real-estate/shared';
import type { SuperAdminDashboardQueryInput } from '@real-estate/validation';
import { logger } from '../../core/logger/index.js';
import { cacheGet, cacheSet } from '../../core/redis/index.js';
import {
  dashboardRepository,
  type DashboardRepository,
  type ResolvedDashboardFilters,
} from './dashboard.repository.js';

export interface CachedResult<T> {
  payload: T;
  cacheStatus: 'HIT' | 'MISS';
  ttlSeconds: number;
}

export interface DashboardCacheAdapter {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
}

const redisCacheAdapter: DashboardCacheAdapter = {
  get: <T>(key: string) => cacheGet<T>(key),
  set: (key: string, value: unknown, ttlSeconds: number) => cacheSet(key, value, ttlSeconds),
};

export function buildDashboardCacheKey(
  widget: string,
  f: ResolvedDashboardFilters,
  extra?: string | number,
): string {
  const cities = f.cityIds.length > 0 ? [...f.cityIds].sort((a, b) => a - b).join(',') : 'all';
  const builders =
    f.builderIds.length > 0 ? [...f.builderIds].sort((a, b) => a - b).join(',') : 'all';
  const projects =
    f.projectIds.length > 0 ? [...f.projectIds].sort((a, b) => a - b).join(',') : 'all';
  const sources = f.sources.length > 0 ? [...f.sources].sort().join(',') : 'all';
  const suffix = extra !== undefined ? `:${extra}` : '';
  return `dashboard:super_admin:${widget}:${f.from}:${f.to}:${cities}:${builders}:${projects}:${sources}${suffix}`;
}

export class DashboardService {
  constructor(
    private readonly repo: DashboardRepository = dashboardRepository,
    private readonly cache: DashboardCacheAdapter = redisCacheAdapter,
  ) {}

  private async resolveFilters(
    query: SuperAdminDashboardQueryInput,
  ): Promise<ResolvedDashboardFilters> {
    const cityIds = query.city_id ?? [];
    const builderIds = query.builder_id ?? [];
    const requestedProjectIds = query.project_id ?? [];
    const projectIds =
      requestedProjectIds.length > 0 && (cityIds.length > 0 || builderIds.length > 0)
        ? await this.repo.filterValidProjectIds(requestedProjectIds, cityIds, builderIds)
        : requestedProjectIds;
    const prev = getDashboardPreviousPeriod(query.from, query.to);

    return {
      from: query.from,
      to: query.to,
      prevFrom: prev.from,
      prevTo: prev.to,
      cityIds,
      builderIds,
      projectIds,
      sources: query.source ?? [],
    };
  }

  private async withCache<T>(
    key: string,
    ttlSeconds: number,
    bypassCache: boolean,
    loader: () => Promise<T>,
  ): Promise<CachedResult<T>> {
    if (!bypassCache) {
      try {
        const cached = await this.cache.get<T>(key);
        if (cached !== null) {
          return { payload: cached, cacheStatus: 'HIT', ttlSeconds };
        }
      } catch (err) {
        logger.warn({ err, key }, 'Dashboard cache read failed; falling back to database');
      }
    }

    const payload = await loader();

    try {
      await this.cache.set(key, payload, ttlSeconds);
    } catch (err) {
      logger.warn({ err, key }, 'Dashboard cache write failed');
    }

    return { payload, cacheStatus: 'MISS', ttlSeconds };
  }

  async getFilterOptions(bypassCache = false): Promise<CachedResult<DashboardFilterOptionsResponse>> {
    return this.withCache(
      'dashboard:super_admin:filter_options',
      DASHBOARD_CACHE_TTL.FILTER_OPTIONS,
      bypassCache,
      async () => {
        const options = await this.repo.getFilterOptions();
        return {
          dateRanges: DASHBOARD_DATE_RANGE_OPTIONS,
          cities: options.cities,
          builders: options.builders,
          projects: options.projects,
          sources: DASHBOARD_LEAD_SOURCE_OPTIONS,
        };
      },
    );
  }

  async getSummary(
    query: SuperAdminDashboardQueryInput,
  ): Promise<CachedResult<DashboardSummaryResponse>> {
    const f = await this.resolveFilters(query);
    const key = buildDashboardCacheKey('summary', f);
    return this.withCache(key, DASHBOARD_CACHE_TTL.SUMMARY, query.bypass_cache, async () => {
      const [kpi, alerts] = await Promise.all([
        this.repo.getKpiCounts(f),
        this.repo.getAlerts(f),
      ]);

      return {
        filters: {
          from: f.from,
          to: f.to,
          city_id: f.cityIds.length > 0 ? f.cityIds : null,
          builder_id: f.builderIds.length > 0 ? f.builderIds : null,
          project_id: f.projectIds.length > 0 ? f.projectIds : null,
          source: f.sources.length > 0 ? f.sources : null,
          previous_period: { from: f.prevFrom, to: f.prevTo },
        },
        kpi: {
          builders: {
            total: kpi.buildersTotal,
            active: kpi.buildersActive,
            delta_percent: calcDashboardDelta(kpi.buildersNewCurr, kpi.buildersNewPrev),
          },
          projects: {
            total: kpi.projectsTotal,
            published: kpi.projectsPublished,
            draft: kpi.projectsDraft,
            delta_percent: calcDashboardDelta(kpi.projectsNewCurr, kpi.projectsNewPrev),
          },
          partners: {
            total: kpi.partnersTotal,
            approved: kpi.partnersApproved,
            pending: kpi.partnersPending,
            delta_percent: calcDashboardDelta(kpi.partnersNewCurr, kpi.partnersNewPrev),
          },
          employees: {
            total: kpi.employeesTotal,
            active: kpi.employeesActive,
            delta_percent: calcDashboardDelta(kpi.employeesNewCurr, kpi.employeesNewPrev),
          },
          customers: {
            total: kpi.customersTotal,
            new_this_period: kpi.customersNewCurr,
            delta_percent: calcDashboardDelta(kpi.customersNewCurr, kpi.customersNewPrev),
          },
        },
        alerts,
        generated_at: new Date().toISOString(),
        cache_ttl_seconds: DASHBOARD_CACHE_TTL.SUMMARY,
        refreshed_manually: query.bypass_cache,
      };
    });
  }

  async getLeadFunnel(
    query: SuperAdminDashboardQueryInput,
  ): Promise<CachedResult<DashboardLeadFunnelResponse>> {
    const f = await this.resolveFilters(query);
    const key = buildDashboardCacheKey('lead-funnel', f);
    return this.withCache(key, DASHBOARD_CACHE_TTL.LEAD_FUNNEL, query.bypass_cache, async () => {
      const { current, previous } = await this.repo.getLeadFunnelCounts(f);
      return {
        stages: current,
        previous_period: previous,
        delta_percent: {
          total_leads: calcDashboardDelta(current.total_leads, previous.total_leads),
          assigned: calcDashboardDelta(current.assigned, previous.assigned),
          interested: calcDashboardDelta(current.interested, previous.interested),
          site_visit: calcDashboardDelta(current.site_visit, previous.site_visit),
          booking: calcDashboardDelta(current.booking, previous.booking),
          verified: calcDashboardDelta(current.verified, previous.verified),
        },
        conversion: {
          lead_to_booking_percent: calcDashboardPercent(current.booking, current.total_leads),
          lead_to_verified_percent: calcDashboardPercent(current.verified, current.total_leads),
          assigned_to_booking_percent: calcDashboardPercent(current.booking, current.assigned),
        },
        generated_at: new Date().toISOString(),
      };
    });
  }

  async getCommission(
    query: SuperAdminDashboardQueryInput,
  ): Promise<CachedResult<DashboardCommissionResponse>> {
    const f = await this.resolveFilters(query);
    const key = buildDashboardCacheKey('commission', f);
    return this.withCache(key, DASHBOARD_CACHE_TTL.COMMISSION, query.bypass_cache, async () => {
      const raw = await this.repo.getCommissionCounts(f);
      return {
        builder_commission: {
          received_total: raw.builderReceivedCurr,
          pending_total: raw.builderPending,
          received_delta_percent: calcDashboardDelta(
            raw.builderReceivedCurr,
            raw.builderReceivedPrev,
          ),
        },
        partner_commission: {
          payable_total: raw.partnerPayableCurr,
          paid_total: raw.partnerPaid,
          payable_delta_percent: calcDashboardDelta(
            raw.partnerPayableCurr,
            raw.partnerPayablePrev,
          ),
        },
        generated_at: new Date().toISOString(),
      };
    });
  }

  async getFinance(
    query: SuperAdminDashboardQueryInput,
  ): Promise<CachedResult<DashboardFinanceResponse>> {
    const f = await this.resolveFilters(query);
    const key = buildDashboardCacheKey('finance', f);
    return this.withCache(key, DASHBOARD_CACHE_TTL.FINANCE, query.bypass_cache, async () => {
      const raw = await this.repo.getFinanceCounts(f);
      const profitCurr = raw.incomeCurr - raw.expensesCurr;
      const profitPrev = raw.incomePrev - raw.expensesPrev;
      return {
        income: raw.incomeCurr,
        expenses: raw.expensesCurr,
        profit: profitCurr,
        profit_percent: calcDashboardPercent(profitCurr, raw.incomeCurr),
        profit_delta_percent: calcDashboardDelta(profitCurr, profitPrev),
        generated_at: new Date().toISOString(),
      };
    });
  }

  async getCityPerformance(
    query: SuperAdminDashboardQueryInput,
  ): Promise<CachedResult<DashboardCityPerformanceResponse>> {
    const f = await this.resolveFilters(query);
    const limit = query.limit ?? 50;
    const key = buildDashboardCacheKey('city-performance', f, limit);
    return this.withCache(
      key,
      DASHBOARD_CACHE_TTL.CITY_PERFORMANCE,
      query.bypass_cache,
      async () => {
        const result = await this.repo.getCityPerformance(f, limit);
        return {
          ...result,
          generated_at: new Date().toISOString(),
        };
      },
    );
  }

  async getTopPartners(
    query: SuperAdminDashboardQueryInput,
  ): Promise<CachedResult<DashboardTopPartnersResponse>> {
    const f = await this.resolveFilters(query);
    const limit = Math.min(query.limit ?? 10, 10);
    const key = buildDashboardCacheKey('top-partners', f, limit);
    return this.withCache(key, DASHBOARD_CACHE_TTL.TOP_PARTNERS, query.bypass_cache, async () => {
      const partners = await this.repo.getTopPartners(f, limit);
      return {
        partners,
        generated_at: new Date().toISOString(),
      };
    });
  }

  async getEmployeePerformance(
    query: SuperAdminDashboardQueryInput,
  ): Promise<CachedResult<DashboardEmployeePerformanceResponse>> {
    const f = await this.resolveFilters(query);
    const limit = Math.min(query.limit ?? 10, 50);
    const key = buildDashboardCacheKey('employee-performance', f, limit);
    return this.withCache(
      key,
      DASHBOARD_CACHE_TTL.EMPLOYEE_PERFORMANCE,
      query.bypass_cache,
      async () => {
        const employees = await this.repo.getEmployeePerformance(f, limit);
        return {
          employees,
          generated_at: new Date().toISOString(),
        };
      },
    );
  }

  async getActivityFeed(
    query: SuperAdminDashboardQueryInput,
  ): Promise<CachedResult<DashboardActivityFeedResponse>> {
    const f = await this.resolveFilters(query);
    const key = buildDashboardCacheKey('activity-feed', f);
    return this.withCache(key, DASHBOARD_CACHE_TTL.ACTIVITY_FEED, query.bypass_cache, async () => {
      const events = await this.repo.getActivityFeed(f);
      return {
        events,
        generated_at: new Date().toISOString(),
      };
    });
  }

  async getAlerts(
    query: SuperAdminDashboardQueryInput,
  ): Promise<CachedResult<DashboardAlertsResponse>> {
    const f = await this.resolveFilters(query);
    const key = buildDashboardCacheKey('alerts', f);
    return this.withCache(key, DASHBOARD_CACHE_TTL.ALERTS, query.bypass_cache, async () => {
      const alerts = await this.repo.getAlerts(f);
      return {
        alerts,
        generated_at: new Date().toISOString(),
      };
    });
  }
}

export const dashboardService = new DashboardService();
