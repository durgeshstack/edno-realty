import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, NotFoundError, ValidationError } from '../../core/errors/index.js';

vi.mock('../../core/redis/index.js', () => ({
  getRedisClient: () => ({
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue('OK'),
  }),
}));

import { CcManagerReportsService } from './cc-manager-reports.service.js';
import type { CcManagerReportsRepository } from './cc-manager-reports.repository.js';

const SCOPE = {
  managerId: 4,
  managerName: 'Ajay Kumar',
  employeeCode: 'EMP0004',
  role: 'call_center_manager',
  cityId: 1,
  cityName: 'Lucknow',
  stateCode: 'UP',
};

describe('CcManagerReportsService catalog & security', () => {
  it('returns exactly 10 reports across 4 categories with no financial/sales reports', () => {
    const svc = new CcManagerReportsService({} as unknown as CcManagerReportsRepository);
    const catalog = svc.getCatalog();
    expect(catalog.categories).toHaveLength(4);
    const all = catalog.categories.flatMap((c) => c.reports);
    expect(all).toHaveLength(10);
    const names = all.map((r) => r.name.toLowerCase()).join(' ');
    expect(names).not.toContain('commission');
    expect(names).not.toContain('payout');
    expect(names).not.toContain('trial balance');
    expect(names).not.toContain('sales team');
  });

  it('rejects unknown or unauthorized report codes with NotFoundError', async () => {
    const svc = new CcManagerReportsService({} as unknown as CcManagerReportsRepository);
    await expect(
      svc.getReport('FINANCE_TRIAL_BALANCE', SCOPE, {
        status: 'all',
        source: 'all',
        sla: 'all',
        followup_due: 'all',
        page: 1,
        limit: 20,
        sort_order: 'desc',
        bypass_cache: false,
        format: 'excel',
      }),
    ).rejects.toThrow(NotFoundError);
  });

  it('blocks non-excel export formats with ValidationError', async () => {
    const svc = new CcManagerReportsService({} as unknown as CcManagerReportsRepository);
    await expect(
      svc.exportReportExcel(
        'CC_LEAD_FUNNEL',
        SCOPE,
        {
          status: 'all',
          source: 'all',
          sla: 'all',
          followup_due: 'all',
          page: 1,
          limit: 20,
          sort_order: 'desc',
          bypass_cache: false,
          format: 'pdf',
        },
        { ipAddress: null, userAgent: null },
      ),
    ).rejects.toThrow(ValidationError);
  });

  it('blocks cross-team executive_id and cross-city project_id with ForbiddenError', async () => {
    const repo = {
      getTeamExecutives: vi.fn().mockResolvedValue([{ id: 5, employee_code: 'EMP0005', name: 'Vijay Kumar' }]),
      getCityProjects: vi.fn().mockResolvedValue([{ id: 10, name: 'Lucknow Heights' }]),
    } as unknown as CcManagerReportsRepository;
    const svc = new CcManagerReportsService(repo);
    const baseQuery = {
      status: 'all',
      source: 'all',
      sla: 'all' as const,
      followup_due: 'all' as const,
      page: 1,
      limit: 20,
      sort_order: 'desc' as const,
      bypass_cache: false,
      format: 'excel',
    };

    await expect(svc.getReport('CC_LEAD_FUNNEL', SCOPE, { ...baseQuery, executive_id: 999 })).rejects.toThrow(
      ForbiddenError,
    );
    await expect(svc.getReport('CC_LEAD_FUNNEL', SCOPE, { ...baseQuery, project_id: 888 })).rejects.toThrow(
      ForbiddenError,
    );
  });
});
