import { describe, expect, it, vi } from 'vitest';
import type { Knex } from 'knex';
import { ForbiddenError, NotFoundError, ValidationError } from '../../core/errors/index.js';

vi.mock('../../core/redis/index.js', () => ({
  getRedisClient: () => ({
    get: vi.fn(async () => null),
    set: vi.fn(async () => 'OK'),
  }),
  cacheInvalidatePattern: vi.fn(async () => undefined),
}));

import { SalesExecutiveSiteVisitsService } from './sales-executive-site-visits.service.js';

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

function makeSvDb(row: Record<string, unknown> | undefined) {
  const first = vi.fn(async () => row);
  const select = vi.fn(() => ({ first }));
  const where = vi.fn(() => ({ select }));
  const join = vi.fn(() => ({ where }));
  return vi.fn(() => ({ join })) as unknown as Knex;
}

describe('SE-03 SalesExecutiveSiteVisitsService', () => {
  it('throws NotFoundError when site visit does not exist', async () => {
    const svc = new SalesExecutiveSiteVisitsService(makeSvDb(undefined));
    await expect(svc.assertOwnSiteVisit(999, SCOPE)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('blocks cross-executive and cross-city site visits with ForbiddenError', async () => {
    const crossExec = new SalesExecutiveSiteVisitsService(
      makeSvDb({ id: 1, assigned_sales_executive: 99, lead_city_id: 1 }),
    );
    await expect(crossExec.assertOwnSiteVisit(1, SCOPE)).rejects.toBeInstanceOf(ForbiddenError);

    const crossCity = new SalesExecutiveSiteVisitsService(
      makeSvDb({ id: 2, assigned_sales_executive: 7, lead_city_id: 2 }),
    );
    await expect(crossCity.assertOwnSiteVisit(2, SCOPE)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('rejects date range exceeding 2 years or reversed dates', async () => {
    const svc = new SalesExecutiveSiteVisitsService(makeSvDb(undefined));
    await expect(
      svc.listSiteVisits(SCOPE, {
        status: 'all',
        reschedule_count: 'all',
        preset: 'all',
        date_from: '2026-12-31',
        date_to: '2026-01-01',
        page: 1,
        limit: 20,
        sort_by: 'created_at',
        sort_order: 'desc',
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      svc.listSiteVisits(SCOPE, {
        status: 'all',
        reschedule_count: 'all',
        preset: 'all',
        date_from: '2023-01-01',
        date_to: '2026-12-31',
        page: 1,
        limit: 20,
        sort_by: 'created_at',
        sort_order: 'desc',
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
