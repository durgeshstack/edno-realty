import { describe, expect, it, vi } from 'vitest';
import type { Knex } from 'knex';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';

vi.mock('../../core/redis/index.js', () => ({
  cacheInvalidatePattern: vi.fn(async () => undefined),
}));

import {
  deriveSalesCallStatus,
  SalesExecutiveLeadsService,
} from './sales-executive-leads.service.js';

const SCOPE = {
  execId: 7,
  employeeCode: 'EMP0007',
  name: 'Vinay Kumar',
  role: 'sales_executive',
  cityId: 1,
  cityName: 'Lucknow',
  stateCode: 'UP',
  managerId: 6,
};

const META = { ipAddress: '127.0.0.1', userAgent: 'vitest' };

function makeLeadDb(leadRow: Record<string, unknown> | undefined) {
  const first = vi.fn(async () => leadRow);
  const whereNull = vi.fn(() => ({ first }));
  const where = vi.fn(() => ({ whereNull }));
  return vi.fn(() => ({ where })) as unknown as Knex;
}

describe('SE-02 SalesExecutiveLeadsService', () => {
  it('derives call status correctly including ready_for_booking', () => {
    expect(deriveSalesCallStatus('connected', 'interested', 'assigned')).toBe('interested');
    expect(deriveSalesCallStatus('connected', 'ready_for_booking', 'follow_up')).toBe('ready_for_booking');
    expect(deriveSalesCallStatus('connected', 'not_interested', 'interested')).toBe('not_interested');
    expect(deriveSalesCallStatus('connected', 'follow_up_needed', 'assigned')).toBe('follow_up');
    expect(deriveSalesCallStatus('connected', 'other', 'site_visit_completed')).toBe('site_visit_completed');
    expect(deriveSalesCallStatus('wrong_number', undefined, 'assigned')).toBe('invalid');
    expect(deriveSalesCallStatus('no_answer', undefined, 'assigned')).toBe('follow_up');
  });

  it('throws NotFoundError when lead does not exist', async () => {
    const svc = new SalesExecutiveLeadsService(makeLeadDb(undefined));
    await expect(svc.assertOwnLead(999, SCOPE)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('blocks call_center queue lead or wrong exec/city with ForbiddenError', async () => {
    for (const row of [
      { id: 1, city_id: 2, current_assigned_to: 7, assignment_queue: 'sales' },
      { id: 2, city_id: 1, current_assigned_to: 99, assignment_queue: 'sales' },
      { id: 3, city_id: 1, current_assigned_to: 7, assignment_queue: 'call_center' },
    ]) {
      const svc = new SalesExecutiveLeadsService(makeLeadDb(row));
      await expect(svc.assertOwnLead(Number(row.id), SCOPE)).rejects.toBeInstanceOf(ForbiddenError);
    }
  });

  it('rejects forbidden statuses with BadRequestError (400)', async () => {
    const svc = new SalesExecutiveLeadsService(makeLeadDb(undefined));
    for (const status of ['booking_verified', 'commission_received', 'partner_paid', 'cancelled', 'duplicate']) {
      await expect(
        svc.updateStatus(1, { status, reason: 'Valid reason length here' }, SCOPE, META),
      ).rejects.toBeInstanceOf(BadRequestError);
    }
  });

  it('requires 10-char reason for terminal statuses', async () => {
    const svc = new SalesExecutiveLeadsService(makeLeadDb(undefined));
    for (const status of ['not_interested', 'lost', 'invalid']) {
      await expect(svc.updateStatus(1, { status, reason: 'short' }, SCOPE, META)).rejects.toBeInstanceOf(
        ValidationError,
      );
    }
  });

  it('rejects site visit outside business hours or date window', async () => {
    const svc = new SalesExecutiveLeadsService(makeLeadDb(undefined));
    const tomorrow = new Date(Date.now() + 24 * 3_600_000).toISOString().slice(0, 10);
    await expect(
      svc.scheduleSiteVisit(1, { date: tomorrow, time: '08:00' }, SCOPE, META),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      svc.scheduleSiteVisit(1, { date: tomorrow, time: '19:00' }, SCOPE, META),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      svc.scheduleSiteVisit(1, { date: '2020-01-01', time: '10:00' }, SCOPE, META),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects booking when agreement_value exceeds total_value or booking_date is future', async () => {
    const svc = new SalesExecutiveLeadsService(makeLeadDb(undefined));
    await expect(
      svc.createBooking(
        1,
        {
          unit_id: 1,
          booking_date: '2026-12-01',
          booking_amount: 100000,
          total_value: 4500000,
          agreement_value: 4600000,
        },
        SCOPE,
        META,
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    const futureDate = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    await expect(
      svc.createBooking(
        1,
        {
          unit_id: 1,
          booking_date: futureDate,
          booking_amount: 100000,
          total_value: 4500000,
        },
        SCOPE,
        META,
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
