import type { Knex } from 'knex';
import {
  AUDIT_ACCOUNTANT_ENTITY_TYPES,
  AUDIT_MAX_EXPORT_ROWS,
  ENTITY_TRAIL_MAX_ENTRIES,
  buildAuditExcelFileName,
  buildAuditSummary,
  computeAuditDiff,
  maskSensitiveData,
  resolveAuditReadScope,
  type AuditUserType,
} from '@real-estate/shared';
import {
  auditExportQuerySchema,
  auditLogQuerySchema,
  logAuditInputSchema,
  loginHistoryQuerySchema,
  type AuditLogQueryInput,
  type LogAuditInput,
  type LoginHistoryQueryInput,
} from '@real-estate/validation';
import { db } from '../../core/database/index.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../core/errors/index.js';

export interface ScopedAuditUser {
  id: number;
  role: string;
  city_id?: number | null;
  permissions?: readonly string[];
}

export interface AuditLogRow {
  id: number;
  user_type: AuditUserType;
  user_id: number | null;
  entity_type: string;
  entity_id: number;
  entity_label: string | null;
  city_id: number | null;
  action: string;
  old_value: Record<string, unknown> | string | null;
  new_value: Record<string, unknown> | string | null;
  ip_address: string | null;
  user_agent: string | null;
  impersonator_id: number | null;
  created_at: string;
}

export interface LoginHistoryRow {
  id: number;
  user_type: Exclude<AuditUserType, 'system'>;
  user_id: number;
  ip_address: string | null;
  user_agent: string | null;
  status: 'success' | 'failed';
  failure_reason: string | null;
  created_at: string;
}

export interface AuditRequestLike {
  ip?: string;
  headers?: Record<string, string | string[] | undefined>;
  user?: { id?: number; user_type?: AuditUserType };
  impersonatorId?: number | null;
}

function parseJsonObject(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null;
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Extracts standard request metadata (IP, User-Agent, actor, impersonator) for logAudit().
 */
export function extractAuditContext(req: AuditRequestLike): Partial<LogAuditInput> {
  const ua = req.headers?.['user-agent'];
  return {
    ip_address: req.ip ?? null,
    user_agent: typeof ua === 'string' ? ua.slice(0, 500) : null,
    user_type: req.user?.user_type ?? 'user',
    user_id: req.user?.id ?? null,
    impersonator_id: req.impersonatorId ?? null,
  };
}

/**
 * Centralized Phase 1 audit logger (BR-2, BR-4, BR-21).
 * - Masks sensitive fields recursively BEFORE storage.
 * - Never breaks the caller's main transaction flow if logging fails.
 */
async function resolveAuditEntityCityId(
  entityType: string,
  entityId: number,
  dbOrTrx: Knex | Knex.Transaction,
): Promise<number | null> {
  try {
    switch (entityType) {
      case 'lead': {
        const r = await dbOrTrx('leads').select('city_id').where({ id: entityId }).first();
        return r?.city_id ? Number(r.city_id) : null;
      }
      case 'customer': {
        const r = await dbOrTrx('customers').select('city_id').where({ id: entityId }).first();
        return r?.city_id ? Number(r.city_id) : null;
      }
      case 'booking': {
        const r = await dbOrTrx('bookings as b')
          .join('projects as p', 'p.id', 'b.project_id')
          .select('p.city_id')
          .where('b.id', entityId)
          .first();
        return r?.city_id ? Number(r.city_id) : null;
      }
      case 'project': {
        const r = await dbOrTrx('projects').select('city_id').where({ id: entityId }).first();
        return r?.city_id ? Number(r.city_id) : null;
      }
      case 'unit': {
        const r = await dbOrTrx('units as u')
          .join('projects as p', 'p.id', 'u.project_id')
          .select('p.city_id')
          .where('u.id', entityId)
          .first();
        return r?.city_id ? Number(r.city_id) : null;
      }
      case 'site_visit': {
        const r = await dbOrTrx('site_visits as sv')
          .join('projects as p', 'p.id', 'sv.project_id')
          .select('p.city_id')
          .where('sv.id', entityId)
          .first();
        return r?.city_id ? Number(r.city_id) : null;
      }
      case 'user': {
        const r = await dbOrTrx('users').select('city_id').where({ id: entityId }).first();
        return r?.city_id ? Number(r.city_id) : null;
      }
      case 'partner': {
        const r = await dbOrTrx('partners').select('city_id').where({ id: entityId }).first();
        return r?.city_id ? Number(r.city_id) : null;
      }
      case 'city':
        return entityId;
      default:
        return null;
    }
  } catch {
    return null;
  }
}

export async function logAudit(
  rawParams: LogAuditInput,
  dbOrTrx: Knex | Knex.Transaction = db,
  onError?: (err: unknown) => void,
): Promise<boolean> {
  try {
    const parsed = logAuditInputSchema.safeParse(rawParams);
    if (!parsed.success) {
      onError?.(new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid audit payload.'));
      return false;
    }
    const p = parsed.data;
    const maskedOld = p.old_value ? (maskSensitiveData(p.old_value) as Record<string, unknown>) : null;
    const maskedNew = p.new_value ? (maskSensitiveData(p.new_value) as Record<string, unknown>) : null;
    const resolvedCityId =
      p.city_id ?? (await resolveAuditEntityCityId(p.entity_type, p.entity_id, dbOrTrx));

    await dbOrTrx('audit_logs').insert({
      user_type: p.user_type,
      user_id: p.user_id ?? null,
      entity_type: p.entity_type,
      entity_id: p.entity_id,
      entity_label: p.entity_label ?? null,
      city_id: resolvedCityId,
      action: p.action,
      old_value: maskedOld ? JSON.stringify(maskedOld) : null,
      new_value: maskedNew ? JSON.stringify(maskedNew) : null,
      ip_address: p.ip_address ?? null,
      user_agent: p.user_agent ?? null,
      impersonator_id: p.impersonator_id ?? null,
    });
    return true;
  } catch (error) {
    // BR-21: Audit log failure must not crash the primary business action.
    onError?.(error);
    return false;
  }
}

/**
 * Q1a / BR-20: Dedicated helper for sensitive read logging (KYC docs + bank details view).
 */
export async function logSensitiveRead(
  params: {
    entity_type: 'partner' | 'builder';
    entity_id: number;
    entity_label?: string | null;
    city_id?: number | null;
    action: 'kyc_viewed' | 'bank_details_viewed';
    actor_user_id: number;
    ip_address?: string | null;
    user_agent?: string | null;
    impersonator_id?: number | null;
  },
  dbOrTrx: Knex | Knex.Transaction = db,
): Promise<boolean> {
  return logAudit(
    {
      user_type: 'user',
      user_id: params.actor_user_id,
      entity_type: params.entity_type,
      entity_id: params.entity_id,
      entity_label: params.entity_label ?? null,
      city_id: params.city_id ?? null,
      action: params.action,
      old_value: null,
      new_value: { accessed_section: params.action },
      ip_address: params.ip_address ?? null,
      user_agent: params.user_agent ?? null,
      impersonator_id: params.impersonator_id ?? null,
    },
    dbOrTrx,
  );
}

function assertAuditReadAccess(user: ScopedAuditUser) {
  const scope = resolveAuditReadScope(user);
  if (scope === 'none') {
    throw new ForbiddenError("You don't have access to this audit log.");
  }
  return scope;
}

/**
 * Role-scoped paginated Audit Logs list (50/page default, newest first).
 */
export async function listAuditLogs(
  rawQuery: AuditLogQueryInput,
  user: ScopedAuditUser,
  dbOrTrx: Knex | Knex.Transaction = db,
) {
  const scope = assertAuditReadAccess(user);
  const parsed = auditLogQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid audit log filters.');
  }
  const q = parsed.data;
  const offset = (q.page - 1) * q.limit;

  let query = dbOrTrx<AuditLogRow>('audit_logs')
    .orderBy(q.sort_by, q.sort_order)
    .limit(q.limit)
    .offset(offset);

  // Role scoping (BR-11 City Admin, BR-12 Accountant)
  if (scope === 'city' && user.city_id) {
    query = query.where({ city_id: user.city_id });
  } else if (scope === 'finance') {
    query = query.whereIn('entity_type', [...AUDIT_ACCOUNTANT_ENTITY_TYPES]);
  }

  if (q.user_type !== 'all') query = query.andWhere({ user_type: q.user_type });
  if (q.user_id) query = query.andWhere({ user_id: q.user_id });
  if (q.entity_type) query = query.andWhere({ entity_type: q.entity_type });
  if (q.entity_id) query = query.andWhere({ entity_id: q.entity_id });
  if (q.action) query = query.andWhere({ action: q.action });
  if (q.ip_address) query = query.andWhere({ ip_address: q.ip_address });
  if (q.impersonation_only) query = query.whereNotNull('impersonator_id');
  if (q.date_from) query = query.andWhere('created_at', '>=', `${q.date_from}T00:00:00Z`);
  if (q.date_to) query = query.andWhere('created_at', '<=', `${q.date_to}T23:59:59Z`);
  if (q.search) {
    const safeTerm = `%${q.search}%`;
    query = query.andWhere((qb) => {
      qb.whereILike('entity_label', safeTerm).orWhereILike('entity_type', safeTerm);
      if (/^\d+$/.test(q.search!)) {
        qb.orWhere('entity_id', Number(q.search!));
      }
    });
  }

  return query;
}

/**
 * Audit Log detail with server-computed field-by-field diff and masked values.
 */
export async function getAuditLogDetail(
  auditId: number,
  user: ScopedAuditUser,
  dbOrTrx: Knex | Knex.Transaction = db,
) {
  const scope = assertAuditReadAccess(user);
  const row = await dbOrTrx<AuditLogRow>('audit_logs').where({ id: auditId }).first();
  if (!row) throw new NotFoundError('Audit log entry not found.');

  if (scope === 'city' && user.city_id && row.city_id !== user.city_id) {
    throw new ForbiddenError("You don't have access to this audit log.");
  }
  if (
    scope === 'finance' &&
    !(AUDIT_ACCOUNTANT_ENTITY_TYPES as readonly string[]).includes(row.entity_type)
  ) {
    throw new ForbiddenError("You don't have access to this audit log.");
  }

  const oldVal = parseJsonObject(row.old_value);
  const newVal = parseJsonObject(row.new_value);
  const maskedOld = oldVal ? (maskSensitiveData(oldVal) as Record<string, unknown>) : null;
  const maskedNew = newVal ? (maskSensitiveData(newVal) as Record<string, unknown>) : null;

  return {
    ...row,
    old_value: maskedOld,
    new_value: maskedNew,
    diff: computeAuditDiff(maskedOld, maskedNew),
  };
}

/**
 * Entity Trail (BR-18 chronological oldest -> newest, BR-19 max 100 entries).
 */
export async function getEntityAuditTrail(
  entityType: string,
  entityId: number,
  user: ScopedAuditUser,
  dbOrTrx: Knex | Knex.Transaction = db,
) {
  const scope = assertAuditReadAccess(user);
  if (
    scope === 'finance' &&
    !(AUDIT_ACCOUNTANT_ENTITY_TYPES as readonly string[]).includes(entityType)
  ) {
    throw new ForbiddenError("You don't have access to this entity trail.");
  }

  let query = dbOrTrx<AuditLogRow>('audit_logs')
    .where({ entity_type: entityType, entity_id: entityId })
    .orderBy('created_at', 'asc')
    .limit(ENTITY_TRAIL_MAX_ENTRIES);

  if (scope === 'city' && user.city_id) {
    query = query.andWhere({ city_id: user.city_id });
  }

  const rows = await query;
  return {
    entity_type: entityType,
    entity_id: entityId,
    total_actions: rows.length,
    entries: rows.map((row) => ({
      ...row,
      summary: buildAuditSummary({
        action: row.action,
        entity_type: row.entity_type,
        old_value: parseJsonObject(row.old_value),
        new_value: parseJsonObject(row.new_value),
        impersonator_id: row.impersonator_id,
      }),
    })),
  };
}

/**
 * User Trail (paginated, newest first).
 */
export async function getUserAuditTrail(
  userType: AuditUserType,
  targetUserId: number,
  rawQuery: AuditLogQueryInput,
  user: ScopedAuditUser,
  dbOrTrx: Knex | Knex.Transaction = db,
) {
  return listAuditLogs(
    { ...rawQuery, user_type: userType, user_id: targetUserId },
    user,
    dbOrTrx,
  );
}

/**
 * Login History list (Super Admin sees all; others see own records only).
 */
export async function listLoginHistory(
  rawQuery: LoginHistoryQueryInput,
  user: ScopedAuditUser,
  dbOrTrx: Knex | Knex.Transaction = db,
) {
  const parsed = loginHistoryQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid login history filters.');
  }
  const q = parsed.data;
  const offset = (q.page - 1) * q.limit;

  let query = dbOrTrx<LoginHistoryRow>('login_history')
    .orderBy('created_at', 'desc')
    .limit(q.limit)
    .offset(offset);

  if (user.role === 'super_admin') {
    if (q.user_id) query = query.where({ user_id: q.user_id });
  } else if (user.role === 'city_admin' && user.city_id) {
    query = query
      .where({ user_type: 'user' })
      .whereIn('user_id', dbOrTrx('users').select('id').where({ city_id: user.city_id }));
    if (q.user_id) query = query.andWhere({ user_id: q.user_id });
  } else {
    query = query.where({ user_id: user.id });
  }

  if (q.user_type !== 'all') query = query.andWhere({ user_type: q.user_type });
  if (q.status !== 'all') query = query.andWhere({ status: q.status });
  if (q.failure_reason) query = query.andWhere({ failure_reason: q.failure_reason });
  if (q.date_from) query = query.andWhere('created_at', '>=', `${q.date_from}T00:00:00Z`);
  if (q.date_to) query = query.andWhere('created_at', '<=', `${q.date_to}T23:59:59Z`);

  return query;
}

/**
 * Phase 1 Excel-only export logger for Audit Logs, Login History, and Export History.
 */
export async function recordAuditExport(
  params: {
    prefix: 'AuditLogs' | 'LoginHistory' | 'ExportHistory';
    entity_type: 'audit_log' | 'login_history' | 'report_export_history';
    raw_query: AuditLogQueryInput & { format?: string };
    row_count: number;
    export_date: string;
    user: ScopedAuditUser;
  },
  dbOrTrx: Knex | Knex.Transaction = db,
): Promise<{ file_name: string; row_count: number }> {
  assertAuditReadAccess(params.user);
  if (params.user.permissions && !params.user.permissions.includes('audit.export')) {
    throw new ForbiddenError('Missing audit.export permission.');
  }

  const parsed = auditExportQuerySchema.safeParse(params.raw_query);
  if (!parsed.success) {
    throw new ValidationError('Only Excel exports are supported in Phase 1.');
  }
  if (params.row_count > AUDIT_MAX_EXPORT_ROWS) {
    throw new ValidationError(
      `Export limit exceeded (max ${AUDIT_MAX_EXPORT_ROWS.toLocaleString('en-IN')} rows).`,
    );
  }

  const fileName = buildAuditExcelFileName(params.prefix, params.export_date);
  await dbOrTrx('report_export_history').insert({
    report_code: params.entity_type.toUpperCase(),
    user_id: params.user.id,
    export_format: 'excel',
    filters: JSON.stringify(parsed.data),
    row_count: params.row_count,
    file_name: fileName,
    status: 'completed',
  });

  await logAudit(
    {
      user_type: 'user',
      user_id: params.user.id,
      entity_type: params.entity_type,
      entity_id: 0,
      action: 'export',
      new_value: { file_name: fileName, row_count: params.row_count, format: 'excel' },
    },
    dbOrTrx,
  );

  return { file_name: fileName, row_count: params.row_count };
}
