import { describe, expect, it, vi } from 'vitest';
import {
  cancelSiteVisitSchema,
  reassignSiteVisitSchema,
  rescheduleSiteVisitSchema,
  siteVisitListQuerySchema,
} from '@real-estate/validation';
import { buildApp } from '../../app.js';
import type { SiteVisitsRepository } from './site-visits.repository.js';
import { SiteVisitsService } from './site-visits.service.js';

function createMockSiteVisitsRepo(): SiteVisitsRepository {
  return {
    getCityAdminScope: vi.fn().mockResolvedValue({
      id: 1,
      name: 'Jaipur',
      state_code: 'RJ',
    }),
    getFilterOptions: vi.fn().mockResolvedValue({
      projects: [{ id: 25, name: 'Green Valley Residency' }],
      executives: [
        { id: 15, name: 'Amit Kumar', role: 'Sales Executive', role_slug: 'sales_executive' },
        { id: 16, name: 'Priya Singh', role: 'Sales Manager', role_slug: 'sales_manager' },
      ],
    }),
    listSiteVisits: vi.fn().mockResolvedValue({
      rows: [
        {
          id: 200,
          site_visit_code: 'SV-2026-0200',
          lead_id: 500,
          lead_code: 'LEAD0500',
          lead_status: 'site_visit_scheduled',
          customer_id: 250,
          customer_name: 'Rahul Sharma',
          customer_mobile: '9876543210',
          project_id: 25,
          project_name: 'Green Valley Residency',
          builder_id: 1,
          builder_name: 'ABC Developers',
          scheduled_date: '2026-12-28',
          scheduled_time: '10:00:00',
          assigned_sales_executive: 15,
          exec_employee_code: 'EMP0015',
          exec_first_name: 'Amit',
          exec_last_name: 'Kumar',
          exec_mobile: '9876543211',
          status: 'scheduled',
          feedback: null,
          reschedule_count: 0,
          created_at: '2026-12-08T10:00:00Z',
          updated_at: '2026-12-08T10:00:00Z',
        },
      ],
      total: 1,
    }),
    getCalendarRows: vi.fn().mockResolvedValue([
      {
        id: 200,
        site_visit_code: 'SV-2026-0200',
        scheduled_date: '2026-12-28',
        scheduled_time: '10:00:00',
        status: 'scheduled',
        customer_name: 'Rahul Sharma',
        project_name: 'Green Valley Residency',
        exec_first_name: 'Amit',
        exec_last_name: 'Kumar',
      },
    ]),
    getExecutiveTarget: vi.fn().mockImplementation(async (employeeId: number) => {
      if (employeeId === 99) {
        return {
          id: 99,
          first_name: 'Other',
          last_name: 'City',
          city_id: 2,
          role_category: 'internal',
          role_slug: 'sales_executive',
          role_name: 'Sales Executive',
          status: 'active',
        };
      }
      if (employeeId === 17) {
        return {
          id: 17,
          first_name: 'CC',
          last_name: 'Agent',
          city_id: 1,
          role_category: 'internal',
          role_slug: 'call_center_executive',
          role_name: 'Call Center Executive',
          status: 'active',
        };
      }
      return null;
    }),
    getStats: vi.fn().mockResolvedValue({
      today: { scheduled: 2, completed: 1, cancelled: 0, no_show: 0 },
      this_week: {
        total: 5,
        scheduled: 3,
        completed: 2,
        cancelled: 0,
        no_show: 0,
        completion_rate_percent: 100,
      },
      this_month: {
        total: 20,
        scheduled: 10,
        completed: 8,
        cancelled: 1,
        no_show: 1,
        completion_rate_percent: 40,
        no_show_rate_percent: 5,
      },
      by_executive: [],
    }),
  } as unknown as SiteVisitsRepository;
}

describe('Site Visits API (RESPONSIBILITY-CA-04)', () => {
  it('enforces Zod validation for cancel, reassign, and reschedule reasons & dates', () => {
    expect(() => cancelSiteVisitSchema.parse({ reason: 'short' })).toThrow();
    expect(() =>
      reassignSiteVisitSchema.parse({ new_executive_id: 16, reason: 'short' }),
    ).toThrow();
    expect(() =>
      rescheduleSiteVisitSchema.parse({
        new_date: 'invalid-date',
        reason: 'Customer requested a later date',
      }),
    ).toThrow();

    const valid = rescheduleSiteVisitSchema.parse({
      new_date: '2026-12-30',
      new_time: '14:00',
      reason: 'Customer requested a later date',
    });
    expect(valid.new_date).toBe('2026-12-30');
    expect(valid.new_time).toBe('14:00');
  });

  it('lists own-city site visits, builds calendar view, and returns stats', async () => {
    const repo = createMockSiteVisitsRepo();
    const service = new SiteVisitsService(repo);

    const list = await service.list(5, siteVisitListQuerySchema.parse({}));
    expect(list.city.name).toBe('Jaipur');
    expect(list.data).toHaveLength(1);
    expect(list.data[0]?.site_visit_code).toBe('SV-2026-0200');
    expect(list.data[0]?.actions_available.can_cancel).toBe(true);

    const cal = await service.calendar(5, { month: 12, year: 2026, view: 'month' });
    expect(cal.summary.total_visits).toBe(1);
    expect(cal.days[0]?.date).toBe('2026-12-28');

    const stats = await service.getStats(5);
    expect(stats.city_id).toBe(1);
    expect(stats.today.scheduled).toBe(2);
  });

  it('blocks reassigning to non-city or non-sales users and rejects past reschedule dates', async () => {
    const repo = createMockSiteVisitsRepo();
    const service = new SiteVisitsService(repo);

    await expect(
      service.reassign(
        { id: 5 },
        200,
        reassignSiteVisitSchema.parse({
          new_executive_id: 99,
          reason: 'Assigned executive on leave today',
        }),
      ),
    ).rejects.toThrow(/outside your city/i);

    await expect(
      service.reassign(
        { id: 5 },
        200,
        reassignSiteVisitSchema.parse({
          new_executive_id: 17,
          reason: 'Assigned executive on leave today',
        }),
      ),
    ).rejects.toThrow(/Sales Executive or Sales Manager/i);

    await expect(
      service.reschedule(
        { id: 5 },
        200,
        rescheduleSiteVisitSchema.parse({
          new_date: '2020-01-01',
          reason: 'Customer requested a later date',
        }),
      ),
    ).rejects.toThrow(/future date/i);
  });

  it('requires authentication on /site-visits routes and does not expose POST /site-visits', async () => {
    const app = await buildApp();
    try {
      const listRes = await app.inject({ method: 'GET', url: '/api/v1/site-visits' });
      expect(listRes.statusCode).toBe(401);

      const postRes = await app.inject({ method: 'POST', url: '/api/v1/site-visits', payload: {} });
      expect(postRes.statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });
});
