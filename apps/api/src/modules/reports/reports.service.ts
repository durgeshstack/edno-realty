import type { Knex } from 'knex';
import {
  MAX_EXPORT_ROWS,
  buildExportFileName,
  canAccessReport,
  getGroupedCatalogForUser,
  getReportByCode,
  type ReportAccessUser,
  type ReportCode,
  type ReportExportFormat,
} from '@real-estate/shared';
import {
  createSavedReportFilterSchema,
  reportExportHistoryQuerySchema,
  reportExportQuerySchema,
  reportQuerySchema,
  updateSavedReportFilterSchema,
  type CreateSavedReportFilterInput,
  type ReportExportHistoryQueryInput,
  type ReportQueryInput,
  type UpdateSavedReportFilterInput,
} from '@real-estate/validation';
import { withTransaction } from '../../core/database/index.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';

export interface ScopedReportUser extends ReportAccessUser {
  id: number;
  city_id?: number | null;
  partner_id?: number | null;
  builder_id?: number | null;
}

interface DbSavedFilterRow {
  id: number;
  user_id: number;
  report_code: ReportCode;
  filter_name: string;
  filter_config: Record<string, unknown> | string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

interface DbExportHistoryRow {
  id: number;
  report_code: ReportCode;
  user_id: number;
  export_format: ReportExportFormat;
  filters: Record<string, unknown> | string;
  row_count: number;
  file_name: string;
  file_size_bytes: number | null;
  status: 'pending' | 'completed' | 'failed';
  created_at: string;
}

/**
 * Role-filtered catalog endpoint helper (no view audit logging per BR / §11).
 */
export function getReportCatalogForUser(user: ReportAccessUser, search?: string) {
  return {
    categories: getGroupedCatalogForUser({ user, search }),
  };
}

/**
 * Enforces RBAC (`report.<code>.view`), date range <= 2 years, allowlisted sort_by,
 * and automatic data-isolation scoping (BR-24 City Admin, BR-25 Partner, BR-26 Builder).
 */
export function validateAndScopeReportQuery(
  reportCodeRaw: string,
  rawQuery: ReportQueryInput,
  user: ScopedReportUser,
) {
  const def = getReportByCode(reportCodeRaw);
  if (!def) {
    throw new NotFoundError(`Report '${reportCodeRaw}' does not exist.`);
  }
  if (!canAccessReport(def.code, user)) {
    throw new ForbiddenError(`You do not have permission to access ${def.name}.`);
  }

  const parsed = reportQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid report query parameters.',
      parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    );
  }
  const q = parsed.data;

  // BR-19: restrict sort_by strictly to allowlisted columns
  const safeSortBy =
    q.sort_by && def.sortable_columns.includes(q.sort_by) ? q.sort_by : def.default_sort_by;

  // Automatic data isolation per role (cannot be bypassed by query string)
  const scopedCityIds =
    user.role === 'city_admin' && user.city_id ? [user.city_id] : q.city_id;
  const scopedPartnerIds =
    user.role === 'partner' && user.partner_id ? [user.partner_id] : q.partner_id;
  const scopedBuilderIds =
    user.role === 'builder' && user.builder_id ? [user.builder_id] : q.builder_id;

  return {
    report: def,
    filters: {
      ...q,
      city_id: scopedCityIds,
      partner_id: scopedPartnerIds,
      builder_id: scopedBuilderIds,
      sort_by: safeSortBy,
    },
  };
}

/**
 * Saved Report Filters CRUD (enforces unique name + single default per user/report + audit logs).
 */
export async function listSavedReportFilters(
  userId: number,
  reportCode: string | undefined,
  trx: Knex | Knex.Transaction,
) {
  let query = trx<DbSavedFilterRow>('saved_report_filters')
    .where({ user_id: userId })
    .orderBy('is_default', 'desc')
    .orderBy('created_at', 'desc');
  if (reportCode) {
    const def = getReportByCode(reportCode);
    if (!def) {
      throw new NotFoundError(`Report '${reportCode}' does not exist.`);
    }
    query = query.andWhere({ report_code: def.code });
  }
  return query;
}

export async function createSavedReportFilterTransactional(
  user: ScopedReportUser,
  rawInput: CreateSavedReportFilterInput,
  existingTrx?: Knex.Transaction,
): Promise<{ id: number; filter_name: string; is_default: boolean }> {
  const parsed = createSavedReportFilterSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid filter preset payload.');
  }
  const input = parsed.data;
  if (!canAccessReport(input.report_code, user)) {
    throw new ForbiddenError('You do not have access to save filters for this report.');
  }

  return withTransaction(async (trx) => {
    const duplicate = await trx<DbSavedFilterRow>('saved_report_filters')
      .where({
        user_id: user.id,
        report_code: input.report_code,
        filter_name: input.filter_name,
      })
      .first();
    if (duplicate) {
      throw new ConflictError(
        `A saved filter named '${input.filter_name}' already exists for this report.`,
        'DUPLICATE_FILTER_NAME',
      );
    }

    if (input.is_default) {
      await trx('saved_report_filters')
        .where({ user_id: user.id, report_code: input.report_code, is_default: true })
        .update({ is_default: false, updated_at: trx.fn.now() });
    }

    const [created] = await trx<DbSavedFilterRow>('saved_report_filters')
      .insert({
        user_id: user.id,
        report_code: input.report_code,
        filter_name: input.filter_name,
        filter_config: JSON.stringify(input.filter_config),
        is_default: input.is_default,
      })
      .returning(['id', 'filter_name', 'is_default']);

    await trx('audit_logs').insert({
      user_type: 'user',
      user_id: user.id,
      entity_type: 'saved_filter',
      entity_id: Number(created!.id),
      action: 'create',
      old_value: null,
      new_value: JSON.stringify({
        report_code: input.report_code,
        filter_name: input.filter_name,
        is_default: input.is_default,
      }),
    });

    return {
      id: Number(created!.id),
      filter_name: created!.filter_name,
      is_default: Boolean(created!.is_default),
    };
  }, existingTrx);
}

export async function updateSavedReportFilterTransactional(
  user: ScopedReportUser,
  filterId: number,
  rawInput: UpdateSavedReportFilterInput,
  existingTrx?: Knex.Transaction,
): Promise<void> {
  const parsed = updateSavedReportFilterSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid filter update payload.');
  }
  const input = parsed.data;

  await withTransaction(async (trx) => {
    const existing = await trx<DbSavedFilterRow>('saved_report_filters')
      .where({ id: filterId })
      .first();
    if (!existing) throw new NotFoundError('Saved filter not found.');
    if (Number(existing.user_id) !== user.id) {
      throw new ForbiddenError('You can only edit your own saved filters.');
    }

    if (input.is_default) {
      await trx('saved_report_filters')
        .where({ user_id: user.id, report_code: existing.report_code, is_default: true })
        .update({ is_default: false, updated_at: trx.fn.now() });
    }

    await trx('saved_report_filters')
      .where({ id: filterId })
      .update({
        ...(input.filter_name !== undefined ? { filter_name: input.filter_name } : {}),
        ...(input.filter_config !== undefined
          ? { filter_config: JSON.stringify(input.filter_config) }
          : {}),
        ...(input.is_default !== undefined ? { is_default: input.is_default } : {}),
        updated_at: trx.fn.now(),
      });

    await trx('audit_logs').insert({
      user_type: 'user',
      user_id: user.id,
      entity_type: 'saved_filter',
      entity_id: filterId,
      action: 'update',
      old_value: JSON.stringify({
        filter_name: existing.filter_name,
        is_default: existing.is_default,
      }),
      new_value: JSON.stringify(input),
    });
  }, existingTrx);
}

export async function deleteSavedReportFilterTransactional(
  user: ScopedReportUser,
  filterId: number,
  existingTrx?: Knex.Transaction,
): Promise<void> {
  await withTransaction(async (trx) => {
    const existing = await trx<DbSavedFilterRow>('saved_report_filters')
      .where({ id: filterId })
      .first();
    if (!existing) throw new NotFoundError('Saved filter not found.');
    if (Number(existing.user_id) !== user.id) {
      throw new ForbiddenError('You can only delete your own saved filters.');
    }

    await trx('saved_report_filters').where({ id: filterId }).delete();
    await trx('audit_logs').insert({
      user_type: 'user',
      user_id: user.id,
      entity_type: 'saved_filter',
      entity_id: filterId,
      action: 'delete',
      old_value: JSON.stringify({
        report_code: existing.report_code,
        filter_name: existing.filter_name,
      }),
      new_value: null,
    });
  }, existingTrx);
}

/**
 * Records a PDF/Excel export in both report_export_history and audit_logs atomically.
 * Enforces BR-4 (100,000 row limit) and rejects CSV (Q4a).
 */
export async function recordReportExportTransactional(
  params: {
    report_code: string;
    raw_query: ReportQueryInput & { format: string };
    row_count: number;
    file_size_bytes: number | null;
    export_date: string;
    user: ScopedReportUser;
  },
  existingTrx?: Knex.Transaction,
): Promise<{
  id: number;
  file_name: string;
  export_format: ReportExportFormat;
  row_count: number;
}> {
  const { report, filters } = validateAndScopeReportQuery(
    params.report_code,
    params.raw_query,
    params.user,
  );
  if (report.linked) {
    throw new ValidationError('Linked financial reports must be exported from the Finance module.');
  }

  const formatParsed = reportExportQuerySchema.safeParse(params.raw_query);
  if (!formatParsed.success) {
    throw new ValidationError(
      formatParsed.error.issues[0]?.message ?? 'Only PDF and Excel exports are supported.',
    );
  }
  if (params.row_count > MAX_EXPORT_ROWS) {
    throw new ValidationError(
      `Export limit exceeded (max ${MAX_EXPORT_ROWS.toLocaleString('en-IN')} rows). Narrow filters.`,
    );
  }

  const format = formatParsed.data.format;
  const fileName = buildExportFileName(report.name, params.export_date, format);

  return withTransaction(async (trx) => {
    const [created] = await trx<DbExportHistoryRow>('report_export_history')
      .insert({
        report_code: report.code,
        user_id: params.user.id,
        export_format: format,
        filters: JSON.stringify(filters),
        row_count: params.row_count,
        file_name: fileName,
        file_size_bytes: params.file_size_bytes,
        status: 'completed',
      })
      .returning(['id', 'file_name', 'export_format', 'row_count']);

    await trx('audit_logs').insert({
      user_type: 'user',
      user_id: params.user.id,
      entity_type: 'report_export',
      entity_id: Number(created!.id),
      action: 'export',
      old_value: null,
      new_value: JSON.stringify({
        report_code: report.code,
        format,
        row_count: params.row_count,
        file_name: fileName,
        filters,
      }),
    });

    return {
      id: Number(created!.id),
      file_name: created!.file_name,
      export_format: created!.export_format,
      row_count: Number(created!.row_count),
    };
  }, existingTrx);
}

/**
 * RBAC-scoped Export History query (BR-17: Super Admin all, City Admin own city, others own only).
 */
export async function listReportExportHistory(
  rawQuery: ReportExportHistoryQueryInput,
  user: ScopedReportUser,
  trx: Knex | Knex.Transaction,
) {
  const parsed = reportExportHistoryQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid history filters.');
  }
  const q = parsed.data;
  const offset = (q.page - 1) * q.limit;

  let query = trx<DbExportHistoryRow>('report_export_history')
    .orderBy('created_at', 'desc')
    .limit(q.limit)
    .offset(offset);

  if (user.role === 'super_admin') {
    if (q.user_id) query = query.where({ user_id: q.user_id });
  } else if (user.role === 'city_admin' && user.city_id) {
    // Scoped via city users subquery in PostgreSQL
    query = query.whereIn(
      'user_id',
      trx('users').select('id').where({ city_id: user.city_id }),
    );
  } else {
    query = query.where({ user_id: user.id });
  }

  if (q.report_code) query = query.andWhere({ report_code: q.report_code });
  if (q.format !== 'all') query = query.andWhere({ export_format: q.format });
  if (q.date_from) query = query.andWhere('created_at', '>=', `${q.date_from}T00:00:00Z`);
  if (q.date_to) query = query.andWhere('created_at', '<=', `${q.date_to}T23:59:59Z`);

  return query;
}
