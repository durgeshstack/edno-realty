'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  FolderKanban,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { DateRangePicker } from '@/components/common/date-range-picker';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn, formatProjectName } from '@/lib/utils';
import {
  builderDashboardApi,
  type BuilderActivityFeedResponse,
  type BuilderDashboardSummaryResponse,
  type BuilderInventoryStatusResponse,
  type BuilderMappedCitiesResponse,
  type BuilderPendingBookingItem,
  type BuilderPendingBookingsResponse,
  type BuilderProjectStatusResponse,
} from '../api/builder-dashboard-api';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function getDefaultMonthRange(): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return { from: `${y}-${m}-01`, to: `${y}-${m}-${d}` };
}

function getPresetRange(preset: string): { from: string; to: string } {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  if (preset === 'this_month') return getDefaultMonthRange();
  if (preset === 'last_30_days') {
    const start = new Date(now.getTime() - 29 * 86400000);
    return { from: start.toISOString().slice(0, 10), to };
  }
  if (preset === 'this_quarter') {
    const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
    const start = new Date(Date.UTC(now.getFullYear(), qStartMonth, 1));
    return { from: start.toISOString().slice(0, 10), to };
  }
  if (preset === 'this_year') {
    return { from: `${now.getFullYear()}-01-01`, to };
  }
  return getDefaultMonthRange();
}

const PRESET_OPTIONS: DropdownOption<string>[] = [
  { value: 'this_month', label: 'This Month' },
  { value: 'last_30_days', label: 'Last 30 Days' },
  { value: 'this_quarter', label: 'This Quarter' },
  { value: 'this_year', label: 'This Year' },
  { value: 'custom', label: 'Custom Range' },
];

export function BuilderDashboardPage(): React.JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();
  const defaults = React.useMemo(() => getDefaultMonthRange(), []);

  const [from, setFrom] = React.useState(searchParams.get('from') || defaults.from);
  const [to, setTo] = React.useState(searchParams.get('to') || defaults.to);
  const [preset, setPreset] = React.useState<string>('this_month');

  const [summary, setSummary] = React.useState<BuilderDashboardSummaryResponse | null>(null);
  const [pendingBookings, setPendingBookings] =
    React.useState<BuilderPendingBookingsResponse | null>(null);
  const [projectStatus, setProjectStatus] =
    React.useState<BuilderProjectStatusResponse | null>(null);
  const [inventoryStatus, setInventoryStatus] =
    React.useState<BuilderInventoryStatusResponse | null>(null);
  const [mappedCities, setMappedCities] =
    React.useState<BuilderMappedCitiesResponse | null>(null);
  const [activityFeed, setActivityFeed] =
    React.useState<BuilderActivityFeedResponse | null>(null);

  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  // Quick Confirm / Reject Modal state
  const [actionBooking, setActionBooking] = React.useState<{
    item: BuilderPendingBookingItem;
    mode: 'confirm' | 'reject';
  } | null>(null);
  const [rejectReason, setRejectReason] = React.useState('');
  const [acting, setActing] = React.useState(false);

  const fetchAll = React.useCallback(async (f: string, t: string, bypassCache = false) => {
    if (bypassCache) setRefreshing(true);
    else setLoading(true);
    setErrorMsg(null);

    try {
      const [sumRes, pbRes, psRes, isRes, mcRes, afRes] = await Promise.allSettled([
        builderDashboardApi.getSummary(f, t, bypassCache),
        builderDashboardApi.getPendingBookings(bypassCache),
        builderDashboardApi.getProjectStatus(bypassCache),
        builderDashboardApi.getInventoryStatus(bypassCache),
        builderDashboardApi.getMappedCities(bypassCache),
        builderDashboardApi.getActivityFeed(bypassCache),
      ]);

      if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
      if (pbRes.status === 'fulfilled') setPendingBookings(pbRes.value);
      if (psRes.status === 'fulfilled') setProjectStatus(psRes.value);
      if (isRes.status === 'fulfilled') setInventoryStatus(isRes.value);
      if (mcRes.status === 'fulfilled') setMappedCities(mcRes.value);
      if (afRes.status === 'fulfilled') setActivityFeed(afRes.value);

      if (sumRes.status === 'rejected') {
        setErrorMsg('Unable to load builder dashboard summary.');
      } else if (bypassCache) {
        setToastMsg('Dashboard data refreshed');
        setTimeout(() => setToastMsg(null), 3000);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchAll(from, to, false);
  }, [fetchAll, from, to]);

  const applyRange = (nextFrom: string, nextTo: string, nextPreset: string) => {
    setFrom(nextFrom);
    setTo(nextTo);
    setPreset(nextPreset);
    router.replace(`/builder/dashboard?from=${nextFrom}&to=${nextTo}`, { scroll: false });
  };

  const handleConfirmOrReject = async () => {
    if (!actionBooking) return;
    setActing(true);
    try {
      if (actionBooking.mode === 'confirm') {
        await builderDashboardApi.confirmBooking(actionBooking.item.id);
        const msg = `Booking ${actionBooking.item.booking_code} confirmed`;
        setToastMsg(msg);
        showFeedbackFromNotice(msg, 'success');
      } else {
        await builderDashboardApi.rejectBooking(
          actionBooking.item.id,
          rejectReason.trim() || 'Rejected by builder',
        );
        const msg = `Booking ${actionBooking.item.booking_code} rejected`;
        setToastMsg(msg);
        showFeedbackFromNotice(msg, 'warning');
      }
      setActionBooking(null);
      setRejectReason('');
      setTimeout(() => setToastMsg(null), 4000);
      await fetchAll(from, to, true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process booking action.');
    } finally {
      setActing(false);
    }
  };

  const livePercent =
    projectStatus && projectStatus.total > 0
      ? Math.round((projectStatus.counts.published / projectStatus.total) * 100)
      : 0;

  const kpiCards = [
    {
      label: 'Projects',
      value: summary ? String(summary.kpi.total_projects.total) : '—',
      delta: summary?.kpi.total_projects.delta_percent ?? null,
      href: '/builder/projects',
      icon: FolderKanban,
      iconClass: 'text-gold-bronze',
    },
    {
      label: 'Units',
      value: summary ? String(summary.kpi.total_units.total) : '—',
      delta: summary?.kpi.total_units.delta_percent ?? null,
      href: '/builder/inventory',
      icon: Package,
      iconClass: 'text-muted-foreground',
    },
    {
      label: 'Bookings',
      value: summary ? String(summary.kpi.total_bookings.total) : '—',
      delta: summary?.kpi.total_bookings.delta_percent ?? null,
      href: '/builder/bookings',
      icon: CheckCircle2,
      iconClass: 'text-emerald-badge-foreground',
    },
    {
      label: 'Pending Confirm.',
      value: summary ? String(summary.kpi.pending_confirmation.total) : '—',
      delta: summary?.kpi.pending_confirmation.delta_percent ?? null,
      href: '/builder/bookings?status=pending',
      icon: Clock,
      iconClass: 'text-muted-foreground',
    },
    {
      label: 'Comm. Paid',
      value: summary ? formatInr(summary.kpi.commission_received.total) : '—',
      delta: summary?.kpi.commission_received.delta_percent ?? null,
      href: '/builder/commissions',
      icon: Wallet,
      iconClass: 'text-muted-foreground',
    },
    {
      label: 'Comm. Payable',
      value: summary ? formatInr(summary.kpi.commission_pending.total) : '—',
      delta: summary?.kpi.commission_pending.delta_percent ?? null,
      href: '/builder/commissions',
      icon: Building2,
      iconClass: 'text-muted-foreground',
    },
  ];

  return (
    <PageContainer className="mx-auto max-w-[1280px] space-y-5">
      {/* Welcome & Controls Row */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="truncate text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {summary ? `Welcome, ${summary.builder.name}` : 'Welcome'}
          </h1>
          <p className="text-xs text-muted-foreground tabular-nums">
            {summary
              ? `Last updated: ${new Date(summary.generated_at).toLocaleTimeString('en-IN').toLowerCase()}`
              : 'Your projects, unit inventory, and booking overview.'}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <div className="w-36">
            <StaticDropdown<string>
              options={PRESET_OPTIONS}
              value={preset}
              clearable={false}
              searchable={false}
              className="h-9 bg-card text-xs font-medium"
              onChange={(val) => {
                const p = typeof val === 'string' ? val : 'this_month';
                if (p === 'custom') {
                  setPreset('custom');
                  return;
                }
                const r = getPresetRange(p);
                applyRange(r.from, r.to, p);
              }}
            />
          </div>
          {preset === 'custom' ? (
            <DateRangePicker
              from={from}
              to={to}
              clearable={false}
              showPresets={false}
              className="h-9 w-64"
              onChange={(range) => applyRange(range.from, range.to, 'custom')}
            />
          ) : null}
          <Button
            variant="outline"
            size="sm"
            disabled={refreshing}
            onClick={() => void fetchAll(from, to, true)}
            className="h-9 gap-1.5 bg-card text-xs font-medium"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      </section>

      {toastMsg ? (
        <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          {toastMsg}
        </div>
      ) : null}

      {errorMsg ? (
        <div className="flex items-center justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          <span>{errorMsg}</span>
          <Button variant="outline" size="sm" onClick={() => void fetchAll(from, to, true)}>
            Retry
          </Button>
        </div>
      ) : null}

      {/* 6-Card KPI Strip */}
      <section aria-label="Key metrics" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} href={card.href} className="block min-w-0">
              <Card className="flex h-full flex-col gap-2 rounded-md border border-border bg-card p-4 transition-colors hover:border-gold/60">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] font-medium text-muted-foreground">
                    {card.label}
                  </span>
                  <Icon className={cn('h-4 w-4 shrink-0', card.iconClass)} />
                </div>
                <span className="truncate text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {loading && !summary ? '…' : card.value}
                </span>
                <span className="truncate text-[11px] text-muted-foreground tabular-nums">
                  {card.delta === null
                    ? 'vs prev period: —'
                    : `vs prev period: ${card.delta >= 0 ? `+${card.delta}%` : `${card.delta}%`}`}
                </span>
              </Card>
            </Link>
          );
        })}
      </section>

      {/* Pending Actions */}
      <Card className="flex flex-col gap-4 rounded-md border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-foreground">Pending Actions</h2>
          <Link
            href="/builder/projects"
            className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
          >
            View Projects
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Link
            href="/builder/projects?status=pending_approval"
            className="flex flex-col gap-1 rounded border border-border bg-surface-low p-4 transition-colors hover:border-gold/60"
          >
            <span className="text-xs text-muted-foreground">Projects Pending</span>
            <span className="text-xl font-bold text-foreground tabular-nums">
              {summary ? summary.pending_actions.projects_pending_approval : '—'}
            </span>
          </Link>
          <Link
            href="/builder/bookings?status=pending"
            className="flex flex-col gap-1 rounded border border-border bg-surface-low p-4 transition-colors hover:border-gold/60"
          >
            <span className="text-xs text-muted-foreground">Bookings Pending</span>
            <span className="text-xl font-bold text-foreground tabular-nums">
              {summary ? summary.pending_actions.bookings_pending_confirmation : '—'}
            </span>
          </Link>
          <Link
            href="/builder/inventory?status=pending"
            className="flex flex-col gap-1 rounded border border-border bg-surface-low p-4 transition-colors hover:border-gold/60"
          >
            <span className="text-xs text-muted-foreground">Inventory Pending</span>
            <span className="text-xl font-bold text-foreground tabular-nums">
              {summary ? summary.pending_actions.inventory_pending_verification : '—'}
            </span>
          </Link>
        </div>
      </Card>

      {/* Pending Booking Confirmations */}
      <Card className="flex flex-col gap-4 rounded-md border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-foreground tabular-nums">
            Pending Booking Confirmations ({pendingBookings?.total ?? 0})
          </h2>
          <Link
            href="/builder/bookings?status=pending"
            className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
          >
            View All
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {!pendingBookings || pendingBookings.bookings.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1.5 rounded border border-dashed border-border bg-surface-low px-4 py-8 text-center">
            <CheckCircle2 className="h-5 w-5 text-emerald-badge-foreground" />
            <p className="text-xs text-muted-foreground">
              All caught up! No pending confirmations.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {pendingBookings.bookings.map((b) => {
              const urgent = b.days_until_auto_cancel !== null && b.days_until_auto_cancel < 2;
              return (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded border border-border bg-surface-low p-3.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <Link
                      href={`/builder/bookings/${b.id}`}
                      className="font-mono font-semibold text-gold-bronze hover:underline"
                    >
                      {b.booking_code}
                    </Link>{' '}
                    <span className="font-medium text-foreground">
                      · {b.customer.name} · {b.unit.unit_number} ({b.unit.unit_type}) ·{' '}
                      {formatProjectName(b.project.name)}
                    </span>
                    <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatInr(b.total_value)}
                      </span>
                      {b.days_until_auto_cancel !== null ? (
                        <span className={urgent ? 'font-semibold text-destructive' : ''}>
                          · Auto-cancel in {b.days_until_auto_cancel} day
                          {b.days_until_auto_cancel === 1 ? '' : 's'}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() => setActionBooking({ item: b, mode: 'confirm' })}
                    >
                      Confirm
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setRejectReason('');
                        setActionBooking({ item: b, mode: 'reject' });
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Project Status & Inventory Status */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="flex flex-col gap-4 rounded-md border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-foreground tabular-nums">
              Project Status ({projectStatus?.total ?? 0})
            </h2>
            <span className="rounded-full bg-emerald-tint px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-tint-foreground">
              {livePercent}% Live
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {(
              [
                {
                  key: 'published',
                  label: 'Published',
                  labelClass: 'text-emerald-badge-foreground',
                },
                {
                  key: 'pending_approval',
                  label: 'Pending',
                  labelClass: 'text-muted-foreground',
                },
                {
                  key: 'draft',
                  label: 'Draft',
                  labelClass: 'text-gold-bronze',
                },
                {
                  key: 'rejected',
                  label: 'Rejected',
                  labelClass: 'text-muted-foreground',
                },
                {
                  key: 'archived',
                  label: 'Archived',
                  labelClass: 'text-muted-foreground',
                },
              ] as const
            ).map((st, idx) => (
              <Link
                key={st.key}
                href={`/builder/projects?status=${st.key}`}
                className={cn(
                  'flex flex-col items-center justify-center gap-1 rounded border border-border bg-surface-low p-3 transition-colors hover:border-gold/60',
                  idx === 4 && 'col-span-2 sm:col-span-1',
                )}
              >
                <span className={cn('text-[11px] font-medium', st.labelClass)}>{st.label}</span>
                <span className="text-lg font-bold text-foreground tabular-nums">
                  {projectStatus?.counts[st.key] ?? 0}
                </span>
              </Link>
            ))}
          </div>
        </Card>

        <Card className="flex flex-col gap-4 rounded-md border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-foreground tabular-nums">
              Inventory Status ({inventoryStatus?.total ?? 0})
            </h2>
            <Link
              href="/builder/inventory"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-gold-bronze hover:underline"
            >
              Add Units
              <Plus className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {(
              [
                { key: 'available', label: 'Available' },
                { key: 'booked', label: 'Booked' },
                { key: 'sold', label: 'Sold' },
                { key: 'blocked', label: 'Blocked' },
                { key: 'on_hold', label: 'On Hold' },
              ] as const
            ).map((st, idx) => (
              <Link
                key={st.key}
                href={`/builder/inventory?status=${st.key}`}
                className={cn(
                  'flex flex-col items-center justify-center gap-1 rounded border border-border bg-surface-low p-3 transition-colors hover:border-gold/60',
                  idx === 4 && 'col-span-2 sm:col-span-1',
                )}
              >
                <span className="text-[11px] font-medium text-muted-foreground">{st.label}</span>
                <span className="text-lg font-bold text-foreground tabular-nums">
                  {inventoryStatus?.counts[st.key] ?? 0}
                </span>
              </Link>
            ))}
          </div>
        </Card>
      </section>

      {/* Mapped Cities & Recent Activity */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-[0.85fr_1.15fr]">
        <Card className="flex flex-col justify-between gap-4 rounded-md border border-border bg-card p-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-foreground tabular-nums">
                Mapped Cities ({mappedCities?.cities.length ?? 0})
              </h2>
              <MapPin className="h-4 w-4 text-muted-foreground" />
            </div>

            {!mappedCities || mappedCities.cities.length === 0 ? (
              <p className="text-xs text-muted-foreground">No cities mapped. Contact Super Admin.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {mappedCities.cities.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-low px-3 py-1 text-xs font-medium text-foreground"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-emerald-badge-foreground"
                      aria-hidden="true"
                    />
                    {c.name} ({c.state_code})
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
            <span className="text-muted-foreground">RERA Compliance Desk</span>
            <span className="font-semibold text-emerald-badge-foreground">Active</span>
          </div>
        </Card>

        <Card className="flex flex-col gap-3 rounded-md border border-border bg-card p-5">
          <h2 className="text-base font-bold text-foreground">Recent Activity</h2>
          {!activityFeed || activityFeed.events.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">No recent activity.</p>
          ) : (
            <ul className="divide-y divide-border">
              {activityFeed.events.map((ev, idx) => (
                <li key={idx} className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
                  <Link href={ev.link} className="min-w-0 flex-1 hover:underline">
                    <p className="truncate text-sm font-semibold text-foreground">{ev.title}</p>
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      {ev.description}
                    </p>
                  </Link>
                  <span className="shrink-0 text-[11px] font-medium tabular-nums text-muted-foreground">
                    {new Date(ev.timestamp).toLocaleDateString('en-IN')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      {/* Quick Confirm / Reject Modal */}
      {actionBooking ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto p-6">
            <h3 className="text-base font-semibold text-foreground">
              {actionBooking.mode === 'confirm' ? 'Confirm Booking' : 'Reject Booking'} ·{' '}
              {actionBooking.item.booking_code}
            </h3>
            <p className="text-xs text-muted-foreground">
              {actionBooking.item.customer.name} · {formatProjectName(actionBooking.item.project.name)} ·{' '}
              {actionBooking.item.unit.unit_number} ({formatInr(actionBooking.item.total_value)})
            </p>
            {actionBooking.mode === 'reject' ? (
              <div className="space-y-1.5">
                <Label htmlFor="builder-reject-reason">Reason (optional)</Label>
                <Input
                  id="builder-reject-reason"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Enter reason for rejection..."
                />
              </div>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setActionBooking(null)}>
                Cancel
              </Button>
              <Button
                variant={actionBooking.mode === 'reject' ? 'destructive' : 'default'}
                size="sm"
                disabled={acting}
                onClick={() => void handleConfirmOrReject()}
              >
                {acting
                  ? 'Processing...'
                  : actionBooking.mode === 'confirm'
                    ? 'Confirm Booking'
                    : 'Reject Booking'}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </PageContainer>
  );
}
