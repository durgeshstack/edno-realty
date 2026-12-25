'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Calendar,
  Clock,
  LayoutDashboard,
  ListChecks,
  Lock,
  Phone,
  Send,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorState, LoadingState } from '@/components/common/states';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  fetchCcmLeadCalls,
  fetchCcmLeadDetail,
  fetchCcmLeadFilters,
  fetchCcmLeadFollowups,
  fetchCcmLeadTimeline,
  fetchCcmTeamExecutives,
} from '../api/cc-manager-leads.api';
import { formatIstTimestamp } from '../utils/cc-manager-dashboard.utils';
import { getLeadStatusBadgeClass } from '../utils/crm-constants';
import {
  CcmAssignReassignModal,
  CcmEscalateModal,
  CcmStatusOverrideModal,
  CcmTransferToSalesModal,
  type CcmModalLeadSummary,
} from './cc-manager-lead-modals';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = ['call_center_manager'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/call-center-manager' },
  { id: 'leads', label: 'Leads Queue', icon: ListChecks, href: '/crm/cc-manager/leads' },
  { id: 'team', label: 'Team Management', icon: Users, href: '/crm/cc-manager/team' },
  { id: 'reports', label: 'Reports Center', icon: BarChart3, href: '/crm/cc-manager/reports' },
];

type DetailTab = 'calls' | 'followups' | 'visits' | 'timeline';

export function CcManagerLeadDetailPage({ leadId }: { leadId: number }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = React.useState<DetailTab>('calls');
  const [assignModalOpen, setAssignModalOpen] = React.useState(false);
  const [statusModalOpen, setStatusModalOpen] = React.useState(false);
  const [transferModalOpen, setTransferModalOpen] = React.useState(false);
  const [escalateModalOpen, setEscalateModalOpen] = React.useState(false);

  const detailQuery = useQuery({
    queryKey: ['ccm-leads', 'detail', leadId],
    queryFn: () => fetchCcmLeadDetail(leadId),
    retry: false,
  });
  const callsQuery = useQuery({
    queryKey: ['ccm-leads', 'calls', leadId],
    queryFn: () => fetchCcmLeadCalls(leadId),
    enabled: tab === 'calls' && Boolean(detailQuery.data),
  });
  const followupsQuery = useQuery({
    queryKey: ['ccm-leads', 'followups', leadId],
    queryFn: () => fetchCcmLeadFollowups(leadId),
    enabled: tab === 'followups' && Boolean(detailQuery.data),
  });
  const timelineQuery = useQuery({
    queryKey: ['ccm-leads', 'timeline', leadId],
    queryFn: () => fetchCcmLeadTimeline(leadId),
    enabled: tab === 'timeline' && Boolean(detailQuery.data),
  });
  const executivesQuery = useQuery({
    queryKey: ['ccm-leads', 'team-executives'],
    queryFn: fetchCcmTeamExecutives,
    staleTime: 60 * 1000,
  });
  const filtersQuery = useQuery({
    queryKey: ['ccm-leads', 'filters'],
    queryFn: fetchCcmLeadFilters,
    staleTime: 5 * 60 * 1000,
  });

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['ccm-leads'] }),
      queryClient.invalidateQueries({ queryKey: ['ccm-dash'] }),
    ]);
  };

  const detail = detailQuery.data;
  const modalLead: CcmModalLeadSummary | null = detail
    ? {
        id: detail.id,
        lead_code: detail.lead_code,
        customer_name: detail.customer.name,
        project_name: detail.project?.name ?? null,
        status: detail.status,
        status_display: detail.status_display,
        assigned_to_id: detail.assigned_to?.id ?? null,
        assigned_to_name: detail.assigned_to?.name ?? null,
      }
    : null;

  return (
    <CrmShell
      workspaceTag="CC Mgr"
      roleLabel="CC Manager"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="leads"
      headerTitle={detail ? `${detail.lead_code} · ${detail.status_display}` : 'Lead Detail'}
      headerBadge={
        <Link
          href="/crm/cc-manager/leads"
          className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Leads
        </Link>
      }
    >
      {() =>
        detailQuery.isLoading ? (
          <LoadingState label="Loading lead context..." />
        ) : detailQuery.isError || !detail ? (
          <ErrorState
            description={
              detailQuery.error instanceof ApiClientError && detailQuery.error.status === 403
                ? "You don't have access to this lead."
                : detailQuery.error instanceof ApiClientError && detailQuery.error.status === 404
                  ? 'Lead not found.'
                  : 'Unable to load lead details.'
            }
            onRetry={() => void detailQuery.refetch()}
          />
        ) : (
          <div className="space-y-6">
            {/* Customer, Project, Attribution & SLA Header Card */}
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-5 p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-gold-bronze">{detail.lead_code}</span>
                      <span
                        className={cn(
                          'inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold',
                          getLeadStatusBadgeClass(detail.status),
                        )}
                      >
                        {detail.status_display}
                      </span>
                      {detail.assignment_queue === 'sales' ? (
                        <span className="rounded-full bg-portal-surface-low px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
                          Transferred to Sales (Read-Only)
                        </span>
                      ) : null}
                    </div>
                    <h2 className="mt-1 text-xl font-bold text-foreground">{detail.customer.name}</h2>
                    <p className="text-xs text-muted-foreground">
                      {detail.customer.mobile}
                      {detail.customer.email ? ` · ${detail.customer.email}` : ''}
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    {detail.actions_available.can_assign || detail.actions_available.can_reassign ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setAssignModalOpen(true)}
                        className="h-9 text-xs"
                      >
                        {detail.actions_available.can_reassign ? 'Reassign' : 'Assign'}
                      </Button>
                    ) : null}
                    {detail.actions_available.can_change_status ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setStatusModalOpen(true)}
                        className="h-9 text-xs"
                      >
                        Change Status
                      </Button>
                    ) : null}
                    {detail.actions_available.can_transfer_to_sales ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setTransferModalOpen(true)}
                        className="h-9 gap-1.5 text-xs"
                      >
                        <Send className="h-3.5 w-3.5" /> Transfer to Sales
                      </Button>
                    ) : null}
                    {detail.actions_available.can_escalate ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setEscalateModalOpen(true)}
                        className="h-9 gap-1.5 border-gold/60 text-xs text-gold-bronze hover:bg-gold-tint"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" /> Escalate
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg bg-portal-surface-low p-3 text-xs">
                    <p className="font-bold uppercase text-muted-foreground">Project</p>
                    <p className="mt-1 font-semibold text-foreground">{detail.project?.name ?? '—'}</p>
                    {detail.project?.builder?.name ? (
                      <p className="text-muted-foreground">{detail.project.builder.name}</p>
                    ) : null}
                  </div>
                  <div className="rounded-lg bg-portal-surface-low p-3 text-xs">
                    <p className="font-bold uppercase text-muted-foreground">Source &amp; Attribution</p>
                    <p className="mt-1 font-semibold capitalize text-foreground">
                      {detail.source_partner
                        ? `Partner: ${detail.source_partner.name}`
                        : detail.source.replace(/_/g, ' ')}
                    </p>
                    {detail.attribution_locked_until ? (
                      <p className="mt-0.5 inline-flex items-center gap-1 text-emerald-verified">
                        <Lock className="h-3 w-3" /> Locked until {detail.attribution_locked_until.slice(0, 10)}
                      </p>
                    ) : null}
                  </div>
                  <div className="rounded-lg bg-portal-surface-low p-3 text-xs">
                    <p className="font-bold uppercase text-muted-foreground">Assigned To</p>
                    <p className="mt-1 font-semibold text-foreground">
                      {detail.assigned_to?.name ?? 'Unassigned'}
                    </p>
                    <p className="text-muted-foreground">{detail.assigned_to?.role ?? detail.assignment_queue}</p>
                  </div>
                  <div className="rounded-lg bg-portal-surface-low p-3 text-xs">
                    <p className="font-bold uppercase text-muted-foreground">SLA &amp; Next Follow-up</p>
                    <p
                      className={cn(
                        'mt-1 font-semibold capitalize',
                        detail.sla.status === 'breached'
                          ? 'text-destructive'
                          : detail.sla.status === 'at_risk'
                            ? 'text-gold-bronze'
                            : 'text-emerald-verified',
                      )}
                    >
                      SLA: {detail.sla.status.replace('_', ' ')}
                    </p>
                    <p className="text-muted-foreground">
                      {detail.next_followup.due_at
                        ? formatIstTimestamp(detail.next_followup.due_at)
                        : 'No follow-up scheduled'}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Tabs */}
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2 border-b border-border pb-2">
                {(
                  [
                    { id: 'calls', label: `Calls (${detail.calls_count})`, icon: Phone },
                    { id: 'followups', label: `Follow-ups (${detail.followups_count})`, icon: Clock },
                    { id: 'visits', label: `Site Visits (${detail.site_visits_count})`, icon: Calendar },
                    { id: 'timeline', label: 'Timeline', icon: ListChecks },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  const active = tab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTab(t.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors',
                        active
                          ? 'border border-gold/40 bg-gold-tint text-gold-tint-foreground'
                          : 'border border-transparent text-muted-foreground hover:bg-card hover:text-foreground',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <Card className="border-border bg-card shadow-card">
                <CardContent className="p-5">
                  {tab === 'calls' ? (
                    callsQuery.isLoading ? (
                      <LoadingState label="Loading call history..." />
                    ) : callsQuery.isError ? (
                      <ErrorState onRetry={() => void callsQuery.refetch()} />
                    ) : (callsQuery.data?.calls.length ?? 0) === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">No calls yet</p>
                    ) : (
                      <div className="divide-y divide-border">
                        {callsQuery.data!.calls.map((c) => (
                          <div key={c.id} className="space-y-1.5 py-3.5 first:pt-0 last:pb-0">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-foreground">
                                {formatIstTimestamp(c.created_at)} · <span className="capitalize">{c.direction}</span> ·{' '}
                                {c.user?.name ?? 'System'} · {c.duration_formatted}
                              </span>
                              <span className="rounded bg-portal-surface-low px-2 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                                {c.status ?? 'logged'}
                              </span>
                            </div>
                            {c.content ? <p className="text-sm text-muted-foreground">{c.content}</p> : null}
                            {c.recording_url ? (
                              <audio controls src={c.recording_url} className="mt-1 h-8 w-full max-w-sm" />
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )
                  ) : null}

                  {tab === 'followups' ? (
                    followupsQuery.isLoading ? (
                      <LoadingState label="Loading follow-up history..." />
                    ) : followupsQuery.isError ? (
                      <ErrorState onRetry={() => void followupsQuery.refetch()} />
                    ) : (followupsQuery.data?.followups.length ?? 0) === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">No follow-ups yet</p>
                    ) : (
                      <div className="divide-y divide-border">
                        {followupsQuery.data!.followups.map((f) => (
                          <div
                            key={f.id}
                            className={cn(
                              'space-y-1 py-3.5 first:pt-0 last:pb-0',
                              f.is_overdue && 'rounded-lg bg-destructive/5 px-3',
                            )}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-foreground">
                                <span className="capitalize">{f.type}</span> · {f.user?.name ?? 'Executive'} ·{' '}
                                {formatIstTimestamp(f.created_at)}
                              </span>
                              {f.is_overdue ? (
                                <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-bold text-destructive">
                                  Overdue
                                </span>
                              ) : f.outcome ? (
                                <span className="rounded-full bg-emerald-tint px-2 py-0.5 text-[10px] font-bold capitalize text-emerald-tint-foreground">
                                  {f.outcome.replace(/_/g, ' ')}
                                </span>
                              ) : null}
                            </div>
                            {f.notes ? <p className="text-sm text-muted-foreground">{f.notes}</p> : null}
                            {f.next_followup_at ? (
                              <p className="text-[11px] text-muted-foreground">
                                Next follow-up: {formatIstTimestamp(f.next_followup_at)}
                              </p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )
                  ) : null}

                  {tab === 'visits' ? (
                    detail.site_visits.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">No site visits scheduled yet.</p>
                    ) : (
                      <div className="divide-y divide-border">
                        {detail.site_visits.map((sv) => (
                          <div key={sv.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 text-xs">
                            <div>
                              <span className="font-mono font-bold text-gold-bronze">{sv.site_visit_code}</span>
                              <p className="mt-0.5 text-muted-foreground">
                                {sv.scheduled_date} {sv.scheduled_time ?? ''} · {sv.visit_mode ?? 'In-person'}
                                {sv.assigned_exec_name ? ` · ${sv.assigned_exec_name}` : ''}
                              </p>
                              {sv.feedback ? <p className="mt-1 text-foreground">{sv.feedback}</p> : null}
                            </div>
                            <span className="rounded-full bg-portal-surface-low px-2.5 py-0.5 font-semibold capitalize text-foreground">
                              {sv.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )
                  ) : null}

                  {tab === 'timeline' ? (
                    timelineQuery.isLoading ? (
                      <LoadingState label="Loading timeline..." />
                    ) : timelineQuery.isError ? (
                      <ErrorState onRetry={() => void timelineQuery.refetch()} />
                    ) : (timelineQuery.data?.events.length ?? 0) === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">No timeline events yet.</p>
                    ) : (
                      <ol className="space-y-3 border-l-2 border-border pl-4">
                        {timelineQuery.data!.events.map((ev, idx) => (
                          <li key={`${ev.timestamp}-${idx}`} className="relative text-xs">
                            <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-gold" />
                            <p className="font-mono text-[10px] text-muted-foreground">
                              {formatIstTimestamp(ev.timestamp)}
                            </p>
                            <p className="mt-0.5 text-sm text-foreground">{ev.event}</p>
                          </li>
                        ))}
                      </ol>
                    )
                  ) : null}
                </CardContent>
              </Card>
            </div>

            <CcmAssignReassignModal
              lead={assignModalOpen ? modalLead : null}
              mode={detail.actions_available.can_reassign ? 'reassign' : 'assign'}
              executives={executivesQuery.data?.executives ?? []}
              onClose={() => setAssignModalOpen(false)}
              onSuccess={invalidateAll}
            />
            <CcmStatusOverrideModal
              lead={statusModalOpen ? modalLead : null}
              statusOptions={filtersQuery.data?.override_statuses ?? []}
              onClose={() => setStatusModalOpen(false)}
              onSuccess={invalidateAll}
            />
            <CcmTransferToSalesModal
              lead={transferModalOpen ? modalLead : null}
              onClose={() => setTransferModalOpen(false)}
              onSuccess={invalidateAll}
            />
            <CcmEscalateModal
              lead={escalateModalOpen ? modalLead : null}
              onClose={() => setEscalateModalOpen(false)}
              onSuccess={invalidateAll}
            />
          </div>
        )
      }
    </CrmShell>
  );
}
