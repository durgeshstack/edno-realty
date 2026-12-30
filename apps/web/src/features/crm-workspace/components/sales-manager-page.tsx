'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { ErrorState, LoadingState } from '@/components/common/states';
import { formatCompactInr } from '@/features/discovery/utils/format';
import { cn } from '@/lib/utils';
import {
  fetchSmBookingsWatch,
  fetchSmDashboardFilters,
  fetchSmFunnel,
  fetchSmSummary,
  fetchSmTeamSnapshot,
} from '../api/sales-manager.api';
import { formatCcmDelta, getCcmDeltaTone } from '../utils/cc-manager-dashboard.utils';
import { CrmShell } from './crm-shell';
import { SM_ALLOWED_ROLES, SM_NAV_ITEMS } from './sm-nav';

export function SalesManagerPage() {
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = React.useState(false);
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [projectId, setProjectId] = React.useState('all');
  const [builderId, setBuilderId] = React.useState('all');
  const [source, setSource] = React.useState('all');

  const filterParams = React.useMemo(
    () => ({
      from: from || undefined,
      to: to || undefined,
      project_id: projectId !== 'all' ? Number(projectId) : undefined,
      builder_id: builderId !== 'all' ? Number(builderId) : undefined,
      source: source !== 'all' ? source : undefined,
    }),
    [from, to, projectId, builderId, source],
  );

  const filtersQuery = useQuery({ queryKey: ['sm-dash', 'filters'], queryFn: fetchSmDashboardFilters });
  const summaryQuery = useQuery({
    queryKey: ['sm-dash', 'summary', filterParams],
    queryFn: () => fetchSmSummary(filterParams),
  });
  const funnelQuery = useQuery({ queryKey: ['sm-dash', 'funnel'], queryFn: fetchSmFunnel });
  const teamQuery = useQuery({ queryKey: ['sm-dash', 'team'], queryFn: fetchSmTeamSnapshot });
  const watchQuery = useQuery({ queryKey: ['sm-dash', 'watch'], queryFn: fetchSmBookingsWatch });

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchSmSummary({ ...filterParams, bypass_cache: true });
      await queryClient.invalidateQueries({ queryKey: ['sm-dash'] });
    } finally {
      setRefreshing(false);
    }
  };

  const summary = summaryQuery.data;
  const fOpts = filtersQuery.data;

  return (
    <CrmShell
      workspaceTag="Sales Mgr"
      roleLabel="Sales Manager"
      allowedRoles={SM_ALLOWED_ROLES}
      navItems={SM_NAV_ITEMS}
      activeNavId="dashboard"
      headerTitle={summary ? `Sales Manager Dashboard · ${summary.manager.name}` : 'Sales Manager Dashboard'}
      headerBadge={
        summary?.city?.name ? (
          <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
            {summary.city.name}
            {summary.city.state_code ? `, ${summary.city.state_code}` : ''}
          </span>
        ) : null
      }
      headerActions={
        <Button type="button" variant="outline" size="sm" onClick={() => void handleRefresh()} disabled={refreshing} className="h-9 gap-1.5 bg-card text-xs font-semibold">
          <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} /> Refresh
        </Button>
      }
    >
      {() =>
        summaryQuery.isLoading ? (
          <div className="flex min-h-[260px] items-center justify-center"><LoadingState label="Loading Sales Manager dashboard..." /></div>
        ) : summaryQuery.isError || !summary ? (
          <ErrorState title="Unable to load dashboard" description="Please try again." onRetry={() => void summaryQuery.refetch()} />
        ) : (
          <div className="space-y-6">
            {/* Filters Bar */}
            <Card className="border-border bg-card shadow-card">
              <CardContent className="flex flex-wrap items-center gap-2.5 p-4">
                <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-36 bg-background text-xs" aria-label="From date" />
                <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 w-36 bg-background text-xs" aria-label="To date" />
                <div className="w-44">
                  <StaticDropdown
                    options={[{ value: 'all', label: 'All Projects' }, ...(fOpts?.projects ?? []).map((p) => ({ value: String(p.id), label: p.name }))]}
                    value={projectId}
                    onChange={(v) => { if (typeof v === 'string') setProjectId(v); }}
                    searchable
                    clearable={false}
                    className="h-9 bg-background text-xs"
                  />
                </div>
                <div className="w-44">
                  <StaticDropdown
                    options={[{ value: 'all', label: 'All Builders' }, ...(fOpts?.builders ?? []).map((b) => ({ value: String(b.id), label: b.name.toUpperCase() }))]}
                    value={builderId}
                    onChange={(v) => { if (typeof v === 'string') setBuilderId(v); }}
                    searchable
                    clearable={false}
                    className="h-9 bg-background text-xs"
                  />
                </div>
                <div className="w-40">
                  <StaticDropdown
                    options={[{ value: 'all', label: 'All Sources' }, ...(fOpts?.sources ?? []).map((s) => ({ value: s.value, label: s.label }))]}
                    value={source}
                    onChange={(v) => { if (typeof v === 'string') setSource(v); }}
                    searchable={false}
                    clearable={false}
                    className="h-9 bg-background text-xs"
                  />
                </div>
                {(from || to || projectId !== 'all' || builderId !== 'all' || source !== 'all') ? (
                  <Button type="button" variant="ghost" size="sm" onClick={() => { setFrom(''); setTo(''); setProjectId('all'); setBuilderId('all'); setSource('all'); }} className="h-9 text-xs">
                    Reset
                  </Button>
                ) : null}
              </CardContent>
            </Card>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-7">
              {[
                { label: 'Sales Leads', m: summary.kpi.sales_leads, fmt: String },
                { label: 'Visits Sched.', m: summary.kpi.site_visits_scheduled, fmt: String },
                { label: 'Visits Done', m: summary.kpi.site_visits_completed, fmt: String },
                { label: 'Bookings', m: summary.kpi.bookings_created, fmt: String },
                { label: 'Confirmed', m: summary.kpi.bookings_confirmed, fmt: String },
                { label: 'Confirmed Rev.', m: summary.kpi.revenue_confirmed, fmt: formatCompactInr },
                { label: 'Pipeline Rev.', m: summary.kpi.revenue_pipeline, fmt: formatCompactInr },
              ].map((c) => (
                <Card key={c.label} className="border-border bg-card shadow-card">
                  <CardContent className="p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{c.label}</p>
                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <span className="text-lg font-bold tabular-nums text-foreground">{c.fmt(c.m.total)}</span>
                      <span className={cn('font-mono text-[11px] font-bold', getCcmDeltaTone(c.m.delta_percent, false))}>
                        {formatCcmDelta(c.m.delta_percent)}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Conversion Ratios + Commission Pipeline */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <Card className="border-border bg-card shadow-card">
                <CardContent className="space-y-3 p-5">
                  <h2 className="text-base font-bold text-foreground">Conversion Ratios</h2>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {[
                      { label: 'Lead → Visit', value: `${summary.conversion_ratios.lead_to_visit_pct}%` },
                      { label: 'Visit → Booking', value: `${summary.conversion_ratios.visit_to_booking_pct}%` },
                      { label: 'Lead → Booking', value: `${summary.conversion_ratios.lead_to_booking_pct}%` },
                      { label: 'Confirmation Rate', value: `${summary.conversion_ratios.booking_confirmation_pct}%` },
                    ].map((r) => (
                      <div key={r.label} className="rounded-lg border border-border bg-background p-3">
                        <p className="text-[11px] text-muted-foreground">{r.label}</p>
                        <p className="mt-1 font-mono text-lg font-bold text-gold-bronze">{r.value}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border bg-card shadow-card">
                <CardContent className="space-y-3 p-5">
                  <h2 className="text-base font-bold text-foreground">Builder Commission Pipeline</h2>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {[
                      { label: 'Expected', value: formatCompactInr(summary.commission_pipeline.builder.expected_amount) },
                      { label: 'Received', value: formatCompactInr(summary.commission_pipeline.builder.received_amount) },
                      { label: 'Pending', value: formatCompactInr(summary.commission_pipeline.builder.pending_amount) },
                      { label: 'TDS Deducted', value: formatCompactInr(summary.commission_pipeline.builder.tds_deducted) },
                    ].map((r) => (
                      <div key={r.label} className="rounded-lg border border-border bg-background p-3">
                        <p className="text-[11px] text-muted-foreground">{r.label}</p>
                        <p className="mt-1 font-mono text-base font-bold text-foreground">{r.value}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border bg-card shadow-card">
                <CardContent className="space-y-3 p-5">
                  <h2 className="text-base font-bold text-foreground">Partner Commission Pipeline</h2>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {[
                      { label: 'Calculated', value: formatCompactInr(summary.commission_pipeline.partner.calculated_amount) },
                      { label: 'Payable', value: formatCompactInr(summary.commission_pipeline.partner.payable_amount) },
                      { label: 'Paid', value: formatCompactInr(summary.commission_pipeline.partner.paid_amount) },
                      { label: 'Reversed', value: formatCompactInr(summary.commission_pipeline.partner.reversed_amount) },
                    ].map((r) => (
                      <div key={r.label} className="rounded-lg border border-border bg-background p-3">
                        <p className="text-[11px] text-muted-foreground">{r.label}</p>
                        <p className="mt-1 font-mono text-base font-bold text-foreground">{r.value}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Pending Actions linking to dedicated pages */}
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-3 p-5">
                <h2 className="text-lg font-bold text-foreground">Action Queues</h2>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {[
                    { label: 'Unassigned Sales Leads', count: summary.pending_actions.unassigned_sales_queue, href: '/crm/sales-manager/leads?assignment=unassigned' },
                    { label: "Today's Site Visits", count: summary.pending_actions.today_site_visits, href: '/crm/sales-manager/site-visits?preset=today' },
                    { label: 'Pending CRM Verification', count: summary.pending_actions.bookings_pending_crm, href: '/crm/sales-manager/bookings?status=builder_confirmed' },
                    { label: 'SLA Breached Leads', count: summary.pending_actions.sla_breached, href: '/crm/sales-manager/leads?sla=breached' },
                    { label: 'Pending Builder Confirm', count: summary.pending_actions.bookings_pending_builder, href: '/crm/sales-manager/bookings?status=pending' },
                    { label: 'Active Escalations', count: summary.pending_actions.active_escalations, href: '/crm/sales-manager/leads' },
                    { label: 'Cancelled Bookings', count: summary.pending_actions.cancelled_bookings, href: '/crm/sales-manager/bookings?status=cancelled' },
                    { label: 'Active Sales Executives', count: summary.pending_actions.active_sales_execs, href: '/crm/sales-manager/team' },
                  ].map((item) => (
                    <Link key={item.label} href={item.href} className="flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2.5 text-xs transition-colors hover:border-gold">
                      <span className="font-medium text-muted-foreground">{item.label}</span>
                      <span className="font-mono text-sm font-bold tabular-nums text-foreground">{item.count}</span>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Funnel + Team Snapshot */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card className="border-border bg-card shadow-card">
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-foreground">Sales Conversion Funnel</h2>
                    <Link href="/crm/sales-manager/reports" className="text-xs font-semibold text-gold-bronze hover:underline">View Reports</Link>
                  </div>
                  {(funnelQuery.data?.stages ?? []).map((st) => (
                    <div key={st.key} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">{st.label}</span>
                        <span className="font-mono font-bold text-foreground">{st.count}</span>
                      </div>
                      <div className="h-2 rounded-full bg-portal-surface-low">
                        <div className="h-2 rounded-full bg-gold" style={{ width: `${Math.min(100, funnelQuery.data?.total ? (st.count / funnelQuery.data.total) * 100 : 0)}%` }} />
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card className="border-border bg-card shadow-card">
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-foreground">Team Snapshot</h2>
                    <Link href="/crm/sales-manager/team" className="text-xs font-semibold text-gold-bronze hover:underline">Manage Team</Link>
                  </div>
                  {(teamQuery.data?.executives ?? []).length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">No active sales executives in your city.</p>
                  ) : (
                    <div className="divide-y divide-border rounded-xl border border-border">
                      {teamQuery.data!.executives.map((ex) => (
                        <div key={ex.id} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                          <div>
                            <p className="font-semibold text-foreground">{ex.name}</p>
                            <p className="text-muted-foreground">{ex.employee_code} · {ex.active_leads} leads · {ex.sv_completed}/{ex.sv_scheduled} visits</p>
                          </div>
                          <span className="font-mono font-bold text-emerald-verified">{formatCompactInr(ex.revenue_confirmed)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Bookings Watch */}
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-foreground">Bookings & Clawback Watch</h2>
                  <Link href="/crm/sales-manager/bookings" className="text-xs font-semibold text-gold-bronze hover:underline">All Bookings</Link>
                </div>
                {(watchQuery.data?.bookings ?? []).length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">No bookings pending action or cancellation review.</p>
                ) : (
                  <div className="divide-y divide-border rounded-xl border border-border">
                    {watchQuery.data!.bookings.map((b) => (
                      <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                        <div>
                          <p className="font-mono font-bold text-gold-bronze">{b.booking_code} · <span className="font-sans text-foreground">{b.status_display}</span></p>
                          <p className="text-muted-foreground">{b.customer_name} · {b.project_name} ({b.unit_number}) · Exec: {b.executive_name}</p>
                        </div>
                        <span className="font-mono font-bold text-foreground">{formatCompactInr(b.total_value)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )
      }
    </CrmShell>
  );
}
