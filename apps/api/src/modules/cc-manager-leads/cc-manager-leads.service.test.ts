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
  computeFollowupDue,
  computeSlaStatus,
  formatCallDuration,
  maskMobileNumber,
  type CcManagerLeadsRepository,
} from './cc-manager-leads.repository.js';
import { CcManagerLeadsService } from './cc-manager-leads.service.js';
import {
  ccmLeadBulkAssignSchema,
  ccmLeadReassignSchema,
  ccmLeadStatusOverrideSchema,
} from './cc-manager-leads.schema.js';

const SCOPE = {
  managerId: 4,
  managerName: 'Ajay Kumar',
  employeeCode: 'EMP0004',
  role: 'call_center_manager',
  cityId: 1,
  cityName: 'Lucknow',
  stateCode: 'UP',
};

describe('CCM-2 pure helpers', () => {
  it('masks mobile numbers safely for list view', () => {
    expect(maskMobileNumber('9876543210')).toBe('98765****0');
    expect(maskMobileNumber('123')).toBe('•••••');
  });

  it('formats call durations cleanly', () => {
    expect(formatCallDuration(0)).toBe('0s');
    expect(formatCallDuration(45)).toBe('45s');
    expect(formatCallDuration(180)).toBe('3m 0s');
    expect(formatCallDuration(135)).toBe('2m 15s');
  });

  it('computes SLA status accurately (breached / at_risk / on_track)', () => {
    const now = Date.parse('2026-12-25T10:00:00Z');
    expect(computeSlaStatus(true, '2026-12-25T11:00:00Z', 'assigned', now)).toBe('breached');
    expect(computeSlaStatus(false, '2026-12-25T09:50:00Z', 'assigned', now)).toBe('breached');
    expect(computeSlaStatus(false, '2026-12-25T10:10:00Z', 'assigned', now)).toBe('at_risk');
    expect(computeSlaStatus(false, '2026-12-25T10:45:00Z', 'assigned', now)).toBe('on_track');
    expect(computeSlaStatus(false, null, 'new', now)).toBe('on_track');
  });

  it('computes follow-up due buckets in IST', () => {
    const now = Date.parse('2026-12-25T06:00:00Z'); // 11:30 AM IST on 25 Dec
    expect(computeFollowupDue(null, now)).toBe('none');
    expect(computeFollowupDue('2026-12-25T05:00:00Z', now)).toBe('overdue');
    expect(computeFollowupDue('2026-12-25T12:00:00Z', now)).toBe('today');
    expect(computeFollowupDue('2026-12-26T06:00:00Z', now)).toBe('tomorrow');
    expect(computeFollowupDue('2026-12-30T06:00:00Z', now)).toBe('upcoming');
  });
});

describe('CCM-2 Zod validation rules', () => {
  it('enforces 10-500 char reason on reassign and status override', () => {
    expect(ccmLeadReassignSchema.safeParse({ assigned_to: 5, reason: 'too short' }).success).toBe(false);
    expect(
      ccmLeadReassignSchema.safeParse({ assigned_to: 5, reason: 'Executive is on planned leave today' }).success,
    ).toBe(true);
    expect(ccmLeadStatusOverrideSchema.safeParse({ status: 'lost', reason: 'short' }).success).toBe(false);
  });

  it('enforces max 50 leads per bulk assign request', () => {
    const tooMany = Array.from({ length: 51 }, (_, i) => i + 1);
    expect(ccmLeadBulkAssignSchema.safeParse({ lead_ids: tooMany, assigned_to: 5 }).success).toBe(false);
    expect(ccmLeadBulkAssignSchema.safeParse({ lead_ids: [1, 2, 3], assigned_to: 5 }).success).toBe(true);
  });
});

describe('CcManagerLeadsService access & business rules', () => {
  it('blocks cross-city access on lead detail with ForbiddenError', async () => {
    const repo = {
      findLeadRaw: vi.fn().mockResolvedValue({
        id: 1,
        city_id: 2, // Gonda, not Lucknow (1)
        assignment_queue: 'call_center',
        current_assigned_to: null,
      }),
    } as unknown as CcManagerLeadsRepository;
    const svc = new CcManagerLeadsService(repo);
    await expect(svc.getLeadDetail(1, SCOPE)).rejects.toThrow(ForbiddenError);
  });

  it('blocks access to another manager team lead with ForbiddenError', async () => {
    const repo = {
      findLeadRaw: vi.fn().mockResolvedValue({
        id: 99,
        city_id: 1,
        assignment_queue: 'call_center',
        current_assigned_to: 999, // Not in Ajay's team
      }),
      getTeamExecutiveIds: vi.fn().mockResolvedValue([5]),
      hasManagerTransferredLead: vi.fn().mockResolvedValue(false),
    } as unknown as CcManagerLeadsRepository;
    const svc = new CcManagerLeadsService(repo);
    await expect(svc.getLeadDetail(99, SCOPE)).rejects.toThrow(ForbiddenError);
  });

  it('blocks forbidden status overrides (booking_completed, booking_verified, commission_received, partner_paid, cancelled)', async () => {
    const repo = {} as unknown as CcManagerLeadsRepository;
    const svc = new CcManagerLeadsService(repo);
    const blocked = ['booking_completed', 'booking_verified', 'commission_received', 'partner_paid', 'cancelled'];
    for (const status of blocked) {
      await expect(
        svc.overrideStatus(1, { status, reason: 'Manual override attempt by manager' }, SCOPE, {
          ipAddress: null,
          userAgent: null,
        }),
      ).rejects.toThrow(ValidationError);
    }
  });
});
