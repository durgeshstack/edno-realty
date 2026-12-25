'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  Clock,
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
  fetchCceActivityFeed,
  fetchCceNewLeads,
  fetchCcePerformance,
  fetchCceSlaMonitor,
  fetchCceStatusBreakdown,
  fetchCceSummary,
} from '../api/cc-executive-dashboard.api';
import {
  CCM_DATE_PRESET_OPTIONS,
  formatCcmDelta,
  formatRelativeTime,
  getCcmDeltaTone,
  getCcmPresetRange,
  validateCcmClientRange,
  type CcmDatePreset,
} from '../utils/cc-manager-dashboard.utils';
import {
  CcExecutiveQuickCallModal,
  type QuickCallLeadTarget,
} from './cc-executive-quick-call-modal';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = ['call_center_executive'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '#cce-kpis' },
  { id: 'my-leads', label: 'My Leads', icon: ListFilter, href: '/crm/cc-executive/leads' },
  { id: 'followups', label: "Today's Follow-ups", icon: CalendarClock, href: '/crm/cc-executive/leads?followup_due=today' },
  { id: 'new-leads', label: 'First Call Queue', icon: Phone, href: '#cce-new-leads' },
  { id: 'activity', label: 'My Activity', icon: Activity, href: '#cce-activity' },
  { id: 'account', label: 'My Account', icon: User, href: '/crm/cc-executive/account' },
];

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

export function CallCenterExecutivePage() {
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
  const [callTarget, setCallTarget] = React.useState<QuickCallLeadTarget | null>(null);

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
    queryKey: ['cce-dash', 'summary', fromDate, toDate],
    queryFn: () => fetchCceSummary({ from: fromDate, to: toDate }),
    enabled: canQuery,
    staleTime: 60 * 1000,
  });
  const newLeadsQuery = useQuery({
    queryKey: ['cce-dash', 'new-leads'],
    queryFn: () => fetchCceNewLeads(false),
    staleTime: 30 * 1000,
  });
  const statusQuery = useQuery({
    queryKey: ['cce-dash', 'status-breakdown'],
    queryFn: () => fetchCceStatusBreakdown(false),
    staleTime: 5 * 60 * 1000,
  });
  const slaQuery = useQuery({
    queryKey: ['cce-dash', 'sla-monitor'],
    queryFn: () => fetchCceSlaMonitor(false),
    staleTime: 60 * 1000,
  });
  const perfQuery = useQuery({
    queryKey: ['cce-dash', 'performance', fromDate, toDate],
    queryFn: () => fetchCcePerformance({ from: fromDate, to: toDate }),
    enabled: canQuery,
    staleTime: 5 * 60 * 1000,
  });
  const activityQuery = useQuery({
    queryKey: ['cce-dash', 'activity-feed'],
    queryFn: () => fetchCceActivityFeed(false),
    staleTime: 30 * 1000,
  });

  const handleManualRefresh = async () => {
    if (!canQuery) return;
    setIsRefreshing(true);
    try {
      const [s, n, st, sl, p, a] = await Promise.all([
        fetchCceSummary({ from: fromDate, to: toDate, bypass_cache: true }),
        fetchCceNewLeads(true),
        fetchCceStatusBreakdown(true),
        fetchCceSlaMonitor(true),
        fetchCcePerformance({ from: fromDate, to: toDate, bypass_cache: true }),
        fetchCceActivityFeed(true),
      ]);
      queryClient.setQueryData(['cce-dash', 'summary', fromDate, toDate], s);
      queryClient.setQueryData(['cce-dash', 'new-leads'], n);
      queryClient.setQueryData(['cce-dash', 'status-breakdown'], st);
      queryClient.setQueryData(['cce-dash', 'sla-monitor'], sl);
      queryClient.setQueryData(['cce-dash', 'performance', fromDate, toDate], p);
      queryClient.setQueryData(['cce-dash', 'activity-feed'], a);
      setRefreshBanner('Data refreshed');
      window.setTimeout(() => setRefreshBanner(null), 3000);
    } catch {
      feedbackModal.error({
        title: 'Refresh Failed',
        description: 'Could not refresh dashboard widgets. Please try again.',
        referenceCode: 'ERR_CCE_REFRESH',
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['cce-dash'] });
  };

  const summary = summaryQuery.data;
  const newLeads = newLeadsQuery.data;
  const statusData = statusQuery.data;
  const sla = slaQuery.data;
  const perf = perfQuery.data;
  const activity = activityQuery.data;

  return (
    <CrmShell
      workspaceTag="CC Exec"
      roleLabel="CC Executive"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="dashboard"
      headerTitle={
        summary
          ? `Call Center Executive Dashboard · ${summary.executive.name}`
          : 'Call Center Executive Dashboard'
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
          {/* Date Range Filter (Only filter per CCE-01 §6 — no export) */}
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
          <section id="cce-kpis">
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
                {(
                  [
                    { label: 'My Leads', metric: summary.kpi.my_leads, invert: false },
                    { label: 'Contacted', metric: summary.kpi.contacted, invert: false },
                    { label: 'Interested', metric: summary.kpi.interested, invert: false },
                    { label: 'Converted to Visit', metric: summary.kpi.converted_to_site_visit, invert: false },
                    { label: 'SLA Breach', metric: summary.kpi.sla_breach, invert: true },
                    { label: 'Follow-up Due', metric: summary.kpi.followup_due, invert: true },
                  ] as const
                ).map((c) => (
                  <Card key={c.label} className="border-border bg-card shadow-card">
                    <CardContent className="p-4">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {c.label}
                      </p>
                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <span className="text-2xl font-bold tabular-nums text-foreground">
                          {c.metric.total}
                        </span>
                        <span className={cn('font-mono text-[11px] font-bold', getCcmDeltaTone(c.metric.delta_percent, c.invert))}>
                          {formatCcmDelta(c.metric.delta_percent)}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* ROW 2 — PENDING ACTIONS */}
          <Card className="border-border bg-card shadow-card">
            <CardContent className="space-y-3 p-5">
              <h2 className="text-lg font-bold text-foreground">Pending Actions</h2>
              {summaryQuery.isLoading ? (
                <WidgetSkeleton rows={2} />
              ) : summaryQuery.isError || !summary ? (
                <WidgetError onRetry={() => void summaryQuery.refetch()} />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {[
                    { label: 'Overdue follow-ups', count: summary.pending_actions.overdue_followups, tone: summary.pending_actions.overdue_followups > 0 ? 'text-destructive' : 'text-emerald-verified', href: '/crm/cc-executive/leads?followup_due=overdue' },
                    { label: "Today's follow-ups", count: summary.pending_actions.today_followups, tone: 'text-gold-bronze', href: '/crm/cc-executive/leads?followup_due=today' },
                    { label: 'SLA breached', count: summary.pending_actions.sla_breached, tone: summary.pending_actions.sla_breached > 0 ? 'text-destructive' : 'text-emerald-verified', href: '/crm/cc-executive/leads?sla=breached' },
                    { label: 'At-risk SLA', count: summary.pending_actions.at_risk_sla, tone: 'text-gold-bronze', href: '/crm/cc-executive/leads?sla=at_risk' },
                    { label: 'New (first call)', count: summary.pending_actions.new_leads_first_call, tone: 'text-emerald-verified', href: '/crm/cc-executive/leads?status=assigned' },
                  ].map((item) => (
                    <Link
                      key={item.label}
                      href={item.href}
                      className="flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2.5 text-xs transition-colors hover:border-gold"
                    >
                      <span className="font-medium text-muted-foreground">{item.label}</span>
                      <span className={cn('font-mono text-sm font-bold tabular-nums', item.tone)}>{item.count}</span>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* ROW 3 — NEW ASSIGNED LEADS (FIRST CALL PENDING) */}
          <section id="cce-new-leads">
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-4 p-5">
                <h2 className="text-lg font-bold text-foreground">
                  New Leads — First Call Pending ({newLeads?.total ?? 0})
                </h2>
                {newLeadsQuery.isLoading ? (
                  <WidgetSkeleton rows={3} />
                ) : newLeadsQuery.isError || !newLeads ? (
                  <WidgetError onRetry={() => void newLeadsQuery.refetch()} />
                ) : newLeads.leads.length === 0 ? (
                  <div className="rounded-xl bg-emerald-tint/60 py-6 text-center text-xs font-semibold text-emerald-tint-foreground">
                    No new leads for first call.
                  </div>
                ) : (
                  <div className="divide-y divide-border rounded-xl border border-border">
                    {newLeads.leads.map((item) => (
                      <div
                        key={item.lead_id}
                        className={cn(
                          'flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs',
                          item.urgency === 'urgent' && 'bg-destructive/5',
                        )}
                      >
                        <div>
                          <p className="font-semibold text-foreground">
                            {item.customer.name} ·{' '}
                            <span className="font-mono text-gold-bronze">{item.lead_code}</span>
                          </p>
                          <p className="text-muted-foreground">
                            {item.project?.name ?? 'Enquiry'} · Assigned {formatRelativeTime(item.assigned_at)}
                            {item.minutes_remaining !== null ? (
                              <span className={cn('ml-2 font-semibold', item.urgency === 'urgent' ? 'text-destructive' : 'text-gold-bronze')}>
                                Deadline: {item.minutes_remaining <= 0 ? 'Overdue' : `${item.minutes_remaining} min`}
                              </span>
                            ) : null}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            setCallTarget({
                              lead_id: item.lead_id,
                              lead_code: item.lead_code,
                              customer_name: item.customer.name,
                              customer_mobile: item.customer.mobile,
                              project_name: item.project?.name ?? null,
                            })
                          }
                          className="h-8 gap-1.5 text-xs"
                        >
                          <Phone className="h-3.5 w-3.5" /> Call Now
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* ROW 5 — STATUS BREAKDOWN + SLA MONITOR */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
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

            <Card className="border-gold/60 bg-card shadow-card">
              <CardContent className="space-y-3 p-5">
                <h2 className="text-lg font-bold text-foreground">SLA Monitor</h2>
                {slaQuery.isLoading ? (
                  <WidgetSkeleton rows={3} />
                ) : slaQuery.isError || !sla ? (
                  <WidgetError onRetry={() => void slaQuery.refetch()} />
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-3 text-center">
                      <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3">
                        <p className="text-[11px] font-bold uppercase text-destructive">Breached</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-destructive">{sla.breached}</p>
                      </div>
                      <div className="rounded-xl border border-gold/50 bg-gold-tint/50 p-3">
                        <p className="text-[11px] font-bold uppercase text-gold-bronze">At-Risk</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-gold-bronze">{sla.at_risk}</p>
                      </div>
                      <div className="rounded-xl border border-emerald-verified/40 bg-emerald-tint/40 p-3">
                        <p className="text-[11px] font-bold uppercase text-emerald-verified">On-Track</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-verified">{sla.on_track}</p>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      SLA Compliance:{' '}
                      <span className="font-mono font-bold text-emerald-verified">
                        {sla.sla_compliance_percent}%
                      </span>
                    </p>
                    {sla.breached === 0 ? (
                      <div className="rounded-lg bg-emerald-tint/60 py-2.5 text-center text-xs font-semibold text-emerald-tint-foreground">
                        All SLA on track.
                      </div>
                    ) : null}
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* ROW 6 — MY PERFORMANCE */}
          <Card className="border-border bg-card shadow-card">
            <CardContent className="space-y-3 p-5">
              <h2 className="text-lg font-bold text-foreground">
                My Performance · {fromDate} – {toDate}
              </h2>
              {perfQuery.isLoading ? (
                <WidgetSkeleton rows={2} />
              ) : perfQuery.isError || !perf ? (
                <WidgetError onRetry={() => void perfQuery.refetch()} />
              ) : perf.leads_assigned === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No leads in this period.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Leads</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{perf.leads_assigned}</p>
                    <p className="text-[11px] text-muted-foreground">Avg {perf.avg_calls_per_lead} calls/lead</p>
                  </div>
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Contacted</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{perf.contacted}</p>
                    <p className="text-[11px] font-semibold text-emerald-verified">{perf.contact_rate_percent}%</p>
                  </div>
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Interested</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{perf.interested}</p>
                    <p className="text-[11px] font-semibold text-gold-bronze">{perf.interested_rate_percent}%</p>
                  </div>
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Converted</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-verified">{perf.converted_to_site_visit}</p>
                    <p className="text-[11px] font-semibold text-emerald-verified">{perf.conversion_percent}%</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* ROW 7 — RECENT ACTIVITY */}
          <section id="cce-activity">
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-3 p-5">
                <h2 className="text-lg font-bold text-foreground">Recent Activity (last 10 events)</h2>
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
                          {ev.icon === 'phone' ? <Phone className="h-3.5 w-3.5 text-emerald-verified" /> : ev.icon === 'clock' ? <Clock className="h-3.5 w-3.5 text-gold-bronze" /> : ev.icon === 'alert-triangle' ? <AlertTriangle className="h-3.5 w-3.5 text-destructive" /> : ev.icon === 'user-plus' ? <UserPlus className="h-3.5 w-3.5 text-gold-bronze" /> : <RefreshCw className="h-3.5 w-3.5 text-foreground" />}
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

          <CcExecutiveQuickCallModal
            lead={callTarget}
            onClose={() => setCallTarget(null)}
            onSuccess={invalidateAll}
          />
        </div>
      )}
    </CrmShell>
  );
}
