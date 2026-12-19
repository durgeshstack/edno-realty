'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ZodType } from 'zod';
import { DEFAULT_PAGINATION, type SortDirection } from '@real-estate/shared';

/**
 * Low-level URL query parameter state synchronizer with Zod validation support.
 */
export function useUrlState() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const setParams = React.useCallback(
    (updates: Record<string, string | number | boolean | null | undefined>, replace = true) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === undefined || value === '') {
          next.delete(key);
        } else {
          next.set(key, String(value));
        }
      }
      const query = next.toString();
      const target = query ? `${pathname}?${query}` : pathname;
      if (replace) {
        router.replace(target, { scroll: false });
      } else {
        router.push(target, { scroll: false });
      }
    },
    [pathname, router, searchParams],
  );

  const getParam = React.useCallback(
    (key: string): string | null => searchParams.get(key),
    [searchParams],
  );

  return { searchParams, getParam, setParams };
}

export function useUrlSearch(paramKey = 'search') {
  const { getParam, setParams } = useUrlState();
  const search = getParam(paramKey) ?? '';

  const setSearch = React.useCallback(
    (value: string) => {
      setParams({ [paramKey]: value || null, page: 1 });
    },
    [paramKey, setParams],
  );

  return { search, setSearch };
}

export function useUrlPagination(defaultLimit: number = DEFAULT_PAGINATION.LIMIT) {
  const { getParam, setParams } = useUrlState();
  const page = Math.max(1, Number(getParam('page') ?? DEFAULT_PAGINATION.PAGE) || 1);
  const limit = Math.min(
    DEFAULT_PAGINATION.MAX_LIMIT,
    Math.max(1, Number(getParam('limit') ?? defaultLimit) || defaultLimit),
  );

  const setPage = React.useCallback(
    (nextPage: number) => setParams({ page: nextPage }),
    [setParams],
  );
  const setLimit = React.useCallback(
    (nextLimit: number) => setParams({ limit: nextLimit, page: 1 }),
    [setParams],
  );

  return { page, limit, setPage, setLimit };
}

export function useUrlSort(defaultSortBy = 'created_at', defaultSortOrder: SortDirection = 'desc') {
  const { getParam, setParams } = useUrlState();
  const sortBy = getParam('sortBy') ?? defaultSortBy;
  const rawOrder = getParam('sortOrder');
  const sortOrder: SortDirection =
    rawOrder === 'asc' || rawOrder === 'desc' ? rawOrder : defaultSortOrder;

  const setSort = React.useCallback(
    (columnKey: string) => {
      const nextOrder: SortDirection = sortBy === columnKey && sortOrder === 'asc' ? 'desc' : 'asc';
      setParams({ sortBy: columnKey, sortOrder: nextOrder, page: 1 });
    },
    [setParams, sortBy, sortOrder],
  );

  return { sortBy, sortOrder, setSort };
}

export function useUrlFilters<TFilters extends Record<string, unknown>>(
  schema: ZodType<TFilters>,
  defaults: TFilters,
) {
  const { searchParams, setParams } = useUrlState();

  const filters = React.useMemo<TFilters>(() => {
    const raw: Record<string, string> = {};
    searchParams.forEach((value, key) => {
      raw[key] = value;
    });
    const parsed = schema.safeParse({ ...defaults, ...raw });
    return parsed.success ? parsed.data : defaults;
  }, [defaults, schema, searchParams]);

  const setFilters = React.useCallback(
    (updates: Partial<TFilters>) => {
      setParams({
        ...(updates as Record<string, string | number | boolean | null | undefined>),
        page: 1,
      });
    },
    [setParams],
  );

  const resetFilters = React.useCallback(() => {
    const cleared: Record<string, null> = {};
    for (const key of Object.keys(defaults)) {
      cleared[key] = null;
    }
    setParams({ ...cleared, page: 1 });
  }, [defaults, setParams]);

  return { filters, setFilters, resetFilters };
}
