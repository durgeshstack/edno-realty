'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BellRing,
  CalendarClock,
  Clock,
  LayoutDashboard,
  ListChecks,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  Trophy,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { cn } from '@/lib/utils';
import {
  fetchCcmActivityFeed,
  fetchCcmFollowupStatus,
  fetchCcmLeadQueue,
  fetchCcmSummary,
  fetchCcmTeamCapacity,
  fetchCcmTeamPerformance,
  fetchCcmTopPerformers,
  type CcmActivityFeedItem,
} from '../api/cc-manager-dashboard.api';
import {
  CCM_DATE_PRESET_OPTIONS,
  formatCcmDelta,
  formatIstTimestamp,
  formatRelativeTime,
  getCapacityBarClass,
  getCapacityTextClass,
  getCcmDeltaTone,
  getCcmPresetRange,
  validateCcmClientRange,
  type CcmDatePreset,
} from '../utils/cc-manager-dashboard.utils';
import {
  CcManagerReassignModal,
  type ReassignTargetLead,
} from './cc-manager-reassign-modal';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = ['call_center_manager'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard, href: '#ccm-kpis' },
  { id: 'leads', label: 'Leads Queue', icon: ListChecks, href: '/crm/cc-manager/leads' },
  { id: 'team', label: 'Team Management', icon: Users, href: '/crm/cc-manager/team' },
  { id: 'reports', label: 'Reports Center', icon: BarChart3, href: '/crm/cc-manager/reports' },
  { id: 'account', label: 'My Account', icon: User, href: '/crm/cc-manager/account' },
  { id: 'sla', label: 'Capacity & SLA', icon: BellRing, href: '#ccm-sla' },
  { id: 'followups', label: 'Follow-ups', icon: CalendarClock, href: '#ccm-followups' },
  { id: 'activity', label: 'Activity Feed', icon: Activity, href: '#ccm-activity' },
];

function WidgetSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 py-2" role="status" aria-label="Loading widget">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-4 animate-pulse rounded bg-portal-surface-low"
          style={{ width: `${95 - i * 12}%` }}
        />
      ))}
    </div>
  );
}

function WidgetError({ onRetry, label = 'Unable to load this section.' }: { onRetry: () => void; label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-destructive/40 bg-destructive/5 px-4 py-6 text-center">
      <AlertTriangle className="h-5 w-5 text-destructive" />
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry} className="h-7 text-xs">
        Retry
      </Button>
    </div>
  );
}

function ActivityIcon({ icon }: { icon: CcmActivityFeedItem['icon'] }) {
  switch (icon) {
    case 'phone':
      return <Phone className="h-3.5 w-3.5 text-emerald-verified" />;
    case 'user-plus':
      return <UserPlus className="h-3.5 w-3.5 text-gold-bronze" />;
    case 'refresh':
      return <RefreshCw className="h-3.5 w-3.5 text-foreground" />;
    case 'alert-triangle':
      return <AlertTriangle className="h-3.5 w-3.5 text-destructive" />;
    case 'map-pin':
      return <MapPin className="h-3.5 w-3.5 text-emerald-verified" />;
    case 'clock':
      return <Clock className="h-3.5 w-3.5 text-gold-bronze" />;
  }
}

export function CallCenterManagerPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const defaultRange = React.useMemo(() => getCcmPresetRange('this_month'), []);
  const urlFrom = searchParams.get('from');
  const urlTo = searchParams.get('to');

  const initialFrom = urlFrom && /^\d{4}-\d{2}-\d{2}$/.test(urlFrom) ? urlFrom : defaultRange.from;
  const initialTo = urlTo && /^\d{4}-\d{2}-\d{2}$/.test(urlTo) ? urlTo : defaultRange.to;

  const [preset, setPreset] = React.useState<CcmDatePreset>(
    urlFrom && urlTo ? 'custom' : 'this_month',
  );
  const [fromDate, setFromDate] = React.useState(initialFrom);
  const [toDate, setToDate] = React.useState(initialTo);
  const [rangeError, setRangeError] = React.useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [lastUpdatedIso, setLastUpdatedIso] = React.useState<string | null>(null);
  const [refreshBanner, setRefreshBanner] = React.useState<string | null>(null);
  const [reassignLead, setReassignLead] = React.useState<ReassignTargetLead | null>(null);

  // Sync URL with validated active range (CCM-01 §6)
  const syncUrl = React.useCallback(
    (nextFrom: string, nextTo: string) => {
      const next = new URLSearchParams(searchParams.toString());
      next.set('from', nextFrom);
      next.set('to', nextTo);
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const activeRangeError = React.useMemo(
    () => validateCcmClientRange(fromDate, toDate),
    [fromDate, toDate],
  );
  const canQuery = activeRangeError === null;

  const summaryQuery = useQuery({
    queryKey: ['ccm-dash', 'summary', fromDate, toDate],
    queryFn: () => fetchCcmSummary({ from: fromDate, to: toDate }),
    enabled: canQuery,
    staleTime: 60 * 1000,
  });
  const queueQuery = useQuery({
    queryKey: ['ccm-dash', 'lead-queue', fromDate, toDate],
    queryFn: () => fetchCcmLeadQueue({ from: fromDate, to: toDate }),
    enabled: canQuery,
    staleTime: 60 * 1000,
  });
  const teamPerfQuery = useQuery({
    queryKey: ['ccm-dash', 'team-performance', fromDate, toDate],
    queryFn: () => fetchCcmTeamPerformance({ from: fromDate, to: toDate }),
    enabled: canQuery,
    staleTime: 5 * 60 * 1000,
  });
  const capacityQuery = useQuery({
    queryKey: ['ccm-dash', 'team-capacity'],
    queryFn: () => fetchCcmTeamCapacity(false),
    staleTime: 5 * 60 * 1000,
  });
  const topPerformersQuery = useQuery({
    queryKey: ['ccm-dash', 'top-performers', fromDate, toDate],
    queryFn: () => fetchCcmTopPerformers({ from: fromDate, to: toDate }),
    enabled: canQuery,
    staleTime: 5 * 60 * 1000,
  });
  const followupsQuery = useQuery({
    queryKey: ['ccm-dash', 'followup-status'],
    queryFn: () => fetchCcmFollowupStatus(false),
    staleTime: 60 * 1000,
  });
  const activityQuery = useQuery({
    queryKey: ['ccm-dash', 'activity-feed'],
    queryFn: () => fetchCcmActivityFeed(false),
    staleTime: 30 * 1000,
  });

  React.useEffect(() => {
    if (summaryQuery.data?.generated_at) {
      setLastUpdatedIso(summaryQuery.data.generated_at);
    }
  }, [summaryQuery.data?.generated_at]);

  const handlePresetChange = (nextPreset: CcmDatePreset) => {
    setPreset(nextPreset);
    if (nextPreset === 'custom') return;
    const range = getCcmPresetRange(nextPreset);
    setFromDate(range.from);
    setToDate(range.to);
    setRangeError(null);
    syncUrl(range.from, range.to);
  };

  const handleCustomDateChange = (nextFrom: string, nextTo: string) => {
    setPreset('custom');
    setFromDate(nextFrom);
    setToDate(nextTo);
    const err = validateCcmClientRange(nextFrom, nextTo);
    setRangeError(err);
    if (!err) {
      syncUrl(nextFrom, nextTo);
    }
  };

  const invalidateAllWidgets = React.useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['ccm-dash'] });
  }, [queryClient]);

  const handleManualRefresh = async () => {
    if (activeRangeError) {
      setRangeError(activeRangeError);
      return;
    }
    setIsRefreshing(true);
    setRefreshBanner(null);
    try {
      const [summary] = await Promise.all([
        fetchCcmSummary({ from: fromDate, to: toDate, bypass_cache: true }),
        fetchCcmLeadQueue({ from: fromDate, to: toDate, bypass_cache: true }).then((d) =>
          queryClient.setQueryData(['ccm-dash', 'lead-queue', fromDate, toDate], d),
        ),
        fetchCcmTeamPerformance({ from: fromDate, to: toDate, bypass_cache: true }).then((d) =>
          queryClient.setQueryData(['ccm-dash', 'team-performance', fromDate, toDate], d),
        ),
        fetchCcmTeamCapacity(true).then((d) =>
          queryClient.setQueryData(['ccm-dash', 'team-capacity'], d),
        ),
        fetchCcmTopPerformers({ from: fromDate, to: toDate, bypass_cache: true }).then((d) =>
          queryClient.setQueryData(['ccm-dash', 'top-performers', fromDate, toDate], d),
        ),
        fetchCcmFollowupStatus(true).then((d) =>
          queryClient.setQueryData(['ccm-dash', 'followup-status'], d),
        ),
        fetchCcmActivityFeed(true).then((d) =>
          queryClient.setQueryData(['ccm-dash', 'activity-feed'], d),
        ),
      ]);
      queryClient.setQueryData(['ccm-dash', 'summary', fromDate, toDate], summary);
      setLastUpdatedIso(new Date().toISOString());
      setRefreshBanner('Data refreshed');
      window.setTimeout(() => setRefreshBanner(null), 3000);
    } catch {
      feedbackModal.error({
        title: 'Refresh Failed',
        description: 'Could not refresh one or more dashboard widgets. Please try again.',
        referenceCode: 'ERR_CCM_REFRESH',
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  const openFirstUnassignedAssign = () => {
    const first = queueQuery.data?.unassigned_preview?.[0];
    if (!first) return;
    setReassignLead({
      lead_id: first.lead_id,
      lead_code: first.lead_code,
      customer_name: first.customer_name,
      project_name: first.project_name,
      current_executive_name: null,
    });
  };

  const summary = summaryQuery.data;
  const queue = queueQuery.data;
  const capacity = capacityQuery.data;
  const teamPerf = teamPerfQuery.data;
  const topPerformers = topPerformersQuery.data;
  const followups = followupsQuery.data;
  const activity = activityQuery.data;

  const avgCapacity =
    capacity && capacity.team_size > 0
      ? Math.round(capacity.total_active_leads / capacity.team_size)
      : 0;

  return (
    <CrmShell
      workspaceTag="CC Mgr"
      roleLabel="CC Manager"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="overview"
      headerTitle={
        summary?.city?.name
          ? `Call Center Manager Dashboard · ${summary.city.name}`
          : 'Call Center Manager Dashboard'
      }
      headerBadge={
        <>
          <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
            {summary?.city?.name
              ? `${summary.city.name}${summary.city.state_code ? `, ${summary.city.state_code}` : ''}`
              : 'Call Center Team'}
          </span>
          <span className="font-mono text-[11px] font-bold text-emerald-verified">
            Team: {summary?.team_size ?? capacity?.team_size ?? 0} CC Executives
          </span>
        </>
      }
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          {lastUpdatedIso ? (
            <span
              className="hidden text-[11px] text-muted-foreground xl:inline"
              title={`IST: ${formatIstTimestamp(lastUpdatedIso)}`}
            >
              Last updated: {formatRelativeTime(lastUpdatedIso)}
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
      {(profile) => (
        <div className="space-y-6">
          {/* Date Range Filter Bar (Only filter allowed per CCM-01 §6 — no city/team/export) */}
          <Card className="border-border bg-card shadow-card">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">
                  {summary?.manager.name ?? profile.full_name}
                </span>
                {summary?.manager.employee_code ? (
                  <span className="rounded bg-portal-surface-low px-2 py-0.5 font-mono text-[11px]">
                    {summary.manager.employee_code}
                  </span>
                ) : null}
                {refreshBanner ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-tint px-2.5 py-0.5 text-[11px] font-semibold text-emerald-tint-foreground">
                    <ShieldCheck className="h-3 w-3" />
                    {refreshBanner}
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="w-40">
                  <StaticDropdown
                    options={CCM_DATE_PRESET_OPTIONS}
                    value={preset}
                    onChange={(val) => {
                      if (typeof val === 'string') handlePresetChange(val as CcmDatePreset);
                    }}
                    searchable={false}
                    clearable={false}
                    className="h-9 bg-background text-xs"
                  />
                </div>
                <Input
                  type="date"
                  aria-label="Start date"
                  value={fromDate}
                  onChange={(e) => handleCustomDateChange(e.target.value, toDate)}
                  className="h-9 w-36 bg-background text-xs"
                />
                <span className="text-xs text-muted-foreground">to</span>
                <Input
                  type="date"
                  aria-label="End date"
                  value={toDate}
                  onChange={(e) => handleCustomDateChange(fromDate, e.target.value)}
                  className="h-9 w-36 bg-background text-xs"
                />
              </div>
            </CardContent>
          </Card>

          {rangeError || activeRangeError ? (
            <div className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-xs font-medium text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {rangeError ?? activeRangeError}
            </div>
          ) : null}

          {/* ROW 1 — 6 KPI CARDS */}
          <section id="ccm-kpis" aria-label="Team KPI metrics">
            {summaryQuery.isLoading ? (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Card key={i} className="border-border bg-card shadow-card">
                    <CardContent className="p-4">
                      <WidgetSkeleton rows={2} />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : summaryQuery.isError || !summary ? (
              <WidgetError
                label="Could not load KPI summary."
                onRetry={() => void summaryQuery.refetch()}
              />
            ) : (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
                {(
                  [
                    {
                      label: 'Leads Assigned',
                      metric: summary.kpi.leads_assigned,
                      href: `/crm/cc-manager/leads?from=${fromDate}&to=${toDate}`,
                      invert: false,
                      highlight: false,
                    },
                    {
                      label: 'Contacted',
                      metric: summary.kpi.contacted,
                      href: '/crm/cc-manager/leads?status=first_call_completed',
                      invert: false,
                      highlight: false,
                    },
                    {
                      label: 'Interested',
                      metric: summary.kpi.interested,
                      href: '/crm/cc-manager/leads?status=interested',
                      invert: false,
                      highlight: false,
                    },
                    {
                      label: 'Converted to Site Visit',
                      metric: summary.kpi.converted_to_site_visit,
                      href: '/crm/cc-manager/leads?status=site_visit_scheduled',
                      invert: false,
                      highlight: false,
                    },
                    {
                      label: 'SLA Breach',
                      metric: summary.kpi.sla_breach,
                      href: '/crm/cc-manager/leads?sla_breached=true',
                      invert: true,
                      highlight: summary.kpi.sla_breach.total > 0,
                    },
                    {
                      label: 'Overdue Follow-up',
                      metric: summary.kpi.overdue_followup,
                      href: '/crm/cc-manager/leads?overdue_followups=true',
                      invert: true,
                      highlight: summary.kpi.overdue_followup.total > 0,
                    },
                  ] as const
                ).map((card) => (
                  <Link
                    key={card.label}
                    href={card.href}
                    className={cn(
                      'group flex flex-col justify-between rounded-xl border bg-card p-4 shadow-card transition-colors hover:border-gold',
                      card.highlight ? 'border-gold/70' : 'border-border',
                    )}
                  >
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      {card.label}
                    </span>
                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <span
                        className={cn(
                          'text-2xl font-bold tabular-nums',
                          card.highlight ? 'text-gold-bronze' : 'text-foreground',
                        )}
                      >
                        {card.metric.total}
                      </span>
                      <span
                        className={cn(
                          'font-mono text-[11px] font-bold tabular-nums',
                          getCcmDeltaTone(card.metric.delta_percent, card.invert),
                        )}
                      >
                        {formatCcmDelta(card.metric.delta_percent)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* ROW 2 — PENDING ACTIONS + LEAD QUEUE */}
          <section id="ccm-queue" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Pending Actions */}
            <Card className="border-border bg-card shadow-card lg:col-span-5">
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                      Action Required
                    </p>
                    <h2 className="text-lg font-bold text-foreground">Pending Actions</h2>
                  </div>
                  <Link
                    href="/crm/cc-manager/leads"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
                  >
                    View All <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {summaryQuery.isLoading ? (
                  <WidgetSkeleton rows={4} />
                ) : summaryQuery.isError || !summary ? (
                  <WidgetError onRetry={() => void summaryQuery.refetch()} />
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2.5">
                      <Link
                        href="/crm/cc-manager/leads?status=unassigned"
                        className="text-sm font-medium text-foreground hover:text-gold-bronze"
                      >
                        Unassigned leads
                      </Link>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold tabular-nums text-foreground">
                          {summary.pending_actions.unassigned_leads}
                        </span>
                        {summary.pending_actions.unassigned_leads > 0 &&
                        (queue?.unassigned_preview?.length ?? 0) > 0 ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={openFirstUnassignedAssign}
                            className="h-7 px-2.5 text-xs"
                          >
                            Assign Now
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    <Link
                      href="/crm/cc-manager/leads?sla_breached=true"
                      className="flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2.5 transition-colors hover:border-gold"
                    >
                      <span className="text-sm font-medium text-foreground">SLA breached</span>
                      <span
                        className={cn(
                          'font-mono text-sm font-bold tabular-nums',
                          summary.pending_actions.sla_breached > 0
                            ? 'text-destructive'
                            : 'text-emerald-verified',
                        )}
                      >
                        {summary.pending_actions.sla_breached}
                      </span>
                    </Link>

                    <Link
                      href="/crm/cc-manager/leads?overdue_followups=true"
                      className="flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2.5 transition-colors hover:border-gold"
                    >
                      <span className="text-sm font-medium text-foreground">Overdue follow-ups</span>
                      <span
                        className={cn(
                          'font-mono text-sm font-bold tabular-nums',
                          summary.pending_actions.overdue_followups > 0
                            ? 'text-gold-bronze'
                            : 'text-emerald-verified',
                        )}
                      >
                        {summary.pending_actions.overdue_followups}
                      </span>
                    </Link>

                    <Link
                      href="/crm/cc-manager/leads?at_risk=true"
                      className="flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2.5 transition-colors hover:border-gold"
                    >
                      <span className="text-sm font-medium text-foreground">
                        At-risk SLA (&lt; {summary.sla_first_call_minutes} min)
                      </span>
                      <span
                        className={cn(
                          'font-mono text-sm font-bold tabular-nums',
                          summary.pending_actions.at_risk_sla > 0
                            ? 'text-gold-bronze'
                            : 'text-emerald-verified',
                        )}
                      >
                        {summary.pending_actions.at_risk_sla}
                      </span>
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Lead Queue Status */}
            <Card className="border-border bg-card shadow-card lg:col-span-7">
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                      Call Center Pipeline
                    </p>
                    <h2 className="text-lg font-bold text-foreground">Lead Queue</h2>
                  </div>
                  <Link
                    href="/crm/cc-manager/leads"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
                  >
                    Go to Leads <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {queueQuery.isLoading ? (
                  <WidgetSkeleton rows={4} />
                ) : queueQuery.isError || !queue ? (
                  <WidgetError onRetry={() => void queueQuery.refetch()} />
                ) : queue.total === 0 ? (
                  <div className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                    No leads assigned to your team yet.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Horizontal stacked bar */}
                    <div className="flex h-3 w-full overflow-hidden rounded-full bg-portal-surface-low">
                      {(
                        [
                          { val: queue.unassigned, cls: 'bg-gold' },
                          { val: queue.assigned_in_progress, cls: 'bg-sky-500' },
                          { val: queue.awaiting_recontact, cls: 'bg-amber-500' },
                          { val: queue.interested, cls: 'bg-emerald-500' },
                          { val: queue.site_visit, cls: 'bg-emerald-verified' },
                          { val: queue.terminal, cls: 'bg-muted-foreground/40' },
                        ] as const
                      ).map((seg, idx) =>
                        seg.val > 0 ? (
                          <div
                            key={idx}
                            className={cn('h-full transition-all', seg.cls)}
                            style={{ width: `${(seg.val / Math.max(1, queue.total)) * 100}%` }}
                          />
                        ) : null,
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {(
                        [
                          { label: 'Unassigned', count: queue.unassigned, href: '/crm/cc-manager/leads?status=unassigned', dot: 'bg-gold' },
                          { label: 'Assigned (in progress)', count: queue.assigned_in_progress, href: '/crm/cc-manager/leads?status=assigned', dot: 'bg-sky-500' },
                          { label: 'First call pending', count: queue.first_call_pending, href: '/crm/cc-manager/leads?status=assigned', dot: 'bg-sky-400' },
                          { label: 'Awaiting re-contact', count: queue.awaiting_recontact, href: '/crm/cc-manager/leads?status=follow_up', dot: 'bg-amber-500' },
                          { label: 'Interested', count: queue.interested, href: '/crm/cc-manager/leads?status=interested', dot: 'bg-emerald-500' },
                          { label: 'Site visit', count: queue.site_visit, href: '/crm/cc-manager/leads?status=site_visit_scheduled', dot: 'bg-emerald-verified' },
                          { label: 'Terminal', count: queue.terminal, href: '/crm/cc-manager/leads?status=lost', dot: 'bg-muted-foreground/40' },
                        ] as const
                      ).map((item) => (
                        <Link
                          key={item.label}
                          href={item.href}
                          className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-xs transition-colors hover:border-gold"
                        >
                          <span className="flex items-center gap-2 truncate text-muted-foreground">
                            <span className={cn('h-2 w-2 shrink-0 rounded-full', item.dot)} />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span className="font-mono font-bold tabular-nums text-foreground">
                            {item.count}
                          </span>
                        </Link>
                      ))}
                    </div>

                    {queue.unassigned_preview.length > 0 ? (
                      <div className="space-y-2 border-t border-border pt-3">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          Quick Assign Unassigned Queue
                        </p>
                        <div className="space-y-1.5">
                          {queue.unassigned_preview.slice(0, 3).map((item) => (
                            <div
                              key={item.lead_id}
                              className="flex items-center justify-between gap-2 rounded-lg bg-portal-surface-low px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-mono font-bold text-gold-bronze">
                                  {item.lead_code}
                                </span>{' '}
                                <span className="font-medium text-foreground">
                                  {item.customer_name}
                                </span>
                                {item.project_name ? (
                                  <span className="text-muted-foreground"> · {item.project_name}</span>
                                ) : null}
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setReassignLead(item)}
                                className="h-7 shrink-0 px-2.5 text-xs hover:border-gold"
                              >
                                Assign
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">No unassigned leads in queue.</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* ROW 3 — TEAM PERFORMANCE TABLE */}
          <section id="ccm-team">
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                      Executive Metrics
                    </p>
                    <h2 className="text-lg font-bold text-foreground">
                      CC Executive Performance ({teamPerf?.team_size ?? 0} executives)
                    </h2>
                  </div>
                  <Link
                    href="/crm/cc-manager/team"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
                  >
                    View Team Performance <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {teamPerfQuery.isLoading ? (
                  <WidgetSkeleton rows={4} />
                ) : teamPerfQuery.isError || !teamPerf ? (
                  <WidgetError onRetry={() => void teamPerfQuery.refetch()} />
                ) : teamPerf.executives.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
                    No team members assigned. Contact City Admin.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full border-collapse text-left tabular-nums">
                      <thead>
                        <tr className="border-b border-border bg-portal-surface-low">
                          <th className="px-4 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            Name
                          </th>
                          <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            Leads
                          </th>
                          <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            Called
                          </th>
                          <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            Converted
                          </th>
                          <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            Conv. %
                          </th>
                          <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            SLA Br.
                          </th>
                          <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            Capacity
                          </th>
                          <th className="px-4 py-2.5 text-right text-[11px] font-bold uppercase text-muted-foreground">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border text-sm">
                        {teamPerf.executives.map((exec) => (
                          <tr
                            key={exec.id}
                            className="transition-colors hover:bg-portal-surface-low/60"
                          >
                            <td className="px-4 py-3">
                              <Link
                                href={`/crm/cc-manager/team/${exec.id}`}
                                className="font-semibold text-foreground hover:text-gold-bronze"
                              >
                                {exec.name}
                              </Link>
                              <span className="block font-mono text-[10px] text-muted-foreground">
                                {exec.employee_code}
                              </span>
                            </td>
                            <td className="px-3 py-3">{exec.leads_assigned}</td>
                            <td className="px-3 py-3">{exec.contacted}</td>
                            <td className="px-3 py-3 font-semibold text-emerald-verified">
                              {exec.converted_to_site_visit}
                            </td>
                            <td className="px-3 py-3 font-mono text-xs">{exec.conversion_percent}%</td>
                            <td
                              className={cn(
                                'px-3 py-3 font-mono text-xs font-bold',
                                exec.sla_breached_count > 0
                                  ? 'text-destructive'
                                  : 'text-emerald-verified',
                              )}
                            >
                              {exec.sla_breached_count}
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={cn(
                                  'font-mono text-xs font-semibold',
                                  getCapacityTextClass(exec.capacity_percent),
                                )}
                              >
                                {exec.active_leads}/{exec.max_capacity}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Button asChild variant="outline" size="sm" className="h-7 px-2.5 text-xs">
                                <Link href={`/crm/cc-manager/team/${exec.id}`}>View Leads</Link>
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* ROW 4 — TEAM CAPACITY + SLA MONITOR */}
          <section id="ccm-sla" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Team Capacity */}
            <Card className="border-border bg-card shadow-card lg:col-span-6">
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                      Workload Balance
                    </p>
                    <h2 className="text-lg font-bold text-foreground">
                      Team Capacity (avg {avgCapacity}/{capacity?.max_per_executive ?? 50})
                    </h2>
                  </div>
                  <span
                    className={cn(
                      'font-mono text-sm font-bold tabular-nums',
                      getCapacityTextClass(capacity?.team_capacity_percent ?? 0),
                    )}
                  >
                    {capacity?.team_capacity_percent ?? 0}%
                  </span>
                </div>

                {capacityQuery.isLoading ? (
                  <WidgetSkeleton rows={4} />
                ) : capacityQuery.isError || !capacity ? (
                  <WidgetError onRetry={() => void capacityQuery.refetch()} />
                ) : capacity.executives.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No team members assigned. Contact City Admin.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="h-3 overflow-hidden rounded-full bg-portal-surface-low">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            getCapacityBarClass(capacity.team_capacity_percent),
                          )}
                          style={{ width: `${Math.max(capacity.total_active_leads > 0 ? 4 : 0, capacity.team_capacity_percent)}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {capacity.total_active_leads} active leads across {capacity.total_capacity} total team slots
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      {capacity.executives.map((exec) => (
                        <div key={exec.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-foreground">{exec.name}</span>
                            <span
                              className={cn(
                                'font-mono font-semibold tabular-nums',
                                getCapacityTextClass(exec.percent),
                              )}
                            >
                              {exec.active_leads}/{exec.max} ({exec.percent}%)
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-portal-surface-low">
                            <div
                              className={cn('h-full rounded-full transition-all', getCapacityBarClass(exec.percent))}
                              style={{ width: `${Math.max(exec.active_leads > 0 ? 4 : 0, exec.percent)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* SLA Monitor */}
            <Card className="border-gold/70 bg-card shadow-card lg:col-span-6">
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                      {summary?.sla_first_call_minutes ?? 15}-Min Breach Prevention
                    </p>
                    <h2 className="text-lg font-bold text-foreground">SLA Monitor</h2>
                  </div>
                  <Link
                    href="/crm/cc-manager/leads?sla_breached=true"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
                  >
                    View SLA Details <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {summaryQuery.isLoading ? (
                  <WidgetSkeleton rows={3} />
                ) : summaryQuery.isError || !summary ? (
                  <WidgetError onRetry={() => void summaryQuery.refetch()} />
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-3">
                      <Link
                        href="/crm/cc-manager/leads?sla_breached=true"
                        className="rounded-xl border border-destructive/40 bg-destructive/5 p-3.5 text-center transition-colors hover:border-destructive"
                      >
                        <p className="text-[11px] font-bold uppercase text-destructive">Breached</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-destructive">
                          {summary.sla_monitor.breached}
                        </p>
                      </Link>
                      <Link
                        href="/crm/cc-manager/leads?at_risk=true"
                        className="rounded-xl border border-gold/50 bg-gold-tint/50 p-3.5 text-center transition-colors hover:border-gold"
                      >
                        <p className="text-[11px] font-bold uppercase text-gold-bronze">At-Risk</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-gold-bronze">
                          {summary.sla_monitor.at_risk}
                        </p>
                      </Link>
                      <div className="rounded-xl border border-emerald-verified/40 bg-emerald-tint/40 p-3.5 text-center">
                        <p className="text-[11px] font-bold uppercase text-emerald-verified">
                          On-Track
                        </p>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-verified">
                          {summary.sla_monitor.on_track}
                        </p>
                      </div>
                    </div>

                    {summary.sla_monitor.breached === 0 ? (
                      <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-tint/60 px-4 py-4 text-xs font-semibold text-emerald-tint-foreground">
                        <ShieldCheck className="h-4 w-4" />
                        All caught up! No SLA breaches.
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {summary.sla_monitor.breached} lead(s) have exceeded the{' '}
                        {summary.sla_first_call_minutes}-minute first-call SLA target. Review and
                        reassign promptly.
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* ROW 5 — TOP PERFORMERS + FOLLOW-UP STATUS */}
          <section id="ccm-followups" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Top Performers */}
            <Card className="border-border bg-card shadow-card lg:col-span-6">
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                      Conversions Leaderboard
                    </p>
                    <h2 className="text-lg font-bold text-foreground">Top Performers (Top 5)</h2>
                  </div>
                  <Trophy className="h-5 w-5 text-gold" />
                </div>

                {topPerformersQuery.isLoading ? (
                  <WidgetSkeleton rows={4} />
                ) : topPerformersQuery.isError || !topPerformers ? (
                  <WidgetError onRetry={() => void topPerformersQuery.refetch()} />
                ) : topPerformers.performers.length === 0 ||
                  topPerformers.performers.every((p) => p.conversions === 0) ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No conversions yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {topPerformers.performers.map((p) => {
                      const medal =
                        p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : p.rank === 3 ? '🥉' : `${p.rank}.`;
                      return (
                        <Link
                          key={p.id}
                          href={`/crm/cc-manager/team/${p.id}`}
                          className="flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm transition-colors hover:border-gold"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="w-6 text-center font-mono text-sm font-bold">
                              {medal}
                            </span>
                            <span className="font-semibold text-foreground">{p.name}</span>
                          </div>
                          <div className="flex items-center gap-3 tabular-nums">
                            <span className="text-xs font-bold text-emerald-verified">
                              {p.conversions} conv.
                            </span>
                            <span
                              className={cn(
                                'font-mono text-[11px] font-semibold',
                                getCcmDeltaTone(p.delta_percent),
                              )}
                            >
                              {formatCcmDelta(p.delta_percent)}
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Follow-up Status */}
            <Card className="border-border bg-card shadow-card lg:col-span-6">
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                      IST Schedule
                    </p>
                    <h2 className="text-lg font-bold text-foreground">Follow-up Status</h2>
                  </div>
                  <Link
                    href="/crm/cc-manager/leads?overdue_followups=true"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
                  >
                    View Follow-ups <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {followupsQuery.isLoading ? (
                  <WidgetSkeleton rows={4} />
                ) : followupsQuery.isError || !followups ? (
                  <WidgetError onRetry={() => void followupsQuery.refetch()} />
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {(
                        [
                          { label: 'Overdue', value: followups.overdue, href: '/crm/cc-manager/leads?overdue_followups=true', danger: followups.overdue > 0 },
                          { label: 'Today', value: followups.today, href: '/crm/cc-manager/leads?followup=today', danger: false },
                          { label: 'Tomorrow', value: followups.tomorrow, href: '/crm/cc-manager/leads?followup=tomorrow', danger: false },
                          { label: 'This week', value: followups.this_week, href: '/crm/cc-manager/leads?followup=week', danger: false },
                        ] as const
                      ).map((b) => (
                        <Link
                          key={b.label}
                          href={b.href}
                          className="rounded-xl border border-border bg-background p-3 text-center transition-colors hover:border-gold"
                        >
                          <p className="text-[11px] font-bold uppercase text-muted-foreground">
                            {b.label}
                          </p>
                          <p
                            className={cn(
                              'mt-1 text-xl font-bold tabular-nums',
                              b.danger ? 'text-destructive' : 'text-foreground',
                            )}
                          >
                            {b.value}
                          </p>
                        </Link>
                      ))}
                    </div>

                    {followups.overdue_list.length === 0 ? (
                      <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-tint/60 px-4 py-3 text-xs font-semibold text-emerald-tint-foreground">
                        <ShieldCheck className="h-4 w-4" />
                        No overdue follow-ups.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {followups.overdue_list.slice(0, 4).map((item) => (
                          <div
                            key={`${item.lead_id}-${item.next_followup_at}`}
                            className="flex items-center justify-between gap-2 rounded-lg bg-portal-surface-low px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-mono font-bold text-gold-bronze">
                                {item.lead_code}
                              </span>{' '}
                              <span className="font-medium text-foreground">
                                {item.customer_name}
                              </span>
                              <span className="block text-[11px] text-muted-foreground">
                                {item.assigned_to} · {item.overdue_hours}h overdue
                              </span>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setReassignLead({
                                  lead_id: item.lead_id,
                                  lead_code: item.lead_code,
                                  customer_name: item.customer_name,
                                  project_name: null,
                                  current_executive_name: item.assigned_to,
                                })
                              }
                              className="h-7 shrink-0 px-2.5 text-xs hover:border-gold"
                            >
                              Reassign
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* ROW 6 — ACTIVITY FEED (LAST 10 EVENTS) */}
          <section id="ccm-activity">
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-4 p-5">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                    Team Timeline
                  </p>
                  <h2 className="text-lg font-bold text-foreground">
                    Recent Activity (last 10 team events)
                  </h2>
                </div>

                {activityQuery.isLoading ? (
                  <WidgetSkeleton rows={4} />
                ) : activityQuery.isError || !activity ? (
                  <WidgetError onRetry={() => void activityQuery.refetch()} />
                ) : activity.events.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No recent activity.
                  </p>
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {activity.events.map((ev, idx) => (
                      <li key={`${ev.type}-${ev.timestamp}-${idx}`}>
                        <Link
                          href={ev.link}
                          className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-portal-surface-low/60"
                        >
                          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-background">
                            <ActivityIcon icon={ev.icon} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-foreground">
                              {ev.title}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {ev.description}
                            </p>
                          </div>
                          <span
                            className="shrink-0 font-mono text-[11px] text-muted-foreground"
                            title={formatIstTimestamp(ev.timestamp)}
                          >
                            {formatRelativeTime(ev.timestamp)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </section>

          <CcManagerReassignModal
            lead={reassignLead}
            executives={capacity?.executives ?? []}
            onClose={() => setReassignLead(null)}
            onSuccess={invalidateAllWidgets}
          />
        </div>
      )}
    </CrmShell>
  );
}
