'use client';

import * as React from 'react';
import { CalendarDays, CheckCircle2, Sparkles } from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { cn } from '@/lib/utils';
import {
  DASHBOARD_FILTER_OPTIONS,
  getFilteredDashboardData,
} from '../data/mock-dashboard-data';
import { useDashboardFilters } from '../hooks/use-dashboard-filters';
import { ActivityFeedCard, AlertsWidget } from './activity-and-alerts-section';
import { CityPerformanceCard } from './city-performance-card';
import { DashboardFilters } from './dashboard-filters';
import type { ExportFormat, ExportScope } from './export-menu';
import { CommissionCard, FinanceCard } from './financial-summary-grid';
import { KpiOverviewStrip } from './kpi-overview-strip';
import { LeadFunnelCard } from './lead-funnel-card';
import { EmployeePerformanceCard, TopPartnersCard } from './partners-and-employees-row';

export function SuperAdminDashboard() {
  const {
    filters,
    isRefreshing,
    lastUpdatedAt,
    updateFilters,
    selectPreset,
    setCustomDateRange,
    manualRefresh,
    resetFilters,
  } = useDashboardFilters();

  const [exportNotice, setExportNotice] = React.useState<string | null>(null);
  const noticeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const handleExport = React.useCallback(
    (scope: ExportScope, format: ExportFormat) => {
      const labelMap: Record<ExportScope, string> = {
        dashboard: 'Full Dashboard',
        'city-performance': 'City Performance',
        'top-partners': 'Top Partners',
      };
      setExportNotice(
        `Export preview: ${labelMap[scope]} (${format.toUpperCase()}) for ${filters.from} to ${filters.to}`,
      );
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = setTimeout(() => setExportNotice(null), 3500);
    },
    [filters.from, filters.to],
  );

  const data = React.useMemo(() => getFilteredDashboardData(filters), [filters]);

  const activeRangeLabel =
    filters.preset === 'custom'
      ? `${filters.from} – ${filters.to}`
      : (DASHBOARD_FILTER_OPTIONS.dateRanges.find((item) => item.value === filters.preset)?.label ??
        'This Month');

  return (
    <PageContainer className="max-w-[1440px] space-y-5">
      <PageHeader
        title="Super Admin Dashboard"
        description="Platform-wide snapshot across builders, projects, leads, commissions, and operations."
        className="border-b-0 pb-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm">
              <CalendarDays className="h-3.5 w-3.5" />
              {activeRangeLabel}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-3 py-1.5 text-xs font-semibold text-warning">
              <Sparkles className="h-3.5 w-3.5" />
              Static Preview Data
            </span>
          </div>
        }
      />

      {/* TOP BAR: Global Filters + Refresh + Last updated + Export */}
      <DashboardFilters
        filters={filters}
        options={DASHBOARD_FILTER_OPTIONS}
        isRefreshing={isRefreshing}
        lastUpdatedAt={lastUpdatedAt}
        onChange={updateFilters}
        onSelectPreset={selectPreset}
        onCustomDateRange={setCustomDateRange}
        onRefresh={manualRefresh}
        onExport={handleExport}
        onReset={resetFilters}
      />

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
          isRefreshing ? 'opacity-70' : 'opacity-100',
        )}
        aria-busy={isRefreshing}
      >
        {/* ROW 1 — KPI CARDS (5 cards) */}
        <KpiOverviewStrip summary={data.kpiSummary} />

        {/* ROW 2 — LEAD FUNNEL + COMMISSION + FINANCE */}
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <LeadFunnelCard funnel={data.leadFunnel} className="xl:col-span-6" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:col-span-6">
            <CommissionCard commission={data.commission} />
            <FinanceCard finance={data.finance} />
          </div>
        </section>

        {/* ROW 3 — CITY PERFORMANCE (Top 5) + TOP PARTNERS (Top 10) */}
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="xl:col-span-7">
            <CityPerformanceCard rows={data.cityPerformance} onExport={handleExport} />
          </div>
          <div className="xl:col-span-5">
            <TopPartnersCard partners={data.topPartners} onExport={handleExport} />
          </div>
        </section>

        {/* ROW 4 — EMPLOYEE PERFORMANCE + ALERTS */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <EmployeePerformanceCard employees={data.employeePerformance} />
          <AlertsWidget alerts={data.alerts} />
        </section>

        {/* ROW 5 — ACTIVITY FEED (last 20 events, relative time, manual refresh) */}
        <ActivityFeedCard activities={data.recentActivity} />
      </div>
    </PageContainer>
  );
}
