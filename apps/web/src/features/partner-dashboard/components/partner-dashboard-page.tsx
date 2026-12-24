'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  IndianRupee,
  MapPin,
  RefreshCw,
  Share2,
  UserPlus,
} from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { encodeRouteId } from '@/lib/url-id';
import { cn } from '@/lib/utils';
import {
  partnerDashboardApi,
  type PartnerActivityFeedResponse,
  type PartnerLeadFunnelResponse,
  type PartnerMappedCitiesResponse,
  type PartnerReferralCodeResponse,
  type PartnerSummaryResponse,
  type PartnerTopProjectsResponse,
} from '../api/partner-dashboard-api';

type DatePreset = 'today' | 'week' | 'month' | 'quarter' | 'year' | 'custom';

const PRESET_OPTIONS: DropdownOption<DatePreset>[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
  { value: 'quarter', label: 'This Quarter' },
  { value: 'year', label: 'This Year' },
  { value: 'custom', label: 'Custom Range' },
];

function getPresetRange(preset: Exclude<DatePreset, 'custom'>): { from: string; to: string } {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  if (preset === 'today') return { from: to, to };
  if (preset === 'week') {
    const start = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    return { from: start.toISOString().slice(0, 10), to };
  }
  if (preset === 'quarter') {
    const qStartMonth = Math.floor(now.getUTCMonth() / 3) * 3;
    const from = `${now.getUTCFullYear()}-${String(qStartMonth + 1).padStart(2, '0')}-01`;
    return { from, to };
  }
  if (preset === 'year') {
    return { from: `${now.getUTCFullYear()}-01-01`, to };
  }
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  return { from: `${now.getUTCFullYear()}-${m}-01`, to };
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}

function DeltaBadge({ delta }: { delta: number | null | undefined }) {
  if (delta === null) {
    return (
      <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
        New
      </span>
    );
  }
  if (delta === undefined || delta === 0) {
    return <span className="text-xs font-medium text-muted-foreground tabular-nums">0%</span>;
  }
  if (delta > 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
        <ArrowUpRight className="h-3.5 w-3.5" />+{delta.toFixed(1)}%
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 text-xs font-medium text-destructive tabular-nums">
      <ArrowDownRight className="h-3.5 w-3.5" />
      {delta.toFixed(1)}%
    </span>
  );
}

function WidgetSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2.5 animate-pulse">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="h-9 rounded-md bg-muted/60" />
      ))}
    </div>
  );
}

function ActivityIcon({ icon }: { icon: string }) {
  switch (icon) {
    case 'user-plus':
      return <UserPlus className="h-4 w-4 text-primary" />;
    case 'check-circle':
      return <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
    case 'dollar-sign':
      return <IndianRupee className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
    case 'credit-card':
      return <CreditCard className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
    default:
      return <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
  }
}

export function PartnerDashboardPage(): React.JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRange = React.useMemo(() => {
    const urlFrom = searchParams.get('from');
    const urlTo = searchParams.get('to');
    if (urlFrom && urlTo) return { preset: 'custom' as DatePreset, from: urlFrom, to: urlTo };
    return { preset: 'month' as DatePreset, ...getPresetRange('month') };
  }, [searchParams]);

  const [preset, setPreset] = React.useState<DatePreset>(initialRange.preset);
  const [from, setFrom] = React.useState(initialRange.from);
  const [to, setTo] = React.useState(initialRange.to);
  const [dateError, setDateError] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);

  const [summary, setSummary] = React.useState<PartnerSummaryResponse | null>(null);
  const [funnel, setFunnel] = React.useState<PartnerLeadFunnelResponse | null>(null);
  const [topProjects, setTopProjects] = React.useState<PartnerTopProjectsResponse | null>(null);
  const [mappedCities, setMappedCities] = React.useState<PartnerMappedCitiesResponse | null>(null);
  const [referral, setReferral] = React.useState<PartnerReferralCodeResponse | null>(null);
  const [activity, setActivity] = React.useState<PartnerActivityFeedResponse | null>(null);

  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string | null>>({});
  const [lastUpdatedAt, setLastUpdatedAt] = React.useState<number>(() => Date.now());
  const [, setTick] = React.useState(0);

  // Update "Last updated" relative label every 30s (pp1.md §11)
  React.useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const showToast = React.useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2000);
  }, []);

  const fetchAll = React.useCallback(
    async (f: string, t: string, bypassCache = false) => {
      const fromMs = Date.parse(`${f}T00:00:00Z`);
      const toMs = Date.parse(`${t}T00:00:00Z`);
      if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || fromMs > toMs) {
        setDateError('Start date must be before or equal to end date.');
        return;
      }
      const days = Math.floor((toMs - fromMs) / (24 * 60 * 60 * 1000)) + 1;
      if (days > 730) {
        setDateError('Date range cannot exceed 2 years (730 days).');
        return;
      }
      setDateError(null);
      if (bypassCache) setRefreshing(true);
      else setLoading(true);

      const nextErrors: Record<string, string | null> = {};
      await Promise.all([
        partnerDashboardApi
          .getSummary(f, t, bypassCache)
          .then(setSummary)
          .catch((e: unknown) => {
            nextErrors.summary = e instanceof Error ? e.message : 'Failed to load summary.';
          }),
        partnerDashboardApi
          .getLeadFunnel(f, t, bypassCache)
          .then(setFunnel)
          .catch((e: unknown) => {
            nextErrors.funnel = e instanceof Error ? e.message : 'Failed to load funnel.';
          }),
        partnerDashboardApi
          .getTopProjects(f, t, bypassCache)
          .then(setTopProjects)
          .catch((e: unknown) => {
            nextErrors.projects = e instanceof Error ? e.message : 'Failed to load top projects.';
          }),
        partnerDashboardApi
          .getMappedCities(bypassCache)
          .then(setMappedCities)
          .catch((e: unknown) => {
            nextErrors.cities = e instanceof Error ? e.message : 'Failed to load mapped cities.';
          }),
        partnerDashboardApi
          .getReferralCode(bypassCache)
          .then(setReferral)
          .catch((e: unknown) => {
            nextErrors.referral = e instanceof Error ? e.message : 'Failed to load referral code.';
          }),
        partnerDashboardApi
          .getActivityFeed(bypassCache)
          .then(setActivity)
          .catch((e: unknown) => {
            nextErrors.activity = e instanceof Error ? e.message : 'Failed to load activity feed.';
          }),
      ]);

      setErrors(nextErrors);
      setLastUpdatedAt(Date.now());
      setLoading(false);
      setRefreshing(false);
      if (bypassCache) showToast('Data refreshed');
    },
    [showToast],
  );

  React.useEffect(() => {
    void fetchAll(from, to, false);
  }, [fetchAll, from, to]);

  function applyRange(nextFrom: string, nextTo: string, nextPreset: DatePreset) {
    setPreset(nextPreset);
    setFrom(nextFrom);
    setTo(nextTo);
    router.replace(`/partner/dashboard?from=${nextFrom}&to=${nextTo}`, { scroll: false });
  }

  function handleCopy(text: string, label: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text);
    }
    showToast(label);
  }

  const lastUpdatedMins = Math.floor((Date.now() - lastUpdatedAt) / 60000);
  const lastUpdatedLabel =
    lastUpdatedMins < 1 ? 'just now' : `${lastUpdatedMins} min ago`;

  const kpiCards = [
    {
      key: 'leads',
      label: 'Leads Submitted',
      value: summary ? summary.kpi.total_leads.total.toLocaleString('en-IN') : '—',
      delta: summary?.kpi.total_leads.delta_percent,
      href: '/partner/leads',
    },
    {
      key: 'approved',
      label: 'Approved Leads',
      value: summary ? summary.kpi.approved_leads.total.toLocaleString('en-IN') : '—',
      delta: summary?.kpi.approved_leads.delta_percent,
      href: '/partner/leads?status=approved',
    },
    {
      key: 'bookings',
      label: 'Confirmed Bookings',
      value: summary ? summary.kpi.total_bookings.total.toLocaleString('en-IN') : '—',
      delta: summary?.kpi.total_bookings.delta_percent,
      href: '/partner/bookings',
    },
    {
      key: 'earned',
      label: 'Commission Earned',
      value: summary ? formatInr(summary.kpi.commission_earned.total) : '—',
      delta: summary?.kpi.commission_earned.delta_percent,
      href: '/partner/commissions',
    },
    {
      key: 'paid',
      label: 'Commission Paid',
      value: summary ? formatInr(summary.kpi.commission_paid.total) : '—',
      delta: summary?.kpi.commission_paid.delta_percent,
      href: '/partner/commissions?status=paid',
    },
  ];

  const cs = summary?.commission_summary;

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={
          summary
            ? `Partner Dashboard · ${summary.partner.name}`
            : 'Partner Dashboard'
        }
        description={
          summary
            ? `${summary.partner.partner_code} · Own performance snapshot · Last updated ${lastUpdatedLabel}`
            : `Own performance snapshot · Last updated ${lastUpdatedLabel}`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-40">
              <StaticDropdown<DatePreset>
                options={PRESET_OPTIONS}
                value={preset}
                onChange={(v) => {
                  const p = (v as DatePreset) ?? 'month';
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
              <div className="flex items-center gap-1.5">
                <Input
                  type="date"
                  value={from}
                  aria-label="From date"
                  className="h-9 w-36"
                  onChange={(e) => setFrom(e.target.value)}
                />
                <Input
                  type="date"
                  value={to}
                  aria-label="To date"
                  className="h-9 w-36"
                  onChange={(e) => setTo(e.target.value)}
                />
                <Button size="sm" onClick={() => applyRange(from, to, 'custom')}>
                  Apply
                </Button>
              </div>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              disabled={refreshing}
              onClick={() => void fetchAll(from, to, true)}
            >
              <RefreshCw className={cn('mr-1.5 h-3.5 w-3.5', refreshing && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        }
      />

      {dateError ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          {dateError}
        </div>
      ) : null}

      {toast ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-700 dark:text-emerald-400"
        >
          {toast}
        </div>
      ) : null}

      {/* Row 1: 5 KPI Cards (Stitch KPI Grid layout + app theme) */}
      <section aria-label="Own Performance KPIs" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {kpiCards.map((card) => (
          <Link key={card.key} href={card.href} className="group block">
            <Card className="flex h-full flex-col justify-between gap-2 p-4 transition-colors group-hover:border-primary/40">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {card.label}
              </span>
              {loading && !summary ? (
                <div className="h-7 w-24 animate-pulse rounded bg-muted/60" />
              ) : (
                <span className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {card.value}
                </span>
              )}
              <div className="flex items-center justify-between">
                <DeltaBadge delta={card.delta} />
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
            </Card>
          </Link>
        ))}
      </section>

      {/* Main Split (Stitch 8/4 layout) */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left 8 Columns: Lead Funnel, Top Projects, Activity Feed */}
        <div className="space-y-6 lg:col-span-8">
          {/* Lead Funnel (4 stages) */}
          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-foreground">Lead Funnel</h2>
                <p className="text-xs text-muted-foreground">
                  Submitted → Approved → Booking → Verified
                </p>
              </div>
              {funnel ? (
                <div className="flex gap-4 text-xs text-muted-foreground tabular-nums">
                  <span>
                    Lead → Booking:{' '}
                    <strong className="text-foreground">
                      {funnel.conversion.submitted_to_booking_percent}%
                    </strong>
                  </span>
                  <span>
                    Booking → Verified:{' '}
                    <strong className="text-foreground">
                      {funnel.conversion.booking_to_verified_percent}%
                    </strong>
                  </span>
                </div>
              ) : null}
            </div>

            {errors.funnel ? (
              <div className="flex items-center justify-between rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <span>{errors.funnel}</span>
                <Button size="sm" variant="outline" onClick={() => void fetchAll(from, to, true)}>
                  Retry
                </Button>
              </div>
            ) : loading && !funnel ? (
              <WidgetSkeleton rows={4} />
            ) : funnel && funnel.stages.submitted === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center">
                <p className="text-sm text-muted-foreground">
                  You haven&apos;t submitted any leads yet for this period.
                </p>
                <Button asChild size="sm" className="mt-3">
                  <Link href="/partner/leads">Submit Lead</Link>
                </Button>
              </div>
            ) : funnel ? (
              <div className="space-y-3">
                {(
                  [
                    { key: 'submitted', label: 'Submitted', val: funnel.stages.submitted, delta: funnel.delta_percent.submitted },
                    { key: 'approved', label: 'Approved', val: funnel.stages.approved, delta: funnel.delta_percent.approved },
                    { key: 'booking', label: 'Booking', val: funnel.stages.booking, delta: funnel.delta_percent.booking },
                    { key: 'verified', label: 'Verified', val: funnel.stages.verified, delta: funnel.delta_percent.verified },
                  ] as const
                ).map((stage) => {
                  const pct =
                    funnel.stages.submitted > 0
                      ? Math.round((stage.val / funnel.stages.submitted) * 100)
                      : 0;
                  return (
                    <div key={stage.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground">{stage.label}</span>
                        <div className="flex items-center gap-3 tabular-nums">
                          <DeltaBadge delta={stage.delta} />
                          <span className="font-semibold text-foreground">{stage.val}</span>
                        </div>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${Math.max(pct, stage.val > 0 ? 4 : 0)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </Card>

          {/* Top Projects (Top 5) */}
          <Card className="space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-foreground">Top Projects (Top 5)</h2>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/partner/projects">View All Projects</Link>
              </Button>
            </div>

            {errors.projects ? (
              <p className="text-xs text-destructive">{errors.projects}</p>
            ) : loading && !topProjects ? (
              <WidgetSkeleton rows={4} />
            ) : !topProjects || topProjects.projects.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                No projects to show yet.
              </p>
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border">
                {topProjects.projects.map((p, idx) => (
                  <Link
                    key={p.id}
                    href={`/partner/projects/${encodeRouteId(p.id)}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-muted/40"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                        {idx + 1}
                      </span>
                      <div>
                        <p className="font-medium text-foreground">{p.project_name}</p>
                        <p className="text-xs text-muted-foreground">{p.city.name}</p>
                      </div>
                    </div>
                    <div className="text-right text-xs text-muted-foreground tabular-nums">
                      <span className="font-semibold text-foreground">{p.leads}</span> leads ·{' '}
                      <span className="font-semibold text-foreground">{p.bookings}</span> bookings
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Activity Feed (Last 10 events) */}
          <Card className="space-y-4 p-5">
            <h2 className="text-base font-semibold text-foreground">Recent Activity</h2>
            {errors.activity ? (
              <p className="text-xs text-destructive">{errors.activity}</p>
            ) : loading && !activity ? (
              <WidgetSkeleton rows={5} />
            ) : !activity || activity.events.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">No recent activity</p>
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border">
                {activity.events.map((ev, idx) => (
                  <Link
                    key={`${ev.type}-${idx}`}
                    href={ev.link}
                    className="flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 rounded-full bg-muted p-1.5">
                        <ActivityIcon icon={ev.icon} />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">{ev.title}</p>
                        <p className="text-xs text-muted-foreground">{ev.description}</p>
                      </div>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatRelativeTime(ev.timestamp)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right 4 Columns: Commission Summary, Payout CTA, Mapped Cities, Referral Code */}
        <div className="space-y-6 lg:col-span-4">
          {/* Commission Summary (All-time) */}
          <Card className="space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-foreground">Commission Summary</h2>
              <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                All-time
              </span>
            </div>
            {loading && !cs ? (
              <WidgetSkeleton rows={4} />
            ) : cs ? (
              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Earned</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatInr(cs.earned_all_time)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Paid</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatInr(cs.paid_all_time)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Payable</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatInr(cs.payable)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Clawback Pending</span>
                  <span className="font-semibold text-destructive tabular-nums">
                    {formatInr(cs.clawback_pending)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-border pt-2.5 font-semibold">
                  <span className="text-foreground">Available</span>
                  <span className="text-foreground tabular-nums">
                    {formatInr(cs.available_for_payout)}
                  </span>
                </div>
                <Button variant="outline" size="sm" className="mt-2 w-full" asChild>
                  <Link href="/partner/commissions">
                    View Details <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            ) : null}
          </Card>

          {/* Payout CTA (4 conditional cases per pp1.md §8C) */}
          <Card className="space-y-3 p-5">
            <div className="flex items-center gap-2">
              <Banknote className="h-4 w-4 text-primary" />
              <h2 className="text-base font-semibold text-foreground">Payout</h2>
            </div>
            {loading && !cs ? (
              <WidgetSkeleton rows={2} />
            ) : !cs || cs.payable <= 0 ? (
              <p className="text-xs text-muted-foreground">
                No payable amount yet. Keep submitting leads!
              </p>
            ) : cs.clawback_pending > 0 ? (
              <div className="space-y-3 text-xs">
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Payable</span>
                    <span className="font-medium text-foreground tabular-nums">
                      {formatInr(cs.payable)}
                    </span>
                  </div>
                  <div className="flex justify-between text-destructive">
                    <span>Clawback deduction</span>
                    <span className="tabular-nums">-{formatInr(cs.clawback_pending)}</span>
                  </div>
                  <div className="flex justify-between border-t border-border pt-1 font-semibold text-foreground">
                    <span>Net Available</span>
                    <span className="tabular-nums">{formatInr(cs.available_for_payout)}</span>
                  </div>
                </div>
                <Button
                  size="sm"
                  className="w-full"
                  disabled={!cs.can_request_payout}
                  asChild={cs.can_request_payout}
                >
                  {cs.can_request_payout ? (
                    <Link href="/partner/payouts">Request Payout →</Link>
                  ) : (
                    <span>Below Minimum ({formatInr(cs.min_payout_amount)})</span>
                  )}
                </Button>
              </div>
            ) : cs.can_request_payout ? (
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Available for Payout:{' '}
                  <strong className="text-sm text-foreground tabular-nums">
                    {formatInr(cs.available_for_payout)}
                  </strong>
                </p>
                <Button size="sm" className="w-full" asChild>
                  <Link href="/partner/payouts">
                    Request Payout <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-2 text-xs text-muted-foreground">
                <p>
                  Available:{' '}
                  <strong className="text-foreground tabular-nums">
                    {formatInr(cs.available_for_payout)}
                  </strong>
                </p>
                <p>Minimum payout: {formatInr(cs.min_payout_amount)}</p>
                <p>
                  Need {formatInr(Math.max(0, cs.min_payout_amount - cs.available_for_payout))} more
                  for next payout
                </p>
                <Button size="sm" className="w-full" disabled>
                  Request Payout
                </Button>
              </div>
            )}
          </Card>

          {/* Mapped Cities */}
          <Card className="space-y-3 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary" />
                <h2 className="text-base font-semibold text-foreground">
                  Mapped Cities ({mappedCities?.cities.length ?? 0})
                </h2>
              </div>
            </div>
            {loading && !mappedCities ? (
              <WidgetSkeleton rows={2} />
            ) : !mappedCities || mappedCities.cities.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No cities mapped yet. Contact Super Admin.
              </p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {mappedCities.cities.map((c) => (
                  <li key={c.id} className="flex items-center gap-2 text-foreground">
                    <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>
                      {c.name} {c.state_code ? `(${c.state_code})` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Referral Code Quick-Share */}
          <Card className="space-y-3 p-5">
            <div className="flex items-center gap-2">
              <Share2 className="h-4 w-4 text-primary" />
              <h2 className="text-base font-semibold text-foreground">Your Referral Code</h2>
            </div>
            {loading && !referral ? (
              <WidgetSkeleton rows={2} />
            ) : referral ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2">
                  <span className="font-mono text-sm font-bold text-foreground">
                    {referral.referral_code}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleCopy(referral.referral_code, 'Code copied to clipboard!')}
                  >
                    <Copy className="mr-1 h-3.5 w-3.5" /> Copy
                  </Button>
                </div>

                <div className="space-y-1">
                  <span className="text-muted-foreground">Share Link</span>
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2">
                    <span className="truncate font-mono text-[11px] text-foreground">
                      {referral.share_link}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCopy(referral.share_link, 'Link copied to clipboard!')}
                    >
                      <Copy className="mr-1 h-3.5 w-3.5" /> Copy
                    </Button>
                  </div>
                </div>

                <Button variant="outline" size="sm" className="w-full" asChild>
                  <Link href={referral.customize_link}>
                    Customize Code <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            ) : null}
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
