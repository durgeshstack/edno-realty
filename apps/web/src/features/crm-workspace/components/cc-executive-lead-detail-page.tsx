'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Building2,
  CalendarCheck2,
  CalendarClock,
  Clock,
  LayoutDashboard,
  ListFilter,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ScheduleSiteVisitModal } from '@/components/common/schedule-site-visit-modal';
import { ErrorState, LoadingState } from '@/components/common/states';
import { cn } from '@/lib/utils';
import {
  fetchCceLeadCalls,
  fetchCceLeadDetail,
  fetchCceLeadFollowups,
  fetchCceLeadSiteVisits,
  fetchCceLeadTimeline,
  scheduleCceLeadSiteVisit,
} from '../api/cc-executive-leads.api';
import { formatIstTimestamp, formatRelativeTime } from '../utils/cc-manager-dashboard.utils';
import {
  CceCallModal,
  CceEscalateModal,
  CceScheduleFollowupModal,
  CceStatusModal,
  type CceModalLeadTarget,
} from './cc-executive-lead-modals';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = ['call_center_executive'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/call-center' },
  { id: 'my-leads', label: 'My Leads', icon: ListFilter, href: '/crm/cc-executive/leads' },
  { id: 'followups', label: "Today's Follow-ups", icon: CalendarClock, href: '/crm/cc-executive/leads?followup_due=today' },
  { id: 'new-leads', label: 'First Call Queue', icon: Phone, href: '/crm/cc-executive/leads?status=assigned' },
  { id: 'activity', label: 'My Activity', icon: Activity, href: '/crm/cc-executive/activity' },
  { id: 'account', label: 'My Account', icon: User, href: '/crm/cc-executive/account' },
];

type DetailTab = 'calls' | 'followups' | 'site-visits' | 'timeline';

export function CcExecutiveLeadDetailPage({ leadId }: { leadId: number }) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = React.useState<DetailTab>('calls');
  const [callOpen, setCallOpen] = React.useState(false);
  const [statusOpen, setStatusOpen] = React.useState(false);
  const [followupOpen, setFollowupOpen] = React.useState(false);
  const [siteVisitOpen, setSiteVisitOpen] = React.useState(false);
  const [escalateOpen, setEscalateOpen] = React.useState(false);

  const detailQuery = useQuery({
    queryKey: ['cce-leads', 'detail', leadId],
    queryFn: () => fetchCceLeadDetail(leadId),
  });

  const callsQuery = useQuery({
    queryKey: ['cce-leads', 'calls', leadId],
    queryFn: () => fetchCceLeadCalls(leadId),
    enabled: activeTab === 'calls' && detailQuery.isSuccess,
  });

  const followupsQuery = useQuery({
    queryKey: ['cce-leads', 'followups', leadId],
    queryFn: () => fetchCceLeadFollowups(leadId),
    enabled: activeTab === 'followups' && detailQuery.isSuccess,
  });

  const visitsQuery = useQuery({
    queryKey: ['cce-leads', 'site-visits', leadId],
    queryFn: () => fetchCceLeadSiteVisits(leadId),
    enabled: activeTab === 'site-visits' && detailQuery.isSuccess,
  });

  const timelineQuery = useQuery({
    queryKey: ['cce-leads', 'timeline', leadId],
    queryFn: () => fetchCceLeadTimeline(leadId),
    enabled: activeTab === 'timeline' && detailQuery.isSuccess,
  });

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['cce-leads'] }),
      queryClient.invalidateQueries({ queryKey: ['cce-dash'] }),
    ]);
  };

  const lead = detailQuery.data;
  const modalTarget: CceModalLeadTarget | null = lead
    ? {
        id: lead.id,
        lead_code: lead.lead_code,
        customer_name: lead.customer.name,
        customer_mobile: lead.customer.mobile,
        project_name: lead.project?.name ?? null,
        current_status: lead.status,
      }
    : null;

  return (
    <CrmShell
      workspaceTag="CC Exec"
      roleLabel="CC Executive"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="my-leads"
      headerTitle={lead ? `${lead.lead_code} · ${lead.customer.name}` : 'Lead Detail'}
      headerBadge={
        lead ? (
          <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
            {lead.status_display}
          </span>
        ) : null
      }
      headerActions={
        <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 bg-card text-xs font-semibold">
          <Link href="/crm/cc-executive/leads">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to My Leads
          </Link>
        </Button>
      }
    >
      {() => {
        if (detailQuery.isLoading) {
          return (
            <div className="flex min-h-[300px] items-center justify-center">
              <LoadingState label="Loading lead details..." />
            </div>
          );
        }

        if (detailQuery.isError || !lead) {
          return (
            <ErrorState
              title="Unable to load lead"
              description="This lead may not exist or you may not have access to it."
              onRetry={() => void detailQuery.refetch()}
            />
          );
        }

        return (
          <div className="space-y-6">
            {/* Lead Header Summary + Actions (NO Reassign, NO Transfer, NO Partner Info, NO Commission) */}
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-5 p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-gold-bronze">{lead.lead_code}</span>
                      <span className="rounded-full bg-portal-surface-low px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                        {lead.status_display}
                      </span>
                      <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                        Source: {lead.source_display}
                      </span>
                      <span
                        className={cn(
                          'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                          lead.sla.status === 'breached'
                            ? 'border-destructive/40 bg-destructive/10 text-destructive'
                            : lead.sla.status === 'at_risk'
                              ? 'border-gold/50 bg-gold-tint text-gold-tint-foreground'
                              : 'border-emerald-verified/40 bg-emerald-tint/60 text-emerald-tint-foreground',
                        )}
                      >
                        SLA: {lead.sla.status.replace('_', ' ')}
                      </span>
                    </div>
                    <h1 className="text-xl font-bold text-foreground">{lead.customer.name}</h1>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5 font-mono text-foreground">
                        <Phone className="h-3.5 w-3.5 text-emerald-verified" />
                        {lead.customer.mobile || '—'}
                      </span>
                      {lead.customer.email ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5" />
                          {lead.customer.email}
                        </span>
                      ) : null}
                      {lead.project ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5" />
                          {lead.project.name}
                          {lead.project.builder ? ` (${lead.project.builder.name})` : ''}
                        </span>
                      ) : null}
                      {lead.project?.location ? (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5" />
                          {lead.project.location}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Allowed Executive Actions ONLY */}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={!lead.actions_available.can_call}
                      onClick={() => setCallOpen(true)}
                      className="h-9 gap-1.5 text-xs"
                    >
                      <Phone className="h-3.5 w-3.5" /> Call Now
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!lead.actions_available.can_change_status}
                      onClick={() => setStatusOpen(true)}
                      className="h-9 gap-1.5 text-xs"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Change Status
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!lead.actions_available.can_schedule_followup}
                      onClick={() => setFollowupOpen(true)}
                      className="h-9 gap-1.5 text-xs"
                    >
                      <CalendarClock className="h-3.5 w-3.5" /> Schedule Follow-up
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={
                        !lead.project ||
                        ['booked', 'booking_completed', 'booking_verified', 'lost', 'closed', 'junk', 'invalid', 'duplicate', 'not_interested'].includes(lead.status)
                      }
                      onClick={() => setSiteVisitOpen(true)}
                      className="h-9 gap-1.5 text-xs"
                    >
                      <CalendarCheck2 className="h-3.5 w-3.5" /> Schedule Site Visit
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEscalateOpen(true)}
                      className="h-9 gap-1.5 border-destructive/40 text-xs text-destructive hover:bg-destructive/10"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" /> Escalate
                    </Button>
                  </div>
                </div>

                {/* Quick Meta Row */}
                <div className="grid grid-cols-2 gap-3 border-t border-border pt-4 text-xs sm:grid-cols-4">
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Next Follow-up</p>
                    <p className="mt-1 font-semibold text-foreground">
                      {lead.next_followup.due_at ? formatIstTimestamp(lead.next_followup.due_at) : 'None scheduled'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">SLA Deadline</p>
                    <p className="mt-1 font-semibold text-foreground">
                      {lead.sla.deadline ? formatIstTimestamp(lead.sla.deadline) : 'Cleared'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">My Calls / Follow-ups</p>
                    <p className="mt-1 font-semibold text-foreground">
                      {lead.calls_count} calls · {lead.followups_count} follow-ups
                    </p>
                  </div>
                  <div className="rounded-lg bg-portal-surface-low p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Created</p>
                    <p className="mt-1 font-semibold text-foreground">{formatRelativeTime(lead.created_at)}</p>
                  </div>
                </div>

                {lead.notes ? (
                  <div className="rounded-lg border border-border bg-background p-3.5 text-xs">
                    <p className="mb-1 text-[11px] font-bold uppercase text-muted-foreground">Lead Notes</p>
                    <p className="whitespace-pre-wrap text-foreground">{lead.notes}</p>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            {/* Tabs */}
            <Card className="border-border bg-card shadow-card">
              <div className="flex flex-wrap gap-1 border-b border-border px-4 pt-3">
                {(
                  [
                    { id: 'calls', label: `Calls (${lead.calls_count})` },
                    { id: 'followups', label: `Follow-ups (${lead.followups_count})` },
                    { id: 'site-visits', label: `Site Visits (${lead.site_visits_count})` },
                    { id: 'timeline', label: 'Timeline' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      'border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors',
                      activeTab === tab.id
                        ? 'border-gold-bronze text-foreground'
                        : 'border-transparent text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <CardContent className="p-5">
                {activeTab === 'calls' ? (
                  callsQuery.isLoading ? (
                    <LoadingState label="Loading call history..." />
                  ) : (callsQuery.data?.calls ?? []).length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">No calls logged yet.</p>
                  ) : (
                    <div className="divide-y divide-border rounded-xl border border-border">
                      {(callsQuery.data?.calls ?? []).map((call) => (
                        <div key={call.id} className="flex flex-wrap items-start justify-between gap-3 p-4 text-xs">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="rounded bg-portal-surface-low px-2 py-0.5 font-semibold capitalize text-foreground">
                                {(call.status ?? 'call').replace(/_/g, ' ')}
                              </span>
                              <span className="text-muted-foreground">{call.duration_formatted}</span>
                            </div>
                            <p className="text-foreground">{call.content ?? '—'}</p>
                          </div>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {formatIstTimestamp(call.created_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )
                ) : null}

                {activeTab === 'followups' ? (
                  followupsQuery.isLoading ? (
                    <LoadingState label="Loading follow-ups..." />
                  ) : (followupsQuery.data?.followups ?? []).length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">No follow-ups recorded.</p>
                  ) : (
                    <div className="divide-y divide-border rounded-xl border border-border">
                      {(followupsQuery.data?.followups ?? []).map((fu) => (
                        <div key={fu.id} className="flex flex-wrap items-start justify-between gap-3 p-4 text-xs">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="rounded bg-gold-tint px-2 py-0.5 font-semibold uppercase text-gold-tint-foreground">
                                {fu.type}
                              </span>
                              {fu.outcome ? (
                                <span className="rounded bg-emerald-tint/60 px-2 py-0.5 font-semibold capitalize text-emerald-tint-foreground">
                                  {fu.outcome.replace(/_/g, ' ')}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-gold-bronze">
                                  <Clock className="h-3 w-3" /> Pending
                                </span>
                              )}
                            </div>
                            {fu.notes ? <p className="text-foreground">{fu.notes}</p> : null}
                          </div>
                          <div className="text-right font-mono text-[11px] text-muted-foreground">
                            {fu.next_followup_at ? (
                              <p className="text-foreground">Due: {formatIstTimestamp(fu.next_followup_at)}</p>
                            ) : null}
                            <p>{formatIstTimestamp(fu.created_at)}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : null}

                {activeTab === 'site-visits' ? (
                  visitsQuery.isLoading ? (
                    <LoadingState label="Loading site visits..." />
                  ) : (visitsQuery.data?.site_visits ?? []).length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">No site visits scheduled yet.</p>
                  ) : (
                    <div className="divide-y divide-border rounded-xl border border-border">
                      {(visitsQuery.data?.site_visits ?? []).map((sv) => (
                        <div key={sv.id} className="flex flex-wrap items-start justify-between gap-3 p-4 text-xs">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-gold-bronze">{sv.site_visit_code}</span>
                              <span className="rounded bg-portal-surface-low px-2 py-0.5 font-semibold capitalize text-foreground">
                                {sv.status.replace(/_/g, ' ')}
                              </span>
                            </div>
                            <p className="text-muted-foreground">
                              {sv.scheduled_date}
                              {sv.scheduled_time ? ` at ${sv.scheduled_time}` : ''}
                            </p>
                            {sv.feedback ? <p className="text-foreground">{sv.feedback}</p> : null}
                          </div>
                          <span className="text-[11px] text-muted-foreground">View-only</span>
                        </div>
                      ))}
                    </div>
                  )
                ) : null}

                {activeTab === 'timeline' ? (
                  timelineQuery.isLoading ? (
                    <LoadingState label="Loading timeline..." />
                  ) : (timelineQuery.data?.events ?? []).length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">No timeline events yet.</p>
                  ) : (
                    <ul className="space-y-3">
                      {(timelineQuery.data?.events ?? []).map((ev, idx) => (
                        <li
                          key={`${ev.timestamp}-${idx}`}
                          className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-4 py-3 text-xs"
                        >
                          <span className="font-medium text-foreground">{ev.event}</span>
                          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                            {formatIstTimestamp(ev.timestamp)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )
                ) : null}
              </CardContent>
            </Card>

            {/* Modals */}
            <CceCallModal
              lead={callOpen ? modalTarget : null}
              onClose={() => setCallOpen(false)}
              onSuccess={invalidateAll}
            />
            <CceStatusModal
              lead={statusOpen ? modalTarget : null}
              onClose={() => setStatusOpen(false)}
              onSuccess={invalidateAll}
            />
            <CceScheduleFollowupModal
              lead={followupOpen ? modalTarget : null}
              onClose={() => setFollowupOpen(false)}
              onSuccess={invalidateAll}
            />
            <CceEscalateModal
              lead={escalateOpen ? modalTarget : null}
              onClose={() => setEscalateOpen(false)}
              onSuccess={invalidateAll}
            />
            <ScheduleSiteVisitModal
              open={siteVisitOpen}
              onOpenChange={setSiteVisitOpen}
              leadCode={lead.lead_code}
              customerName={lead.customer.name}
              projectName={lead.project?.name}
              onSubmit={(payload) =>
                scheduleCceLeadSiteVisit(lead.id, {
                  ...payload,
                  project_id: lead.project?.id,
                })
              }
              onSuccess={invalidateAll}
            />
          </div>
        );
      }}
    </CrmShell>
  );
}
