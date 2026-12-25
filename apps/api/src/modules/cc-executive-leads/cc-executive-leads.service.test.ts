import { describe, expect, it, vi } from 'vitest';
import type { Knex } from 'knex';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';

vi.mock('../../core/redis/index.js', () => ({
  cacheInvalidatePattern: vi.fn(async () => undefined),
}));

import { CcExecutiveLeadsService, deriveCallStatus } from './cc-executive-leads.service.js';

const SCOPE = {
  execId: 5,
  employeeCode: 'EMP0005',
  name: 'Vijay Kumar',
  cityId: 1,
  cityName: 'Lucknow',
  stateCode: 'UP',
  managerId: 4,
};

const META = { ipAddress: '127.0.0.1', userAgent: 'vitest' };

function makeLeadDb(leadRow: Record<string, unknown> | undefined) {
  const first = vi.fn(async () => leadRow);
  const whereNull = vi.fn(() => ({ first }));
  const where = vi.fn(() => ({ whereNull }));
  return vi.fn(() => ({ where })) as unknown as Knex;
}

describe('CCE-02 CcExecutiveLeadsService', () => {
  describe('deriveCallStatus', () => {
    it('maps connected sub-outcomes correctly', () => {
      expect(deriveCallStatus('connected', 'interested')).toBe('interested');
      expect(deriveCallStatus('connected', 'not_interested')).toBe('not_interested');
      expect(deriveCallStatus('connected', 'follow_up_needed')).toBe('follow_up');
      expect(deriveCallStatus('connected', 'site_visit_requested')).toBe('interested');
      expect(deriveCallStatus('connected', 'other')).toBe('first_call_completed');
      expect(deriveCallStatus('connected')).toBe('first_call_completed');
    });

    it('maps non-connected outcomes correctly', () => {
      expect(deriveCallStatus('wrong_number')).toBe('invalid');
      expect(deriveCallStatus('no_answer')).toBe('follow_up');
      expect(deriveCallStatus('busy')).toBe('follow_up');
    });
  });

  describe('assertOwnLead', () => {
    it('throws NotFoundError when lead does not exist', async () => {
      const svc = new CcExecutiveLeadsService(makeLeadDb(undefined));
      await expect(svc.assertOwnLead(999, SCOPE)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('throws ForbiddenError for cross-city lead', async () => {
      const svc = new CcExecutiveLeadsService(
        makeLeadDb({ id: 1, city_id: 2, current_assigned_to: 5, status: 'assigned' }),
      );
      await expect(svc.assertOwnLead(1, SCOPE)).rejects.toBeInstanceOf(ForbiddenError);
    });

    it('throws ForbiddenError for lead assigned to another executive', async () => {
      const svc = new CcExecutiveLeadsService(
        makeLeadDb({ id: 2, city_id: 1, current_assigned_to: 99, status: 'assigned' }),
      );
      await expect(svc.assertOwnLead(2, SCOPE)).rejects.toBeInstanceOf(ForbiddenError);
    });
  });

  describe('updateStatus', () => {
    it('rejects forbidden statuses with BadRequestError (400)', async () => {
      const svc = new CcExecutiveLeadsService(makeLeadDb(undefined));
      for (const forbidden of [
        'booking_verified',
        'site_visit_scheduled',
        'cancelled',
        'duplicate',
        'partner_paid',
      ]) {
        await expect(
          svc.updateStatus(10, { status: forbidden, reason: 'Valid long enough reason' }, SCOPE, META),
        ).rejects.toBeInstanceOf(BadRequestError);
      }
    });

    it('rejects terminal statuses without 10-char reason with ValidationError (422)', async () => {
      const svc = new CcExecutiveLeadsService(makeLeadDb(undefined));
      for (const terminal of ['not_interested', 'lost', 'invalid']) {
        await expect(
          svc.updateStatus(10, { status: terminal, reason: 'short' }, SCOPE, META),
        ).rejects.toBeInstanceOf(ValidationError);
        await expect(svc.updateStatus(10, { status: terminal }, SCOPE, META)).rejects.toBeInstanceOf(
          ValidationError,
        );
      }
    });
  });

  describe('logCall validation', () => {
    it('requires sub_outcome for connected calls', async () => {
      const svc = new CcExecutiveLeadsService(makeLeadDb(undefined));
      await expect(
        svc.logCall(
          10,
          { outcome: 'connected', notes: 'Customer wants a 3BHK callback soon.' },
          SCOPE,
          META,
        ),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it('requires at least 10 characters of notes for connected calls', async () => {
      const svc = new CcExecutiveLeadsService(makeLeadDb(undefined));
      await expect(
        svc.logCall(
          10,
          { outcome: 'connected', sub_outcome: 'interested', notes: 'too short' },
          SCOPE,
          META,
        ),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it('rejects past next_followup_at', async () => {
      const svc = new CcExecutiveLeadsService(makeLeadDb(undefined));
      await expect(
        svc.logCall(
          10,
          {
            outcome: 'no_answer',
            notes: 'No answer',
            next_followup_at: '2020-01-01T10:00:00.000Z',
            followup_type: 'call',
          },
          SCOPE,
          META,
        ),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it('requires followup_type when next_followup_at is provided', async () => {
      const svc = new CcExecutiveLeadsService(makeLeadDb(undefined));
      const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      await expect(
        svc.logCall(
          10,
          {
            outcome: 'no_answer',
            notes: 'No answer',
            next_followup_at: future,
          },
          SCOPE,
          META,
        ),
      ).rejects.toBeInstanceOf(ValidationError);
    });
  });

  describe('scheduleFollowup validation', () => {
    it('rejects past date/time with ValidationError', async () => {
      const svc = new CcExecutiveLeadsService(makeLeadDb(undefined));
      await expect(
        svc.scheduleFollowup(
          10,
          { date: '2020-01-01', time: '10:00', type: 'call', notes: 'retry' },
          SCOPE,
          META,
        ),
      ).rejects.toBeInstanceOf(ValidationError);
    });
  });

  describe('partner/commission privacy in getLeadDetail', () => {
    it('omits partner identity and commission fields and sets source_display only', async () => {
      const counts = [
        { count: '2' },
        { count: '1' },
        { count: '0' },
      ];
      let countIdx = 0;

      const fakeDb = ((table: string) => {
        if (table === 'leads') {
          return {
            where: () => ({
              whereNull: () => ({
                first: async () => ({
                  id: 10,
                  city_id: 1,
                  current_assigned_to: 5,
                  status: 'assigned',
                }),
              }),
            }),
          };
        }
        if (table === 'leads as l') {
          return {
            join: function () {
              return this;
            },
            leftJoin: function () {
              return this;
            },
            where: function () {
              return this;
            },
            select: () => ({
              first: async () => ({
                id: 10,
                lead_code: 'LEAD0010',
                status: 'assigned',
                source: 'partner',
                source_partner_id: 77,
                notes: 'Interested in 3BHK',
                assignment_queue: 'call_center',
                created_at: new Date('2026-12-01T10:00:00Z'),
                updated_at: new Date('2026-12-01T10:00:00Z'),
                cust_id: 42,
                cust_first: 'Anita',
                cust_last: 'Sharma',
                cust_mobile: '9876543210',
                cust_email: 'anita@example.com',
                project_id: 3,
                project_name: 'Emerald Heights',
                project_location: 'Gomti Nagar',
                builder_id: 2,
                builder_name: 'EDNO Builders',
              }),
            }),
          };
        }
        if (table === 'lead_assignments') {
          return {
            where: () => ({
              orderBy: () => ({
                select: () => ({
                  first: async () => ({
                    action_deadline: new Date(Date.now() + 30 * 60 * 1000),
                    sla_breached: false,
                    escalated_at: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'lead_followups') {
          return {
            where: () => ({
              whereNull: () => ({
                whereNotNull: () => ({
                  orderBy: () => ({
                    select: () => ({ first: async () => null }),
                  }),
                }),
              }),
              count: () => ({ first: async () => counts[countIdx++] }),
            }),
          };
        }
        return {
          where: () => ({
            count: () => ({ first: async () => counts[countIdx++] }),
          }),
        };
      }) as unknown as Knex;

      const svc = new CcExecutiveLeadsService(fakeDb);
      const detail = await svc.getLeadDetail(10, SCOPE);

      expect(detail.source).toBe('partner');
      expect(detail.source_display).toBe('Partner');
      const rawKeys = Object.keys(detail);
      expect(rawKeys).not.toContain('source_partner');
      expect(rawKeys).not.toContain('source_partner_id');
      expect(rawKeys).not.toContain('partner_code');
      expect(rawKeys).not.toContain('commission');
      expect(rawKeys).not.toContain('payout');
      expect(detail.actions_available.can_reassign).toBe(false);
      expect(detail.actions_available.can_transfer_to_sales).toBe(false);
      expect(detail.actions_available.can_call).toBe(true);
    });

    it('keeps ConflictError exported for terminal call blocking checks', () => {
      expect(new ConflictError('blocked').statusCode).toBe(409);
    });
  });
});
