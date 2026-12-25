'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  Download,
  Loader2,
  PieChart,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { formatCompactInr } from '@/features/discovery/utils/format';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  fetchSalesManagerDashboard,
  verifyCrmBooking,
} from '../api/crm-workspace.api';
import {
  exportRowsToCsv,
  formatLeadStatusLabel,
  getLeadStatusBadgeClass,
  SOURCE_FILTER_OPTIONS,
} from '../utils/crm-constants';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = ['sales_manager', 'city_admin', 'super_admin'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'oversight', label: 'Team Oversight', icon: BarChart3, href: '#team-oversight' },
  { id: 'conversion', label: 'Conversion Tracking', icon: PieChart, href: '#conversion-tracking' },
  { id: 'clawback', label: 'Clawback Watch', icon: AlertTriangle, href: '#clawback-watch' },
  { id: 'audit', label: 'Immutable Audit', icon: ShieldCheck, href: '/admin/audit-logs' },
];

const DAYS_OPTIONS = [
  { value: 30, label: 'Last 30 Days' },
  { value: 90, label: 'Last 90 Days' },
  { value: 365, label: 'Last 12 Months' },
];

export function SalesManagerPage() {
  const queryClient = useQueryClient();
  const [days, setDays] = React.useState(30);
  const [projectId, setProjectId] = React.useState<number | null>(null);
  const [builderId, setBuilderId] = React.useState<number | null>(null);
  const [source, setSource] = React.useState('all');
  const [execId, setExecId] = React.useState<number | null>(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [verifyingId, setVerifyingId] = React.useState<number | null>(null);
  const [feedback, setFeedback] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const query = useQuery({
    queryKey: ['crm-workspace', 'sales-manager', days, projectId, builderId, source, execId],
    queryFn: () =>
      fetchSalesManagerDashboard({
        days,
        project_id: projectId ?? undefined,
        builder_id: builderId ?? undefined,
        source: source !== 'all' ? source : undefined,
        exec_id: execId ?? undefined,
      }),
    staleTime: 30 * 1000,
  });

  const data = query.data;

  const handleApproveException = async (bookingId: number, bookingCode: string) => {
    setVerifyingId(bookingId);
    setFeedback(null);
    try {
      await verifyCrmBooking(bookingId, 'Approved & CRM-verified by Sales Manager');
      await queryClient.invalidateQueries({ queryKey: ['crm-workspace'] });
      setFeedback({ type: 'ok', text: `Booking ${bookingCode} approved & logged to audit trail.` });
      feedbackModal.success({
        title: 'Booking Approved',
        description: `Booking ${bookingCode} has been CRM-verified and logged to the immutable audit trail.`,
        badgeLabel: 'Approved & Logged',
        detailsHref: '/admin/audit-logs',
      });
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to verify booking.';
      setFeedback({ type: 'err', text: msg });
      feedbackModal.error({
        title: 'Action Failed',
        description: msg,
        referenceCode: err instanceof ApiClientError ? err.code : 'ERR_BOOKING_VERIFY',
        onPrimary: () => handleApproveException(bookingId, bookingCode),
      });
    } finally {
      setVerifyingId(null);
    }
  };

  const handleExportCsv = () => {
    if (!data) return;
    exportRowsToCsv(
      'sales-manager-pipeline.csv',
      ['Lead Code', 'Customer', 'Project', 'Executive', 'Status', 'Partner Code', 'Lock Days'],
      data.leads.map((l) => [
        l.lead_code,
        l.customer.name,
        l.project?.name ?? '',
        l.assigned_to?.name ?? 'Unassigned',
        l.status,
        l.partner?.partner_code ?? '',
        l.lock_days_remaining,
      ]),
    );
  };

  return (
    <CrmShell
      workspaceTag="Sales Mgr"
      roleLabel="Sales Manager"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="oversight"
      headerTitle="Sales Manager Dashboard & Reports"
      headerBadge={
        <>
          <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
            Sales Operations
          </span>
          <span className="font-mono text-[11px] font-bold text-emerald-verified">
            DUAL-VERIFICATION &amp; REVENUE PIPELINE
          </span>
        </>
      }
      headerActions={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleExportCsv}
          disabled={!data}
          className="h-9 gap-1.5 bg-card text-xs font-semibold"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </Button>
      }
    >
      {() => (
        <>
          {query.isLoading ? (
            <LoadingState label="Loading sales manager report..." />
          ) : query.isError || !data ? (
            <ErrorState onRetry={() => void query.refetch()} />
          ) : (
            <div className="space-y-6">
            {feedback ? (
              <div
                className={cn(
                  'flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold',
                  feedback.type === 'ok'
                    ? 'bg-emerald-tint text-emerald-tint-foreground'
                    : 'bg-destructive/10 text-destructive',
                )}
              >
                <ShieldCheck className="h-4 w-4 shrink-0" />
                {feedback.text}
              </div>
            ) : null}

            {/* 5-Control Filter Bar */}
            <section className="grid grid-cols-2 gap-2.5 rounded-xl border border-border bg-card p-4 shadow-card md:grid-cols-5">
              <StaticDropdown
                options={DAYS_OPTIONS}
                value={days}
                onChange={(val) => {
                  if (typeof val === 'number') setDays(val);
                }}
                searchable={false}
                clearable={false}
                className="h-9 bg-background text-xs"
              />
              <StaticDropdown
                options={[
                  { value: 0, label: 'All Projects' },
                  ...data.filter_options.projects.map((p) => ({ value: p.id, label: p.name })),
                ]}
                value={projectId ?? 0}
                onChange={(val) => setProjectId(typeof val === 'number' && val > 0 ? val : null)}
                clearable={false}
                className="h-9 bg-background text-xs"
              />
              <StaticDropdown
                options={[
                  { value: 0, label: 'All Builders' },
                  ...data.filter_options.builders.map((b) => ({ value: b.id, label: b.name })),
                ]}
                value={builderId ?? 0}
                onChange={(val) => setBuilderId(typeof val === 'number' && val > 0 ? val : null)}
                clearable={false}
                className="h-9 bg-background text-xs"
              />
              <StaticDropdown
                options={SOURCE_FILTER_OPTIONS}
                value={source}
                onChange={(val) => setSource(typeof val === 'string' ? val : 'all')}
                searchable={false}
                clearable={false}
                className="h-9 bg-background text-xs"
              />
              <StaticDropdown
                options={[
                  { value: 0, label: 'All Executives' },
                  ...data.team.map((m) => ({ value: m.id, label: m.name })),
                ]}
                value={execId ?? 0}
                onChange={(val) => setExecId(typeof val === 'number' && val > 0 ? val : null)}
                clearable={false}
                className="h-9 bg-background text-xs"
              />
            </section>

            {/* 4-Card KPI Strip */}
            <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="space-y-1 rounded-xl border border-border bg-card p-5 shadow-card">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Assigned Leads
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="text-3xl font-bold tabular-nums text-foreground">
                    {data.kpis.assigned_leads}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {data.kpis.team_count} Execs
                  </span>
                </div>
              </div>
              <div className="space-y-1 rounded-xl border border-border bg-card p-5 shadow-card">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Visits Completed
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="text-3xl font-bold tabular-nums text-foreground">
                    {data.kpis.visits_completed}
                  </span>
                  <span className="font-mono text-[11px] text-emerald-verified">
                    {data.kpis.visit_to_lead_pct}% of Leads
                  </span>
                </div>
              </div>
              <div className="space-y-1 rounded-xl border border-border bg-card p-5 shadow-card">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Visit-to-Booking
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="text-3xl font-bold tabular-nums text-emerald-verified">
                    {data.kpis.visit_to_booking_pct}%
                  </span>
                  <span className="font-mono text-[11px] text-emerald-verified">
                    {data.kpis.bookings_closed} Closed
                  </span>
                </div>
              </div>
              <div className="space-y-1 rounded-xl border border-gold bg-card p-5 shadow-card">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                  Pending Dual Verify
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="text-3xl font-bold tabular-nums text-gold-bronze">
                    {data.kpis.pending_dual_verify}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-gold-bronze">
                    {formatCompactInr(data.kpis.pending_pipeline_value)}
                  </span>
                </div>
              </div>
            </section>

            {/* Sales Team Oversight */}
            <section
              id="team-oversight"
              className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                    Sales Team Oversight
                  </p>
                  <h2 className="text-xl font-bold text-foreground">
                    Executive Performance &amp; SLA Matrix
                  </h2>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setDrawerOpen(true)}
                  className="text-xs font-semibold"
                >
                  Review Exceptions &amp; Approvals ({data.pending_exceptions.length})
                </Button>
              </div>

              {data.team.length === 0 ? (
                <p className="py-4 text-xs text-muted-foreground">
                  No active sales executives found in your city.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full border-collapse text-left tabular-nums">
                    <thead>
                      <tr className="border-b border-border bg-portal-surface-low">
                        <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                          Sales Executive
                        </th>
                        <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                          Assigned Leads
                        </th>
                        <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                          Visits Completed
                        </th>
                        <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                          Bookings
                        </th>
                        <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                          Overdue Follow-Ups
                        </th>
                        <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                          SLA Adherence
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-sm">
                      {data.team.map((m) => (
                        <tr key={m.id}>
                          <td className="px-3 py-3 font-bold text-foreground">{m.name}</td>
                          <td className="px-3 py-3">{m.active_leads_count}</td>
                          <td className="px-3 py-3">{m.visits_completed}</td>
                          <td className="px-3 py-3 text-emerald-verified">{m.bookings_count}</td>
                          <td
                            className={cn(
                              'px-3 py-3',
                              m.overdue_followups > 0 && 'font-bold text-gold-bronze',
                            )}
                          >
                            {m.overdue_followups}
                          </td>
                          <td className="px-3 py-3 font-mono text-xs text-emerald-verified">
                            {m.sla_adherence_pct}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Assigned Leads Oversight */}
            <section className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                    Active Pipeline
                  </p>
                  <h2 className="text-xl font-bold text-foreground">Assigned Leads</h2>
                </div>
                <span className="rounded border border-border bg-portal-surface-low px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
                  90d Partner Lock Enforced
                </span>
              </div>

              {data.leads.length === 0 ? (
                <EmptyState
                  title="No leads match current filters"
                  description="Broaden your date range or project filter to view active pipeline leads."
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-border bg-portal-surface-low">
                        <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                          Lead &amp; Customer
                        </th>
                        <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                          Project &amp; Lock
                        </th>
                        <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                          Assigned Executive
                        </th>
                        <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                          16-Stage Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-sm">
                      {data.leads.slice(0, 12).map((lead) => (
                        <tr key={lead.id}>
                          <td className="px-3 py-3">
                            <span className="block font-mono text-xs font-bold tabular-nums text-gold-bronze">
                              {lead.lead_code}
                            </span>
                            <span className="font-bold text-foreground">{lead.customer.name}</span>
                          </td>
                          <td className="px-3 py-3">
                            <span className="block text-foreground">
                              {lead.project?.name ?? 'General'}
                            </span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {lead.partner
                                ? `${lead.partner.partner_code} (${lead.lock_days_remaining}d)`
                                : 'Company Direct'}
                            </span>
                          </td>
                          <td className="px-3 py-3 font-semibold text-foreground">
                            {lead.assigned_to?.name ?? 'Unassigned'}
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={cn(
                                'rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                                getLeadStatusBadgeClass(lead.status),
                              )}
                            >
                              {formatLeadStatusLabel(lead.status)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Conversion Tracking & Clawback Watch */}
            <section
              id="conversion-tracking"
              className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12"
            >
              <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card lg:col-span-6">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                    Funnel &amp; Project Breakdown
                  </p>
                  <h2 className="text-xl font-bold text-foreground">Conversion Tracking</h2>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-portal-surface-low p-3 text-center">
                  <div>
                    <span className="block font-mono text-[10px] text-muted-foreground">ASSIGNED</span>
                    <span className="text-2xl font-bold tabular-nums text-foreground">
                      {data.kpis.assigned_leads}
                    </span>
                  </div>
                  <div>
                    <span className="block font-mono text-[10px] text-muted-foreground">VISITED</span>
                    <span className="text-2xl font-bold tabular-nums text-gold-bronze">
                      {data.kpis.visits_completed}
                    </span>
                  </div>
                  <div>
                    <span className="block font-mono text-[10px] text-muted-foreground">BOOKED</span>
                    <span className="text-2xl font-bold tabular-nums text-emerald-verified">
                      {data.kpis.bookings_closed}
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  {data.project_funnel.slice(0, 5).map((pf) => {
                    const max = Math.max(1, ...data.project_funnel.map((x) => Math.max(x.bookings_count, x.leads_count)));
                    const width = Math.max(pf.leads_count > 0 ? 6 : 0, Math.round((Math.max(pf.bookings_count * 2, pf.leads_count) / (max * 2)) * 100));
                    return (
                      <div key={pf.project_id} className="space-y-1">
                        <div className="flex justify-between gap-2 text-xs font-semibold">
                          <span className="truncate text-foreground">
                            {pf.project_name}
                            {pf.builder_name ? ` (${pf.builder_name})` : ''}
                          </span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {pf.bookings_count} Booked · {pf.partner_bookings_count} Partner
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-portal-surface-low">
                          <div className="h-full rounded-full bg-emerald-verified" style={{ width: `${width}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div
                id="clawback-watch"
                className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card lg:col-span-6"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                      Post-Booking Risk
                    </p>
                    <h2 className="text-xl font-bold text-foreground">
                      Cancellation / Clawback Watch
                    </h2>
                  </div>
                  <span className="font-mono text-[10px] font-bold text-gold-bronze">
                    DUAL-CONTROL GUARD
                  </span>
                </div>

                {data.clawback_watch.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No pending cancellations or clawback alerts.
                  </p>
                ) : (
                  <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                    {data.clawback_watch.slice(0, 6).map((b) => (
                      <div key={b.id} className="flex items-center justify-between gap-3 p-3.5 text-xs">
                        <div className="min-w-0">
                          <p className="truncate font-bold text-foreground">
                            Unit {b.unit_number} · {b.project_name}
                          </p>
                          <p className="truncate text-muted-foreground">
                            {b.booking_code}
                            {b.partner_code ? ` · ${b.partner_code}` : ''} · {b.status}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono font-bold tabular-nums text-gold-bronze">
                          {b.clawback_status !== 'none'
                            ? `Clawback: ${formatCompactInr(b.commission_amount)}`
                            : b.status === 'cancelled'
                              ? 'Cancelled'
                              : 'Payout Locked'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
          )}

          <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DrawerContent
          side="right"
          className="flex h-full w-full max-w-md flex-col overflow-hidden border-l border-border bg-card p-0"
        >
          <div className="border-b border-border px-6 py-5 pr-12">
            <DrawerHeader>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                Manager Approval Queue
              </p>
              <DrawerTitle className="text-xl font-bold text-foreground">
                Exceptions &amp; Dual-Verification
              </DrawerTitle>
            </DrawerHeader>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-6 py-5">
            {!data || data.pending_exceptions.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No bookings awaiting manager CRM verification right now.
              </p>
            ) : (
              data.pending_exceptions.map((bk) => (
                <div
                  key={bk.id}
                  className="space-y-2.5 rounded-xl border border-border bg-portal-surface-low p-4 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-gold-bronze">{bk.booking_code}</span>
                    <span className="rounded bg-gold-tint px-2 py-0.5 font-bold text-gold-tint-foreground">
                      Builder Confirmed
                    </span>
                  </div>
                  <p className="text-sm font-bold text-foreground">
                    {bk.customer_name} · {bk.project_name} ({bk.unit_number})
                  </p>
                  <p className="tabular-nums text-muted-foreground">
                    Value: {formatCompactInr(bk.total_value)}
                    {bk.partner_code ? ` · Partner ${bk.partner_code}` : ''}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    disabled={verifyingId === bk.id}
                    onClick={() => void handleApproveException(bk.id, bk.booking_code)}
                    className="w-full text-xs font-semibold"
                  >
                    {verifyingId === bk.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : null}
                    Approve &amp; Log to Audit Trail
                  </Button>
                </div>
              ))
            )}
          </div>
        </DrawerContent>
      </Drawer>
        </>
      )}
    </CrmShell>
  );
}
