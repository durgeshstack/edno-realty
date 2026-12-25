import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError } from '../../core/errors/index.js';

vi.mock('../../core/redis/index.js', () => ({
  getRedisClient: () => ({
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue('OK'),
  }),
  cacheInvalidatePattern: vi.fn().mockResolvedValue(0),
}));

import { CcExecutiveDashboardService } from './cc-executive-dashboard.service.js';
import type { CcExecutiveDashboardRepository } from './cc-executive-dashboard.repository.js';

describe('CcExecutiveDashboardService scope & privacy rules', () => {
  it('blocks non-call_center_executive roles from resolving scope', async () => {
    const svc = new CcExecutiveDashboardService({} as unknown as CcExecutiveDashboardRepository);
    await expect(svc.resolveScope({ sub: '4', role: 'call_center_manager' })).rejects.toThrow(
      ForbiddenError,
    );
    await expect(svc.resolveScope({ sub: '6', role: 'sales_manager' })).rejects.toThrow(
      ForbiddenError,
    );
  });

  it('excludes team, partner, and commission fields from summary response', async () => {
    const repo = {
      getPeriodKpis: vi.fn().mockResolvedValue({
        my_leads: 5,
        contacted: 4,
        interested: 2,
        converted_to_site_visit: 1,
        sla_breach: 0,
        followup_due: 2,
      }),
      getPendingActions: vi.fn().mockResolvedValue({
        overdue_followups: 1,
        today_followups: 1,
        sla_breached: 0,
        at_risk_sla: 1,
        new_leads_first_call: 2,
      }),
    } as unknown as CcExecutiveDashboardRepository;

    const svc = new CcExecutiveDashboardService(repo);
    const summary = await svc.getSummary(
      {
        execId: 5,
        name: 'Vijay Kumar',
        employeeCode: 'EMP0005',
        role: 'call_center_executive',
        cityId: 1,
        cityName: 'Lucknow',
        stateCode: 'UP',
      },
      '2026-12-01',
      '2026-12-31',
      true,
    );

    const text = JSON.stringify(summary);
    expect(text).not.toContain('commission');
    expect(text).not.toContain('partner');
    expect(text).not.toContain('payout');
    expect(summary.kpi.my_leads.total).toBe(5);
    expect(summary.pending_actions.new_leads_first_call).toBe(2);
  });
});
