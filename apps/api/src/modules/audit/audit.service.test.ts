import { describe, expect, it } from 'vitest';
import type { Knex } from 'knex';
import { ForbiddenError, ValidationError } from '../../core/errors/index.js';
import {
  getAuditLogDetail,
  getEntityAuditTrail,
  listAuditLogs,
  listLoginHistory,
  logAudit,
  logSensitiveRead,
  recordAuditExport,
} from './audit.service.js';

function createAuditMockDb(seed?: {
  audits?: Array<Record<string, unknown>>;
  logins?: Array<Record<string, unknown>>;
  failInsert?: boolean;
}) {
  const audits = [...(seed?.audits ?? [])];
  const logins = [...(seed?.logins ?? [])];
  const exportsLog: Array<Record<string, unknown>> = [];
  let seq = 100;

  const dbFn = ((table: string) => {
    const filters: Array<(r: Record<string, unknown>) => boolean> = [];
    let orderCol: string | null = null;
    let orderDir = 'desc';
    let limitCount: number | null = null;

    const getStore = () =>
      table === 'audit_logs' ? audits : table === 'login_history' ? logins : exportsLog;

    const match = () => {
      let rows = getStore().filter((r) => filters.every((f) => f(r)));
      if (orderCol) {
        rows = [...rows].sort((a, b) => {
          const cmp = String(a[orderCol!] ?? '').localeCompare(String(b[orderCol!] ?? ''));
          return orderDir === 'asc' ? cmp : -cmp;
        });
      }
      if (limitCount !== null) rows = rows.slice(0, limitCount);
      return rows;
    };

    const chain: Record<string, unknown> = {
      where: (arg1: Record<string, unknown> | string, arg2?: unknown, arg3?: unknown) => {
        if (typeof arg1 === 'object') {
          filters.push((r) => Object.entries(arg1).every(([k, v]) => r[k] === v));
        } else if (arg3 !== undefined) {
          filters.push((r) => (arg2 === '>=' ? String(r[arg1]) >= String(arg3) : String(r[arg1]) <= String(arg3)));
        }
        return chain;
      },
      andWhere: (arg1: Record<string, unknown> | string, arg2?: unknown, arg3?: unknown) =>
        (chain.where as (a: unknown, b?: unknown, c?: unknown) => unknown)(arg1, arg2, arg3),
      whereIn: (col: string, vals: readonly unknown[]) => {
        const s = new Set(vals);
        filters.push((r) => s.has(r[col]));
        return chain;
      },
      whereNotNull: (col: string) => {
        filters.push((r) => r[col] !== null && r[col] !== undefined);
        return chain;
      },
      orderBy: (col: string, dir: string) => {
        orderCol = col;
        orderDir = dir;
        return chain;
      },
      limit: (n: number) => {
        limitCount = n;
        return chain;
      },
      offset: () => chain,
      first: () => Promise.resolve(match()[0] ?? undefined),
      insert: (payload: Record<string, unknown>) => {
        if (seed?.failInsert) return Promise.reject(new Error('DB down'));
        getStore().push({ id: seq++, created_at: new Date().toISOString(), ...payload });
        return Promise.resolve([seq - 1]);
      },
      then: (res: (v: unknown) => void) => res(match()),
    };
    return chain;
  }) as unknown as Knex;

  return { db: dbFn, audits, logins, exportsLog };
}

describe('audit.service masking, resilience, scoping, and exports', () => {
  it('masks sensitive fields before insert and never breaks caller on DB error (BR-21)', async () => {
    const okMock = createAuditMockDb();
    const ok = await logAudit(
      {
        user_type: 'partner',
        user_id: 10,
        entity_type: 'partner',
        entity_id: 10,
        action: 'update',
        old_value: { password_hash: 'secret', bank_account_number: '501000481234', pan: 'ABCDE1234F' },
        new_value: { password_hash: 'secret2', bank_account_number: '501000485678' },
      },
      okMock.db,
    );
    expect(ok).toBe(true);
    const storedNew = JSON.parse(String(okMock.audits[0]!.new_value)) as Record<string, string>;
    expect(storedNew.password_hash).toBe('***REDACTED***');
    expect(storedNew.bank_account_number).toBe('XXXXXXXX5678');

    const failMock = createAuditMockDb({ failInsert: true });
    let caught: unknown = null;
    const ok2 = await logAudit(
      { user_type: 'user', user_id: 1, entity_type: 'city', entity_id: 1, action: 'update' },
      failMock.db,
      (err) => {
        caught = err;
      },
    );
    expect(ok2).toBe(false);
    expect(caught).toBeInstanceOf(Error);
  });

  it('logs sensitive KYC/bank reads and enforces city_admin/accountant/marketing scopes', async () => {
    const mock = createAuditMockDb({
      audits: [
        { id: 1, user_type: 'user', user_id: 1, entity_type: 'booking', entity_id: 100, city_id: 1, action: 'create', old_value: null, new_value: '{"status":"pending"}', impersonator_id: null, created_at: '2026-12-18T10:00:00Z' },
        { id: 2, user_type: 'user', user_id: 1, entity_type: 'project', entity_id: 12, city_id: 2, action: 'approve', old_value: null, new_value: '{"status":"published"}', impersonator_id: null, created_at: '2026-12-19T10:00:00Z' },
        { id: 3, user_type: 'user', user_id: 2, entity_type: 'booking', entity_id: 100, city_id: 1, action: 'confirm', old_value: '{"status":"pending"}', new_value: '{"status":"confirmed"}', impersonator_id: 1, created_at: '2026-12-20T10:00:00Z' },
      ],
    });

    await logSensitiveRead(
      { entity_type: 'partner', entity_id: 10, action: 'kyc_viewed', actor_user_id: 1, city_id: 1 },
      mock.db,
    );
    expect(mock.audits.some((a) => a.action === 'kyc_viewed')).toBe(true);

    // City Admin (city_id=1) sees only city 1 logs
    const cityRows = await listAuditLogs({}, { id: 2, role: 'city_admin', city_id: 1 }, mock.db);
    expect(cityRows.every((r) => r.city_id === 1)).toBe(true);

    // Accountant sees only finance entity types
    const accRows = await listAuditLogs({}, { id: 20, role: 'accountant' }, mock.db);
    expect(accRows.every((r) => r.entity_type === 'booking')).toBe(true);

    // Marketing blocked
    await expect(
      listAuditLogs({}, { id: 30, role: 'marketing' }, mock.db),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Entity trail is chronological (oldest first)
    const trail = await getEntityAuditTrail('booking', 100, { id: 1, role: 'super_admin' }, mock.db);
    expect(trail.entries.map((e) => e.id)).toEqual([1, 3]);

    // Detail computes server-side diff
    const detail = await getAuditLogDetail(3, { id: 1, role: 'super_admin' }, mock.db);
    expect(detail.diff).toEqual([{ field: 'status', old: 'pending', new: 'confirmed' }]);
  });

  it('scopes login history to self for non-admins and enforces excel-only audit exports', async () => {
    const mock = createAuditMockDb({
      logins: [
        { id: 1, user_type: 'user', user_id: 1, status: 'success', created_at: '2026-12-20T09:00:00Z' },
        { id: 2, user_type: 'user', user_id: 80, status: 'failed', failure_reason: 'bad_password', created_at: '2026-12-20T08:00:00Z' },
      ],
    });
    const ownOnly = await listLoginHistory({}, { id: 80, role: 'sales_executive' }, mock.db);
    expect(ownOnly).toHaveLength(1);
    expect(ownOnly[0]?.user_id).toBe(80);

    await expect(
      recordAuditExport(
        {
          prefix: 'AuditLogs',
          entity_type: 'audit_log',
          raw_query: { format: 'pdf' },
          row_count: 5,
          export_date: '2026-12-21',
          user: { id: 1, role: 'super_admin' },
        },
        mock.db,
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    const exp = await recordAuditExport(
      {
        prefix: 'AuditLogs',
        entity_type: 'audit_log',
        raw_query: { format: 'excel' },
        row_count: 5,
        export_date: '2026-12-21',
        user: { id: 1, role: 'super_admin' },
      },
      mock.db,
    );
    expect(exp.file_name).toBe('AuditLogs_2026-12-21.xlsx');
    expect(mock.exportsLog).toHaveLength(1);
    expect(mock.audits).toHaveLength(1);
  });
});
