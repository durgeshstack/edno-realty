'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  Lock,
  MapPin,
  Phone,
  SlidersHorizontal,
  UserPlus,
} from 'lucide-react';
import type {
  LeadCommunicationItem,
  LeadDetailRecord,
  LeadSiteVisitItem,
  LeadTimelineEvent,
} from '@real-estate/shared';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { encodeRouteId } from '@/lib/url-id';
import { leadsApi } from '../api/leads-api';
import {
  formatCurrencyInr,
  formatDateOnly,
  formatDateTime,
  LeadSourceBadge,
  LeadStatusBadge,
} from './lead-badges';
import {
  AssignLeadModal,
  ChangeLeadStatusModal,
  type LeadModalEmployeeOption,
  TransferLeadModal,
} from './lead-modals';

type DetailTab = 'timeline' | 'followups' | 'site_visits' | 'communications';

export function LeadDetailPage({ leadId }: { leadId: number }) {
  const [lead, setLead] = React.useState<LeadDetailRecord | null>(null);
  const [employees, setEmployees] = React.useState<LeadModalEmployeeOption[]>([]);
  const [timeline, setTimeline] = React.useState<LeadTimelineEvent[]>([]);
  const [siteVisits, setSiteVisits] = React.useState<LeadSiteVisitItem[]>([]);
  const [communications, setCommunications] = React.useState<LeadCommunicationItem[]>([]);
  const [activeTab, setActiveTab] = React.useState<DetailTab>('timeline');

  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);

  const [assignOpen, setAssignOpen] = React.useState(false);
  const [statusOpen, setStatusOpen] = React.useState(false);
  const [transferOpen, setTransferOpen] = React.useState(false);

  const showToast = React.useCallback((message: string) => {
    setToast(message);
    showFeedbackFromNotice(message);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadAll = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [detailRes, listOptionsRes, timelineRes, svRes, commRes] = await Promise.all([
        leadsApi.getById(leadId),
        leadsApi.list({ page: 1, limit: 1 }),
        leadsApi.timeline(leadId),
        leadsApi.siteVisits(leadId),
        leadsApi.communications(leadId),
      ]);
      setLead(detailRes);
      setEmployees(listOptionsRes.options.employees);
      setTimeline(timelineRes.events);
      setSiteVisits(svRes.site_visits);
      setCommunications(commRes.communications);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load lead details');
    } finally {
      setIsLoading(false);
    }
  }, [leadId]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (isLoading) {
    return (
      <PageContainer>
        <div className="space-y-4">
          <div className="h-10 w-48 animate-pulse rounded-xl bg-muted/60" />
          <div className="h-44 animate-pulse rounded-2xl bg-muted/60" />
          <div className="h-64 animate-pulse rounded-2xl bg-muted/60" />
        </div>
      </PageContainer>
    );
  }

  if (error || !lead) {
    return (
      <PageContainer>
        <Card className="rounded-2xl border-destructive/30">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <AlertTriangle className="h-8 w-8 text-destructive" />
            <div className="text-sm font-medium text-foreground">{error ?? 'Lead not found'}</div>
            <div className="flex gap-2">
              <Button variant="outline" asChild>
                <Link href="/city-admin/leads">Back to Leads</Link>
              </Button>
              <Button onClick={() => void loadAll()}>Retry</Button>
            </div>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <div className="mb-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/city-admin/leads">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Leads
          </Link>
        </Button>
      </div>

      <PageHeader
        title={`${lead.lead_code} · ${lead.customer.name}`}
        description={`Created ${formatDateTime(lead.created_at)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <LeadStatusBadge status={lead.status} />
            <Button
              variant="outline"
              size="sm"
              disabled={!lead.actions_available.can_assign}
              onClick={() => setAssignOpen(true)}
            >
              <UserPlus className="mr-1.5 h-4 w-4" />
              {lead.current_assigned_to ? 'Reassign' : 'Assign'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!lead.actions_available.can_change_status}
              onClick={() => setStatusOpen(true)}
            >
              <SlidersHorizontal className="mr-1.5 h-4 w-4" />
              Change Status
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!lead.actions_available.can_transfer}
              onClick={() => setTransferOpen(true)}
            >
              <ArrowRightLeft className="mr-1.5 h-4 w-4" />
              Transfer
            </Button>
          </div>
        }
      />

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Customer & Project</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Customer</span>
              <span className="font-medium text-foreground">{lead.customer.name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Mobile</span>
              <span className="font-medium text-foreground">{lead.customer.mobile}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Email</span>
              <span className="text-foreground">{lead.customer.email ?? '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Project</span>
              <span className="font-medium text-foreground">{lead.project?.name ?? '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Builder</span>
              <span className="text-foreground">{lead.project?.builder?.name ?? '—'}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Source & Attribution</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Source</span>
              <LeadSourceBadge source={lead.source} />
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Partner</span>
              <span className="font-medium text-foreground">
                {lead.source_partner?.name ?? '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Attribution</span>
              <span className="capitalize text-foreground">{lead.attribution_type}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Attribution Lock</span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground">
                <Lock className="h-3.5 w-3.5 text-amber-500" />
                {lead.attribution_locked_until
                  ? `Locked until ${formatDateOnly(lead.attribution_locked_until)}`
                  : 'Not locked'}
              </span>
            </div>
            {lead.duplicate_info && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-muted-foreground">Duplicate Of</span>
                <Link
                  href={`/city-admin/leads/${encodeRouteId(lead.duplicate_info.duplicate_of_lead_id)}`}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {lead.duplicate_info.duplicate_of_lead_code} ({lead.duplicate_info.duplicate_status})
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Assignment & SLA</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Assigned To</span>
              <span className="font-medium text-foreground">
                {lead.current_assigned_to
                  ? `${lead.current_assigned_to.name} (${lead.current_assigned_to.role})`
                  : 'Unassigned'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Queue</span>
              <span className="capitalize text-foreground">
                {lead.assignment_queue?.replaceAll('_', ' ') ?? '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">SLA Status</span>
              {lead.sla_info.sla_breached ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-destructive/15 px-2.5 py-0.5 text-xs font-medium text-destructive">
                  <AlertTriangle className="h-3 w-3" />
                  SLA Breached
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Within SLA
                </span>
              )}
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Reassigned</span>
              <span className="text-foreground">{lead.sla_info.reassigned_count} times</span>
            </div>
            {lead.booking && (
              <div className="mt-2 flex items-center justify-between rounded-xl border border-border bg-muted/40 px-3 py-2">
                <div>
                  <div className="text-xs font-semibold text-foreground">
                    {lead.booking.booking_code} · {lead.booking.status}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatCurrencyInr(lead.booking.total_value)}
                  </div>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link href={`/city-admin/bookings/verification`}>
                    View <ExternalLink className="ml-1 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl border-border shadow-card">
        <div className="flex flex-wrap gap-1 border-b border-border px-4 pt-3">
          {(
            [
              { id: 'timeline', label: 'Timeline', icon: Clock, count: timeline.length },
              {
                id: 'followups',
                label: 'Follow-ups',
                icon: ClipboardList,
                count: lead.followups.length,
              },
              {
                id: 'site_visits',
                label: 'Site Visits',
                icon: MapPin,
                count: siteVisits.length,
              },
              {
                id: 'communications',
                label: 'Communications',
                icon: Phone,
                count: communications.length,
              },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-sm font-medium transition ${
                  active
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{t.label}</span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{t.count}</span>
              </button>
            );
          })}
        </div>

        <CardContent className="p-5">
          {activeTab === 'timeline' && (
            <div className="space-y-3">
              {timeline.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No timeline events yet
                </div>
              ) : (
                timeline.map((ev, i) => (
                  <div
                    key={`${ev.type}-${ev.timestamp}-${i}`}
                    className="flex items-start justify-between gap-4 rounded-xl border border-border bg-muted/20 px-4 py-3 text-sm"
                  >
                    <div>
                      <div className="font-medium text-foreground">{ev.description}</div>
                      <div className="text-xs text-muted-foreground">By {ev.actor.name}</div>
                    </div>
                    <div className="shrink-0 text-xs text-muted-foreground">
                      {formatDateTime(ev.timestamp)}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'followups' && (
            <div className="space-y-3">
              {lead.followups.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No follow-ups recorded yet
                </div>
              ) : (
                lead.followups.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-start justify-between gap-4 rounded-xl border border-border bg-muted/20 px-4 py-3 text-sm"
                  >
                    <div>
                      <div className="font-medium capitalize text-foreground">
                        {f.type} {f.outcome ? `· ${f.outcome}` : ''}
                      </div>
                      {f.notes && <div className="mt-1 text-xs text-foreground">{f.notes}</div>}
                      <div className="mt-1 text-xs text-muted-foreground">
                        By {f.user?.name ?? 'Agent'}
                        {f.next_followup_at
                          ? ` · Next: ${formatDateTime(f.next_followup_at)}`
                          : ''}
                      </div>
                    </div>
                    <div className="shrink-0 text-xs text-muted-foreground">
                      {formatDateTime(f.created_at)}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'site_visits' && (
            <div className="space-y-3">
              {siteVisits.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No site visits yet
                </div>
              ) : (
                siteVisits.map((sv) => (
                  <div
                    key={sv.id}
                    className="flex items-start justify-between gap-4 rounded-xl border border-border bg-muted/20 px-4 py-3 text-sm"
                  >
                    <div>
                      <div className="flex items-center gap-2 font-medium text-foreground">
                        <Calendar className="h-4 w-4 text-primary" />
                        <span>{sv.site_visit_code}</span>
                        <span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize">
                          {sv.status}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        Scheduled: {sv.scheduled_date} {sv.scheduled_time ?? ''} · Executive:{' '}
                        {sv.assigned_sales_executive?.name ?? '—'}
                      </div>
                      {sv.feedback && (
                        <div className="mt-1 text-xs text-foreground">Feedback: {sv.feedback}</div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'communications' && (
            <div className="space-y-3">
              {communications.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No communications yet
                </div>
              ) : (
                communications.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start justify-between gap-4 rounded-xl border border-border bg-muted/20 px-4 py-3 text-sm"
                  >
                    <div>
                      <div className="font-medium capitalize text-foreground">
                        {c.channel} ({c.direction}) {c.status ? `· ${c.status}` : ''}
                      </div>
                      {c.content && <div className="mt-1 text-xs text-foreground">{c.content}</div>}
                      <div className="mt-1 text-xs text-muted-foreground">
                        By {c.user?.name ?? 'Agent'}
                        {c.duration_seconds ? ` · Duration: ${c.duration_seconds}s` : ''}
                      </div>
                    </div>
                    <div className="shrink-0 text-xs text-muted-foreground">
                      {formatDateTime(c.created_at)}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <AssignLeadModal
        open={assignOpen}
        onOpenChange={setAssignOpen}
        lead={{
          id: lead.id,
          lead_code: lead.lead_code,
          customer_name: lead.customer.name,
          current_assigned_to_id: lead.current_assigned_to?.id ?? null,
          assignment_queue: lead.assignment_queue,
        }}
        employees={employees}
        onSuccess={(msg) => {
          showToast(msg);
          void loadAll();
        }}
      />

      <ChangeLeadStatusModal
        open={statusOpen}
        onOpenChange={setStatusOpen}
        lead={{
          id: lead.id,
          lead_code: lead.lead_code,
          customer_name: lead.customer.name,
          status: lead.status,
        }}
        onSuccess={(msg) => {
          showToast(msg);
          void loadAll();
        }}
      />

      <TransferLeadModal
        open={transferOpen}
        onOpenChange={setTransferOpen}
        lead={{
          id: lead.id,
          lead_code: lead.lead_code,
          customer_name: lead.customer.name,
          current_assigned_to_id: lead.current_assigned_to?.id ?? null,
          current_assigned_to_name: lead.current_assigned_to?.name ?? null,
        }}
        employees={employees}
        onSuccess={(msg) => {
          showToast(msg);
          void loadAll();
        }}
      />
    </PageContainer>
  );
}
