'use client';

import * as React from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError } from '@/lib/api-client';
import { buildDashboardApiParams, dashboardApi } from '../api/dashboard-api';
import type { DashboardFiltersState } from '../types';
import { STATIC_DASHBOARD_FILTER_OPTIONS } from '../utils/dashboard-utils';

export function getDashboardErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.status === 401) {
      return 'Your session has expired. Please sign in to load live dashboard data.';
    }
    if (error.status === 403) {
      return 'You do not have permission to view the Super Admin dashboard.';
    }
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'Failed to load dashboard data. Please try again.';
}

export function isUnauthorizedError(error: unknown): boolean {
  return error instanceof ApiClientError && error.status === 401;
}

export function useSuperAdminDashboard(filters: DashboardFiltersState, enabled = true) {
  const queryClient = useQueryClient();
  const bypassCacheRef = React.useRef(false);
  const [lastUpdatedAt, setLastUpdatedAt] = React.useState<number>(() => Date.now());
  const [isManualRefreshing, setIsManualRefreshing] = React.useState(false);

  const filterKey = React.useMemo(
    () => ({
      from: filters.from,
      to: filters.to,
      city: [...filters.city].sort().join(','),
      builder: [...filters.builder].sort().join(','),
      project: [...filters.project].sort().join(','),
      source: [...filters.source].sort().join(','),
    }),
    [filters.builder, filters.city, filters.from, filters.project, filters.source, filters.to],
  );

  const getParams = React.useCallback(
    () => buildDashboardApiParams(filters, { bypassCache: bypassCacheRef.current }),
    [filters],
  );

  const filterOptionsQuery = useQuery({
    queryKey: ['super-admin-dashboard', 'filter-options'],
    queryFn: () => dashboardApi.getFilterOptions(bypassCacheRef.current),
    staleTime: 60_000,
    enabled,
    retry: (failureCount, error) => !isUnauthorizedError(error) && failureCount < 1,
  });

  const retryFn = (failureCount: number, error: unknown) =>
    !isUnauthorizedError(error) && failureCount < 1;

  const [
    summaryQuery,
    leadFunnelQuery,
    commissionQuery,
    financeQuery,
    cityPerfQuery,
    topPartnersQuery,
    employeePerfQuery,
    activityFeedQuery,
    alertsQuery,
  ] = useQueries({
    queries: [
      {
        queryKey: ['super-admin-dashboard', 'summary', filterKey],
        queryFn: () => dashboardApi.getSummary(getParams()),
        staleTime: 60_000,
        enabled,
        retry: retryFn,
      },
      {
        queryKey: ['super-admin-dashboard', 'lead-funnel', filterKey],
        queryFn: () => dashboardApi.getLeadFunnel(getParams()),
        staleTime: 60_000,
        enabled,
        retry: retryFn,
      },
      {
        queryKey: ['super-admin-dashboard', 'commission', filterKey],
        queryFn: () => dashboardApi.getCommission(getParams()),
        staleTime: 60_000,
        enabled,
        retry: retryFn,
      },
      {
        queryKey: ['super-admin-dashboard', 'finance', filterKey],
        queryFn: () => dashboardApi.getFinance(getParams()),
        staleTime: 300_000,
        enabled,
        retry: retryFn,
      },
      {
        queryKey: ['super-admin-dashboard', 'city-performance', filterKey],
        queryFn: () => dashboardApi.getCityPerformance(getParams()),
        staleTime: 300_000,
        enabled,
        retry: retryFn,
      },
      {
        queryKey: ['super-admin-dashboard', 'top-partners', filterKey],
        queryFn: () => dashboardApi.getTopPartners(getParams()),
        staleTime: 300_000,
        enabled,
        retry: retryFn,
      },
      {
        queryKey: ['super-admin-dashboard', 'employee-performance', filterKey],
        queryFn: () => dashboardApi.getEmployeePerformance(getParams()),
        staleTime: 300_000,
        enabled,
        retry: retryFn,
      },
      {
        queryKey: ['super-admin-dashboard', 'activity-feed', filterKey],
        queryFn: () => dashboardApi.getActivityFeed(getParams()),
        staleTime: 30_000,
        enabled,
        retry: retryFn,
      },
      {
        queryKey: ['super-admin-dashboard', 'alerts', filterKey],
        queryFn: () => dashboardApi.getAlerts(getParams()),
        staleTime: 60_000,
        enabled,
        retry: retryFn,
      },
    ],
  });

  const allQueries = [
    filterOptionsQuery,
    summaryQuery,
    leadFunnelQuery,
    commissionQuery,
    financeQuery,
    cityPerfQuery,
    topPartnersQuery,
    employeePerfQuery,
    activityFeedQuery,
    alertsQuery,
  ];

  const isAnyFetching = allQueries.some((q) => q.isFetching);
  const hasAnySuccess = allQueries.some((q) => q.isSuccess);
  const latestDataUpdated = Math.max(...allQueries.map((q) => q.dataUpdatedAt || 0));

  React.useEffect(() => {
    if (!isAnyFetching && hasAnySuccess && latestDataUpdated > 0) {
      setLastUpdatedAt(latestDataUpdated);
    }
  }, [isAnyFetching, hasAnySuccess, latestDataUpdated]);

  const manualRefresh = React.useCallback(async () => {
    bypassCacheRef.current = true;
    setIsManualRefreshing(true);
    try {
      await queryClient.refetchQueries({ queryKey: ['super-admin-dashboard'] });
      setLastUpdatedAt(Date.now());
    } finally {
      bypassCacheRef.current = false;
      setIsManualRefreshing(false);
    }
  }, [queryClient]);

  const isUnauthorized = allQueries.some((q) => q.isError && isUnauthorizedError(q.error));

  return {
    filterOptions: filterOptionsQuery.data ?? STATIC_DASHBOARD_FILTER_OPTIONS,
    filterOptionsLoaded: filterOptionsQuery.isSuccess,
    isRefreshing: isManualRefreshing || isAnyFetching,
    lastUpdatedAt,
    isUnauthorized,
    manualRefresh,
    summary: summaryQuery,
    leadFunnel: leadFunnelQuery,
    commission: commissionQuery,
    finance: financeQuery,
    cityPerformance: cityPerfQuery,
    topPartners: topPartnersQuery,
    employeePerformance: employeePerfQuery,
    activityFeed: activityFeedQuery,
    alerts: alertsQuery,
  };
}
