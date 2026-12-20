import { describe, expect, it } from 'vitest';
import {
  createSavedReportFilterSchema,
  reportExportQuerySchema,
  reportQuerySchema,
} from './reports.js';

describe('Reports Center Zod schemas', () => {
  it('parses multi-select ids and rejects date ranges > 2 years', () => {
    const ok = reportQuerySchema.safeParse({
      from: '2026-12-01',
      to: '2026-12-31',
      city_id: '1,2',
      source: 'partner,marketing',
      page: '1',
      limit: '20',
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.city_id).toEqual([1, 2]);
      expect(ok.data.source).toEqual(['partner', 'marketing']);
    }

    expect(
      reportQuerySchema.safeParse({
        from: '2023-01-01',
        to: '2026-12-31',
      }).success,
    ).toBe(false);
  });

  it('allows pdf/excel only and rejects csv export per Q4a', () => {
    expect(
      reportExportQuerySchema.safeParse({
        from: '2026-12-01',
        to: '2026-12-31',
        format: 'excel',
      }).success,
    ).toBe(true);
    expect(
      reportExportQuerySchema.safeParse({
        from: '2026-12-01',
        to: '2026-12-31',
        format: 'csv',
      }).success,
    ).toBe(false);
  });

  it('validates saved report filter presets', () => {
    expect(
      createSavedReportFilterSchema.safeParse({
        report_code: 'LEAD_FUNNEL',
        filter_name: 'My monthly leads',
        filter_config: { from: '2026-12-01', to: '2026-12-31', city_id: [1, 2] },
        is_default: true,
      }).success,
    ).toBe(true);
  });
});
