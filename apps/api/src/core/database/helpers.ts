import type { Knex } from 'knex';
import { DEFAULT_PAGINATION, type SortDirection } from '@real-estate/shared';
import { db } from './client.js';

/**
 * Executes a callback inside a PostgreSQL transaction.
 * Automatically commits on resolve and rolls back on throw.
 */
export async function withTransaction<T>(
  callback: (trx: Knex.Transaction) => Promise<T>,
  existingTrx?: Knex.Transaction,
): Promise<T> {
  if (existingTrx) {
    return callback(existingTrx);
  }
  return db.transaction(callback);
}

/**
 * Applies offset/limit pagination to a Knex query builder.
 */
export function paginationHelper<TRecord extends object, TResult>(
  query: Knex.QueryBuilder<TRecord, TResult>,
  params: { page?: number; limit?: number },
): {
  query: Knex.QueryBuilder<TRecord, TResult>;
  page: number;
  limit: number;
  offset: number;
} {
  const page = Math.max(1, params.page ?? DEFAULT_PAGINATION.PAGE);
  const limit = Math.min(
    DEFAULT_PAGINATION.MAX_LIMIT,
    Math.max(1, params.limit ?? DEFAULT_PAGINATION.LIMIT),
  );
  const offset = (page - 1) * limit;

  return {
    query: query.limit(limit).offset(offset),
    page,
    limit,
    offset,
  };
}

export interface FilterConfig {
  /** Allowed exact-match column filters (column name must be explicitly allowlisted). */
  exact?: Record<string, unknown>;
  /** Optional case-insensitive ILIKE search across allowlisted columns. */
  search?: {
    term?: string;
    columns: readonly string[];
  };
  /** Optional date range filter on an allowlisted column. */
  dateRange?: {
    column: string;
    from?: Date | string;
    to?: Date | string;
  };
}

/**
 * Applies allowlisted equality, search, and date-range filters to a Knex query builder.
 */
export function queryFilterHelper<TRecord extends object, TResult>(
  query: Knex.QueryBuilder<TRecord, TResult>,
  config: FilterConfig,
  allowedColumns: readonly string[],
): Knex.QueryBuilder<TRecord, TResult> {
  const allowedSet = new Set(allowedColumns);

  if (config.exact) {
    for (const [column, value] of Object.entries(config.exact)) {
      if (value === undefined || value === null || value === '') continue;
      if (!allowedSet.has(column)) continue;
      query.where(column, value as Knex.Value);
    }
  }

  if (config.search?.term?.trim() && config.search.columns.length > 0) {
    const safeTerm = `%${config.search.term.trim()}%`;
    const validColumns = config.search.columns.filter((col) => allowedSet.has(col));
    if (validColumns.length > 0) {
      query.where((qb) => {
        validColumns.forEach((col, index) => {
          if (index === 0) {
            qb.whereILike(col, safeTerm);
          } else {
            qb.orWhereILike(col, safeTerm);
          }
        });
      });
    }
  }

  if (config.dateRange && allowedSet.has(config.dateRange.column)) {
    if (config.dateRange.from) {
      query.where(config.dateRange.column, '>=', config.dateRange.from);
    }
    if (config.dateRange.to) {
      query.where(config.dateRange.column, '<=', config.dateRange.to);
    }
  }

  return query;
}

/**
 * Applies safe allowlisted sorting to a Knex query builder.
 */
export function sortingHelper<TRecord extends object, TResult>(
  query: Knex.QueryBuilder<TRecord, TResult>,
  params: {
    sortBy?: string;
    sortOrder?: SortDirection;
    defaultSortBy?: string;
    defaultSortOrder?: SortDirection;
    allowedColumns: readonly string[];
  },
): Knex.QueryBuilder<TRecord, TResult> {
  const allowedSet = new Set(params.allowedColumns);
  const candidate =
    params.sortBy && allowedSet.has(params.sortBy)
      ? params.sortBy
      : (params.defaultSortBy ?? 'created_at');
  const order: SortDirection =
    params.sortOrder === 'asc' || params.sortOrder === 'desc'
      ? params.sortOrder
      : (params.defaultSortOrder ?? 'desc');

  return query.orderBy(candidate, order);
}
