'use client';

import * as React from 'react';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  detectPresetFromDates,
  getCascadedProjects,
  getDateRangeForPreset,
} from '../data/mock-dashboard-data';
import type { DashboardFiltersState, DateRangePreset } from '../types';

export const DASHBOARD_FILTERS_STORAGE_KEY = 'edno_super_admin_dashboard_filters';
export const MAX_DATE_RANGE_DAYS = 730;

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateString(value: string | null): value is string {
  return typeof value === 'string' && DATE_REGEX.test(value);
}

function parseCsv(value: string | null): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function getDefaultDashboardFilters(): DashboardFiltersState {
  const { from, to } = getDateRangeForPreset('month');
  return {
    preset: 'month',
    from,
    to,
    city: [],
    builder: [],
    project: [],
    source: [],
  };
}

function parseFiltersFromSearchParams(params: URLSearchParams): DashboardFiltersState | null {
  const hasAnyParam =
    params.has('from') ||
    params.has('to') ||
    params.has('city_id') ||
    params.has('builder_id') ||
    params.has('project_id') ||
    params.has('source');

  if (!hasAnyParam) return null;

  const defaults = getDefaultDashboardFilters();
  const from = isValidDateString(params.get('from')) ? (params.get('from') as string) : defaults.from;
  const to = isValidDateString(params.get('to')) ? (params.get('to') as string) : defaults.to;
  const city = parseCsv(params.get('city_id'));
  const builder = parseCsv(params.get('builder_id'));
  const validProjectIds = new Set(getCascadedProjects(city, builder).map((p) => p.value));
  const project = parseCsv(params.get('project_id')).filter((id) => validProjectIds.has(id));
  const source = parseCsv(params.get('source'));
  const preset = detectPresetFromDates(from, to);

  return { preset, from, to, city, builder, project, source };
}

function loadFiltersFromStorage(): DashboardFiltersState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DASHBOARD_FILTERS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DashboardFiltersState>;
    const defaults = getDefaultDashboardFilters();
    const from = isValidDateString(parsed.from ?? null) ? (parsed.from as string) : defaults.from;
    const to = isValidDateString(parsed.to ?? null) ? (parsed.to as string) : defaults.to;
    const city = Array.isArray(parsed.city) ? parsed.city.map(String).filter(Boolean) : [];
    const builder = Array.isArray(parsed.builder)
      ? parsed.builder.map(String).filter(Boolean)
      : [];
    const validProjectIds = new Set(getCascadedProjects(city, builder).map((p) => p.value));
    const project = Array.isArray(parsed.project)
      ? parsed.project.map(String).filter((id) => validProjectIds.has(id))
      : [];
    const source = Array.isArray(parsed.source)
      ? parsed.source.map(String).filter(Boolean)
      : typeof parsed.source === 'string' && parsed.source
        ? [parsed.source]
        : [];
    const preset: DateRangePreset = detectPresetFromDates(from, to);

    return { preset, from, to, city, builder, project, source };
  } catch {
    return null;
  }
}

function saveFiltersToStorage(filters: DashboardFiltersState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DASHBOARD_FILTERS_STORAGE_KEY, JSON.stringify(filters));
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

function buildQueryString(filters: DashboardFiltersState): string {
  const params = new URLSearchParams();
  params.set('from', filters.from);
  params.set('to', filters.to);
  if (filters.city.length > 0) params.set('city_id', filters.city.join(','));
  if (filters.builder.length > 0) params.set('builder_id', filters.builder.join(','));
  if (filters.project.length > 0) params.set('project_id', filters.project.join(','));
  if (filters.source.length > 0) params.set('source', filters.source.join(','));
  return params.toString();
}

export function validateDateRange(from: string, to: string): string | null {
  try {
    const start = parseISO(from);
    const end = parseISO(to);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return 'Invalid date range';
    }
    if (start > end) {
      return 'Start date must be before end date';
    }
    if (differenceInCalendarDays(end, start) > MAX_DATE_RANGE_DAYS) {
      return 'Date range cannot exceed 2 years (730 days)';
    }
    return null;
  } catch {
    return 'Invalid date range';
  }
}

export function useDashboardFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [filters, setFiltersState] = React.useState<DashboardFiltersState>(() =>
    getDefaultDashboardFilters(),
  );
  const [isHydrated, setIsHydrated] = React.useState(false);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = React.useState<number>(() => Date.now());
  const refreshTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerRefreshIndicator = React.useCallback(() => {
    setIsRefreshing(true);
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
    }
    refreshTimerRef.current = setTimeout(() => {
      setIsRefreshing(false);
      setLastUpdatedAt(Date.now());
    }, 280);
  }, []);

  React.useEffect(() => {
    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
    };
  }, []);

  // Hydrate initial state: URL params take priority over localStorage; fallback to default "This Month".
  React.useEffect(() => {
    if (isHydrated) return;

    const fromUrl = parseFiltersFromSearchParams(new URLSearchParams(searchParams.toString()));
    const fromStorage = fromUrl ? null : loadFiltersFromStorage();
    const initial = fromUrl ?? fromStorage ?? getDefaultDashboardFilters();

    setFiltersState(initial);
    saveFiltersToStorage(initial);

    const nextQuery = buildQueryString(initial);
    if (searchParams.toString() !== nextQuery) {
      router.replace(`${pathname}?${nextQuery}`, { scroll: false });
    }

    setIsHydrated(true);
  }, [isHydrated, pathname, router, searchParams]);

  const commitFilters = React.useCallback(
    (next: DashboardFiltersState) => {
      const validProjectIds = new Set(
        getCascadedProjects(next.city, next.builder).map((p) => p.value),
      );
      const sanitized: DashboardFiltersState = {
        ...next,
        project: next.project.filter((id) => validProjectIds.has(id)),
      };

      setFiltersState(sanitized);
      saveFiltersToStorage(sanitized);

      const query = buildQueryString(sanitized);
      router.replace(`${pathname}?${query}`, { scroll: false });
      triggerRefreshIndicator();
    },
    [pathname, router, triggerRefreshIndicator],
  );

  const updateFilters = React.useCallback(
    (patch: Partial<DashboardFiltersState>) => {
      commitFilters({ ...filters, ...patch });
    },
    [commitFilters, filters],
  );

  const selectPreset = React.useCallback(
    (preset: Exclude<DateRangePreset, 'custom'>) => {
      const { from, to } = getDateRangeForPreset(preset);
      commitFilters({ ...filters, preset, from, to });
    },
    [commitFilters, filters],
  );

  const setCustomDateRange = React.useCallback(
    (from: string, to: string): string | null => {
      const error = validateDateRange(from, to);
      if (error) return error;
      commitFilters({
        ...filters,
        preset: detectPresetFromDates(from, to),
        from,
        to,
      });
      return null;
    },
    [commitFilters, filters],
  );

  const manualRefresh = React.useCallback(() => {
    triggerRefreshIndicator();
  }, [triggerRefreshIndicator]);

  const resetFilters = React.useCallback(() => {
    commitFilters(getDefaultDashboardFilters());
  }, [commitFilters]);

  return {
    filters,
    isHydrated,
    isRefreshing,
    lastUpdatedAt,
    updateFilters,
    selectPreset,
    setCustomDateRange,
    manualRefresh,
    resetFilters,
  };
}
