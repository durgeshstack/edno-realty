'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Handshake,
  IndianRupee,
  LockKeyhole,
  MapPin,
  RefreshCw,
  Target,
  UserCheck,
  Users,
} from 'lucide-react';
import { DASHBOARD_DATE_RANGE_OPTIONS, type DashboardDateRangePreset } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DeltaBadge } from '@/features/super-admin-dashboard/components/delta-badge';
import { LeadFunnelCard } from '@/features/super-admin-dashboard/components/lead-funnel-card';
import {
  DashboardCardSkeleton,
  DashboardWidgetError,
  KpiStripSkeleton,
} from '@/features/super-admin-dashboard/components/widget-state';
import {
  formatINR,
  formatNumber,
  formatRelativeTime,
} from '@/features/super-admin-dashboard/utils/dashboard-utils';
import { encodeRouteId } from '@/lib/url-id';
import { cn } from '@/lib/utils';
import { cityAdminDashboardApi } from '../api/city-admin-dashboard-api';
import { useCityAdminDashboard } from '../hooks/use-city-admin-dashboard';

function safeRouteToken(id: string | number): string {
  const numeric = Number(id);
  if (Number.isInteger(numeric) && numeric >= 0) {
    return encodeRouteId(numeric);
  }
  return String(id);
}

export function CityAdminDashboard() {
  const {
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
    refreshAll,
    retrySummary,
    retryFunnel,
    retryCommission,
    retryTopEmployees,
    retryTopPartners,
    retryProjectPerformance,
    retryPendingActions,
    retryActivityFeed,
  } = useCityAdminDashboard();

  const [customFrom, setCustomFrom] = React.useState(from);
  const [customTo, setCustomTo] = React.useState(to);
  const [exportStatus, setExportStatus] = React.useState<string | null>(null);
  const [isExporting, setIsExporting] = React.useState(false);

  React.useEffect(() => {
    setCustomFrom(from);
    setCustomTo(to);
  }, [from, to]);

  const handleExport = React.useCallback(
    async (format: 'pdf' | 'excel') => {
      setIsExporting(true);
      setExportStatus(null);
      try {
        const { blob, fileName } = await cityAdminDashboardApi.exportDashboard({ from, to }, format);
        if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = fileName;
          document.body.appendChild(link);
          link.click();
          link.remove();
          URL.revokeObjectURL(url);
        }
        setExportStatus(`Exported ${fileName}`);
      } catch (err) {
        setExportStatus(err instanceof Error ? err.message : 'Export failed');
      } finally {
        setIsExporting(false);
      }
    },
    [from, to],
  );

  const cityName = summary.data?.city
    ? `${summary.data.city.name} (${summary.data.city.state_code})`
    : 'Assigned City';

  const kpiCards = summary.data
    ? [
        {
          id: 'leads',
          label: 'Leads',
          value: summary.data.kpi.leads.total,
          delta: summary.data.kpi.leads.delta_percent,
          href: '/city-admin/leads',
          icon: Target,
          sublabel: 'This period',
        },
        {
          id: 'site_visits',
          label: 'Site Visits',
          value: summary.data.kpi.site_visits.total,
          delta: summary.data.kpi.site_visits.delta_percent,
          href: '/city-admin/site-visits',
          icon: Calendar,
          sublabel: 'Scheduled',
        },
        {
          id: 'bookings',
          label: 'Bookings',
          value: summary.data.kpi.bookings.total,
          delta: summary.data.kpi.bookings.delta_percent,
          href: '/city-admin/bookings/verification',
          icon: CheckCircle2,
          sublabel: 'Confirmed',
        },
        {
          id: 'partners',
          label: 'Partners',
          value: summary.data.kpi.partners.total,
          delta: summary.data.kpi.partners.delta_percent,
          href: '/city-admin/partners',
          icon: Handshake,
          sublabel: 'Active in city',
        },
        {
          id: 'customers',
          label: 'Customers',
          value: summary.data.kpi.customers.total,
          delta: summary.data.kpi.customers.delta_percent,
          href: '/city-admin/customers',
          icon: Users,
          sublabel: 'New in period',
        },
      ]
    : [];

  const pendingItems = pendingActions.data
    ? [
        {
          id: 'projects',
          label: 'Projects pending approval',
          count: pendingActions.data.pending_actions.projects_pending_approval,
          href: '/city-admin/projects/approvals',
        },
        {
          id: 'inventory',
          label: 'Inventory pending verification',
          count: pendingActions.data.pending_actions.inventory_pending_verification,
          href: '/city-admin/inventory/verification',
        },
        {
          id: 'bookings',
          label: 'Bookings pending CRM verify',
          count: pendingActions.data.pending_actions.bookings_pending_verification,
          href: '/city-admin/bookings/verification',
        },
        {
          id: 'duplicates',
          label: 'Duplicate leads pending',
          count: pendingActions.data.pending_actions.duplicate_leads_pending,
          href: '/city-admin/leads/duplicates',
        },
        {
          id: 'sla',
          label: 'SLA breached leads',
          count: pendingActions.data.pending_actions.sla_breached_leads,
          href: '/city-admin/leads?sla_breached=true',
        },
      ]
    : [];

  const totalPendingCount = pendingItems.reduce((acc, item) => acc + item.count, 0);

  return (
    <PageContainer className="max-w-[1440px] space-y-5">
      <PageHeader
        title={`City Admin Dashboard · ${cityName}`}
        description="City-scoped snapshot across leads, site visits, bookings, team performance, and pending approvals."
        className="border-b-0 pb-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm">
              <MapPin className="h-3.5 w-3.5 text-primary" />
              {cityName}
            </span>
          </div>
        }
      />

      {/* TOP BAR: Date Range, Manual Refresh, Last Updated, Export */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-48">
              <StaticDropdown<DashboardDateRangePreset>
                options={DASHBOARD_DATE_RANGE_OPTIONS}
                value={preset}
                onChange={(val) => {
                  if (typeof val === 'string') applyPreset(val);
                }}
                placeholder="Date Range"
              />
            </div>

            {preset === 'custom' ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  aria-label="Start date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="h-9 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
                />
                <span className="text-xs text-muted-foreground">to</span>
                <input
                  type="date"
                  aria-label="End date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="h-9 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => applyCustomDates(customFrom, customTo)}
                >
                  Apply
                </Button>
              </div>
            ) : (
              <span className="text-xs text-muted-foreground">
                {from} to {to}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lastUpdatedAt ? (
              <span className="text-xs text-muted-foreground">
                Last updated: {formatRelativeTime(lastUpdatedAt)}
              </span>
            ) : null}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refreshAll()}
              disabled={isRefreshing}
              className="gap-1.5"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin')} />
              <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isExporting}
                  className="gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isExporting ? 'Exporting...' : 'Export'}</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => void handleExport('pdf')}>
                  <FileText className="mr-2 h-4 w-4" />
                  Export Dashboard (PDF)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void handleExport('excel')}>
                  <FileSpreadsheet className="mr-2 h-4 w-4" />
                  Export Dashboard (Excel)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardContent>
      </Card>

      {exportStatus ? (
        <div className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-xs font-medium text-foreground">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
          <span>{exportStatus}</span>
        </div>
      ) : null}

      {/* ROW 1 — KPI CARDS (5 cards) */}
      {summary.isLoading && !summary.data ? (
        <KpiStripSkeleton />
      ) : summary.error ? (
        <DashboardWidgetError
          title="Unable to load City KPIs"
          error={summary.error}
          onRetry={retrySummary}
        />
      ) : (
        <section aria-label="City Admin KPI Overview" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.id}
                href={card.href}
                className="group rounded-xl border border-border bg-card p-4 shadow-sm transition hover:border-primary/40 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {card.label}
                  </span>
                  <Icon className="h-4 w-4 text-muted-foreground transition group-hover:text-primary" />
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-bold tabular-nums text-foreground">
                    {formatNumber(card.value)}
                  </span>
                  <DeltaBadge value={card.delta} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{card.sublabel}</p>
              </Link>
            );
          })}
        </section>
      )}

      {/* ROW 2 — LEAD FUNNEL + COMMISSION VIEW (Read-Only) */}
      <section aria-label="Lead Funnel and Commission View" className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {funnel.isLoading && !funnel.data ? (
            <DashboardCardSkeleton />
          ) : funnel.error ? (
            <DashboardWidgetError
              title="Unable to load Lead Funnel"
              error={funnel.error}
              onRetry={retryFunnel}
            />
          ) : funnel.data ? (
            <LeadFunnelCard funnel={funnel.data} className="h-full" />
          ) : null}
        </div>

        <div className="lg:col-span-5">
          {commission.isLoading && !commission.data ? (
            <DashboardCardSkeleton />
          ) : commission.error ? (
            <DashboardWidgetError
              title="Unable to load Commission View"
              error={commission.error}
              onRetry={retryCommission}
            />
          ) : commission.data ? (
            <Card className="flex h-full flex-col">
              <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
                    <IndianRupee className="h-5 w-5" />
                  </span>
                  <div>
                    <CardTitle>Commission View</CardTitle>
                    <CardDescription>City-scoped commission totals (read-only)</CardDescription>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                  <LockKeyhole className="h-3 w-3" />
                  Read-only
                </span>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between gap-3 pt-5">
                <div className="rounded-xl border border-border bg-muted/20 p-4">
                  <p className="text-xs font-medium text-muted-foreground">Builder Received</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                    {formatINR(commission.data.builder_received)}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-border bg-muted/20 p-4">
                    <p className="text-xs font-medium text-muted-foreground">Partner Payable</p>
                    <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
                      {formatINR(commission.data.partner_payable)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-muted/20 p-4">
                    <p className="text-xs font-medium text-muted-foreground">Partner Paid</p>
                    <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
                      {formatINR(commission.data.partner_paid)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </section>

      {/* ROW 3 — TEAM PERFORMANCE + TOP PARTNERS */}
      <section aria-label="Team Performance and Top Partners" className="grid gap-4 lg:grid-cols-2">
        {/* Top Employees */}
        {topEmployees.isLoading && !topEmployees.data ? (
          <DashboardCardSkeleton />
        ) : topEmployees.error ? (
          <DashboardWidgetError
            title="Unable to load Top Employees"
            error={topEmployees.error}
            onRetry={retryTopEmployees}
          />
        ) : (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
                  <UserCheck className="h-5 w-5" />
                </span>
                <div>
                  <CardTitle>Top Employees</CardTitle>
                  <CardDescription>Top 5 performers in your city team</CardDescription>
                </div>
              </div>
              <Link
                href="/city-admin/team/sales"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                View team
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="pt-4">
              {!topEmployees.data || topEmployees.data.employees.length === 0 ? (
                <div className="rounded-xl border border-border bg-muted/20 py-10 text-center">
                  <p className="text-sm font-semibold text-foreground">No team activity yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Employee bookings and site visits will appear here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {topEmployees.data.employees.map((emp) => (
                    <Link
                      key={emp.id}
                      href={`/city-admin/employees/${safeRouteToken(emp.id)}`}
                      className="flex items-center justify-between gap-3 py-3 transition hover:bg-muted/30"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{emp.name}</p>
                        <p className="text-xs text-muted-foreground">{emp.role}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-4 text-right text-xs tabular-nums">
                        {emp.bookings !== undefined ? (
                          <div>
                            <p className="font-semibold text-foreground">{emp.bookings}</p>
                            <p className="text-muted-foreground">Bookings</p>
                          </div>
                        ) : null}
                        {emp.site_visits !== undefined ? (
                          <div>
                            <p className="font-semibold text-foreground">{emp.site_visits}</p>
                            <p className="text-muted-foreground">Visits</p>
                          </div>
                        ) : null}
                        {emp.leads_handled !== undefined ? (
                          <div>
                            <p className="font-semibold text-foreground">{emp.leads_handled}</p>
                            <p className="text-muted-foreground">Leads</p>
                          </div>
                        ) : null}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Top Partners */}
        {topPartners.isLoading && !topPartners.data ? (
          <DashboardCardSkeleton />
        ) : topPartners.error ? (
          <DashboardWidgetError
            title="Unable to load Top Partners"
            error={topPartners.error}
            onRetry={retryTopPartners}
          />
        ) : (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
                  <Handshake className="h-5 w-5" />
                </span>
                <div>
                  <CardTitle>Top Partners</CardTitle>
                  <CardDescription>Top 5 channel partners in your city (read-only)</CardDescription>
                </div>
              </div>
              <Link
                href="/city-admin/partners"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                All partners
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="pt-4">
              {!topPartners.data || topPartners.data.partners.length === 0 ? (
                <div className="rounded-xl border border-border bg-muted/20 py-10 text-center">
                  <p className="text-sm font-semibold text-foreground">No partner activity yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Approved partners with city bookings will appear here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {topPartners.data.partners.map((partner) => (
                    <Link
                      key={partner.id}
                      href={`/city-admin/partners/${safeRouteToken(partner.id)}`}
                      className="flex items-center justify-between gap-3 py-3 transition hover:bg-muted/30"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {partner.name}
                        </p>
                        <p className="text-xs text-muted-foreground">{partner.city}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-4 text-right text-xs tabular-nums">
                        <div>
                          <p className="font-semibold text-foreground">{partner.bookings}</p>
                          <p className="text-muted-foreground">Bookings</p>
                        </div>
                        <div>
                          <p className="font-semibold text-foreground">
                            {formatINR(partner.commission)}
                          </p>
                          <p className="text-muted-foreground">Commission</p>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </section>

      {/* ROW 4 — PROJECT PERFORMANCE + PENDING ACTIONS / ALERTS */}
      <section aria-label="Project Performance and Pending Actions" className="grid gap-4 lg:grid-cols-2">
        {/* Project Performance */}
        {projectPerformance.isLoading && !projectPerformance.data ? (
          <DashboardCardSkeleton />
        ) : projectPerformance.error ? (
          <DashboardWidgetError
            title="Unable to load Project Performance"
            error={projectPerformance.error}
            onRetry={retryProjectPerformance}
          />
        ) : (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
                  <FolderKanban className="h-5 w-5" />
                </span>
                <div>
                  <CardTitle>Project Performance</CardTitle>
                  <CardDescription>Top 5 published projects by leads</CardDescription>
                </div>
              </div>
              <Link
                href="/city-admin/projects"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                All projects
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="pt-4">
              {!projectPerformance.data || projectPerformance.data.projects.length === 0 ? (
                <div className="rounded-xl border border-border bg-muted/20 py-10 text-center">
                  <p className="text-sm font-semibold text-foreground">No published projects yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Published projects in your city will appear here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="pb-2 font-semibold">Project</th>
                        <th className="pb-2 text-right font-semibold">Leads</th>
                        <th className="pb-2 text-right font-semibold">Bookings</th>
                        <th className="pb-2 text-right font-semibold">Conv %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {projectPerformance.data.projects.map((project) => (
                        <tr key={project.id} className="hover:bg-muted/30">
                          <td className="py-2.5 font-medium text-foreground">
                            <Link
                              href={`/city-admin/projects/${safeRouteToken(project.id)}`}
                              className="inline-flex items-center gap-1.5 hover:text-primary hover:underline"
                            >
                              <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>{project.name}</span>
                            </Link>
                          </td>
                          <td className="py-2.5 text-right tabular-nums">
                            {formatNumber(project.leads)}
                          </td>
                          <td className="py-2.5 text-right tabular-nums">
                            {formatNumber(project.bookings)}
                          </td>
                          <td className="py-2.5 text-right font-semibold tabular-nums">
                            {project.conversion_percent.toFixed(2)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Pending Actions & Alerts */}
        {pendingActions.isLoading && !pendingActions.data ? (
          <DashboardCardSkeleton />
        ) : pendingActions.error ? (
          <DashboardWidgetError
            title="Unable to load Pending Actions"
            error={pendingActions.error}
            onRetry={retryPendingActions}
          />
        ) : (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
                  <Bell className="h-5 w-5" />
                </span>
                <div>
                  <CardTitle>Pending Actions &amp; Alerts</CardTitle>
                  <CardDescription>Items requiring your review in {cityName}</CardDescription>
                </div>
              </div>
              {totalPendingCount > 0 ? (
                <span className="inline-flex items-center rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-semibold text-warning-foreground">
                  {totalPendingCount} pending
                </span>
              ) : null}
            </CardHeader>
            <CardContent className="pt-4">
              {totalPendingCount === 0 ? (
                <div className="rounded-xl border border-border bg-muted/20 py-10 text-center">
                  <p className="text-sm font-semibold text-foreground">All caught up!</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    No pending approvals, verifications, or SLA alerts right now.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {pendingItems.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      className="flex items-center justify-between rounded-xl border border-border bg-muted/20 px-3.5 py-2.5 text-sm transition hover:border-primary/40 hover:bg-muted/40"
                    >
                      <span className="flex items-center gap-2 font-medium text-foreground">
                        <AlertTriangle
                          className={cn(
                            'h-4 w-4 shrink-0',
                            item.count > 0 ? 'text-warning' : 'text-muted-foreground',
                          )}
                        />
                        {item.label}
                      </span>
                      <span
                        className={cn(
                          'inline-flex min-w-[2rem] items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums',
                          item.count > 0
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted text-muted-foreground',
                        )}
                      >
                        {item.count}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </section>

      {/* ROW 5 — ACTIVITY FEED (last 20 events, own city) */}
      <section aria-label="City Activity Feed">
        {activityFeed.isLoading && !activityFeed.data ? (
          <DashboardCardSkeleton />
        ) : activityFeed.error ? (
          <DashboardWidgetError
            title="Unable to load Activity Feed"
            error={activityFeed.error}
            onRetry={retryActivityFeed}
          />
        ) : (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
                  <Activity className="h-5 w-5" />
                </span>
                <div>
                  <CardTitle>Recent Activity Feed</CardTitle>
                  <CardDescription>Last 20 city events (manual refresh)</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {!activityFeed.data || activityFeed.data.events.length === 0 ? (
                <div className="rounded-xl border border-border bg-muted/20 py-10 text-center">
                  <p className="text-sm font-semibold text-foreground">No recent activity</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Bookings, approvals, and commission updates in your city will appear here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {activityFeed.data.events.map((event) => (
                    <Link
                      key={event.id}
                      href={event.link}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm transition hover:bg-muted/30"
                    >
                      <span className="font-medium text-foreground">{event.title}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatRelativeTime(event.timestamp)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </section>
    </PageContainer>
  );
}
