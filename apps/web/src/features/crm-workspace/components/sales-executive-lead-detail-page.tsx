'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Building2,
  CalendarCheck,
  CalendarClock,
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
import { ErrorState, LoadingState } from '@/components/common/states';
import { cn } from '@/lib/utils';
import {
  fetchSeLeadBookings,
  fetchSeLeadCalls,
  fetchSeLeadDetail,
  fetchSeLeadFollowups,
  fetchSeLeadSiteVisits,
  fetchSeLeadTimeline,
  type SeLeadBookingItem,
  type SeLeadSiteVisitItem,
} from '../api/sales-executive-leads.api';
import { formatIstTimestamp, formatRelativeTime } from '../utils/cc-manager-dashboard.utils';
import { CrmShell, type CrmNavItem } from './crm-shell';
import {
  SeCallModal,
  SeCompleteSiteVisitModal,
  SeCreateBookingModal,
  SeEditBookingModal,
  SeEscalateModal,
  SeRescheduleSiteVisitModal,
  SeScheduleFollowupModal,
  SeScheduleSiteVisitModal,
  SeStatusModal,
  type SeModalLeadTarget,
} from './se-lead-modals';

const ALLOWED_ROLES = ['sales_executive'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/sales' },
  { id: 'my-leads', label: 'My Leads', icon: ListFilter, href: '/crm/sales-executive/leads' },
  { id: 'today-visits', label: 'Site Visits', icon: CalendarCheck, href: '/crm/sales-executive/site-visits' },
  { id: 'bookings', label: 'Bookings', icon: Building2, href: '/crm/sales-executive/bookings' },
  { id: 'activity', label: 'Activity Feed', icon: Activity, href: '/crm/sales-executive/activity' },
  { id: 'account', label: 'My Account', icon: User, href: '/crm/sales-executive/account' },
];

type DetailTab = 'calls' | 'followups' | 'site-visits' | 'bookings' | 'timeline';

export function SalesExecutiveLeadDetailPage({ leadId }: { leadId: number }) {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const [tab, setTab] = React.useState<DetailTab>('calls');
  const [callOpen, setCallOpen] = React.useState(false);
  const [statusOpen, setStatusOpen] = React.useState(false);
  const [fuOpen, setFuOpen] = React.useState(false);
  const [svOpen, setSvOpen] = React.useState(false);
  const [bkOpen, setBkOpen] = React.useState(searchParams.get('open_booking') === 'true');
  const [escOpen, setEscOpen] = React.useState(false);
  const [completeSv, setCompleteSv] = React.useState<SeLeadSiteVisitItem | null>(null);
  const [reschSv, setReschSv] = React.useState<SeLeadSiteVisitItem | null>(null);
  const [editBk, setEditBk] = React.useState<SeLeadBookingItem | null>(null);

  const detailQuery = useQuery({ queryKey: ['se-leads', 'detail', leadId], queryFn: () => fetchSeLeadDetail(leadId) });
  const callsQuery = useQuery({ queryKey: ['se-leads', 'calls', leadId], queryFn: () => fetchSeLeadCalls(leadId), enabled: tab === 'calls' && detailQuery.isSuccess });
  const fusQuery = useQuery({ queryKey: ['se-leads', 'fus', leadId], queryFn: () => fetchSeLeadFollowups(leadId), enabled: tab === 'followups' && detailQuery.isSuccess });
  const svsQuery = useQuery({ queryKey: ['se-leads', 'svs', leadId], queryFn: () => fetchSeLeadSiteVisits(leadId), enabled: tab === 'site-visits' && detailQuery.isSuccess });
  const bksQuery = useQuery({ queryKey: ['se-leads', 'bks', leadId], queryFn: () => fetchSeLeadBookings(leadId), enabled: tab === 'bookings' && detailQuery.isSuccess });
  const tlQuery = useQuery({ queryKey: ['se-leads', 'tl', leadId], queryFn: () => fetchSeLeadTimeline(leadId), enabled: tab === 'timeline' && detailQuery.isSuccess });

  const invalidateAll = async () => {
    await Promise.all([queryClient.invalidateQueries({ queryKey: ['se-leads'] }), queryClient.invalidateQueries({ queryKey: ['se-dash'] })]);
  };

  const lead = detailQuery.data;
  const target: SeModalLeadTarget | null = lead
    ? { id: lead.id, lead_code: lead.lead_code, customer_name: lead.customer.name, customer_mobile: lead.customer.mobile, project_id: lead.project?.id ?? null, project_name: lead.project?.name ?? null, builder_name: lead.project?.builder?.name ?? null, current_status: lead.status }
    : null;

  return (
    <CrmShell
      workspaceTag="Sales"
      roleLabel="Sales Executive"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="my-leads"
      headerTitle={lead ? `${lead.lead_code} · ${lead.customer.name}` : 'Lead Detail'}
      headerBadge={lead ? <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">{lead.status_display}</span> : null}
      headerActions={<Button asChild variant="outline" size="sm" className="h-9 gap-1.5 bg-card text-xs font-semibold"><Link href="/crm/sales-executive/leads"><ArrowLeft className="h-3.5 w-3.5" /> Back to My Leads</Link></Button>}
    >
      {() => {
        if (detailQuery.isLoading) return <div className="flex min-h-[300px] items-center justify-center"><LoadingState label="Loading lead details..." /></div>;
        if (detailQuery.isError || !lead) return <ErrorState title="Unable to load lead" description="Lead not found or access restricted." onRetry={() => void detailQuery.refetch()} />;

        return (
          <div className="space-y-6">
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-5 p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-gold-bronze">{lead.lead_code}</span>
                      <span className="rounded-full bg-portal-surface-low px-2.5 py-0.5 text-[11px] font-semibold">{lead.status_display}</span>
                      <span className="rounded-full border border-border px-2.5 py-0.5 text-[11px] text-muted-foreground">Source: {lead.source_display}</span>
                    </div>
                    <h1 className="text-xl font-bold text-foreground">{lead.customer.name}</h1>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5 font-mono text-foreground"><Phone className="h-3.5 w-3.5 text-emerald-verified" />{lead.customer.mobile}</span>
                      {lead.customer.email ? <span className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" />{lead.customer.email}</span> : null}
                      {lead.project ? <span className="inline-flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5" />{lead.project.name}{lead.project.builder ? ` (${lead.project.builder.name})` : ''}</span> : null}
                      {lead.project?.location ? <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{lead.project.location}</span> : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" size="sm" disabled={!lead.actions_available.can_call} onClick={() => setCallOpen(true)} className="h-8 gap-1.5 text-xs"><Phone className="h-3.5 w-3.5" /> Call Now</Button>
                    <Button type="button" variant="outline" size="sm" disabled={!lead.actions_available.can_change_status} onClick={() => setStatusOpen(true)} className="h-8 gap-1.5 text-xs"><RefreshCw className="h-3.5 w-3.5" /> Change Status</Button>
                    <Button type="button" variant="outline" size="sm" disabled={!lead.actions_available.can_schedule_followup} onClick={() => setFuOpen(true)} className="h-8 gap-1.5 text-xs"><CalendarClock className="h-3.5 w-3.5" /> Follow-up</Button>
                    <Button type="button" variant="outline" size="sm" disabled={!lead.actions_available.can_schedule_site_visit} onClick={() => setSvOpen(true)} className="h-8 gap-1.5 text-xs"><CalendarCheck className="h-3.5 w-3.5" /> Schedule Visit</Button>
                    <Button type="button" variant="outline" size="sm" disabled={!lead.actions_available.can_create_booking} onClick={() => setBkOpen(true)} className="h-8 gap-1.5 text-xs"><Building2 className="h-3.5 w-3.5" /> Create Booking</Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => setEscOpen(true)} className="h-8 gap-1.5 border-destructive/40 text-xs text-destructive hover:bg-destructive/10"><AlertTriangle className="h-3.5 w-3.5" /> Escalate</Button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 border-t border-border pt-4 text-xs sm:grid-cols-4">
                  <div className="rounded-lg bg-portal-surface-low p-3"><p className="text-[11px] font-bold uppercase text-muted-foreground">Next Follow-up</p><p className="mt-1 font-semibold">{lead.next_followup.due_at ? formatIstTimestamp(lead.next_followup.due_at) : 'None'}</p></div>
                  <div className="rounded-lg bg-portal-surface-low p-3"><p className="text-[11px] font-bold uppercase text-muted-foreground">SLA Status</p><p className="mt-1 font-semibold capitalize">{lead.sla.status.replace('_', ' ')}</p></div>
                  <div className="rounded-lg bg-portal-surface-low p-3"><p className="text-[11px] font-bold uppercase text-muted-foreground">Activity</p><p className="mt-1 font-semibold">{lead.calls_count} calls · {lead.site_visits_count} visits · {lead.bookings_count} bookings</p></div>
                  <div className="rounded-lg bg-portal-surface-low p-3"><p className="text-[11px] font-bold uppercase text-muted-foreground">Created</p><p className="mt-1 font-semibold">{formatRelativeTime(lead.created_at)}</p></div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border bg-card shadow-card">
              <div className="flex flex-wrap gap-1 border-b border-border px-4 pt-3">
                {([
                  { id: 'calls', label: `Calls (${lead.calls_count})` },
                  { id: 'followups', label: `Follow-ups (${lead.followups_count})` },
                  { id: 'site-visits', label: `Site Visits (${lead.site_visits_count})` },
                  { id: 'bookings', label: `Bookings (${lead.bookings_count})` },
                  { id: 'timeline', label: 'Timeline' },
                ] as const).map((t) => (
                  <button key={t.id} type="button" onClick={() => setTab(t.id)} className={cn('border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors', tab === t.id ? 'border-gold-bronze text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>{t.label}</button>
                ))}
              </div>
              <CardContent className="p-5">
                {tab === 'calls' && (callsQuery.isLoading ? <LoadingState label="Loading calls..." /> : (callsQuery.data?.calls ?? []).length === 0 ? <p className="py-6 text-center text-xs text-muted-foreground">No calls logged yet. Click Call Now to log your first call.</p> : <div className="divide-y divide-border rounded-xl border border-border">{callsQuery.data!.calls.map((c) => (<div key={c.id} className="flex justify-between gap-3 p-4 text-xs"><div><span className="rounded bg-portal-surface-low px-2 py-0.5 font-semibold capitalize">{(c.status ?? 'call').replace(/_/g, ' ')}</span><span className="ml-2 text-muted-foreground">{c.duration_formatted}</span><p className="mt-1">{c.content ?? '—'}</p></div><span className="font-mono text-[11px] text-muted-foreground">{formatIstTimestamp(c.created_at)}</span></div>))}</div>)}
                {tab === 'followups' && (fusQuery.isLoading ? <LoadingState label="Loading follow-ups..." /> : (fusQuery.data?.followups ?? []).length === 0 ? <p className="py-6 text-center text-xs text-muted-foreground">No follow-ups scheduled yet.</p> : <div className="divide-y divide-border rounded-xl border border-border">{fusQuery.data!.followups.map((f) => (<div key={f.id} className="flex justify-between gap-3 p-4 text-xs"><div><span className="rounded bg-gold-tint px-2 py-0.5 font-semibold uppercase text-gold-tint-foreground">{f.type}</span>{f.outcome ? <span className="ml-2 capitalize text-emerald-verified">{f.outcome.replace(/_/g, ' ')}</span> : null}{f.notes ? <p className="mt-1">{f.notes}</p> : null}</div><span className="font-mono text-[11px] text-muted-foreground">{f.next_followup_at ? formatIstTimestamp(f.next_followup_at) : formatIstTimestamp(f.created_at)}</span></div>))}</div>)}
                {tab === 'site-visits' && (svsQuery.isLoading ? <LoadingState label="Loading site visits..." /> : (svsQuery.data?.site_visits ?? []).length === 0 ? <p className="py-6 text-center text-xs text-muted-foreground">No site visits yet. Click Schedule Visit.</p> : <div className="divide-y divide-border rounded-xl border border-border">{svsQuery.data!.site_visits.map((sv) => (<div key={sv.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs"><div><p className="font-mono font-bold text-gold-bronze">{sv.site_visit_code} · <span className="font-sans capitalize text-foreground">{sv.status_display}</span></p><p className="text-muted-foreground">{sv.scheduled_date} {sv.scheduled_time ?? ''} · {sv.project.name}</p>{sv.feedback ? <p className="mt-1">{sv.feedback}</p> : null}</div><div className="flex gap-2">{sv.can_mark_complete ? <Button type="button" size="sm" onClick={() => setCompleteSv(sv)} className="h-7 text-xs">Mark Complete</Button> : null}{sv.can_reschedule ? <Button type="button" variant="outline" size="sm" onClick={() => setReschSv(sv)} className="h-7 text-xs">Reschedule</Button> : null}</div></div>))}</div>)}
                {tab === 'bookings' && (bksQuery.isLoading ? <LoadingState label="Loading bookings..." /> : (bksQuery.data?.bookings ?? []).length === 0 ? <p className="py-6 text-center text-xs text-muted-foreground">No bookings yet. Create a booking from this lead.</p> : <div className="divide-y divide-border rounded-xl border border-border">{bksQuery.data!.bookings.map((b) => (<div key={b.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs"><div><p className="font-mono font-bold text-gold-bronze">{b.booking_code} · <span className="font-sans text-foreground">{b.status_display}</span></p><p className="text-muted-foreground">Unit {b.unit.unit_number} · Date: {b.booking_date} · Amount: ₹{b.booking_amount.toLocaleString('en-IN')} / ₹{b.total_value.toLocaleString('en-IN')}</p></div>{b.can_edit ? <Button type="button" variant="outline" size="sm" onClick={() => setEditBk(b)} className="h-7 text-xs">Edit</Button> : null}</div>))}</div>)}
                {tab === 'timeline' && (tlQuery.isLoading ? <LoadingState label="Loading timeline..." /> : (tlQuery.data?.events ?? []).length === 0 ? <p className="py-6 text-center text-xs text-muted-foreground">No timeline events.</p> : <ul className="space-y-2">{tlQuery.data!.events.map((ev, i) => (<li key={`${ev.timestamp}-${i}`} className="flex justify-between rounded-lg border border-border bg-background px-4 py-3 text-xs"><span>{ev.event}</span><span className="font-mono text-[11px] text-muted-foreground">{formatIstTimestamp(ev.timestamp)}</span></li>))}</ul>)}
              </CardContent>
            </Card>

            <SeCallModal lead={callOpen ? target : null} onClose={() => setCallOpen(false)} onSuccess={invalidateAll} />
            <SeStatusModal lead={statusOpen ? target : null} onClose={() => setStatusOpen(false)} onSuccess={invalidateAll} />
            <SeScheduleFollowupModal lead={fuOpen ? target : null} onClose={() => setFuOpen(false)} onSuccess={invalidateAll} />
            <SeScheduleSiteVisitModal lead={svOpen ? target : null} onClose={() => setSvOpen(false)} onSuccess={invalidateAll} />
            <SeCompleteSiteVisitModal leadId={lead.id} visit={completeSv} onClose={() => setCompleteSv(null)} onSuccess={invalidateAll} onRequestBooking={() => setBkOpen(true)} />
            <SeRescheduleSiteVisitModal leadId={lead.id} visit={reschSv} onClose={() => setReschSv(null)} onSuccess={invalidateAll} />
            <SeCreateBookingModal lead={target} open={bkOpen} onClose={() => setBkOpen(false)} onSuccess={invalidateAll} />
            <SeEditBookingModal leadId={lead.id} booking={editBk} onClose={() => setEditBk(null)} onSuccess={invalidateAll} />
            <SeEscalateModal lead={escOpen ? target : null} onClose={() => setEscOpen(false)} onSuccess={invalidateAll} />
          </div>
        );
      }}
    </CrmShell>
  );
}
