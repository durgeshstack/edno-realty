import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { ValidationError } from '../../core/errors/index.js';
import {
  calcDeltaPercent,
  getPreviousPeriod,
  validatePartnerDateRange,
} from './partner-dashboard.service.js';

describe('Partner Dashboard API (PP-01)', () => {
  it('returns 401 for unauthenticated requests to all 6 partner dashboard endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/partner/dashboard/summary' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/dashboard/lead-funnel' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/dashboard/top-projects' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/dashboard/mapped-cities' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/dashboard/referral-code' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/dashboard/activity-feed' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('computes previous period, delta %, and enforces 2-year max date range', () => {
    const prev = getPreviousPeriod('2026-12-01', '2026-12-31');
    expect(prev).toEqual({ prevFrom: '2026-10-31', prevTo: '2026-11-30' });

    expect(calcDeltaPercent(45, 40)).toBe(12.5);
    expect(calcDeltaPercent(0, 0)).toBe(0);
    expect(calcDeltaPercent(5, 0)).toBeNull();

    expect(validatePartnerDateRange('2026-01-01', '2026-12-31')).toEqual({
      from: '2026-01-01',
      to: '2026-12-31',
    });
    expect(() => validatePartnerDateRange('2023-01-01', '2026-12-31')).toThrow(ValidationError);
    expect(() => validatePartnerDateRange('2026-12-31', '2026-01-01')).toThrow(ValidationError);
  });
});
