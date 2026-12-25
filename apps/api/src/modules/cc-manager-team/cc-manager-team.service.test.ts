import { describe, expect, it, vi } from 'vitest';
import { ConflictError, ForbiddenError } from '../../core/errors/index.js';

vi.mock('../../core/redis/index.js', () => ({
  getRedisClient: () => ({
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue('OK'),
  }),
  cacheInvalidatePattern: vi.fn().mockResolvedValue(0),
}));

import type { CcManagerTeamRepository } from './cc-manager-team.repository.js';
import { CcManagerTeamService } from './cc-manager-team.service.js';
import { ccmReassignAllLeadsSchema } from './cc-manager-team.schema.js';

const SCOPE = {
  managerId: 4,
  managerName: 'Ajay Kumar',
  employeeCode: 'EMP0004',
  role: 'call_center_manager',
  cityId: 1,
  cityName: 'Lucknow',
  stateCode: 'UP',
};

describe('CcManagerTeamService access & business rules', () => {
  it('blocks cross-city and cross-team executive detail access with 403', async () => {
    const repo = {
      findExecutiveRaw: vi
        .fn()
        .mockResolvedValueOnce({ id: 9, city_id: 2, manager_id: 4, role_slug: 'call_center_executive' })
        .mockResolvedValueOnce({ id: 10, city_id: 1, manager_id: 99, role_slug: 'call_center_executive' })
        .mockResolvedValueOnce({ id: 7, city_id: 1, manager_id: 4, role_slug: 'sales_executive' }),
    } as unknown as CcManagerTeamRepository;
    const svc = new CcManagerTeamService(repo);

    await expect(svc.getExecutiveDetail(9, SCOPE)).rejects.toThrow(ForbiddenError);
    await expect(svc.getExecutiveDetail(10, SCOPE)).rejects.toThrow(ForbiddenError);
    await expect(svc.getExecutiveDetail(7, SCOPE)).rejects.toThrow(ForbiddenError);
  });

  it('excludes mobile/commission/edit permissions in executive detail response', async () => {
    const repo = {
      findExecutiveRaw: vi.fn().mockResolvedValue({
        id: 5,
        employee_code: 'EMP0005',
        first_name: 'Vijay',
        last_name: 'Kumar',
        email: 'vijay@yopmail.com',
        role_slug: 'call_center_executive',
        role_name: 'Call Center Executive',
        city_id: 1,
        manager_id: 4,
        status: 'active',
        last_login_at: null,
        last_login_ip: null,
        created_at: new Date('2026-12-01T10:00:00Z'),
      }),
      getLeadSettings: vi.fn().mockResolvedValue({ maxPerExecutive: 50, slaFirstCallMinutes: 15 }),
      countExecutiveActiveLeads: vi.fn().mockResolvedValue(12),
    } as unknown as CcManagerTeamRepository;

    const svc = new CcManagerTeamService(repo);
    const detail = await svc.getExecutiveDetail(5, SCOPE);
    expect(detail.actions_available.can_edit_profile).toBe(false);
    expect(detail.actions_available.can_deactivate).toBe(false);
    expect(detail.actions_available.can_reset_password).toBe(false);
    expect(detail.actions_available.can_reassign_all_leads).toBe(true);
    expect(JSON.stringify(detail)).not.toContain('mobile');
    expect(JSON.stringify(detail)).not.toContain('commission');
  });

  it('blocks reassign-all-leads when target equals source with ConflictError', async () => {
    const svc = new CcManagerTeamService({} as unknown as CcManagerTeamRepository);
    await expect(
      svc.reassignAllLeads(
        5,
        { target_executive_id: 5, reason: 'Trying to reassign to same executive' },
        SCOPE,
        { ipAddress: null, userAgent: null },
      ),
    ).rejects.toThrow(ConflictError);
  });

  it('validates mandatory 10-500 char reason for reassign-all-leads', () => {
    expect(ccmReassignAllLeadsSchema.safeParse({ target_executive_id: 6, reason: 'short' }).success).toBe(false);
    expect(
      ccmReassignAllLeadsSchema.safeParse({
        target_executive_id: 6,
        reason: 'Executive on planned leave for two weeks',
      }).success,
    ).toBe(true);
  });
});
