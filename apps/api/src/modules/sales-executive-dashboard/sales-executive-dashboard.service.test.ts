import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError } from '../../core/errors/index.js';

vi.mock('../../core/redis/index.js', () => ({
  getRedisClient: () => ({
    get: vi.fn(async () => null),
    set: vi.fn(async () => 'OK'),
  }),
  cacheInvalidatePattern: vi.fn(async () => undefined),
}));

import type { SalesExecutiveDashboardRepository } from './sales-executive-dashboard.repository.js';
import { SalesExecutiveDashboardService } from './sales-executive-dashboard.service.js';

describe('SE-01 SalesExecutiveDashboardService', () => {
  it('blocks non-sales_executive roles in resolveScope', async () => {
    const repo = {
      getExecutiveProfile: vi.fn(),
    } as unknown as SalesExecutiveDashboardRepository;
    const svc = new SalesExecutiveDashboardService(repo);
    await expect(
      svc.resolveScope({ sub: '7', role: 'call_center_executive' }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      svc.resolveScope({ sub: '7', role: 'sales_manager' }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('computes 6 KPI cards with delta percentages vs previous period', async () => {
    const repo = {
      getPeriodKpis: vi
        .fn()
        .mockResolvedValueOnce({
          my_leads: 18,
          site_visits_scheduled: 8,
          site_visits_completed: 6,
          bookings_created: 4,
          bookings_confirmed: 3,
          revenue_confirmed: 13500000,
        })
        .mockResolvedValueOnce({
          my_leads: 16,
          site_visits_scheduled: 7,
          site_visits_completed: 5,
          bookings_created: 3,
          bookings_confirmed: 2,
          revenue_confirmed: 11000000,
        }),
      getPendingActions: vi.fn().mockResolvedValue({
        today_site_visits: 2,
        bookings_pending_crm: 2,
        new_leads_first_contact: 3,
        site_visits_today: 2,
        bookings_in_progress: 4,
        crm_verified: 1,
      }),
    } as unknown as SalesExecutiveDashboardRepository;

    const svc = new SalesExecutiveDashboardService(repo);
    const res = await svc.getSummary(
      {
        execId: 7,
        name: 'Vinay Kumar',
        employeeCode: 'EMP0007',
        role: 'sales_executive',
        cityId: 1,
        cityName: 'Lucknow',
        stateCode: 'UP',
        managerId: 6,
      },
      '2026-12-01',
      '2026-12-31',
      false,
    );

    expect(res.kpi.my_leads.total).toBe(18);
    expect(res.kpi.my_leads.delta_percent).toBe(12.5);
    expect(res.kpi.bookings_confirmed.delta_percent).toBe(50);
    expect(res.kpi.revenue_confirmed.total).toBe(13500000);
    expect(res.pending_actions.bookings_pending_crm).toBe(2);
  });
});
