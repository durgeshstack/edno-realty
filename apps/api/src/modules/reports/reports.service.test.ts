import { describe, expect, it } from 'vitest';
import type { Knex } from 'knex';
import { ConflictError, ForbiddenError, ValidationError } from '../../core/errors/index.js';
import {
  createSavedReportFilterTransactional,
  getReportCatalogForUser,
  recordReportExportTransactional,
  validateAndScopeReportQuery,
} from './reports.service.js';

function createReportsMockTrx() {
  const saved: Array<Record<string, unknown>> = [];
  const exportsLog: Array<Record<string, unknown>> = [];
  const audits: Array<Record<string, unknown>> = [];
  let seq = 1;

  const trxFn = ((table: string) => {
    const filters: Array<(r: Record<string, unknown>) => boolean> = [];
    const store =
      table === 'saved_report_filters'
        ? saved
        : table === 'report_export_history'
          ? exportsLog
          : audits;

    const match = () => store.filter((r) => filters.every((f) => f(r)));
    const chain: Record<string, unknown> = {
      where: (obj: Record<string, unknown>) => {
        filters.push((r) => Object.entries(obj).every(([k, v]) => r[k] === v));
        return chain;
      },
      first: () => Promise.resolve(match()[0] ?? undefined),
      insert: (payload: Record<string, unknown>) => {
        const row = { id: seq++, ...payload };
        store.push(row);
        return {
          returning: () => Promise.resolve([row]),
          then: (res: (v: unknown) => void) => res([row]),
        };
      },
      update: (patch: Record<string, unknown>) => {
        for (const r of match()) Object.assign(r, patch);
        return Promise.resolve(match().length);
      },
      then: (res: (v: unknown) => void) => res(match()),
    };
    return chain;
  }) as unknown as Knex.Transaction & { fn: { now: () => string } };
  trxFn.fn = { now: () => '2026-12-21T00:00:00Z' };

  return { trx: trxFn, saved, exportsLog, audits };
}

describe('reports.service RBAC, data scoping, saved filters, and export audit logging', () => {
  it('filters catalog by role and blocks unauthorized report access with 403', () => {
    const cat = getReportCatalogForUser({ role: 'partner' });
    const codes = cat.categories.flatMap((c) => c.reports.map((r) => r.code));
    expect(codes).toContain('PARTNER_COMMISSION');
    expect(codes).not.toContain('SLA_BREACH');

    expect(() =>
      validateAndScopeReportQuery(
        'SLA_BREACH',
        { from: '2026-12-01', to: '2026-12-31' },
        { id: 10, role: 'partner', partner_id: 10 },
      ),
    ).toThrow(ForbiddenError);
  });

  it('injects city/partner/builder isolation scope and allowlists sort_by', () => {
    const scoped = validateAndScopeReportQuery(
      'LEAD_FUNNEL',
      { from: '2026-12-01', to: '2026-12-31', city_id: '2,3', sort_by: 'DROP TABLE leads' },
      { id: 2, role: 'city_admin', city_id: 1 },
    );
    expect(scoped.filters.city_id).toEqual([1]); // Forced to Jaipur (1)
    expect(scoped.filters.sort_by).toBe('count'); // Reverted to default
  });

  it('enforces unique saved filter names and single default per user/report', async () => {
    const { trx, saved, audits } = createReportsMockTrx();
    const user = { id: 1, role: 'super_admin' };

    const f1 = await createSavedReportFilterTransactional(
      user,
      {
        report_code: 'LEAD_FUNNEL',
        filter_name: 'Preset A',
        filter_config: { from: '2026-12-01', to: '2026-12-31' },
        is_default: true,
      },
      trx,
    );
    expect(f1.is_default).toBe(true);

    await expect(
      createSavedReportFilterTransactional(
        user,
        {
          report_code: 'LEAD_FUNNEL',
          filter_name: 'Preset A',
          filter_config: { from: '2026-12-01', to: '2026-12-31' },
          is_default: false,
        },
        trx,
      ),
    ).rejects.toBeInstanceOf(ConflictError);

    await createSavedReportFilterTransactional(
      user,
      {
        report_code: 'LEAD_FUNNEL',
        filter_name: 'Preset B',
        filter_config: { from: '2026-11-01', to: '2026-11-30' },
        is_default: true,
      },
      trx,
    );
    expect(saved.filter((s) => s.is_default === true)).toHaveLength(1);
    expect(audits).toHaveLength(2);
  });

  it('enforces 100k export row cap and logs export to history and audit_logs', async () => {
    const { trx, exportsLog, audits } = createReportsMockTrx();
    const user = { id: 1, role: 'super_admin' };

    await expect(
      recordReportExportTransactional(
        {
          report_code: 'LEAD_DETAIL',
          raw_query: { from: '2026-12-01', to: '2026-12-31', format: 'excel' },
          row_count: 150000,
          file_size_bytes: null,
          export_date: '2026-12-21',
          user,
        },
        trx,
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    const rec = await recordReportExportTransactional(
      {
        report_code: 'LEAD_FUNNEL',
        raw_query: { from: '2026-12-01', to: '2026-12-31', format: 'pdf' },
        row_count: 6,
        file_size_bytes: 12000,
        export_date: '2026-12-21',
        user,
      },
      trx,
    );
    expect(rec.file_name).toBe('LeadFunnelReport_2026-12-21.pdf');
    expect(exportsLog).toHaveLength(1);
    expect(audits).toHaveLength(1);
  });
});
