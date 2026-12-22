'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  getCurrentMonthDateRange,
  type CityAdminCommissionResponse,
  type CityAdminDashboardSummaryResponse,
  type CityAdminPendingActionsResponse,
  type CityAdminProjectPerformanceResponse,
  type DashboardActivityFeedResponse,
  type DashboardDateRangePreset,
  type DashboardEmployeePerformanceResponse,
  type DashboardLeadFunnelResponse,
  type DashboardTopPartnersResponse,
} from '@real-estate/shared';
import {
  detectPresetFromDates,
  getDateRangeForPreset,
} from '@/features/super-admin-dashboard/utils/dashboard-utils';
import { cityAdminDashboardApi } from '../api/city-admin-dashboard-api';

export interface CityAdminWidgetState<T> {
  data: T | null;
  isLoading: boolean;
  error: string | null;
}

function initialWidgetState<T>(): CityAdminWidgetState<T> {
  return { data: null, isLoading: true, error: null };
}

function toErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return 'Failed to load data';
}

export function useCityAdminDashboard() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const defaults = React.useMemo(() => getCurrentMonthDateRange(), []);
  const urlFrom = searchParams.get('from');
  const urlTo = searchParams.get('to');

  const [from, setFrom] = React.useState<string>(urlFrom || defaults.from);
  const [to, setTo] = React.useState<string>(urlTo || defaults.to);
  const [preset, setPreset] = React.useState<DashboardDateRangePreset>(() =>
    detectPresetFromDates(urlFrom || defaults.from, urlTo || defaults.to),
  );

  const [summary, setSummary] = React.useState<
    CityAdminWidgetState<CityAdminDashboardSummaryResponse>
  >(initialWidgetState);
  const [funnel, setFunnel] = React.useState<CityAdminWidgetState<DashboardLeadFunnelResponse>>(
    initialWidgetState,
  );
  const [commission, setCommission] = React.useState<
    CityAdminWidgetState<CityAdminCommissionResponse>
  >(initialWidgetState);
  const [topEmployees, setTopEmployees] = React.useState<
    CityAdminWidgetState<DashboardEmployeePerformanceResponse>
  >(initialWidgetState);
  const [topPartners, setTopPartners] = React.useState<
    CityAdminWidgetState<DashboardTopPartnersResponse>
  >(initialWidgetState);
  const [projectPerformance, setProjectPerformance] = React.useState<
    CityAdminWidgetState<CityAdminProjectPerformanceResponse>
  >(initialWidgetState);
  const [pendingActions, setPendingActions] = React.useState<
    CityAdminWidgetState<CityAdminPendingActionsResponse>
  >(initialWidgetState);
  const [activityFeed, setActivityFeed] = React.useState<
    CityAdminWidgetState<DashboardActivityFeedResponse>
  >(initialWidgetState);

  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = React.useState<string | null>(null);

  const syncUrl = React.useCallback(
    (nextFrom: string, nextTo: string) => {
      const next = new URLSearchParams(searchParams.toString());
      next.set('from', nextFrom);
      next.set('to', nextTo);
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const fetchWidget = React.useCallback(
    async <T,>(
      setter: React.Dispatch<React.SetStateAction<CityAdminWidgetState<T>>>,
      loader: () => Promise<T>,
    ) => {
      setter((prev) => ({ ...prev, isLoading: true, error: null }));
      try {
        const data = await loader();
        setter({ data, isLoading: false, error: null });
      } catch (err) {
        setter((prev) => ({ ...prev, isLoading: false, error: toErrorMessage(err) }));
      }
    },
    [],
  );

  const loadAll = React.useCallback(
    async (bypassCache = false) => {
      const params = { from, to, bypass_cache: bypassCache };
      if (bypassCache) {
        setIsRefreshing(true);
      }

      await Promise.allSettled([
        fetchWidget(setSummary, () => cityAdminDashboardApi.getSummary(params)),
        fetchWidget(setFunnel, () => cityAdminDashboardApi.getLeadFunnel(params)),
        fetchWidget(setCommission, () => cityAdminDashboardApi.getCommission(params)),
        fetchWidget(setTopEmployees, () => cityAdminDashboardApi.getTopEmployees(params)),
        fetchWidget(setTopPartners, () => cityAdminDashboardApi.getTopPartners(params)),
        fetchWidget(setProjectPerformance, () =>
          cityAdminDashboardApi.getProjectPerformance(params),
        ),
        fetchWidget(setPendingActions, () => cityAdminDashboardApi.getPendingActions(params)),
        fetchWidget(setActivityFeed, () => cityAdminDashboardApi.getActivityFeed(params)),
      ]);

      setLastUpdatedAt(new Date().toISOString());
      setIsRefreshing(false);
    },
    [fetchWidget, from, to],
  );

  React.useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  const applyPreset = React.useCallback(
    (nextPreset: DashboardDateRangePreset) => {
      setPreset(nextPreset);
      if (nextPreset !== 'custom') {
        const range = getDateRangeForPreset(nextPreset);
        setFrom(range.from);
        setTo(range.to);
        syncUrl(range.from, range.to);
      }
    },
    [syncUrl],
  );

  const applyCustomDates = React.useCallback(
    (nextFrom: string, nextTo: string) => {
      setPreset('custom');
      setFrom(nextFrom);
      setTo(nextTo);
      syncUrl(nextFrom, nextTo);
    },
    [syncUrl],
  );

  return {
    from,
    to,
    preset,
    applyPreset,
    applyCustomDates,
    summary,
    funnel,
    commission,
    topEmployees,
    topPartners,
    projectPerformance,
    pendingActions,
    activityFeed,
    isRefreshing,
    lastUpdatedAt,
    refreshAll: () => loadAll(true),
    retrySummary: () =>
      fetchWidget(setSummary, () => cityAdminDashboardApi.getSummary({ from, to })),
    retryFunnel: () =>
      fetchWidget(setFunnel, () => cityAdminDashboardApi.getLeadFunnel({ from, to })),
    retryCommission: () =>
      fetchWidget(setCommission, () => cityAdminDashboardApi.getCommission({ from, to })),
    retryTopEmployees: () =>
      fetchWidget(setTopEmployees, () => cityAdminDashboardApi.getTopEmployees({ from, to })),
    retryTopPartners: () =>
      fetchWidget(setTopPartners, () => cityAdminDashboardApi.getTopPartners({ from, to })),
    retryProjectPerformance: () =>
      fetchWidget(setProjectPerformance, () =>
        cityAdminDashboardApi.getProjectPerformance({ from, to }),
      ),
    retryPendingActions: () =>
      fetchWidget(setPendingActions, () => cityAdminDashboardApi.getPendingActions({ from, to })),
    retryActivityFeed: () =>
      fetchWidget(setActivityFeed, () => cityAdminDashboardApi.getActivityFeed({ from, to })),
  };
}
