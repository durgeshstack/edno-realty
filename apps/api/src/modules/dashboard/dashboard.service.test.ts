import { describe, expect, it, vi } from 'vitest';
import {
  calcDashboardDelta,
  calcDashboardPercent,
  getDashboardPreviousPeriod,
} from '@real-estate/shared';
import {
  cityAdminDashboardQuerySchema,
  superAdminDashboardQuerySchema,
} from '@real-estate/validation';
import { buildApp } from '../../app.js';
import type { DashboardRepository } from './dashboard.repository.js';
import {
  DashboardService,
  buildCityAdminDashboardCacheKey,
  buildDashboardCacheKey,
  type DashboardCacheAdapter,
} from './dashboard.service.js';

function createMemoryCache(): DashboardCacheAdapter & { store: Map<string, unknown> } {
  const store = new Map<string, unknown>();
  return {
    store,
    async get<T>(key: string): Promise<T | null> {
      return (store.get(key) as T | undefined) ?? null;
    },
    async set(key: string, value: unknown): Promise<void> {
      store.set(key, value);
    },
  };
}

function createMockRepo(): DashboardRepository {
  return {
    getFilterOptions: vi.fn().mockResolvedValue({
      cities: [{ value: '1', label: 'Jaipur' }],
      builders: [{ value: '5', label: 'Sunrise Builders' }],
      projects: [{ value: '10', label: 'Green Valley', builderId: '5', cityId: '1' }],
    }),
    filterValidProjectIds: vi.fn().mockResolvedValue([10]),
    getKpiCounts: vi.fn().mockResolvedValue({
      buildersTotal: 12,
      buildersActive: 11,
      buildersNewCurr: 2,
      buildersNewPrev: 1,
      projectsTotal: 45,
      projectsPublished: 42,
      projectsDraft: 3,
      projectsNewCurr: 5,
      projectsNewPrev: 0,
      partnersTotal: 30,
      partnersApproved: 28,
      partnersPending: 2,
      partnersNewCurr: 3,
      partnersNewPrev: 4,
      employeesTotal: 85,
      employeesActive: 82,
      employeesNewCurr: 0,
      employeesNewPrev: 0,
      customersTotal: 1250,
      customersNewCurr: 150,
      customersNewPrev: 120,
    }),
    getLeadFunnelCounts: vi.fn().mockResolvedValue({
      current: {
        total_leads: 100,
        assigned: 80,
        interested: 40,
        site_visit: 20,
        booking: 10,
        verified: 8,
      },
      previous: {
        total_leads: 50,
        assigned: 40,
        interested: 20,
        site_visit: 10,
        booking: 5,
        verified: 4,
      },
    }),
    getCommissionCounts: vi.fn().mockResolvedValue({
      builderReceivedCurr: 4500000,
      builderReceivedPrev: 4000000,
      builderPending: 850000,
      partnerPayableCurr: 1800000,
      partnerPayablePrev: 2000000,
      partnerPaid: 2200000,
    }),
    getFinanceCounts: vi.fn().mockResolvedValue({
      incomeCurr: 4500000,
      expensesCurr: 3300000,
      incomePrev: 4000000,
      expensesPrev: 3000000,
    }),
    getCityPerformance: vi.fn().mockResolvedValue({
      cities: [],
      total_cities: 0,
    }),
    getTopPartners: vi.fn().mockResolvedValue([]),
    getEmployeePerformance: vi.fn().mockResolvedValue([]),
    getActivityFeed: vi.fn().mockResolvedValue([]),
    getAlerts: vi.fn().mockResolvedValue({
      projects_pending_approval: 3,
      partners_pending_approval: 5,
      builder_commission_pending: 2,
      payouts_pending: 2,
      sla_breached_leads: 8,
    }),
    getCityAdminUserScope: vi.fn().mockResolvedValue({
      id: 1,
      name: 'Jaipur',
      state_code: 'RJ',
    }),
    getCityAdminKpiCounts: vi.fn().mockResolvedValue({
      leadsCurr: 2400,
      leadsPrev: 2133,
      siteVisitsCurr: 320,
      siteVisitsPrev: 290,
      bookingsCurr: 140,
      bookingsPrev: 129,
      partnersCurr: 15,
      partnersPrev: 14,
      customersCurr: 1250,
      customersPrev: 1134,
    }),
    getCityAdminProjectPerformance: vi.fn().mockResolvedValue({
      projects: [
        { id: '10', name: 'Green Valley', leads: 500, bookings: 32, conversion_percent: 6.4 },
      ],
      total_count: 1,
    }),
    getCityAdminPendingActions: vi.fn().mockResolvedValue({
      projects_pending_approval: 3,
      inventory_pending_verification: 15,
      bookings_pending_verification: 5,
      duplicate_leads_pending: 3,
      sla_breached_leads: 8,
    }),
  } as unknown as DashboardRepository;
}

describe('Super Admin Dashboard API', () => {
  it('computes previous period, delta %, and conversion % accurately', () => {
    expect(getDashboardPreviousPeriod('2026-12-01', '2026-12-31')).toEqual({
      from: '2026-10-31',
      to: '2026-11-30',
    });
    expect(calcDashboardDelta(10, 0)).toBeNull();
    expect(calcDashboardDelta(0, 0)).toBe(0);
    expect(calcDashboardDelta(110, 100)).toBe(10);
    expect(calcDashboardPercent(10, 0)).toBe(0);
    expect(calcDashboardPercent(320, 5400)).toBe(5.93);
  });

  it('validates date ranges and comma-separated multi-select filters', () => {
    const valid = superAdminDashboardQuerySchema.parse({
      from: '2026-12-01',
      to: '2026-12-31',
      city_id: '1,2,2',
      source: 'partner,marketing',
      bypass_cache: 'true',
    });
    expect(valid.city_id).toEqual([1, 2]);
    expect(valid.source).toEqual(['partner', 'marketing']);
    expect(valid.bypass_cache).toBe(true);

    expect(() =>
      superAdminDashboardQuerySchema.parse({ from: '2026-12-31', to: '2026-12-01' }),
    ).toThrow(/start date/i);

    expect(() =>
      superAdminDashboardQuerySchema.parse({ from: '2023-01-01', to: '2026-12-31' }),
    ).toThrow(/730 days/i);

    expect(() =>
      superAdminDashboardQuerySchema.parse({
        from: '2026-12-01',
        to: '2026-12-31',
        source: 'invalid_source',
      }),
    ).toThrow();
  });

  it('caches widget payloads, honors bypass_cache, and falls back when cache fails', async () => {
    const repo = createMockRepo();
    const cache = createMemoryCache();
    const service = new DashboardService(repo, cache);
    const query = superAdminDashboardQuerySchema.parse({
      from: '2026-12-01',
      to: '2026-12-31',
      city_id: '1',
      project_id: '10,999',
    });

    const first = await service.getSummary(query);
    expect(first.cacheStatus).toBe('MISS');
    expect(first.payload.filters.project_id).toEqual([10]);
    expect(first.payload.kpi.projects.delta_percent).toBeNull();
    expect(first.payload.kpi.employees.delta_percent).toBe(0);
    expect(repo.getKpiCounts).toHaveBeenCalledTimes(1);

    const second = await service.getSummary(query);
    expect(second.cacheStatus).toBe('HIT');
    expect(repo.getKpiCounts).toHaveBeenCalledTimes(1);

    const bypassed = await service.getSummary({ ...query, bypass_cache: true });
    expect(bypassed.cacheStatus).toBe('MISS');
    expect(bypassed.payload.refreshed_manually).toBe(true);
    expect(repo.getKpiCounts).toHaveBeenCalledTimes(2);

    const brokenCache: DashboardCacheAdapter = {
      get: async () => {
        throw new Error('redis down');
      },
      set: async () => {
        throw new Error('redis down');
      },
    };
    const fallbackService = new DashboardService(repo, brokenCache);
    const fallback = await fallbackService.getFinance(query);
    expect(fallback.cacheStatus).toBe('MISS');
    expect(fallback.payload.profit).toBe(1200000);
    expect(fallback.payload.profit_percent).toBe(26.67);
    expect(
      buildDashboardCacheKey('summary', {
        from: '2026-12-01',
        to: '2026-12-31',
        prevFrom: '2026-10-31',
        prevTo: '2026-11-30',
        cityIds: [2, 1],
        builderIds: [],
        projectIds: [10],
        sources: ['partner'],
      }),
    ).toBe('dashboard:super_admin:summary:2026-12-01:2026-12-31:1,2:all:10:partner');
  });

  it('requires authentication on mounted Super Admin dashboard routes', async () => {
    const app = await buildApp();
    try {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/dashboard/super-admin/summary?from=2026-12-01&to=2026-12-31',
      });
      expect(res.statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });
});

describe('City Admin Dashboard API', () => {
  it('validates date range up to 2 years and builds city-scoped cache keys', () => {
    const valid = cityAdminDashboardQuerySchema.parse({
      from: '2026-12-01',
      to: '2026-12-31',
      bypass_cache: 'true',
    });
    expect(valid.from).toBe('2026-12-01');
    expect(valid.to).toBe('2026-12-31');
    expect(valid.bypass_cache).toBe(true);

    expect(() =>
      cityAdminDashboardQuerySchema.parse({ from: '2023-01-01', to: '2026-12-31' }),
    ).toThrow(/730 days/i);

    expect(buildCityAdminDashboardCacheKey('summary', 1, '2026-12-01', '2026-12-31')).toBe(
      'dashboard:city_admin:1:summary:2026-12-01:2026-12-31',
    );
  });

  it('auto-scopes summary, project performance, and pending actions to city and honors cache', async () => {
    const repo = createMockRepo();
    const cache = createMemoryCache();
    const service = new DashboardService(repo, cache);
    const query = cityAdminDashboardQuerySchema.parse({
      from: '2026-12-01',
      to: '2026-12-31',
    });

    const first = await service.getCityAdminSummary(7, query);
    expect(first.cacheStatus).toBe('MISS');
    expect(first.payload.city).toEqual({ id: 1, name: 'Jaipur', state_code: 'RJ' });
    expect(first.payload.kpi.leads.total).toBe(2400);
    expect(first.payload.pending_actions.inventory_pending_verification).toBe(15);
    expect(repo.getCityAdminKpiCounts).toHaveBeenCalledTimes(1);

    const second = await service.getCityAdminSummary(7, query);
    expect(second.cacheStatus).toBe('HIT');
    expect(repo.getCityAdminKpiCounts).toHaveBeenCalledTimes(1);

    const projects = await service.getCityAdminProjectPerformance(7, query);
    expect(projects.payload.projects).toHaveLength(1);
    expect(projects.payload.projects[0]?.name).toBe('Green Valley');

    const pending = await service.getCityAdminPendingActions(7, query);
    expect(pending.payload.pending_actions.bookings_pending_verification).toBe(5);
  });

  it('rejects City Admin without an assigned city and requires auth on mounted routes', async () => {
    const repo = createMockRepo();
    (repo.getCityAdminUserScope as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    const service = new DashboardService(repo, createMemoryCache());
    const query = cityAdminDashboardQuerySchema.parse({
      from: '2026-12-01',
      to: '2026-12-31',
    });

    await expect(service.getCityAdminSummary(99, query)).rejects.toThrow(/assigned to an active city/i);

    const app = await buildApp();
    try {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/dashboard/city-admin/summary?from=2026-12-01&to=2026-12-31',
      });
      expect(res.statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });
});
