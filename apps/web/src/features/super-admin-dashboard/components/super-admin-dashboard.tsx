'use client';

import * as React from 'react';
import Link from 'next/link';
import { CalendarDays, CheckCircle2, LockKeyhole, Radio } from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useDashboardFilters } from '../hooks/use-dashboard-filters';
import { useSuperAdminDashboard } from '../hooks/use-super-admin-dashboard';
import type { DashboardFiltersState } from '../types';
import { getCascadedProjects } from '../utils/dashboard-utils';
import { ActivityFeedCard, AlertsWidget } from './activity-and-alerts-section';
import { CityPerformanceCard } from './city-performance-card';
import { DashboardFilters } from './dashboard-filters';
import type { ExportFormat, ExportScope } from './export-menu';
import { CommissionCard, FinanceCard } from './financial-summary-grid';
import { KpiOverviewStrip } from './kpi-overview-strip';
import { LeadFunnelCard } from './lead-funnel-card';
import { EmployeePerformanceCard, TopPartnersCard } from './partners-and-employees-row';
import {
  DashboardCardSkeleton,
  DashboardWidgetError,
  KpiStripSkeleton,
} from './widget-state';

export function SuperAdminDashboard() {
  const {
    filters,
    isHydrated,
    updateFilters,
    selectPreset,
    setCustomDateRange,
    resetFilters,
  } = useDashboardFilters();

  const dashboard = useSuperAdminDashboard(filters, isHydrated);

  const [exportNotice, setExportNotice] = React.useState<string | null>(null);
  const noticeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const handleFilterChange = React.useCallback(
    (patch: Partial<DashboardFiltersState>) => {
      const nextCity = patch.city ?? filters.city;
      const nextBuilder = patch.builder ?? filters.builder;
      const nextProject = patch.project ?? filters.project;
      if (dashboard.filterOptionsLoaded) {
        const validProjectIds = new Set(
          getCascadedProjects(dashboard.filterOptions.projects, nextCity, nextBuilder).map(
            (p) => p.value,
          ),
        );
        updateFilters({
          ...patch,
          project: nextProject.filter((id) => validProjectIds.has(id)),
        });
        return;
      }
      updateFilters(patch);
    },
    [
      dashboard.filterOptions.projects,
      dashboard.filterOptionsLoaded,
      filters.builder,
      filters.city,
      filters.project,
      updateFilters,
    ],
  );

  const handleExport = React.useCallback(
    (scope: ExportScope, format: ExportFormat) => {
      const labelMap: Record<ExportScope, string> = {
        dashboard: 'Full Dashboard',
        'city-performance': 'City Performance',
        'top-partners': 'Top Partners',
      };
      setExportNotice(
        `Export requested: ${labelMap[scope]} (${format.toUpperCase()}) for ${filters.from} to ${filters.to}`,
      );
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = setTimeout(() => setExportNotice(null), 3500);
    },
    [filters.from, filters.to],
  );

  const activeRangeLabel =
    filters.preset === 'custom'
      ? `${filters.from} – ${filters.to}`
      : (dashboard.filterOptions.dateRanges.find((item) => item.value === filters.preset)?.label ??
        'This Month');

  return (
    <PageContainer className="max-w-[1440px] space-y-5">
      <PageHeader
        title="Super Admin Dashboard"
        description="Platform-wide live metrics across builders, projects, leads, commissions, and operations."
        className="border-b-0 pb-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm">
              <CalendarDays className="h-3.5 w-3.5" />
              {activeRangeLabel}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 py-1.5 text-xs font-semibold text-success">
              <Radio className="h-3.5 w-3.5" />
              Live Data
            </span>
          </div>
        }
      />

      {/* TOP BAR: Global Filters + Refresh + Last updated + Export */}
      <DashboardFilters
        filters={filters}
        options={dashboard.filterOptions}
        isRefreshing={dashboard.isRefreshing}
        lastUpdatedAt={dashboard.lastUpdatedAt}
        onChange={handleFilterChange}
        onSelectPreset={selectPreset}
        onCustomDateRange={setCustomDateRange}
        onRefresh={() => {
          void dashboard.manualRefresh();
        }}
        onExport={handleExport}
        onReset={resetFilters}
      />

      {dashboard.isUnauthorized ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-xs text-foreground"
        >
          <div className="flex items-center gap-2">
            <LockKeyhole className="h-4 w-4 shrink-0 text-warning" />
            <span>Please sign in as a Super Admin to load live dashboard metrics from the API.</span>
          </div>
          <Button asChild size="sm">
            <Link href="/login">Sign in</Link>
          </Button>
        </div>
      ) : null}

      {exportNotice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-4 py-2.5 text-xs font-medium text-success"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{exportNotice}</span>
        </div>
      ) : null}

      <div
        className={cn(
          'space-y-5 transition-opacity duration-200',
          dashboard.isRefreshing ? 'opacity-80' : 'opacity-100',
        )}
        aria-busy={dashboard.isRefreshing}
      >
        {/* ROW 1 — KPI CARDS (5 cards) */}
        {dashboard.summary.isLoading || !isHydrated ? (
          <KpiStripSkeleton />
        ) : dashboard.summary.isError || !dashboard.summary.data ? (
          <DashboardWidgetError
            title="KPI Summary"
            error={dashboard.summary.error}
            onRetry={() => {
              void dashboard.summary.refetch();
            }}
          />
        ) : (
          <KpiOverviewStrip summary={dashboard.summary.data.kpi} />
        )}

        {/* ROW 2 — LEAD FUNNEL + COMMISSION + FINANCE */}
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {dashboard.leadFunnel.isLoading || !isHydrated ? (
            <DashboardCardSkeleton className="xl:col-span-6" heightClass="min-h-[280px]" />
          ) : dashboard.leadFunnel.isError || !dashboard.leadFunnel.data ? (
            <DashboardWidgetError
              title="Lead Funnel"
              error={dashboard.leadFunnel.error}
              onRetry={() => {
                void dashboard.leadFunnel.refetch();
              }}
              className="xl:col-span-6 min-h-[280px]"
            />
          ) : (
            <LeadFunnelCard funnel={dashboard.leadFunnel.data} className="xl:col-span-6" />
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:col-span-6">
            {dashboard.commission.isLoading || !isHydrated ? (
              <DashboardCardSkeleton heightClass="min-h-[280px]" />
            ) : dashboard.commission.isError || !dashboard.commission.data ? (
              <DashboardWidgetError
                title="Commission Summary"
                error={dashboard.commission.error}
                onRetry={() => {
                  void dashboard.commission.refetch();
                }}
              />
            ) : (
              <CommissionCard commission={dashboard.commission.data} />
            )}

            {dashboard.finance.isLoading || !isHydrated ? (
              <DashboardCardSkeleton heightClass="min-h-[280px]" />
            ) : dashboard.finance.isError || !dashboard.finance.data ? (
              <DashboardWidgetError
                title="Finance Summary"
                error={dashboard.finance.error}
                onRetry={() => {
                  void dashboard.finance.refetch();
                }}
              />
            ) : (
              <FinanceCard finance={dashboard.finance.data} />
            )}
          </div>
        </section>

        {/* ROW 3 — CITY PERFORMANCE (Top 5) + TOP PARTNERS (Top 10) */}
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="xl:col-span-7">
            {dashboard.cityPerformance.isLoading || !isHydrated ? (
              <DashboardCardSkeleton heightClass="min-h-[320px]" />
            ) : dashboard.cityPerformance.isError || !dashboard.cityPerformance.data ? (
              <DashboardWidgetError
                title="City Performance"
                error={dashboard.cityPerformance.error}
                onRetry={() => {
                  void dashboard.cityPerformance.refetch();
                }}
                className="min-h-[320px]"
              />
            ) : (
              <CityPerformanceCard
                rows={dashboard.cityPerformance.data.cities}
                onExport={handleExport}
              />
            )}
          </div>
          <div className="xl:col-span-5">
            {dashboard.topPartners.isLoading || !isHydrated ? (
              <DashboardCardSkeleton heightClass="min-h-[320px]" />
            ) : dashboard.topPartners.isError || !dashboard.topPartners.data ? (
              <DashboardWidgetError
                title="Top Partners"
                error={dashboard.topPartners.error}
                onRetry={() => {
                  void dashboard.topPartners.refetch();
                }}
                className="min-h-[320px]"
              />
            ) : (
              <TopPartnersCard
                partners={dashboard.topPartners.data.partners}
                onExport={handleExport}
              />
            )}
          </div>
        </section>

        {/* ROW 4 — EMPLOYEE PERFORMANCE + ALERTS */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {dashboard.employeePerformance.isLoading || !isHydrated ? (
            <DashboardCardSkeleton heightClass="min-h-[260px]" />
          ) : dashboard.employeePerformance.isError || !dashboard.employeePerformance.data ? (
            <DashboardWidgetError
              title="Employee Performance"
              error={dashboard.employeePerformance.error}
              onRetry={() => {
                void dashboard.employeePerformance.refetch();
              }}
              className="min-h-[260px]"
            />
          ) : (
            <EmployeePerformanceCard employees={dashboard.employeePerformance.data.employees} />
          )}

          {dashboard.alerts.isLoading || !isHydrated ? (
            <DashboardCardSkeleton heightClass="min-h-[260px]" />
          ) : dashboard.alerts.isError || !dashboard.alerts.data ? (
            <DashboardWidgetError
              title="Alerts & Notifications"
              error={dashboard.alerts.error}
              onRetry={() => {
                void dashboard.alerts.refetch();
              }}
              className="min-h-[260px]"
            />
          ) : (
            <AlertsWidget alerts={dashboard.alerts.data.alerts} />
          )}
        </section>

        {/* ROW 5 — ACTIVITY FEED (last 20 events, relative time, manual refresh) */}
        {dashboard.activityFeed.isLoading || !isHydrated ? (
          <DashboardCardSkeleton heightClass="min-h-[200px]" />
        ) : dashboard.activityFeed.isError || !dashboard.activityFeed.data ? (
          <DashboardWidgetError
            title="Recent Activity Feed"
            error={dashboard.activityFeed.error}
            onRetry={() => {
              void dashboard.activityFeed.refetch();
            }}
            className="min-h-[200px]"
          />
        ) : (
          <ActivityFeedCard activities={dashboard.activityFeed.data.events} />
        )}
      </div>
    </PageContainer>
  );
}
