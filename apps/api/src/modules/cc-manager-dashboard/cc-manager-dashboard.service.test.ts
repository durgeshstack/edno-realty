import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, ValidationError } from '../../core/errors/index.js';

vi.mock('../../core/redis/index.js', () => ({
  getRedisClient: () => ({
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue('OK'),
  }),
  cacheInvalidatePattern: vi.fn().mockResolvedValue(0),
}));

import {
  calcCcmDeltaPercent,
  CcManagerDashboardService,
  getCcmPreviousPeriod,
  getDefaultCcmDateRange,
  validateCcmDateRange,
} from './cc-manager-dashboard.service.js';
import type { CcManagerDashboardRepository } from './cc-manager-dashboard.repository.js';

describe('CCM-1 date & delta helpers', () => {
  it('returns current month start through today by default', () => {
    const def = getDefaultCcmDateRange();
    expect(def.from).toMatch(/^\d{4}-\d{2}-01$/);
    expect(def.to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(def.from <= def.to).toBe(true);
  });

  it('rejects invalid date formats and inverted ranges', () => {
    expect(() => validateCcmDateRange('2026/12/01', '2026-12-31')).toThrow(ValidationError);
    expect(() => validateCcmDateRange('2026-12-31', '2026-12-01')).toThrow(ValidationError);
  });

  it('enforces max 2 years (730 days) range', () => {
    expect(() => validateCcmDateRange('2023-01-01', '2025-12-31')).toThrow(ValidationError);
    expect(validateCcmDateRange('2025-01-01', '2026-12-31')).toEqual({
      from: '2025-01-01',
      to: '2026-12-31',
    });
  });

  it('computes equal-length previous period', () => {
    expect(getCcmPreviousPeriod('2026-12-01', '2026-12-31')).toEqual({
      from: '2026-10-31',
      to: '2026-11-30',
    });
  });

  it('calculates delta % accurately including zero edge cases', () => {
    expect(calcCcmDeltaPercent(0, 0)).toBe(0);
    expect(calcCcmDeltaPercent(10, 0)).toBeNull();
    expect(calcCcmDeltaPercent(120, 100)).toBe(20);
    expect(calcCcmDeltaPercent(8, 11)).toBe(-27.27);
  });
});

describe('CcManagerDashboardService scope & business rules', () => {
  it('blocks non-call_center_manager roles from resolving scope', async () => {
    const repo = { getManagerProfile: vi.fn() } as unknown as CcManagerDashboardRepository;
    const svc = new CcManagerDashboardService(repo);

    await expect(svc.resolveScope({ sub: '6', role: 'sales_manager' })).rejects.toThrow(
      ForbiddenError,
    );
    await expect(svc.resolveScope({ sub: '5', role: 'call_center_executive' })).rejects.toThrow(
      ForbiddenError,
    );
    await expect(svc.resolveScope({ sub: '3', role: 'city_admin' })).rejects.toThrow(
      ForbiddenError,
    );
  });

  it('blocks manager assigned to an inactive city', async () => {
    const repo = {
      getManagerProfile: vi.fn().mockResolvedValue({
        id: 4,
        employee_code: 'EMP0004',
        first_name: 'Ajay',
        last_name: 'Kumar',
        role_slug: 'call_center_manager',
        city_id: 1,
        status: 'active',
        city_name: 'Lucknow',
        city_status: 'inactive',
        state_code: 'UP',
      }),
    } as unknown as CcManagerDashboardRepository;
    const svc = new CcManagerDashboardService(repo);

    await expect(svc.resolveScope({ sub: '4', role: 'call_center_manager' })).rejects.toThrow(
      ForbiddenError,
    );
  });

  it('never leaks partner/commission/sales fields in summary response', async () => {
    const repo = {
      getLeadSettings: vi.fn().mockResolvedValue({
        maxPerExecutive: 50,
        slaFirstCallMinutes: 15,
        slaFollowupHours: 24,
      }),
      getTeamExecutives: vi.fn().mockResolvedValue([
        { id: 5, employee_code: 'EMP0005', name: 'Vijay Kumar' },
      ]),
      getPeriodKpiCounts: vi.fn().mockResolvedValue({
        leads_assigned: 10,
        contacted: 8,
        interested: 5,
        converted_to_site_visit: 2,
        sla_breach: 1,
        overdue_followup: 1,
      }),
      getPendingAndSlaSnapshot: vi.fn().mockResolvedValue({
        unassigned_leads: 3,
        sla_breached: 1,
        overdue_followups: 1,
        at_risk_sla: 2,
        on_track_sla: 7,
      }),
    } as unknown as CcManagerDashboardRepository;

    const svc = new CcManagerDashboardService(repo);
    const summary = await svc.getSummary(
      {
        managerId: 4,
        managerName: 'Ajay Kumar',
        employeeCode: 'EMP0004',
        role: 'call_center_manager',
        cityId: 1,
        cityName: 'Lucknow',
        stateCode: 'UP',
      },
      '2026-12-01',
      '2026-12-31',
      true,
    );

    const json = JSON.stringify(summary);
    expect(json).not.toContain('commission');
    expect(json).not.toContain('partner');
    expect(json).not.toContain('payout');
    expect(summary.team_size).toBe(1);
    expect(summary.kpi.leads_assigned.total).toBe(10);
    expect(summary.pending_actions.unassigned_leads).toBe(3);
    expect(summary.sla_monitor.on_track).toBe(7);
  });

  it('caps top performers at 5 sorted by conversions DESC', async () => {
    const execs = Array.from({ length: 7 }, (_, i) => ({
      id: i + 10,
      employee_code: `EMP00${i + 10}`,
      name: `Exec ${i + 1}`,
    }));
    const currentMap = new Map<number, number>([
      [10, 1],
      [11, 5],
      [12, 3],
      [13, 8],
      [14, 2],
      [15, 6],
      [16, 4],
    ]);
    const prevMap = new Map<number, number>([
      [13, 4],
      [15, 6],
    ]);

    const repo = {
      getTeamExecutives: vi.fn().mockResolvedValue(execs),
      getConversionsByExecutive: vi
        .fn()
        .mockResolvedValueOnce(currentMap)
        .mockResolvedValueOnce(prevMap),
    } as unknown as CcManagerDashboardRepository;

    const svc = new CcManagerDashboardService(repo);
    const res = await svc.getTopPerformers(
      {
        managerId: 4,
        managerName: 'Ajay Kumar',
        employeeCode: 'EMP0004',
        role: 'call_center_manager',
        cityId: 1,
        cityName: 'Lucknow',
        stateCode: 'UP',
      },
      '2026-12-01',
      '2026-12-31',
      true,
    );

    expect(res.performers).toHaveLength(5);
    expect(res.performers.map((p) => p.conversions)).toEqual([8, 6, 5, 4, 3]);
    expect(res.performers[0]?.rank).toBe(1);
    expect(res.performers[0]?.delta_percent).toBe(100);
    expect(res.performers[1]?.delta_percent).toBe(0);
  });
});
