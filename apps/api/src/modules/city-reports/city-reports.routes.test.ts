import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { ForbiddenError, ValidationError } from '../../core/errors/index.js';
import { getReportCatalogForUser, validateAndScopeReportQuery } from '../reports/reports.service.js';

describe('City Admin Reports Center (CA-12)', () => {
  it('returns 401 for unauthenticated requests to city report endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/city/reports/catalog' }),
        app.inject({ method: 'GET', url: '/api/v1/city/reports/LEAD_FUNNEL?from=2026-01-01&to=2026-12-31' }),
        app.inject({ method: 'GET', url: '/api/v1/city/reports/LEAD_FUNNEL/export?from=2026-01-01&to=2026-12-31' }),
        app.inject({ method: 'GET', url: '/api/v1/city/saved-report-filters' }),
        app.inject({ method: 'POST', url: '/api/v1/city/saved-report-filters', payload: {} }),
        app.inject({ method: 'GET', url: '/api/v1/city/report-export-history' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('exposes the 17 city-scoped reports and excludes financial and comparison reports', () => {
    const { categories } = getReportCatalogForUser({ role: 'city_admin' });
    const codes = categories.flatMap((c) => c.reports.map((r) => r.code));
    expect(codes).toHaveLength(17);
    expect(codes).toContain('LEAD_FUNNEL');
    expect(codes).toContain('PARTNER_COMMISSION');
    expect(codes).toContain('BUILDER_PERFORMANCE');
    expect(codes).toContain('CITY_PERFORMANCE');
    expect(codes).not.toContain('CITY_COMPARISON');
    expect(codes).not.toContain('TRIAL_BALANCE');
    expect(codes).not.toContain('PROFIT_LOSS');
    expect(codes).not.toContain('EXPORT_HISTORY');
  });

  it('forces city_id scoping, blocks excluded reports with 403, and enforces 2-year max date range', () => {
    const scoped = validateAndScopeReportQuery(
      'LEAD_FUNNEL',
      { from: '2026-01-01', to: '2026-12-31', city_id: [999], page: 1, limit: 50, sort_order: 'desc' },
      { id: 10, role: 'city_admin', city_id: 5 },
    );
    expect(scoped.filters.city_id).toEqual([5]);

    expect(() =>
      validateAndScopeReportQuery(
        'CITY_COMPARISON',
        { from: '2026-01-01', to: '2026-12-31', page: 1, limit: 50, sort_order: 'desc' },
        { id: 10, role: 'city_admin', city_id: 5 },
      ),
    ).toThrow(ForbiddenError);

    expect(() =>
      validateAndScopeReportQuery(
        'TRIAL_BALANCE',
        { from: '2026-01-01', to: '2026-12-31', page: 1, limit: 50, sort_order: 'desc' },
        { id: 10, role: 'city_admin', city_id: 5 },
      ),
    ).toThrow(ForbiddenError);

    expect(() =>
      validateAndScopeReportQuery(
        'LEAD_FUNNEL',
        { from: '2023-01-01', to: '2026-12-31', page: 1, limit: 50, sort_order: 'desc' },
        { id: 10, role: 'city_admin', city_id: 5 },
      ),
    ).toThrow(ValidationError);
  });
});
