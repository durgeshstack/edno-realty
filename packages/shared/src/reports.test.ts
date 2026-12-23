import { describe, expect, it } from 'vitest';
import {
  REPORT_CATALOG,
  buildExportFileName,
  canAccessReport,
  getGroupedCatalogForUser,
  getReportBySlug,
  validateReportDateRange,
} from './reports.js';

describe('Reports Center catalog, RBAC, and validation helpers', () => {
  it('defines exactly 20 core Phase 1 reports plus 4 navigation shortcuts', () => {
    const core = REPORT_CATALOG.filter((r) => r.counted_in_core_20);
    const shortcuts = REPORT_CATALOG.filter((r) => !r.counted_in_core_20);
    expect(core).toHaveLength(20);
    expect(shortcuts).toHaveLength(4);
    expect(getReportBySlug('lead-funnel')?.code).toBe('LEAD_FUNNEL');
    expect(getReportBySlug('trial-balance')?.linked).toBe(true);
  });

  it('enforces role-based report visibility via report.<code>.view and role defaults', () => {
    expect(canAccessReport('LEAD_FUNNEL', { role: 'super_admin' })).toBe(true);
    expect(canAccessReport('PARTNER_PAYOUT', { role: 'marketing' })).toBe(false);
    expect(canAccessReport('LEAD_SOURCE', { role: 'marketing' })).toBe(true);
    expect(
      canAccessReport('PARTNER_PAYOUT', {
        role: 'marketing',
        permissions: ['report.PARTNER_PAYOUT.view'],
      }),
    ).toBe(true);

    const partnerGroups = getGroupedCatalogForUser({ user: { role: 'partner' } });
    const partnerCodes = partnerGroups.flatMap((g) => g.reports.map((r) => r.code));
    expect(partnerCodes).toContain('PARTNER_COMMISSION');
    expect(partnerCodes).not.toContain('SLA_BREACH');

    const cityGroups = getGroupedCatalogForUser({ user: { role: 'city_admin' } });
    const cityCodes = cityGroups.flatMap((g) => g.reports.map((r) => r.code));
    expect(cityCodes).toHaveLength(17);
    expect(cityCodes).toContain('PARTNER_COMMISSION');
    expect(cityCodes).toContain('BUILDER_PERFORMANCE');
    expect(cityCodes).toContain('CITY_PERFORMANCE');
    expect(cityCodes).not.toContain('CITY_COMPARISON');
    expect(cityCodes).not.toContain('TRIAL_BALANCE');
    expect(cityCodes).not.toContain('EXPORT_HISTORY');
  });

  it('enforces 2-year max date range and formats export filenames per BR-30', () => {
    expect(validateReportDateRange('2026-01-01', '2026-12-31').valid).toBe(true);
    expect(validateReportDateRange('2026-12-31', '2026-01-01').valid).toBe(false);
    expect(validateReportDateRange('2024-01-01', '2026-12-31').valid).toBe(false);

    expect(buildExportFileName('Lead Funnel Report', '2026-12-21', 'excel')).toBe(
      'LeadFunnelReport_2026-12-21.xlsx',
    );
    expect(buildExportFileName('Lead Funnel Report', '2026-12-21', 'pdf')).toBe(
      'LeadFunnelReport_2026-12-21.pdf',
    );
  });
});
