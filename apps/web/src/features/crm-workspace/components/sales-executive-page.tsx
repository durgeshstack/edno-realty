'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Building2,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  LayoutDashboard,
  ListFilter,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { cn } from '@/lib/utils';
import {
  fetchSeActivityFeed,
  fetchSeBookingsInProgress,
  fetchSeNewLeads,
  fetchSePerformance,
  fetchSeStatusBreakdown,
  fetchSeSummary,
  fetchSeTodaySiteVisits,
  fetchSeUpcomingSiteVisits,
  type SeTodaySiteVisitItem,
} from '../api/sales-executive-dashboard.api';
import {
  CCM_DATE_PRESET_OPTIONS,
  formatCcmDelta,
  formatRelativeTime,
  getCcmDeltaTone,
  getCcmPresetRange,
  validateCcmClientRange,
  type CcmDatePreset,
} from '../utils/cc-manager-dashboard.utils';
import { CrmShell, type CrmNavItem } from './crm-shell';
import { SeMarkCompleteModal } from './se-mark-complete-modal';

const ALLOWED_ROLES = ['sales_executive'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '#se-kpis' },
  { id: 'my-leads', label: 'My Leads', icon: ListFilter, href: '/crm/sales-executive/leads' },
  { id: 'today-visits', label: 'Site Visits', icon: CalendarCheck, href: '/crm/sales-executive/site-visits' },
  { id: 'new-leads', label: 'First Contact Queue', icon: Phone, href: '#se-new-leads' },
  { id: 'bookings', label: 'Bookings', icon: Building2, href: '#se-bookings' },
  { id: 'activity', label: 'Activity Feed', icon: Activity, href: '#se-activity' },
  { id: 'account', label: 'My Account', icon: User, href: '/crm/sales-executive/account' },
];

function formatInrCompact(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '₹0';
  if (value >= 10_000_000) return `₹${(value / 10_000_000).toFixed(2)} Cr`;
  if (value >= 100_000) return `₹${(value / 100_000).toFixed(2)} L`;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

function WidgetSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 py-2" role="status" aria-label="Loading widget">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-4 animate-pulse rounded bg-portal-surface-low"
          style={{ width: `${92 - i * 12}%` }}
        />
      ))}
    </div>
  );
}

function WidgetError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-destructive/40 bg-destructive/5 px-4 py-6 text-center">
      <AlertTriangle className="h-5 w-5 text-destructive" />
      <p className="text-xs text-muted-foreground">Unable to load this widget.</p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry} className="h-7 text-xs">
        Retry
      </Button>
    </div>
  );
}

export function SalesExecutivePage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const defaultRange = React.useMemo(() => getCcmPresetRange('this_month'), []);
  const urlFrom = searchParams.get('from');
  const urlTo = searchParams.get('to');

  const [preset, setPreset] = React.useState<CcmDatePreset>(
    urlFrom && urlTo ? 'custom' : 'this_month',
  );
  const [fromDate, setFromDate] = React.useState(
    urlFrom && /^\d{4}-\d{2}-\d{2}$/.test(urlFrom) ? urlFrom : defaultRange.from,
  );
  const [toDate, setToDate] = React.useState(
    urlTo && /^\d{4}-\d{2}-\d{2}$/.test(urlTo) ? urlTo : defaultRange.to,
  );
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [refreshBanner, setRefreshBanner] = React.useState<string | null>(null);
  const [completeTarget, setCompleteTarget] = React.useState<SeTodaySiteVisitItem | null>(null);

  const rangeError = validateCcmClientRange(fromDate, toDate);
  const canQuery = rangeError === null;

  const syncUrl = React.useCallback(
    (f: string, t: string) => {
      const next = new URLSearchParams(searchParams.toString());
      next.set('from', f);
      next.set('to', t);
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const summaryQuery = useQuery({
    queryKey: ['se-dash', 'summary', fromDate, toDate],
    queryFn: () => fetchSeSummary({ from: fromDate, to: toDate }),
    enabled: canQuery,
    staleTime: 60 * 1000,
  });
  const todaySvQuery = useQuery({
    queryKey: ['se-dash', 'today-sv'],
    queryFn: () => fetchSeTodaySiteVisits(false),
    staleTime: 30 * 1000,
  });
  const upcomingSvQuery = useQuery({
    queryKey: ['se-dash', 'upcoming-sv'],
    queryFn: () => fetchSeUpcomingSiteVisits(false),
    staleTime: 5 * 60 * 1000,
  });
  const newLeadsQuery = useQuery({
    queryKey: ['se-dash', 'new-leads'],
    queryFn: () => fetchSeNewLeads(false),
    staleTime: 60 * 1000,
  });
  const bookingsQuery = useQuery({
    queryKey: ['se-dash', 'bookings-progress'],
    queryFn: () => fetchSeBookingsInProgress(false),
    staleTime: 5 * 60 * 1000,
  });
  const statusQuery = useQuery({
    queryKey: ['se-dash', 'status-breakdown'],
    queryFn: () => fetchSeStatusBreakdown(false),
    staleTime: 5 * 60 * 1000,
  });
  const perfQuery = useQuery({
    queryKey: ['se-dash', 'performance', fromDate, toDate],
    queryFn: () => fetchSePerformance({ from: fromDate, to: toDate }),
    enabled: canQuery,
    staleTime: 5 * 60 * 1000,
  });
  const activityQuery = useQuery({
    queryKey: ['se-dash', 'activity'],
    queryFn: () => fetchSeActivityFeed(false),
    staleTime: 30 * 1000,
  });

  const handleManualRefresh = async () => {
    if (!canQuery) return;
    setIsRefreshing(true);
    try {
      const [s, t, u, n, b, st, p, a] = await Promise.all([
        fetchSeSummary({ from: fromDate, to: toDate, bypass_cache: true }),
        fetchSeTodaySiteVisits(true),
        fetchSeUpcomingSiteVisits(true),
        fetchSeNewLeads(true),
        fetchSeBookingsInProgress(true),
        fetchSeStatusBreakdown(true),
        fetchSePerformance({ from: fromDate, to: toDate, bypass_cache: true }),
        fetchSeActivityFeed(true),
      ]);
      queryClient.setQueryData(['se-dash', 'summary', fromDate, toDate], s);
      queryClient.setQueryData(['se-dash', 'today-sv'], t);
      queryClient.setQueryData(['se-dash', 'upcoming-sv'], u);
      queryClient.setQueryData(['se-dash', 'new-leads'], n);
      queryClient.setQueryData(['se-dash', 'bookings-progress'], b);
      queryClient.setQueryData(['se-dash', 'status-breakdown'], st);
      queryClient.setQueryData(['se-dash', 'performance', fromDate, toDate], p);
      queryClient.setQueryData(['se-dash', 'activity'], a);
      setRefreshBanner('Data refreshed');
      window.setTimeout(() => setRefreshBanner(null), 3000);
    } catch {
      feedbackModal.error({
        title: 'Refresh Failed',
        description: 'Could not refresh dashboard widgets. Please try again.',
        referenceCode: 'ERR_SE_REFRESH',
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  const summary = summaryQuery.data;
  const todaySv = todaySvQuery.data;
  const upcomingSv = upcomingSvQuery.data;
  const newLeads = newLeadsQuery.data;
  const bookings = bookingsQuery.data;
  const statusData = statusQuery.data;
  const perf = perfQuery.data;
  const activity = activityQuery.data;

  return (
    <CrmShell
      workspaceTag="Sales"
      roleLabel="Sales Executive"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="dashboard"
      headerTitle={
        summary
          ? `Sales Executive Dashboard · ${summary.executive.name}`
          : 'Sales Executive Dashboard'
      }
      headerBadge={
        summary?.city?.name ? (
          <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
            {summary.city.name}
            {summary.city.state_code ? `, ${summary.city.state_code}` : ''}
          </span>
        ) : null
      }
      headerActions={
        <div className="flex items-center gap-2">
          {summary?.generated_at ? (
            <span className="hidden text-[11px] text-muted-foreground xl:inline">
              Last updated: {formatRelativeTime(summary.generated_at)}
            </span>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleManualRefresh()}
            disabled={isRefreshing}
            className="h-9 gap-1.5 bg-card text-xs font-semibold"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      }
    >
      {() => (
        <div className="space-y-6">
          {/* Date Range Filter ONLY (no export per SE-01 §6) */}
          <Card className="border-border bg-card shadow-card">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                {summary?.executive.employee_code ? (
                  <span className="rounded bg-portal-surface-low px-2 py-0.5 font-mono text-[11px]">
                    {summary.executive.employee_code}
                  </span>
                ) : null}
                {refreshBanner ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-tint px-2.5 py-0.5 text-[11px] font-semibold text-emerald-tint-foreground">
                    <ShieldCheck className="h-3 w-3" /> {refreshBanner}
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-36">
                  <StaticDropdown
                    options={CCM_DATE_PRESET_OPTIONS}
                    value={preset}
                    onChange={(v) => {
                      if (typeof v === 'string') {
                        const p = v as CcmDatePreset;
                        setPreset(p);
                        if (p !== 'custom') {
                          const r = getCcmPresetRange(p);
                          setFromDate(r.from);
                          setToDate(r.to);
                          syncUrl(r.from, r.to);
                        }
                      }
                    }}
                    searchable={false}
                    clearable={false}
                    className="h-9 bg-background text-xs"
                  />
                </div>
                <Input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setPreset('custom');
                    setFromDate(e.target.value);
                    if (!validateCcmClientRange(e.target.value, toDate)) syncUrl(e.target.value, toDate);
                  }}
                  className="h-9 w-36 bg-background text-xs"
                />
                <span className="text-xs text-muted-foreground">to</span>
                <Input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setPreset('custom');
                    setToDate(e.target.value);
                    if (!validateCcmClientRange(fromDate, e.target.value)) syncUrl(fromDate, e.target.value);
                  }}
                  className="h-9 w-36 bg-background text-xs"
                />
              </div>
            </CardContent>
          </Card>

          {rangeError ? (
            <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-xs font-medium text-destructive">
              {rangeError}
            </div>
          ) : null}

          {/* ROW 1 — 6 KPI CARDS */}
          <section id="se-kpis">
            {summaryQuery.isLoading ? (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Card key={i} className="border-border bg-card shadow-card">
                    <CardContent className="p-4"><WidgetSkeleton rows={2} /></CardContent>
                  </Card>
                ))}
              </div>
            ) : summaryQuery.isError || !summary ? (
              <WidgetError onRetry={() => void summaryQuery.refetch()} />
            ) : (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
                {[
                  { label: 'My Leads', metric: summary.kpi.my_leads, fmt: (n: number) => String(n) },
                  { label: 'Site Visits Sched.', metric: summary.kpi.site_visits_scheduled, fmt: (n: number) => String(n) },
                  { label: 'Site Visits Done', metric: summary.kpi.site_visits_completed, fmt: (n: number) => String(n) },
                  { label: 'Bookings Created', metric: summary.kpi.bookings_created, fmt: (n: number) => String(n) },
                  { label: 'Converted', metric: summary.kpi.bookings_confirmed, fmt: (n: number) => String(n) },
                  { label: 'Revenue (Confirmed)', metric: summary.kpi.revenue_confirmed, fmt: formatInrCompact },
                ].map((c) => (
                  <Card key={c.label} className="border-border bg-card shadow-card">
                    <CardContent className="p-4">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {c.label}
                      </p>
                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <span className="text-xl font-bold tabular-nums text-foreground">
                          {c.fmt(c.metric.total)}
                        </span>
                        <span className={cn('font-mono text-[11px] font-bold', getCcmDeltaTone(c.metric.delta_percent, false))}>
                          {formatCcmDelta(c.metric.delta_percent)}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* ROW 2 — PENDING ACTIONS (2x3 grid) */}
          <Card className="border-border bg-card shadow-card">
            <CardContent className="space-y-3 p-5">
              <h2 className="text-lg font-bold text-foreground">Pending Actions</h2>
              {summaryQuery.isLoading ? (
                <WidgetSkeleton rows={2} />
              ) : summaryQuery.isError || !summary ? (
                <WidgetError onRetry={() => void summaryQuery.refetch()} />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    { label: "Today's site visits", count: summary.pending_actions.today_site_visits, tone: summary.pending_actions.today_site_visits > 0 ? 'text-gold-bronze' : 'text-emerald-verified' },
                    { label: 'Bookings pending CRM verify', count: summary.pending_actions.bookings_pending_crm, tone: summary.pending_actions.bookings_pending_crm > 0 ? 'text-destructive' : 'text-emerald-verified' },
                    { label: 'New leads (first contact)', count: summary.pending_actions.new_leads_first_contact, tone: 'text-gold-bronze' },
                    { label: 'Total site visits today', count: summary.pending_actions.site_visits_today, tone: 'text-foreground' },
                    { label: 'Bookings in progress', count: summary.pending_actions.bookings_in_progress, tone: 'text-emerald-verified' },
                    { label: 'CRM verified', count: summary.pending_actions.crm_verified, tone: 'text-emerald-verified' },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2.5 text-xs">
                      <span className="font-medium text-muted-foreground">{item.label}</span>
                      <span className={cn('font-mono text-sm font-bold tabular-nums', item.tone)}>{item.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* ROW 3 — TODAY'S SITE VISITS (Actionable) */}
          <section id="se-today-visits">
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-4 p-5">
                <h2 className="text-lg font-bold text-foreground">
                  Today&apos;s Site Visits ({todaySv?.total ?? 0})
                </h2>
                {todaySvQuery.isLoading ? (
                  <WidgetSkeleton rows={3} />
                ) : todaySvQuery.isError || !todaySv ? (
                  <WidgetError onRetry={() => void todaySvQuery.refetch()} />
                ) : todaySv.site_visits.length === 0 ? (
                  <div className="rounded-xl bg-emerald-tint/60 py-6 text-center text-xs font-semibold text-emerald-tint-foreground">
                    No site visits scheduled for today.
                  </div>
                ) : (
                  <div className="divide-y divide-border rounded-xl border border-border">
                    {todaySv.site_visits.map((sv) => (
                      <div key={sv.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                        <div>
                          <p className="font-semibold text-foreground">
                            {sv.customer.name} ·{' '}
                            <span className="font-mono text-gold-bronze">{sv.lead_code}</span> ·{' '}
                            <span className="text-gold-bronze">
                              {sv.scheduled_time ?? 'TBD'}
                              {sv.hours_until_visit > 0 ? ` (${sv.hours_until_visit}h away)` : ' (Due)'}
                            </span>
                          </p>
                          <p className="text-muted-foreground">
                            {sv.project.name} · {sv.site_visit_code} · {sv.customer.mobile}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setCompleteTarget(sv)}
                            className="h-8 gap-1.5 text-xs"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Mark Complete
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* ROW 4 — UPCOMING SITE VISITS (Next 7 days) */}
          <Card className="border-border bg-card shadow-card">
            <CardContent className="space-y-4 p-5">
              <h2 className="text-lg font-bold text-foreground">
                Upcoming Site Visits — Next 7 Days ({upcomingSv?.total ?? 0})
              </h2>
              {upcomingSvQuery.isLoading ? (
                <WidgetSkeleton rows={3} />
              ) : upcomingSvQuery.isError || !upcomingSv ? (
                <WidgetError onRetry={() => void upcomingSvQuery.refetch()} />
              ) : upcomingSv.site_visits.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No upcoming site visits in next 7 days.
                </p>
              ) : (
                <div className="divide-y divide-border rounded-xl border border-border">
                  {upcomingSv.site_visits.map((sv) => (
                    <div key={sv.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                      <div className="flex items-center gap-2.5">
                        <Calendar className="h-4 w-4 text-gold-bronze" />
                        <span className="font-mono font-semibold text-foreground">
                          {sv.scheduled_date} {sv.scheduled_time ?? ''}
                        </span>
                        <span className="text-foreground">{sv.customer.name}</span>
                        <span className="text-muted-foreground">· {sv.project.name}</span>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground">{sv.site_visit_code}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* ROW 5 — NEW ASSIGNED LEADS (First Contact Pending) */}
          <section id="se-new-leads">
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-4 p-5">
                <h2 className="text-lg font-bold text-foreground">
                  New Leads — First Contact Pending ({newLeads?.total ?? 0})
                </h2>
                {newLeadsQuery.isLoading ? (
                  <WidgetSkeleton rows={3} />
                ) : newLeadsQuery.isError || !newLeads ? (
                  <WidgetError onRetry={() => void newLeadsQuery.refetch()} />
                ) : newLeads.leads.length === 0 ? (
                  <div className="rounded-xl bg-emerald-tint/60 py-6 text-center text-xs font-semibold text-emerald-tint-foreground">
                    No new leads for first contact.
                  </div>
                ) : (
                  <div className="divide-y divide-border rounded-xl border border-border">
                    {newLeads.leads.map((item) => (
                      <div key={item.lead_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                        <div>
                          <p className="font-semibold text-foreground">
                            {item.customer.name} ·{' '}
                            <span className="font-mono text-gold-bronze">{item.lead_code}</span> ·{' '}
                            <span className="rounded bg-portal-surface-low px-1.5 py-0.5 text-[10px]">
                              {item.source_display}
                            </span>
                          </p>
                          <p className="text-muted-foreground">
                            {item.project?.name ?? 'Enquiry'} · Assigned {item.assigned_at ? formatRelativeTime(item.assigned_at) : 'recently'}
                            {item.notes ? ` · ${item.notes}` : ''}
                          </p>
                        </div>
                        <span className="font-mono text-[11px] text-muted-foreground">{item.customer.mobile}</span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* ROW 6 — BOOKINGS IN PROGRESS + MY LEAD STATUS */}
          <section id="se-bookings" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-3 p-5">
                <h2 className="text-lg font-bold text-foreground">
                  Bookings in Progress ({bookings?.total ?? 0})
                </h2>
                {bookingsQuery.isLoading ? (
                  <WidgetSkeleton rows={3} />
                ) : bookingsQuery.isError || !bookings ? (
                  <WidgetError onRetry={() => void bookingsQuery.refetch()} />
                ) : bookings.bookings.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No bookings in progress.
                  </p>
                ) : (
                  <div className="divide-y divide-border rounded-xl border border-border">
                    {bookings.bookings.map((b) => (
                      <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                        <div>
                          <p className="font-mono font-bold text-gold-bronze">{b.booking_code}</p>
                          <p className="text-foreground">
                            {b.customer.name} · {b.project.name} ({b.unit.unit_number})
                          </p>
                          <p className="text-muted-foreground">{b.status_display}</p>
                        </div>
                        <span className="font-mono font-bold text-foreground">
                          {formatInrCompact(b.total_value)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-3 p-5">
                <h2 className="text-lg font-bold text-foreground">
                  My Lead Status ({statusData?.total ?? 0})
                </h2>
                {statusQuery.isLoading ? (
                  <WidgetSkeleton rows={4} />
                ) : statusQuery.isError || !statusData ? (
                  <WidgetError onRetry={() => void statusQuery.refetch()} />
                ) : statusData.total === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No leads assigned to you yet. Check back soon!
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {Object.entries(statusData.breakdown).map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between rounded-lg bg-portal-surface-low px-3 py-2">
                        <span className="capitalize text-muted-foreground">{k.replace(/_/g, ' ')}</span>
                        <span className="font-mono font-bold tabular-nums text-foreground">{v}</span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* ROW 7 — MY PERFORMANCE */}
          <Card className="border-border bg-card shadow-card">
            <CardContent className="space-y-3 p-5">
              <h2 className="text-lg font-bold text-foreground">
                My Performance · {fromDate} – {toDate}
              </h2>
              {perfQuery.isLoading ? (
                <WidgetSkeleton rows={2} />
              ) : perfQuery.isError || !perf ? (
                <WidgetError onRetry={() => void perfQuery.refetch()} />
              ) : perf.leads_assigned === 0 && perf.bookings_created === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No leads in this period.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Leads</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{perf.leads_assigned}</p>
                    <p className="text-[11px] text-muted-foreground">{perf.lead_to_booking_percent}% to booking</p>
                  </div>
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Site Visits</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{perf.site_visits_scheduled}</p>
                    <p className="text-[11px] text-emerald-verified">{perf.site_visits_completed} done</p>
                  </div>
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Bookings</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{perf.bookings_created}</p>
                    <p className="text-[11px] text-gold-bronze">{perf.bookings_confirmed} confirmed</p>
                  </div>
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Revenue</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-verified">{formatInrCompact(perf.revenue_confirmed)}</p>
                    <p className="text-[11px] text-muted-foreground">Avg {formatInrCompact(perf.avg_booking_value)}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* ROW 8 — RECENT ACTIVITY */}
          <section id="se-activity">
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-foreground">Recent Activity (last 10 events)</h2>
                  <Link href="#se-kpis" className="text-xs font-semibold text-gold-bronze hover:underline">
                    Back to top
                  </Link>
                </div>
                {activityQuery.isLoading ? (
                  <WidgetSkeleton rows={3} />
                ) : activityQuery.isError || !activity ? (
                  <WidgetError onRetry={() => void activityQuery.refetch()} />
                ) : activity.events.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">No recent activity.</p>
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {activity.events.map((ev, idx) => (
                      <li key={`${ev.type}-${ev.timestamp}-${idx}`} className="flex items-center gap-3 px-4 py-3 text-xs">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-background">
                          {ev.icon === 'phone' ? <Phone className="h-3.5 w-3.5 text-emerald-verified" /> : ev.icon === 'calendar' ? <Calendar className="h-3.5 w-3.5 text-gold-bronze" /> : ev.icon === 'building' ? <Building2 className="h-3.5 w-3.5 text-emerald-verified" /> : ev.icon === 'user-plus' ? <UserPlus className="h-3.5 w-3.5 text-gold-bronze" /> : <RefreshCw className="h-3.5 w-3.5 text-foreground" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-foreground">{ev.title}</p>
                          <p className="truncate text-muted-foreground">{ev.description}</p>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                          {formatRelativeTime(ev.timestamp)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </section>

          <SeMarkCompleteModal
            visit={completeTarget}
            onClose={() => setCompleteTarget(null)}
            onSuccess={() => queryClient.invalidateQueries({ queryKey: ['se-dash'] })}
          />
        </div>
      )}
    </CrmShell>
  );
}
