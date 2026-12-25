'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Clock,
  LayoutDashboard,
  ListChecks,
  Phone,
  Repeat,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorState, LoadingState } from '@/components/common/states';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { fetchCcmLeads } from '../api/cc-manager-leads.api';
import {
  fetchCcmExecutiveActivity,
  fetchCcmExecutiveDetail,
  fetchCcmExecutivePerformance,
  fetchCcmTeamDropdown,
} from '../api/cc-manager-team.api';
import {
  formatIstTimestamp,
  formatRelativeTime,
  getCapacityBarClass,
  getCapacityTextClass,
} from '../utils/cc-manager-dashboard.utils';
import { getLeadStatusBadgeClass } from '../utils/crm-constants';
import { CcManagerReassignAllModal } from './cc-manager-reassign-all-modal';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = ['call_center_manager'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/call-center-manager' },
  { id: 'leads', label: 'Leads Queue', icon: ListChecks, href: '/crm/cc-manager/leads' },
  { id: 'team', label: 'Team Management', icon: Users, href: '/crm/cc-manager/team' },
  { id: 'reports', label: 'Reports Center', icon: BarChart3, href: '/crm/cc-manager/reports' },
];

export function CcManagerExecutiveDetailPage({ executiveId }: { executiveId: number }) {
  const queryClient = useQueryClient();
  const [reassignOpen, setReassignOpen] = React.useState(false);

  const detailQuery = useQuery({
    queryKey: ['ccm-team', 'detail', executiveId],
    queryFn: () => fetchCcmExecutiveDetail(executiveId),
    retry: false,
  });
  const perfQuery = useQuery({
    queryKey: ['ccm-team', 'performance', executiveId],
    queryFn: () => fetchCcmExecutivePerformance(executiveId),
    enabled: Boolean(detailQuery.data),
  });
  const activityQuery = useQuery({
    queryKey: ['ccm-team', 'activity', executiveId],
    queryFn: () => fetchCcmExecutiveActivity(executiveId),
    enabled: Boolean(detailQuery.data),
  });
  const leadsPreviewQuery = useQuery({
    queryKey: ['ccm-leads', 'preview', executiveId],
    queryFn: () => fetchCcmLeads({ assigned_to: executiveId, limit: 5, page: 1 }),
    enabled: Boolean(detailQuery.data),
  });
  const dropdownQuery = useQuery({
    queryKey: ['ccm-team', 'dropdown', executiveId],
    queryFn: () => fetchCcmTeamDropdown(executiveId),
    enabled: reassignOpen,
  });

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['ccm-team'] }),
      queryClient.invalidateQueries({ queryKey: ['ccm-leads'] }),
      queryClient.invalidateQueries({ queryKey: ['ccm-dash'] }),
    ]);
  };

  const detail = detailQuery.data;
  const perf = perfQuery.data;
  const fullName = detail ? `${detail.first_name} ${detail.last_name}`.trim() : 'Executive';

  return (
    <CrmShell
      workspaceTag="CC Mgr"
      roleLabel="CC Manager"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="team"
      headerTitle={detail ? `${fullName} · ${detail.employee_code}` : 'Executive Detail'}
      headerBadge={
        <Link
          href="/crm/cc-manager/team"
          className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Team
        </Link>
      }
    >
      {() =>
        detailQuery.isLoading ? (
          <LoadingState label="Loading executive profile..." />
        ) : detailQuery.isError || !detail ? (
          <ErrorState
            description={
              detailQuery.error instanceof ApiClientError && detailQuery.error.status === 403
                ? "You don't have access to this team member."
                : 'Unable to load executive details.'
            }
            onRetry={() => void detailQuery.refetch()}
          />
        ) : (
          <div className="space-y-6">
            {/* Read-only Profile & Actions */}
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-5 p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-gold-bronze">
                        {detail.employee_code}
                      </span>
                      <span
                        className={cn(
                          'inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize',
                          detail.status === 'active'
                            ? 'bg-emerald-tint text-emerald-tint-foreground'
                            : 'bg-destructive/10 text-destructive',
                        )}
                      >
                        {detail.status}
                      </span>
                    </div>
                    <h2 className="mt-1 text-xl font-bold text-foreground">{fullName}</h2>
                    <p className="text-xs text-muted-foreground">
                      {detail.email} · {detail.role} · {detail.city.name}
                    </p>
                  </div>

                  {/* Allowed Oversight Actions only (No Edit/Delete/Reset Password) */}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setReassignOpen(true)}
                      disabled={detail.active_leads === 0}
                      className="h-9 gap-1.5 text-xs"
                    >
                      <Repeat className="h-3.5 w-3.5" /> Reassign All Leads
                    </Button>
                    <Button asChild variant="outline" size="sm" className="h-9 text-xs">
                      <Link href={`/crm/cc-manager/leads?assigned_to=${detail.id}`}>
                        View Leads
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 text-xs">
                      <Link href={`/crm/cc-manager/team/${detail.id}/calls`}>
                        <Phone className="h-3.5 w-3.5" /> View Calls
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 text-xs">
                      <Link href={`/crm/cc-manager/team/${detail.id}/follow-ups`}>
                        <Clock className="h-3.5 w-3.5" /> View Follow-ups
                      </Link>
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-border pt-4 text-xs sm:grid-cols-4">
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="font-bold uppercase text-muted-foreground">Manager</p>
                    <p className="mt-1 font-semibold text-foreground">{detail.manager.name} (You)</p>
                  </div>
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="font-bold uppercase text-muted-foreground">City</p>
                    <p className="mt-1 font-semibold text-foreground">{detail.city.name}</p>
                  </div>
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="font-bold uppercase text-muted-foreground">Last Login</p>
                    <p className="mt-1 font-semibold text-foreground">
                      {detail.last_login_at ? formatRelativeTime(detail.last_login_at) : 'Never'}
                      {detail.last_login_ip ? ` · ${detail.last_login_ip}` : ''}
                    </p>
                  </div>
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="font-bold uppercase text-muted-foreground">Joined</p>
                    <p className="mt-1 font-semibold text-foreground">
                      {formatIstTimestamp(detail.joined_at)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Performance KPIs */}
            {perf ? (
              <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[
                  { label: 'Leads Assigned', value: perf.kpi.leads_assigned, tone: 'text-foreground' },
                  { label: 'Contacted', value: perf.kpi.contacted, tone: 'text-foreground' },
                  { label: 'Converted to Site Visit', value: perf.kpi.converted_to_site_visit, tone: 'text-emerald-verified' },
                  { label: 'Conversion %', value: `${perf.kpi.conversion_percent}%`, tone: 'text-emerald-verified' },
                ].map((c) => (
                  <Card key={c.label} className="border-border bg-card shadow-card">
                    <CardContent className="p-4">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {c.label}
                      </p>
                      <p className={cn('mt-1 text-2xl font-bold tabular-nums', c.tone)}>{c.value}</p>
                    </CardContent>
                  </Card>
                ))}
              </section>
            ) : null}

            {/* Workload & SLA Performance */}
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card className="border-border bg-card shadow-card">
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-foreground">Workload &amp; Capacity</h3>
                    <span
                      className={cn(
                        'font-mono text-sm font-bold',
                        getCapacityTextClass(detail.capacity_percent),
                      )}
                    >
                      {detail.active_leads} / {detail.max_capacity} ({detail.capacity_percent}%)
                    </span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-portal-surface-low">
                    <div
                      className={cn('h-full rounded-full transition-all', getCapacityBarClass(detail.capacity_percent))}
                      style={{ width: `${Math.max(detail.active_leads > 0 ? 4 : 0, detail.capacity_percent)}%` }}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className="border-gold/60 bg-card shadow-card">
                <CardContent className="space-y-2 p-5">
                  <h3 className="text-base font-bold text-foreground">SLA Performance</h3>
                  <div className="flex flex-wrap items-center gap-4 text-xs font-semibold tabular-nums">
                    <span className="text-destructive">Breached: {perf?.kpi.sla_breached ?? 0}</span>
                    <span className="text-gold-bronze">At-risk: {perf?.kpi.at_risk ?? 0}</span>
                    <span className="text-emerald-verified">On-track: {perf?.kpi.on_track ?? 0}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    SLA Compliance:{' '}
                    <span className="font-mono font-bold text-emerald-verified">
                      {perf?.kpi.sla_compliance_percent ?? 100}%
                    </span>
                  </p>
                </CardContent>
              </Card>
            </section>

            {/* Recent Activity */}
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-3 p-5">
                <h3 className="text-base font-bold text-foreground">Recent Activity (last 10)</h3>
                {activityQuery.isLoading ? (
                  <LoadingState label="Loading activity..." />
                ) : (activityQuery.data?.events.length ?? 0) === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">No recent activity</p>
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {activityQuery.data!.events.map((ev, idx) => (
                      <li key={`${ev.lead_id}-${ev.timestamp}-${idx}`}>
                        <Link
                          href={`/crm/cc-manager/leads/${ev.lead_id}`}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs transition-colors hover:bg-portal-surface-low/60"
                        >
                          <span className="text-foreground">{ev.description}</span>
                          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                            {formatRelativeTime(ev.timestamp)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            {/* Active Leads Preview */}
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-foreground">
                    Leads Assigned ({detail.active_leads} active)
                  </h3>
                  <Link
                    href={`/crm/cc-manager/leads?assigned_to=${detail.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
                  >
                    View All Leads <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                {(leadsPreviewQuery.data?.data.length ?? 0) === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    No active leads assigned.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-border bg-portal-surface-low">
                          <th className="px-3 py-2 font-bold uppercase text-muted-foreground">Code</th>
                          <th className="px-3 py-2 font-bold uppercase text-muted-foreground">Customer</th>
                          <th className="px-3 py-2 font-bold uppercase text-muted-foreground">Project</th>
                          <th className="px-3 py-2 font-bold uppercase text-muted-foreground">Status</th>
                          <th className="px-3 py-2 font-bold uppercase text-muted-foreground">SLA</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {leadsPreviewQuery.data!.data.map((l) => (
                          <tr key={l.id}>
                            <td className="px-3 py-2.5">
                              <Link
                                href={`/crm/cc-manager/leads/${l.id}`}
                                className="font-mono font-bold text-gold-bronze hover:underline"
                              >
                                {l.lead_code}
                              </Link>
                            </td>
                            <td className="px-3 py-2.5 font-medium text-foreground">{l.customer.name}</td>
                            <td className="px-3 py-2.5 text-muted-foreground">{l.project?.name ?? '—'}</td>
                            <td className="px-3 py-2.5">
                              <span
                                className={cn(
                                  'inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold',
                                  getLeadStatusBadgeClass(l.status),
                                )}
                              >
                                {l.status_display}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 capitalize text-muted-foreground">
                              {l.sla.status.replace('_', ' ')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            <CcManagerReassignAllModal
              open={reassignOpen}
              sourceExecutive={{
                id: detail.id,
                name: fullName,
                activeLeads: detail.active_leads,
              }}
              targets={dropdownQuery.data?.executives ?? []}
              onClose={() => setReassignOpen(false)}
              onSuccess={refreshAll}
            />
          </div>
        )
      }
    </CrmShell>
  );
}
