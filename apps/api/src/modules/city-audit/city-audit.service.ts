import type { Knex } from 'knex';
import {
  AUDIT_DEFAULT_PAGE_SIZE,
  AUDIT_MAX_EXPORT_ROWS,
  ENTITY_TRAIL_MAX_ENTRIES,
  buildAuditExcelFileName,
  buildAuditSummary,
  type AuditUserType,
} from '@real-estate/shared';
import {
  auditLogQuerySchema,
  loginHistoryQuerySchema,
  type AuditLogQueryInput,
  type LoginHistoryQueryInput,
  type ReportExportHistoryQueryInput,
} from '@real-estate/validation';
import { db } from '../../core/database/index.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import {
  getAuditLogDetail,
  recordAuditExport,
  type ScopedAuditUser,
} from '../audit/audit.service.js';
import { listReportExportHistory } from '../reports/reports.service.js';

export interface CityAuditScope {
  user: ScopedAuditUser & { city_id: number };
  city: { id: number; name: string };
}

export async function resolveCityAuditScope(
  actorId: number,
  trx: Knex = db,
): Promise<CityAuditScope> {
  const row = await trx('users as u')
    .join('cities as c', 'c.id', 'u.city_id')
    .select('u.id', 'u.city_id', 'c.name as city_name')
    .where('u.id', actorId)
    .where('u.role_slug', 'city_admin')
    .where('u.status', 'active')
    .whereNull('u.deleted_at')
    .where('c.status', 'active')
    .whereNull('c.deleted_at')
    .first();

  if (!row || !row.city_id) {
    throw new ForbiddenError('City Admin must be assigned to an active city to access city audit logs.');
  }

  const cityId = Number(row.city_id);
  return {
    user: {
      id: Number(row.id),
      role: 'city_admin',
      city_id: cityId,
    },
    city: {
      id: cityId,
      name: String(row.city_name),
    },
  };
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value ? String(value) : new Date().toISOString();
}

function defaultDateWindow() {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  const fromDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  return { from: fromDate.toISOString().slice(0, 10), to };
}

export async function resolveEntityCityId(
  entityType: string,
  entityId: number,
  trx: Knex = db,
): Promise<number | null> {
  switch (entityType) {
    case 'lead': {
      const r = await trx('leads').select('city_id').where({ id: entityId }).first();
      return r?.city_id ? Number(r.city_id) : null;
    }
    case 'customer': {
      const r = await trx('customers').select('city_id').where({ id: entityId }).first();
      return r?.city_id ? Number(r.city_id) : null;
    }
    case 'booking': {
      const r = await trx('bookings as b')
        .join('projects as p', 'p.id', 'b.project_id')
        .select('p.city_id')
        .where('b.id', entityId)
        .first();
      return r?.city_id ? Number(r.city_id) : null;
    }
    case 'project': {
      const r = await trx('projects').select('city_id').where({ id: entityId }).first();
      return r?.city_id ? Number(r.city_id) : null;
    }
    case 'unit': {
      const r = await trx('units as u')
        .join('projects as p', 'p.id', 'u.project_id')
        .select('p.city_id')
        .where('u.id', entityId)
        .first();
      return r?.city_id ? Number(r.city_id) : null;
    }
    case 'site_visit': {
      const r = await trx('site_visits as sv')
        .join('projects as p', 'p.id', 'sv.project_id')
        .select('p.city_id')
        .where('sv.id', entityId)
        .first();
      return r?.city_id ? Number(r.city_id) : null;
    }
    case 'user': {
      const r = await trx('users').select('city_id').where({ id: entityId }).first();
      return r?.city_id ? Number(r.city_id) : null;
    }
    case 'partner': {
      const r = await trx('partners').select('city_id').where({ id: entityId }).first();
      return r?.city_id ? Number(r.city_id) : null;
    }
    case 'builder': {
      const r = await trx('builder_city_mappings')
        .select('city_id')
        .where({ builder_id: entityId })
        .first();
      return r?.city_id ? Number(r.city_id) : null;
    }
    case 'city':
      return entityId;
    default: {
      const r = await trx('audit_logs')
        .select('city_id')
        .where({ entity_type: entityType, entity_id: entityId })
        .whereNotNull('city_id')
        .first();
      return r?.city_id ? Number(r.city_id) : null;
    }
  }
}

function applyAuditListFilters(
  baseQuery: Knex.QueryBuilder,
  q: AuditLogQueryInput,
  cityId: number,
) {
  let query = baseQuery.where('al.city_id', cityId);
  if (q.user_type !== 'all') query = query.andWhere('al.user_type', q.user_type);
  if (q.user_id) query = query.andWhere('al.user_id', q.user_id);
  if (q.entity_type) query = query.andWhere('al.entity_type', q.entity_type);
  if (q.entity_id) query = query.andWhere('al.entity_id', q.entity_id);
  if (q.action) query = query.andWhere('al.action', q.action);
  if (q.ip_address) query = query.andWhere('al.ip_address', q.ip_address);
  if (q.impersonation_only) query = query.whereNotNull('al.impersonator_id');
  if (q.date_from) query = query.andWhere('al.created_at', '>=', `${q.date_from}T00:00:00Z`);
  if (q.date_to) query = query.andWhere('al.created_at', '<=', `${q.date_to}T23:59:59Z`);
  if (q.search) {
    const safe = `%${q.search}%`;
    query = query.andWhere((qb) => {
      qb.whereILike('al.entity_label', safe)
        .orWhereILike('al.entity_type', safe)
        .orWhereILike('u.first_name', safe)
        .orWhereILike('u.last_name', safe);
      if (/^\d+$/.test(q.search!)) {
        qb.orWhere('al.entity_id', Number(q.search!));
      }
    });
  }
  return query;
}

export async function listCityAuditLogs(
  rawQuery: AuditLogQueryInput,
  scope: CityAuditScope,
) {
  const defaults = defaultDateWindow();
  const parsed = auditLogQuerySchema.safeParse({
    date_from: rawQuery.date_from ?? defaults.from,
    date_to: rawQuery.date_to ?? defaults.to,
    ...rawQuery,
  });
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid audit log filters.');
  }
  const q = parsed.data;
  const limit = q.limit ?? AUDIT_DEFAULT_PAGE_SIZE;
  const offset = (q.page - 1) * limit;

  const base = db('audit_logs as al')
    .leftJoin('users as u', 'u.id', 'al.user_id')
    .leftJoin('users as imp', 'imp.id', 'al.impersonator_id');

  const countRow = await applyAuditListFilters(base.clone(), q, scope.city.id)
    .count('* as cnt')
    .first();
  const total = Number(countRow?.cnt ?? 0);

  const rows = await applyAuditListFilters(base.clone(), q, scope.city.id)
    .select(
      'al.*',
      db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS user_name"),
      'u.role_slug as user_role',
      'u.email as user_email',
      db.raw("NULLIF(TRIM(COALESCE(imp.first_name, '') || ' ' || COALESCE(imp.last_name, '')), '') AS impersonator_name"),
    )
    .orderBy(`al.${q.sort_by}`, q.sort_order)
    .limit(limit)
    .offset(offset);

  return {
    city: scope.city,
    data: rows.map((r: Record<string, unknown>) => ({
      id: Number(r.id),
      user_type: String(r.user_type ?? 'user'),
      user_id: r.user_id ? Number(r.user_id) : null,
      user_name: String(r.user_name ?? 'System'),
      user_role: String(r.user_role ?? 'system').replace(/_/g, ' '),
      user_email: r.user_email ? String(r.user_email) : null,
      entity_type: String(r.entity_type),
      entity_id: Number(r.entity_id ?? 0),
      entity_label: r.entity_label ? String(r.entity_label) : `${r.entity_type} #${r.entity_id}`,
      city_id: Number(r.city_id),
      action: String(r.action),
      old_value: typeof r.old_value === 'string' ? JSON.parse(r.old_value) : (r.old_value ?? null),
      new_value: typeof r.new_value === 'string' ? JSON.parse(r.new_value) : (r.new_value ?? null),
      ip_address: r.ip_address ? String(r.ip_address) : null,
      user_agent: r.user_agent ? String(r.user_agent) : null,
      impersonator_id: r.impersonator_id ? Number(r.impersonator_id) : null,
      impersonator_name: r.impersonator_name ? String(r.impersonator_name) : null,
      created_at: toIso(r.created_at),
    })),
    pagination: {
      current_page: q.page,
      per_page: limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    },
    filters: {
      date_from: q.date_from ?? defaults.from,
      date_to: q.date_to ?? defaults.to,
      user_type: q.user_type,
      entity_type: q.entity_type ?? null,
      action: q.action ?? null,
    },
  };
}

export async function getCityAuditDetail(auditId: number, scope: CityAuditScope) {
  const detail = await getAuditLogDetail(auditId, scope.user, db);
  const [userRow, impRow] = await Promise.all([
    detail.user_id
      ? db('users')
          .select('id', 'first_name', 'last_name', 'role_slug', 'email')
          .where({ id: detail.user_id })
          .first()
      : Promise.resolve(null),
    detail.impersonator_id
      ? db('users')
          .select('id', 'first_name', 'last_name')
          .where({ id: detail.impersonator_id })
          .first()
      : Promise.resolve(null),
  ]);

  const userName = userRow
    ? `${userRow.first_name ?? ''} ${userRow.last_name ?? ''}`.trim() || String(userRow.email ?? 'User')
    : 'System';

  return {
    ...detail,
    city: scope.city,
    user: detail.user_id
      ? {
          id: detail.user_id,
          name: userName,
          role: String(userRow?.role_slug ?? 'user').replace(/_/g, ' '),
          email: userRow?.email ? String(userRow.email) : null,
        }
      : null,
    impersonator: detail.impersonator_id
      ? {
          id: detail.impersonator_id,
          name: impRow
            ? `${impRow.first_name ?? ''} ${impRow.last_name ?? ''}`.trim() || 'Super Admin'
            : 'Super Admin',
        }
      : null,
    actions_available: {
      can_view_entity: true,
      can_view_user: Boolean(detail.user_id),
      can_edit: false,
      can_delete: false,
    },
  };
}

export async function getCityEntityTrail(
  entityType: string,
  entityId: number,
  scope: CityAuditScope,
) {
  const entityCityId = await resolveEntityCityId(entityType, entityId, db);
  if (entityCityId !== scope.city.id) {
    throw new ForbiddenError("You don't have access to this entity");
  }

  const rows = await db('audit_logs as al')
    .leftJoin('users as u', 'u.id', 'al.user_id')
    .where({
      'al.entity_type': entityType,
      'al.entity_id': entityId,
      'al.city_id': scope.city.id,
    })
    .select(
      'al.*',
      db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS user_name"),
    )
    .orderBy('al.created_at', 'asc')
    .limit(ENTITY_TRAIL_MAX_ENTRIES);

  return {
    entity_type: entityType,
    entity_id: entityId,
    entity_label: rows[0]?.entity_label ? String(rows[0].entity_label) : `${entityType} #${entityId}`,
    city_id: scope.city.id,
    total_actions: rows.length,
    entries: rows.map((row) => ({
      id: Number(row.id),
      user_type: String(row.user_type ?? 'user'),
      user_id: row.user_id ? Number(row.user_id) : null,
      user_name: String(row.user_name ?? 'System'),
      action: String(row.action),
      impersonator_id: row.impersonator_id ? Number(row.impersonator_id) : null,
      created_at: toIso(row.created_at),
      summary: buildAuditSummary({
        action: String(row.action),
        entity_type: String(row.entity_type),
        old_value: typeof row.old_value === 'string' ? JSON.parse(row.old_value) : (row.old_value ?? null),
        new_value: typeof row.new_value === 'string' ? JSON.parse(row.new_value) : (row.new_value ?? null),
        impersonator_id: row.impersonator_id ? Number(row.impersonator_id) : null,
      }),
    })),
  };
}

export async function getCityUserTrail(
  userType: AuditUserType,
  targetUserId: number,
  rawQuery: AuditLogQueryInput,
  scope: CityAuditScope,
) {
  if (userType !== 'user') {
    throw new ForbiddenError("You don't have access to this user's audit trail");
  }
  const targetUser = await db('users')
    .select('id', 'city_id', 'first_name', 'last_name', 'role_slug')
    .where({ id: targetUserId })
    .whereNull('deleted_at')
    .first();
  if (!targetUser) {
    throw new NotFoundError('User not found.');
  }
  if (Number(targetUser.city_id) !== scope.city.id) {
    throw new ForbiddenError("You don't have access to this user's audit trail");
  }

  const list = await listCityAuditLogs(
    { ...rawQuery, user_type: 'user', user_id: targetUserId },
    scope,
  );

  return {
    user_type: userType,
    user_id: targetUserId,
    user_name: `${targetUser.first_name ?? ''} ${targetUser.last_name ?? ''}`.trim() || 'User',
    role: String(targetUser.role_slug ?? 'user').replace(/_/g, ' '),
    total_actions: list.pagination.total,
    entries: list.data,
    pagination: list.pagination,
  };
}

export async function listCityLoginHistory(
  rawQuery: LoginHistoryQueryInput,
  scope: CityAuditScope,
) {
  const parsed = loginHistoryQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid login history filters.');
  }
  const q = parsed.data;
  const limit = q.limit ?? AUDIT_DEFAULT_PAGE_SIZE;
  const offset = (q.page - 1) * limit;

  const base = db('login_history as lh')
    .join('users as u', 'u.id', 'lh.user_id')
    .where('lh.user_type', 'user')
    .where('u.city_id', scope.city.id);

  const apply = (qb: Knex.QueryBuilder) => {
    let query = qb;
    if (q.user_id) query = query.andWhere('lh.user_id', q.user_id);
    if (q.status !== 'all') query = query.andWhere('lh.status', q.status);
    if (q.failure_reason) query = query.andWhere('lh.failure_reason', q.failure_reason);
    if (q.date_from) query = query.andWhere('lh.created_at', '>=', `${q.date_from}T00:00:00Z`);
    if (q.date_to) query = query.andWhere('lh.created_at', '<=', `${q.date_to}T23:59:59Z`);
    if (q.search) {
      const safe = `%${q.search}%`;
      query = query.andWhere((sub) => {
        sub
          .whereILike('u.first_name', safe)
          .orWhereILike('u.last_name', safe)
          .orWhereILike('u.email', safe)
          .orWhereILike('lh.failure_reason', safe);
      });
    }
    return query;
  };

  const countRow = await apply(base.clone()).count('* as cnt').first();
  const total = Number(countRow?.cnt ?? 0);

  const rows = await apply(base.clone())
    .select(
      'lh.*',
      db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS user_name"),
      'u.email as user_email',
      'u.role_slug as user_role',
    )
    .orderBy('lh.created_at', 'desc')
    .limit(limit)
    .offset(offset);

  return {
    city: scope.city,
    data: rows.map((l: Record<string, unknown>) => ({
      id: Number(l.id),
      user_type: 'user' as const,
      user_id: Number(l.user_id),
      user_name: String(l.user_name ?? l.user_email ?? 'Unknown'),
      user_email: String(l.user_email ?? ''),
      user_role: String(l.user_role ?? 'user').replace(/_/g, ' '),
      status: String(l.status) as 'success' | 'failed',
      failure_reason: l.failure_reason ? String(l.failure_reason) : null,
      ip_address: l.ip_address ? String(l.ip_address) : null,
      user_agent: l.user_agent ? String(l.user_agent) : null,
      created_at: toIso(l.created_at),
    })),
    pagination: {
      current_page: q.page,
      per_page: limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildSpreadsheetXml(sheetName: string, headers: string[], rows: Array<Array<string | number>>): Buffer {
  const headerRow = `<Row>${headers.map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`).join('')}</Row>`;
  const bodyRows = rows
    .map(
      (r) =>
        `<Row>${r
          .map((cell) => {
            const isNum = typeof cell === 'number' && Number.isFinite(cell);
            return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(String(cell))}</Data></Cell>`;
          })
          .join('')}</Row>`,
    )
    .join('');

  const xml =
    `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>` +
    `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">` +
    `<Worksheet ss:Name="${escapeXml(sheetName.slice(0, 31))}"><Table>${headerRow}${bodyRows}</Table></Worksheet></Workbook>`;
  return Buffer.from(xml, 'utf-8');
}

export async function exportCityAuditLogsExcel(
  rawQuery: AuditLogQueryInput,
  scope: CityAuditScope,
) {
  const res = await listCityAuditLogs({ ...rawQuery, page: 1, limit: AUDIT_MAX_EXPORT_ROWS }, scope);
  const today = new Date().toISOString().slice(0, 10);
  const fileName = buildAuditExcelFileName('AuditLogs', today);

  await recordAuditExport({
    prefix: 'AuditLogs',
    entity_type: 'audit_log',
    raw_query: { ...rawQuery, page: 1, limit: 50, format: 'excel' },
    row_count: res.data.length,
    export_date: today,
    user: scope.user,
  });

  const buffer = buildSpreadsheetXml(
    'AuditLogs',
    ['ID', 'Date/Time', 'User Type', 'User', 'Entity Type', 'Entity', 'Action', 'IP', 'Impersonator'],
    res.data.map((r: (typeof res.data)[number]) => [
      r.id,
      r.created_at,
      r.user_type,
      r.user_name,
      r.entity_type,
      r.entity_label,
      r.action,
      r.ip_address ?? '',
      r.impersonator_name ?? '',
    ]),
  );

  return {
    fileName,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer,
  };
}

export async function exportCityLoginHistoryExcel(
  rawQuery: LoginHistoryQueryInput,
  scope: CityAuditScope,
) {
  const res = await listCityLoginHistory({ ...rawQuery, page: 1, limit: AUDIT_MAX_EXPORT_ROWS }, scope);
  const today = new Date().toISOString().slice(0, 10);
  const fileName = buildAuditExcelFileName('LoginHistory', today);

  await recordAuditExport({
    prefix: 'LoginHistory',
    entity_type: 'login_history',
    raw_query: { page: 1, limit: 50, sort_by: 'created_at', sort_order: 'desc', user_type: 'user', impersonation_only: false, format: 'excel' },
    row_count: res.data.length,
    export_date: today,
    user: scope.user,
  });

  const buffer = buildSpreadsheetXml(
    'LoginHistory',
    ['ID', 'Date/Time', 'User', 'Email', 'Status', 'Failure Reason', 'IP'],
    res.data.map((r: (typeof res.data)[number]) => [
      r.id,
      r.created_at,
      r.user_name,
      r.user_email,
      r.status,
      r.failure_reason ?? '',
      r.ip_address ?? '',
    ]),
  );

  return {
    fileName,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer,
  };
}

export async function exportCityExportHistoryExcel(
  rawQuery: ReportExportHistoryQueryInput,
  scope: CityAuditScope,
) {
  const rows = await listReportExportHistory({ ...rawQuery, page: 1, limit: AUDIT_MAX_EXPORT_ROWS }, scope.user, db);
  const today = new Date().toISOString().slice(0, 10);
  const fileName = buildAuditExcelFileName('ExportHistory', today);

  await recordAuditExport({
    prefix: 'ExportHistory',
    entity_type: 'report_export_history',
    raw_query: { page: 1, limit: 50, sort_by: 'created_at', sort_order: 'desc', user_type: 'user', impersonation_only: false, format: 'excel' },
    row_count: rows.length,
    export_date: today,
    user: scope.user,
  });

  const buffer = buildSpreadsheetXml(
    'ExportHistory',
    ['ID', 'Date/Time', 'Report Code', 'Format', 'Rows', 'File Name', 'Status'],
    rows.map((r) => [
      Number(r.id),
      toIso(r.created_at),
      String(r.report_code),
      String(r.export_format),
      Number(r.row_count ?? 0),
      String(r.file_name),
      String(r.status),
    ]),
  );

  return {
    fileName,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer,
  };
}
