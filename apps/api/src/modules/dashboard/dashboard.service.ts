import {
  DASHBOARD_CACHE_TTL,
  DASHBOARD_DATE_RANGE_OPTIONS,
  DASHBOARD_LEAD_SOURCE_OPTIONS,
  calcDashboardDelta,
  calcDashboardPercent,
  getDashboardPreviousPeriod,
  type CityAdminCommissionResponse,
  type CityAdminDashboardCityInfo,
  type CityAdminDashboardSummaryResponse,
  type CityAdminPendingActionsResponse,
  type CityAdminProjectPerformanceResponse,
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
import type {
  CityAdminDashboardQueryInput,
  SuperAdminDashboardQueryInput,
} from '@real-estate/validation';
import { withTransaction } from '../../core/database/index.js';
import { ForbiddenError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { cacheGet, cacheSet } from '../../core/redis/index.js';
import { logAudit } from '../audit/audit.service.js';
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

export function buildCityAdminDashboardCacheKey(
  widget: string,
  cityId: number,
  from: string,
  to: string,
  extra?: string | number,
): string {
  const suffix = extra !== undefined ? `:${extra}` : '';
  return `dashboard:city_admin:${cityId}:${widget}:${from}:${to}${suffix}`;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function buildSpreadsheetXml(
  sheets: Array<{ name: string; headers: string[]; rows: Array<Array<string | number>> }>,
): Buffer {
  const worksheets = sheets
    .map((sheet) => {
      const headerCells = sheet.headers
        .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
        .join('');
      const dataRows = sheet.rows
        .map((row) => {
          const cells = row
            .map((cell) => {
              const type = typeof cell === 'number' && Number.isFinite(cell) ? 'Number' : 'String';
              return `<Cell><Data ss:Type="${type}">${escapeXml(String(cell))}</Data></Cell>`;
            })
            .join('');
          return `<Row>${cells}</Row>`;
        })
        .join('');
      return `<Worksheet ss:Name="${escapeXml(sheet.name.slice(0, 31))}"><Table><Row>${headerCells}</Row>${dataRows}</Table></Worksheet>`;
    })
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
${worksheets}
</Workbook>`;

  return Buffer.from(xml, 'utf8');
}

function buildSimplePdfBuffer(lines: string[]): Buffer {
  const safeLines = lines.slice(0, 48).map((line) =>
    line
      .replace(/[^\x20-\x7E]/g, ' ')
      .replaceAll('\\', '\\\\')
      .replaceAll('(', '\\(')
      .replaceAll(')', '\\)'),
  );

  const textOps = safeLines
    .map((line, idx) => {
      const y = 760 - idx * 14;
      const font = idx === 0 ? '/F2 14 Tf' : '/F1 10 Tf';
      return `BT ${font} 40 ${y} Td (${line}) Tj ET`;
    })
    .join('\n');

  const objects: string[] = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(textOps, 'utf8')} >> stream\n${textOps}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
    '6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]!).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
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

  // -------------------------------------------------------------------------
  // City Admin Dashboard Methods (RESPONSIBILITY-CA-01)
  // -------------------------------------------------------------------------

  private async resolveCityAdminContext(
    userId: number,
    query: CityAdminDashboardQueryInput,
  ): Promise<{ city: CityAdminDashboardCityInfo; filters: ResolvedDashboardFilters }> {
    const city = await this.repo.getCityAdminUserScope(userId);
    if (!city) {
      throw new ForbiddenError('City Admin must be assigned to an active city');
    }
    const prev = getDashboardPreviousPeriod(query.from, query.to);
    return {
      city,
      filters: {
        from: query.from,
        to: query.to,
        prevFrom: prev.from,
        prevTo: prev.to,
        cityIds: [city.id],
        builderIds: [],
        projectIds: [],
        sources: [],
      },
    };
  }

  async getCityAdminSummary(
    userId: number,
    query: CityAdminDashboardQueryInput,
  ): Promise<CachedResult<CityAdminDashboardSummaryResponse>> {
    const { city, filters: f } = await this.resolveCityAdminContext(userId, query);
    const key = buildCityAdminDashboardCacheKey('summary', city.id, f.from, f.to);

    return this.withCache(key, DASHBOARD_CACHE_TTL.SUMMARY, query.bypass_cache, async () => {
      const [kpi, funnel, commission, pendingActions] = await Promise.all([
        this.repo.getCityAdminKpiCounts(city.id, f.from, f.to, f.prevFrom, f.prevTo),
        this.repo.getLeadFunnelCounts(f),
        this.repo.getCommissionCounts(f),
        this.repo.getCityAdminPendingActions(city.id),
      ]);

      return {
        city,
        filters: {
          from: f.from,
          to: f.to,
          previous_period: { from: f.prevFrom, to: f.prevTo },
        },
        kpi: {
          leads: {
            total: kpi.leadsCurr,
            previous_total: kpi.leadsPrev,
            delta_percent: calcDashboardDelta(kpi.leadsCurr, kpi.leadsPrev),
          },
          site_visits: {
            total: kpi.siteVisitsCurr,
            previous_total: kpi.siteVisitsPrev,
            delta_percent: calcDashboardDelta(kpi.siteVisitsCurr, kpi.siteVisitsPrev),
          },
          bookings: {
            total: kpi.bookingsCurr,
            previous_total: kpi.bookingsPrev,
            delta_percent: calcDashboardDelta(kpi.bookingsCurr, kpi.bookingsPrev),
          },
          partners: {
            total: kpi.partnersCurr,
            previous_total: kpi.partnersPrev,
            delta_percent: calcDashboardDelta(kpi.partnersCurr, kpi.partnersPrev),
          },
          customers: {
            total: kpi.customersCurr,
            previous_total: kpi.customersPrev,
            delta_percent: calcDashboardDelta(kpi.customersCurr, kpi.customersPrev),
          },
        },
        lead_funnel: {
          stages: funnel.current,
          conversion: {
            lead_to_booking_percent: calcDashboardPercent(
              funnel.current.booking,
              funnel.current.total_leads,
            ),
            lead_to_verified_percent: calcDashboardPercent(
              funnel.current.verified,
              funnel.current.total_leads,
            ),
          },
        },
        commission: {
          builder_received: commission.builderReceivedCurr,
          partner_payable: commission.partnerPayableCurr,
          partner_paid: commission.partnerPaid,
        },
        pending_actions: pendingActions,
        generated_at: new Date().toISOString(),
        cache_ttl_seconds: DASHBOARD_CACHE_TTL.SUMMARY,
        refreshed_manually: query.bypass_cache,
      };
    });
  }

  async getCityAdminLeadFunnel(
    userId: number,
    query: CityAdminDashboardQueryInput,
  ): Promise<CachedResult<DashboardLeadFunnelResponse>> {
    const { city, filters: f } = await this.resolveCityAdminContext(userId, query);
    const key = buildCityAdminDashboardCacheKey('lead-funnel', city.id, f.from, f.to);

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

  async getCityAdminCommission(
    userId: number,
    query: CityAdminDashboardQueryInput,
  ): Promise<CachedResult<CityAdminCommissionResponse>> {
    const { city, filters: f } = await this.resolveCityAdminContext(userId, query);
    const key = buildCityAdminDashboardCacheKey('commission', city.id, f.from, f.to);

    return this.withCache(key, DASHBOARD_CACHE_TTL.COMMISSION, query.bypass_cache, async () => {
      const raw = await this.repo.getCommissionCounts(f);
      return {
        builder_received: raw.builderReceivedCurr,
        partner_payable: raw.partnerPayableCurr,
        partner_paid: raw.partnerPaid,
        generated_at: new Date().toISOString(),
      };
    });
  }

  async getCityAdminTopEmployees(
    userId: number,
    query: CityAdminDashboardQueryInput,
  ): Promise<CachedResult<DashboardEmployeePerformanceResponse>> {
    const { city, filters: f } = await this.resolveCityAdminContext(userId, query);
    const limit = Math.min(query.limit ?? 5, 10);
    const key = buildCityAdminDashboardCacheKey('top-employees', city.id, f.from, f.to, limit);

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

  async getCityAdminTopPartners(
    userId: number,
    query: CityAdminDashboardQueryInput,
  ): Promise<CachedResult<DashboardTopPartnersResponse>> {
    const { city, filters: f } = await this.resolveCityAdminContext(userId, query);
    const limit = Math.min(query.limit ?? 5, 10);
    const key = buildCityAdminDashboardCacheKey('top-partners', city.id, f.from, f.to, limit);

    return this.withCache(key, DASHBOARD_CACHE_TTL.TOP_PARTNERS, query.bypass_cache, async () => {
      const partners = await this.repo.getTopPartners(f, limit);
      return {
        partners,
        generated_at: new Date().toISOString(),
      };
    });
  }

  async getCityAdminProjectPerformance(
    userId: number,
    query: CityAdminDashboardQueryInput,
  ): Promise<CachedResult<CityAdminProjectPerformanceResponse>> {
    const { city, filters: f } = await this.resolveCityAdminContext(userId, query);
    const limit = Math.min(query.limit ?? 5, 20);
    const key = buildCityAdminDashboardCacheKey(
      'project-performance',
      city.id,
      f.from,
      f.to,
      limit,
    );

    return this.withCache(
      key,
      DASHBOARD_CACHE_TTL.CITY_PERFORMANCE,
      query.bypass_cache,
      async () => {
        const result = await this.repo.getCityAdminProjectPerformance(
          city.id,
          f.from,
          f.to,
          limit,
        );
        return {
          ...result,
          generated_at: new Date().toISOString(),
        };
      },
    );
  }

  async getCityAdminPendingActions(
    userId: number,
    query: CityAdminDashboardQueryInput,
  ): Promise<CachedResult<CityAdminPendingActionsResponse>> {
    const { city, filters: f } = await this.resolveCityAdminContext(userId, query);
    const key = buildCityAdminDashboardCacheKey('pending-actions', city.id, f.from, f.to);

    return this.withCache(key, DASHBOARD_CACHE_TTL.ALERTS, query.bypass_cache, async () => {
      const pending_actions = await this.repo.getCityAdminPendingActions(city.id);
      return {
        pending_actions,
        generated_at: new Date().toISOString(),
      };
    });
  }

  async getCityAdminActivityFeed(
    userId: number,
    query: CityAdminDashboardQueryInput,
  ): Promise<CachedResult<DashboardActivityFeedResponse>> {
    const { city, filters: f } = await this.resolveCityAdminContext(userId, query);
    const key = buildCityAdminDashboardCacheKey('activity-feed', city.id, f.from, f.to);

    return this.withCache(key, DASHBOARD_CACHE_TTL.ACTIVITY_FEED, query.bypass_cache, async () => {
      const events = await this.repo.getActivityFeed(f);
      return {
        events,
        generated_at: new Date().toISOString(),
      };
    });
  }

  async exportCityAdminDashboard(
    userId: number,
    query: CityAdminDashboardQueryInput,
    format: 'pdf' | 'excel',
    actor: { ip_address?: string | null; user_agent?: string | null; impersonator_id?: number | null },
  ): Promise<{ buffer: Buffer; fileName: string; contentType: string }> {
    const [summaryRes, employeesRes, partnersRes, projectsRes] = await Promise.all([
      this.getCityAdminSummary(userId, query),
      this.getCityAdminTopEmployees(userId, query),
      this.getCityAdminTopPartners(userId, query),
      this.getCityAdminProjectPerformance(userId, query),
    ]);

    const summary = summaryRes.payload;
    const citySlug = summary.city.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const ext = format === 'excel' ? 'xls' : 'pdf';
    const fileName = `city-admin-dashboard-${citySlug}-${query.from}-to-${query.to}.${ext}`;
    const contentType =
      format === 'excel' ? 'application/vnd.ms-excel; charset=utf-8' : 'application/pdf';

    const buffer =
      format === 'excel'
        ? buildSpreadsheetXml([
            {
              name: 'Summary',
              headers: ['Metric', 'Current', 'Previous', 'Delta %'],
              rows: [
                ['City', `${summary.city.name} (${summary.city.state_code})`, '-', '-'],
                ['Date Range', `${query.from} to ${query.to}`, '-', '-'],
                [
                  'Leads',
                  summary.kpi.leads.total,
                  summary.kpi.leads.previous_total,
                  summary.kpi.leads.delta_percent ?? 'New',
                ],
                [
                  'Site Visits',
                  summary.kpi.site_visits.total,
                  summary.kpi.site_visits.previous_total,
                  summary.kpi.site_visits.delta_percent ?? 'New',
                ],
                [
                  'Bookings',
                  summary.kpi.bookings.total,
                  summary.kpi.bookings.previous_total,
                  summary.kpi.bookings.delta_percent ?? 'New',
                ],
                [
                  'Partners',
                  summary.kpi.partners.total,
                  summary.kpi.partners.previous_total,
                  summary.kpi.partners.delta_percent ?? 'New',
                ],
                [
                  'Customers',
                  summary.kpi.customers.total,
                  summary.kpi.customers.previous_total,
                  summary.kpi.customers.delta_percent ?? 'New',
                ],
              ],
            },
            {
              name: 'Top Employees',
              headers: ['Employee', 'Role', 'Bookings', 'Site Visits', 'Leads Handled', 'Conversions'],
              rows: employeesRes.payload.employees.map((e) => [
                e.name,
                e.role,
                e.bookings ?? 0,
                e.site_visits ?? 0,
                e.leads_handled ?? 0,
                e.conversions ?? 0,
              ]),
            },
            {
              name: 'Top Partners',
              headers: ['Partner', 'Bookings', 'Commission (INR)'],
              rows: partnersRes.payload.partners.map((p) => [p.name, p.bookings, p.commission]),
            },
            {
              name: 'Project Performance',
              headers: ['Project', 'Leads', 'Bookings', 'Conversion %'],
              rows: projectsRes.payload.projects.map((p) => [
                p.name,
                p.leads,
                p.bookings,
                p.conversion_percent,
              ]),
            },
          ])
        : buildSimplePdfBuffer([
            `City Admin Dashboard - ${summary.city.name} (${summary.city.state_code})`,
            `Period: ${query.from} to ${query.to}   Generated: ${summary.generated_at}`,
            '------------------------------------------------------------------------',
            `KPI Summary: Leads=${summary.kpi.leads.total} | Site Visits=${summary.kpi.site_visits.total} | Bookings=${summary.kpi.bookings.total} | Partners=${summary.kpi.partners.total} | Customers=${summary.kpi.customers.total}`,
            `Lead Funnel: Total=${summary.lead_funnel.stages.total_leads} -> Assigned=${summary.lead_funnel.stages.assigned} -> Interested=${summary.lead_funnel.stages.interested} -> Visit=${summary.lead_funnel.stages.site_visit} -> Booking=${summary.lead_funnel.stages.booking} -> Verified=${summary.lead_funnel.stages.verified}`,
            `Conversion: Lead->Booking=${summary.lead_funnel.conversion.lead_to_booking_percent}% | Lead->Verified=${summary.lead_funnel.conversion.lead_to_verified_percent}%`,
            `Commission (INR): Builder Received=${summary.commission.builder_received} | Partner Payable=${summary.commission.partner_payable} | Partner Paid=${summary.commission.partner_paid}`,
            `Pending Actions: Projects=${summary.pending_actions.projects_pending_approval} | Inventory=${summary.pending_actions.inventory_pending_verification} | Bookings=${summary.pending_actions.bookings_pending_verification} | Duplicates=${summary.pending_actions.duplicate_leads_pending} | SLA=${summary.pending_actions.sla_breached_leads}`,
            '------------------------------------------------------------------------',
            'Top Employees:',
            ...employeesRes.payload.employees.map(
              (e) => `  - ${e.name} (${e.role}): Bookings=${e.bookings ?? 0}, Visits=${e.site_visits ?? 0}`,
            ),
            'Top Partners:',
            ...partnersRes.payload.partners.map(
              (p) => `  - ${p.name}: Bookings=${p.bookings}, Commission=INR ${p.commission}`,
            ),
            'Top Projects:',
            ...projectsRes.payload.projects.map(
              (p) => `  - ${p.name}: Leads=${p.leads}, Bookings=${p.bookings}, Conv=${p.conversion_percent}%`,
            ),
          ]);

    const rowCount =
      5 +
      employeesRes.payload.employees.length +
      partnersRes.payload.partners.length +
      projectsRes.payload.projects.length;

    await withTransaction(async (trx) => {
      const [history] = await trx('report_export_history')
        .insert({
          report_code: 'city_admin_dashboard',
          user_id: userId,
          export_format: format,
          filters: JSON.stringify({ from: query.from, to: query.to, city_id: summary.city.id }),
          row_count: rowCount,
          file_name: fileName,
          file_size_bytes: buffer.byteLength,
          status: 'completed',
        })
        .returning('id');

      await logAudit(
        {
          user_type: 'user',
          user_id: userId,
          entity_type: 'report_export',
          entity_id: history?.id ? Number(history.id) : summary.city.id,
          entity_label: `City Admin Dashboard (${format.toUpperCase()})`,
          city_id: summary.city.id,
          action: 'export',
          old_value: null,
          new_value: {
            report_code: 'city_admin_dashboard',
            export_format: format,
            from: query.from,
            to: query.to,
            file_name: fileName,
          },
          ip_address: actor.ip_address ?? null,
          user_agent: actor.user_agent ?? null,
          impersonator_id: actor.impersonator_id ?? null,
        },
        trx,
      );
    });

    return { buffer, fileName, contentType };
  }
}

export const dashboardService = new DashboardService();
