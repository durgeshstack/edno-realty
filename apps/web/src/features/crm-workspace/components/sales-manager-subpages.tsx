'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, CheckCircle2, ChevronLeft, ChevronRight, RefreshCw, Search, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { feedbackModal } from '@/components/common/feedback-modal';
import { formatCompactInr } from '@/features/discovery/utils/format';
import {
  approveSmSiteVisit,
  assignSmLead,
  autoAssignSmLeads,
  cancelSmBooking,
  cancelSmSiteVisit,
  escalateSmLead,
  fetchSmBookingDetail,
  fetchSmBookings,
  fetchSmLeadDetail,
  fetchSmLeads,
  fetchSmReport,
  fetchSmReportsCatalog,
  fetchSmSiteVisits,
  fetchSmTeam,
  fetchSmTeamExecutives,
  reassignSmLead,
  rejectSmBooking,
  verifySmBooking,
} from '../api/sales-manager.api';
import { CrmShell } from './crm-shell';
import { SM_ALLOWED_ROLES, SM_NAV_ITEMS } from './sm-nav';

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export function SalesManagerLeadsPage() {
  const sp = useSearchParams();
  const qc = useQueryClient();
  const [searchInput, setSearchInput] = React.useState('');
  const [search, setSearch] = React.useState('');

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);
  const [assignment, setAssignment] = React.useState(sp.get('assignment') ?? 'all');
  const [sla, setSla] = React.useState(sp.get('sla') ?? 'all');
  const [page, setPage] = React.useState(1);
  const [selectedLeadId, setSelectedLeadId] = React.useState<number | null>(null);
  const [targetExecId, setTargetExecId] = React.useState('');
  const [actionReason, setActionReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const query = useQuery({
    queryKey: ['sm-leads', search, assignment, sla, page],
    queryFn: () => fetchSmLeads({ search: search || undefined, assignment, sla, page, limit: 20 }),
  });
  const detailQuery = useQuery({
    queryKey: ['sm-lead-detail', selectedLeadId],
    queryFn: () => fetchSmLeadDetail(selectedLeadId!),
    enabled: selectedLeadId !== null,
  });
  const execsQuery = useQuery({
    queryKey: ['sm-team-execs'],
    queryFn: fetchSmTeamExecutives,
    enabled: selectedLeadId !== null,
  });

  const rows = query.data?.data ?? [];
  const kpis = query.data?.kpis;
  const pg = query.data?.pagination;
  const detail = detailQuery.data;

  const handleAutoAssign = async () => {
    setBusy(true);
    try {
      const res = await autoAssignSmLeads();
      await qc.invalidateQueries({ queryKey: ['sm-leads'] });
      feedbackModal.success({ title: 'Auto-Assign Complete', description: res.message });
    } catch {
      feedbackModal.error({ title: 'Auto-Assign Failed', description: 'Unable to auto-assign unassigned leads.' });
    } finally {
      setBusy(false);
    }
  };

  const handleTransfer = async () => {
    if (!selectedLeadId || !targetExecId) return;
    setBusy(true);
    try {
      if (detail?.assigned_to) {
        if (actionReason.trim().length < 10) {
          feedbackModal.warning({ title: 'Reason Required', description: 'Please enter at least 10 characters for reassignment reason.' });
          return;
        }
        await reassignSmLead(selectedLeadId, Number(targetExecId), actionReason.trim());
      } else {
        await assignSmLead(selectedLeadId, Number(targetExecId), actionReason.trim() || undefined);
      }
      setActionReason('');
      setTargetExecId('');
      await Promise.all([qc.invalidateQueries({ queryKey: ['sm-leads'] }), qc.invalidateQueries({ queryKey: ['sm-lead-detail', selectedLeadId] })]);
      feedbackModal.success({ title: 'Lead Updated', description: 'Sales Executive assignment saved.' });
    } catch {
      feedbackModal.error({ title: 'Assignment Failed', description: 'Unable to update lead assignment.' });
    } finally {
      setBusy(false);
    }
  };

  const handleEscalate = async () => {
    if (!selectedLeadId) return;
    if (actionReason.trim().length < 10) {
      feedbackModal.warning({ title: 'Reason Required', description: 'Please enter at least 10 characters for escalation reason.' });
      return;
    }
    setBusy(true);
    try {
      await escalateSmLead(selectedLeadId, actionReason.trim());
      setActionReason('');
      await Promise.all([qc.invalidateQueries({ queryKey: ['sm-leads'] }), qc.invalidateQueries({ queryKey: ['sm-lead-detail', selectedLeadId] })]);
      feedbackModal.success({ title: 'Lead Escalated', description: 'Escalated to City Admin for review.' });
    } catch {
      feedbackModal.error({ title: 'Escalation Failed', description: 'Unable to escalate lead.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <CrmShell workspaceTag="Sales Mgr" roleLabel="Sales Manager" allowedRoles={SM_ALLOWED_ROLES} navItems={SM_NAV_ITEMS} activeNavId="leads" headerTitle="Sales Queue Leads">
      {() => (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Total', v: kpis?.total ?? 0 },
              { label: 'Unassigned', v: kpis?.unassigned ?? 0 },
              { label: 'Assigned', v: kpis?.assigned ?? 0 },
              { label: 'SLA Breached', v: kpis?.sla_breached ?? 0 },
              { label: 'In Site Visit', v: kpis?.in_site_visit ?? 0 },
              { label: 'Booked', v: kpis?.booked ?? 0 },
            ].map((k) => (
              <Card key={k.label} className="border-border bg-card shadow-card"><CardContent className="p-3.5"><p className="text-[11px] font-bold uppercase text-muted-foreground">{k.label}</p><p className="mt-1 text-2xl font-bold tabular-nums">{k.v}</p></CardContent></Card>
            ))}
          </div>

          <Card className="border-border bg-card shadow-card">
            <CardContent className="flex flex-wrap items-center gap-2.5 p-4">
              <div className="relative min-w-[200px] flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search lead code, name, mobile..." className="h-9 bg-background pl-8 text-xs" /></div>
              <div className="w-40"><StaticDropdown options={[{ value: 'all', label: 'All Assignment' }, { value: 'assigned', label: 'Assigned' }, { value: 'unassigned', label: 'Unassigned' }]} value={assignment} onChange={(v) => { if (typeof v === 'string') { setAssignment(v); setPage(1); } }} searchable={false} clearable={false} className="h-9 bg-background text-xs" /></div>
              <div className="w-36"><StaticDropdown options={[{ value: 'all', label: 'All SLA' }, { value: 'breached', label: 'Breached' }, { value: 'on_track', label: 'On Track' }]} value={sla} onChange={(v) => { if (typeof v === 'string') { setSla(v); setPage(1); } }} searchable={false} clearable={false} className="h-9 bg-background text-xs" /></div>
              <Button type="button" size="sm" onClick={() => void handleAutoAssign()} disabled={busy || (kpis?.unassigned ?? 0) === 0} className="h-9 gap-1.5 text-xs"><Sparkles className="h-3.5 w-3.5" /> Auto-Assign</Button>
              <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()} className="h-9 gap-1.5 text-xs"><RefreshCw className="h-3.5 w-3.5" /> Refresh</Button>
            </CardContent>
          </Card>

          <Card className="border-border bg-card shadow-card"><CardContent className="p-0">
            {query.isLoading ? <div className="p-6"><LoadingState label="Loading sales leads..." /></div> : query.isError ? <div className="p-6"><ErrorState onRetry={() => void query.refetch()} /></div> : rows.length === 0 ? <div className="p-8"><EmptyState title="No sales queue leads found" /></div> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-border bg-portal-surface-low/60 text-[11px] font-bold uppercase text-muted-foreground"><tr><th className="px-4 py-3">Lead</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Project</th><th className="px-4 py-3">Source</th><th className="px-4 py-3">Executive</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">SLA</th><th className="px-4 py-3 text-right">Audit</th></tr></thead>
                <tbody className="divide-y divide-border">{rows.map((r) => (
                  <tr key={r.id} className="cursor-pointer hover:bg-portal-surface-low/40" onClick={() => setSelectedLeadId(r.id)}>
                    <td className="px-4 py-3 font-mono font-bold text-gold-bronze">{r.lead_code}</td>
                    <td className="px-4 py-3">{r.customer.name}<p className="font-mono text-[11px] text-muted-foreground">{r.customer.mobile}</p></td>
                    <td className="px-4 py-3">{r.project?.name ?? '—'}</td>
                    <td className="px-4 py-3">{r.source_display}</td>
                    <td className="px-4 py-3">{r.assigned_to?.name ?? 'Unassigned'}</td>
                    <td className="px-4 py-3 capitalize">{r.status_display}</td>
                    <td className="px-4 py-3 capitalize">{r.sla.status.replace('_', ' ')}</td>
                    <td className="px-4 py-3 text-right"><Button type="button" variant="outline" size="sm" className="h-7 text-xs">Review</Button></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
            {pg && pg.total > 0 ? <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground"><span>Page {pg.current_page} of {pg.total_pages} ({pg.total})</span><div className="flex gap-2"><Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="h-8 text-xs"><ChevronLeft className="h-3.5 w-3.5" />Prev</Button><Button type="button" variant="outline" size="sm" disabled={page >= pg.total_pages} onClick={() => setPage((p) => p + 1)} className="h-8 text-xs">Next<ChevronRight className="h-3.5 w-3.5" /></Button></div></div> : null}
          </CardContent></Card>

          {/* Approval / Audit Drawer */}
          {selectedLeadId !== null ? (
            <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={() => setSelectedLeadId(null)}>
              <div className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-border bg-card p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between border-b border-border pb-4">
                  <div>
                    <h3 className="text-base font-bold text-foreground">{detail ? `Lead Audit · ${detail.lead_code}` : 'Loading lead audit…'}</h3>
                    {detail ? <p className="text-xs text-muted-foreground">{detail.customer.name} · {detail.project?.name ?? 'No project'}</p> : null}
                  </div>
                  <Button type="button" variant="ghost" size="icon" onClick={() => setSelectedLeadId(null)}><X className="h-4 w-4" /></Button>
                </div>

                {detailQuery.isLoading ? <div className="py-10"><LoadingState label="Loading audit trail..." /></div> : detail ? (
                  <div className="mt-4 space-y-5 text-xs">
                    {/* Transfer & Escalation Controls */}
                    <div className="space-y-2.5 rounded-xl border border-border bg-background p-4">
                      <p className="font-bold text-foreground">Assign / Transfer / Escalate</p>
                      <StaticDropdown
                        options={(execsQuery.data?.executives ?? []).map((e) => ({ value: String(e.id), label: `${e.name} (${e.active_leads} active)` }))}
                        value={targetExecId}
                        onChange={(v) => { if (typeof v === 'string') setTargetExecId(v); }}
                        placeholder="Select Sales Executive"
                        searchable
                        clearable
                        className="h-9 bg-card text-xs"
                      />
                      <Input value={actionReason} onChange={(e) => setActionReason(e.target.value)} placeholder="Reason (min 10 chars for reassign/escalate)" className="h-9 bg-card text-xs" />
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" disabled={busy || !targetExecId} onClick={() => void handleTransfer()} className="h-8 text-xs">
                          {detail.assigned_to ? 'Reassign Lead' : 'Assign Lead'}
                        </Button>
                        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void handleEscalate()} className="h-8 text-xs text-destructive">
                          Escalate to City Admin
                        </Button>
                      </div>
                    </div>

                    {/* Assignment History */}
                    <div>
                      <p className="mb-2 font-bold text-foreground">Assignment & SLA History ({detail.assignments.length})</p>
                      <div className="space-y-2">
                        {detail.assignments.length === 0 ? <p className="text-muted-foreground">No assignments recorded.</p> : detail.assignments.map((a) => (
                          <div key={a.id} className="rounded-lg border border-border bg-background p-3">
                            <div className="flex justify-between font-semibold"><span>{a.assigned_to_name} ({a.assignment_type})</span><span className={a.sla_breached ? 'text-destructive' : 'text-emerald-verified'}>{a.sla_breached ? 'SLA Breached' : 'On Track'}</span></div>
                            <p className="text-muted-foreground">By {a.assigned_by_name} · {fmtDateTime(a.created_at)}</p>
                            {a.reassign_reason ? <p className="mt-1 text-muted-foreground">Reason: {a.reassign_reason}</p> : null}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Status History */}
                    <div>
                      <p className="mb-2 font-bold text-foreground">Status Audit Trail ({detail.timeline.length})</p>
                      <div className="space-y-2">
                        {detail.timeline.length === 0 ? <p className="text-muted-foreground">No status transitions yet.</p> : detail.timeline.map((t, i) => (
                          <div key={i} className="rounded-lg border border-border bg-background p-2.5">
                            <p className="font-semibold capitalize">{t.from_status ?? 'new'} → {t.to_status.replace(/_/g, ' ')}</p>
                            <p className="text-muted-foreground">{t.notes ?? '—'} · {fmtDateTime(t.created_at)}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Followups & Calls */}
                    <div>
                      <p className="mb-2 font-bold text-foreground">Follow-ups ({detail.followups.length}) · Calls ({detail.calls.length})</p>
                      <div className="space-y-1.5">
                        {detail.followups.slice(0, 5).map((f) => (
                          <div key={f.id} className="rounded-lg border border-border bg-background p-2.5">
                            <p className="font-semibold capitalize">{f.type ?? 'followup'} · {f.outcome ?? 'pending'}</p>
                            <p className="text-muted-foreground">{f.notes ?? '—'} · {fmtDateTime(f.created_at)}</p>
                          </div>
                        ))}
                        {detail.calls.slice(0, 5).map((c) => (
                          <div key={c.id} className="rounded-lg border border-border bg-background p-2.5">
                            <p className="font-semibold">Call ({c.status ?? 'logged'}) · {c.duration_formatted ?? '—'}</p>
                            <p className="text-muted-foreground">{c.content ?? '—'} · {fmtDateTime(c.created_at)}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </CrmShell>
  );
}

export function SalesManagerTeamPage() {
  const [scope, setScope] = React.useState<'all' | 'direct'>('all');
  const query = useQuery({ queryKey: ['sm-team', scope], queryFn: () => fetchSmTeam(scope) });
  const rows = query.data?.executives ?? [];
  const summary = query.data?.summary;

  return (
    <CrmShell workspaceTag="Sales Mgr" roleLabel="Sales Manager" allowedRoles={SM_ALLOWED_ROLES} navItems={SM_NAV_ITEMS} activeNavId="team" headerTitle="Sales Team (SEs)">
      {() => (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: 'Direct Reports', v: String(summary?.direct_reports ?? 0) },
              { label: 'Total Active Leads', v: String(summary?.total_active_leads ?? 0) },
              { label: 'Avg SLA Adherence', v: `${summary?.avg_sla_adherence_pct ?? 100}%` },
              { label: 'Confirmed Revenue', v: formatCompactInr(summary?.total_revenue_confirmed ?? 0) },
            ].map((k) => (
              <Card key={k.label} className="border-border bg-card shadow-card"><CardContent className="p-4"><p className="text-[11px] font-bold uppercase text-muted-foreground">{k.label}</p><p className="mt-1 text-2xl font-bold tabular-nums">{k.v}</p></CardContent></Card>
            ))}
          </div>

          <div className="flex gap-2">
            <Button type="button" size="sm" variant={scope === 'all' ? 'default' : 'outline'} onClick={() => setScope('all')} className="h-8 text-xs">All City SEs</Button>
            <Button type="button" size="sm" variant={scope === 'direct' ? 'default' : 'outline'} onClick={() => setScope('direct')} className="h-8 text-xs">Direct Reports (manager_id)</Button>
          </div>

          <Card className="border-border bg-card shadow-card"><CardContent className="p-0">
            {query.isLoading ? <div className="p-6"><LoadingState label="Loading sales team..." /></div> : query.isError ? <div className="p-6"><ErrorState onRetry={() => void query.refetch()} /></div> : rows.length === 0 ? <div className="p-8"><EmptyState title="No sales executives found" /></div> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[920px] text-left text-xs">
                <thead className="border-b border-border bg-portal-surface-low/60 text-[11px] font-bold uppercase text-muted-foreground"><tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Executive</th><th className="px-4 py-3">Report</th><th className="px-4 py-3">Active Leads</th><th className="px-4 py-3">SLA Adherence</th><th className="px-4 py-3">Visits (Done/Total)</th><th className="px-4 py-3">SV→Bk %</th><th className="px-4 py-3">Bookings</th><th className="px-4 py-3 text-right">Confirmed Revenue</th></tr></thead>
                <tbody className="divide-y divide-border">{rows.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3 font-mono text-gold-bronze">{e.employee_code}</td>
                    <td className="px-4 py-3"><p className="font-semibold text-foreground">{e.name}</p><p className="text-[11px] text-muted-foreground">{e.email}</p></td>
                    <td className="px-4 py-3">{e.is_direct_report ? 'Direct' : 'City'}</td>
                    <td className="px-4 py-3 font-mono">{e.active_leads}</td>
                    <td className="px-4 py-3 font-mono">{e.sla_adherence_pct}% <span className="text-muted-foreground">({e.sla_breached_count} br.)</span></td>
                    <td className="px-4 py-3 font-mono">{e.site_visits_completed}/{e.site_visits_total} ({e.sv_completion_pct}%)</td>
                    <td className="px-4 py-3 font-mono">{e.visit_to_booking_pct}%</td>
                    <td className="px-4 py-3 font-mono">{e.bookings_confirmed}/{e.bookings_total}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-emerald-verified">{formatCompactInr(e.revenue_confirmed)}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </CardContent></Card>
        </div>
      )}
    </CrmShell>
  );
}

export function SalesManagerSiteVisitsPage() {
  const sp = useSearchParams();
  const qc = useQueryClient();
  const [preset, setPreset] = React.useState(sp.get('preset') ?? 'all');
  const [status, setStatus] = React.useState('all');
  const [approveTarget, setApproveTarget] = React.useState<{ id: number; code: string; date: string; time: string } | null>(null);
  const [assignExecId, setAssignExecId] = React.useState('');
  const [approveDate, setApproveDate] = React.useState('');
  const [approveTime, setApproveTime] = React.useState('');
  const [approveNotes, setApproveNotes] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const query = useQuery({ queryKey: ['sm-sv', preset, status], queryFn: () => fetchSmSiteVisits({ preset, status, limit: 20 }) });
  const execsQuery = useQuery({ queryKey: ['sm-team-execs'], queryFn: fetchSmTeamExecutives, enabled: approveTarget !== null });
  const rows = query.data?.data ?? [];
  const kpis = query.data?.kpis;

  const openApprove = (sv: { id: number; site_visit_code: string; scheduled_date: string; scheduled_time: string | null }) => {
    setApproveTarget({ id: sv.id, code: sv.site_visit_code, date: sv.scheduled_date, time: sv.scheduled_time ?? '' });
    setApproveDate(sv.scheduled_date);
    setApproveTime(sv.scheduled_time ?? '');
    setApproveNotes('');
    setAssignExecId('');
  };

  const handleApprove = async () => {
    if (!approveTarget || !assignExecId) return;
    setBusy(true);
    try {
      await approveSmSiteVisit(approveTarget.id, {
        assigned_sales_executive: Number(assignExecId),
        scheduled_date: approveDate || undefined,
        scheduled_time: approveTime || undefined,
        notes: approveNotes.trim() || undefined,
      });
      const code = approveTarget.code;
      setApproveTarget(null);
      await qc.invalidateQueries({ queryKey: ['sm-sv'] });
      feedbackModal.success({ title: 'Site Visit Approved', description: `${code} is now confirmed & scheduled.` });
    } catch {
      feedbackModal.error({ title: 'Approval Failed', description: 'Unable to approve site visit request.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (id: number, code: string) => {
    try {
      await cancelSmSiteVisit(id, 'Cancelled by Sales Manager from oversight panel');
      await qc.invalidateQueries({ queryKey: ['sm-sv'] });
      feedbackModal.success({ title: 'Site Visit Cancelled', description: `${code} has been cancelled.` });
    } catch {
      feedbackModal.error({ title: 'Action Failed', description: 'Unable to cancel site visit.' });
    }
  };

  return (
    <CrmShell workspaceTag="Sales Mgr" roleLabel="Sales Manager" allowedRoles={SM_ALLOWED_ROLES} navItems={SM_NAV_ITEMS} activeNavId="site-visits" headerTitle="Site Visits Oversight">
      {() => (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {[
              { l: 'Total', v: kpis?.total ?? 0 },
              { l: 'Pending Approval', v: kpis?.requested_count ?? 0 },
              { l: 'Today', v: kpis?.today_count ?? 0 },
              { l: 'Scheduled', v: kpis?.scheduled ?? 0 },
              { l: 'Completed', v: kpis?.completed ?? 0 },
              { l: 'Rescheduled', v: kpis?.rescheduled_count ?? 0 },
              { l: 'Feedback Pending', v: kpis?.feedback_pending_count ?? 0 },
            ].map((k) => (
              <Card key={k.l} className="border-border bg-card shadow-card"><CardContent className="p-3.5"><p className="text-[11px] font-bold uppercase text-muted-foreground">{k.l}</p><p className="mt-1 text-2xl font-bold tabular-nums">{k.v}</p></CardContent></Card>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {[{ id: 'requested', l: 'Pending Approval' }, { id: 'today', l: 'Today' }, { id: 'upcoming_7_days', l: 'Upcoming 7 Days' }, { id: 'rescheduled', l: 'Rescheduled' }, { id: 'missing_feedback', l: 'Missing Feedback' }, { id: 'completed', l: 'Completed' }, { id: 'all', l: 'All' }].map((p) => (
              <Button key={p.id} type="button" size="sm" variant={preset === p.id ? 'default' : 'outline'} onClick={() => setPreset(p.id)} className="h-8 text-xs">{p.l}</Button>
            ))}
            <div className="w-40"><StaticDropdown options={[{ value: 'all', label: 'All Status' }, { value: 'requested', label: 'Pending Approval' }, { value: 'scheduled', label: 'Scheduled' }, { value: 'completed', label: 'Completed' }, { value: 'cancelled', label: 'Cancelled' }]} value={status} onChange={(v) => { if (typeof v === 'string') setStatus(v); }} searchable={false} clearable={false} className="h-8 bg-card text-xs" /></div>
          </div>

          <Card className="border-border bg-card shadow-card"><CardContent className="p-0">
            {query.isLoading ? <div className="p-6"><LoadingState label="Loading site visits..." /></div> : query.isError ? <div className="p-6"><ErrorState onRetry={() => void query.refetch()} /></div> : rows.length === 0 ? <div className="p-8"><EmptyState title="No site visits found" /></div> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-xs">
                <thead className="border-b border-border bg-portal-surface-low/60 text-[11px] font-bold uppercase text-muted-foreground"><tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Customer / Lead</th><th className="px-4 py-3">Project</th><th className="px-4 py-3">Executive</th><th className="px-4 py-3">Date / Time</th><th className="px-4 py-3">Reschedules</th><th className="px-4 py-3">Feedback</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Action</th></tr></thead>
                <tbody className="divide-y divide-border">{rows.map((sv) => (
                  <tr key={sv.id}>
                    <td className="px-4 py-3 font-mono font-bold text-gold-bronze">{sv.site_visit_code}</td>
                    <td className="px-4 py-3">{sv.customer.name} · <span className="font-mono text-muted-foreground">{sv.lead.lead_code}</span></td>
                    <td className="px-4 py-3">{sv.project.name}</td>
                    <td className="px-4 py-3">{sv.executive?.name ?? 'Unassigned'}</td>
                    <td className="px-4 py-3 font-mono">{sv.scheduled_date} {sv.scheduled_time ?? ''}</td>
                    <td className="px-4 py-3 font-mono">{sv.reschedule_count > 0 ? `${sv.reschedule_count}×` : '0'}{sv.reschedule_reason ? <p className="font-sans text-[11px] text-muted-foreground">{sv.reschedule_reason}</p> : null}</td>
                    <td className="max-w-[180px] truncate px-4 py-3 text-muted-foreground">{sv.feedback ?? (sv.status === 'completed' ? 'Pending' : '—')}</td>
                    <td className="px-4 py-3 capitalize">{sv.status === 'requested' ? 'Pending Approval' : sv.status}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-1.5">
                        {sv.status === 'requested' ? <Button type="button" size="sm" onClick={() => openApprove(sv)} className="h-7 gap-1 text-xs"><CheckCircle2 className="h-3 w-3" />Approve</Button> : null}
                        {sv.status === 'requested' || sv.status === 'scheduled' ? <Button type="button" variant="outline" size="sm" onClick={() => void handleCancel(sv.id, sv.site_visit_code)} className="h-7 text-xs text-destructive">Cancel</Button> : '—'}
                      </div>
                    </td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </CardContent></Card>

          {/* Approve & Assign SE Modal */}
          {approveTarget ? (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setApproveTarget(null)}>
              <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <div>
                    <h3 className="text-base font-bold text-foreground">Approve Site Visit</h3>
                    <p className="font-mono text-xs text-gold-bronze">{approveTarget.code}</p>
                  </div>
                  <Button type="button" variant="ghost" size="icon" onClick={() => setApproveTarget(null)}><X className="h-4 w-4" /></Button>
                </div>
                <div className="space-y-3 text-xs">
                  <div>
                    <p className="mb-1 font-semibold text-foreground">Assign Sales Executive *</p>
                    <StaticDropdown
                      options={(execsQuery.data?.executives ?? []).map((e) => ({ value: String(e.id), label: `${e.name} (${e.active_leads} active)` }))}
                      value={assignExecId}
                      onChange={(v) => { if (typeof v === 'string') setAssignExecId(v); }}
                      placeholder="Select Sales Executive"
                      searchable
                      clearable={false}
                      className="h-9 bg-background text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="mb-1 font-semibold text-foreground">Date</p>
                      <Input type="date" value={approveDate} onChange={(e) => setApproveDate(e.target.value)} className="h-9 bg-background text-xs" />
                    </div>
                    <div>
                      <p className="mb-1 font-semibold text-foreground">Time</p>
                      <Input type="time" value={approveTime} onChange={(e) => setApproveTime(e.target.value)} className="h-9 bg-background text-xs" />
                    </div>
                  </div>
                  <div>
                    <p className="mb-1 font-semibold text-foreground">Confirmation Notes (optional)</p>
                    <Input value={approveNotes} onChange={(e) => setApproveNotes(e.target.value)} placeholder="Meeting point, gate instructions..." className="h-9 bg-background text-xs" />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setApproveTarget(null)} className="h-8 text-xs">Cancel</Button>
                  <Button type="button" size="sm" disabled={busy || !assignExecId} onClick={() => void handleApprove()} className="h-8 text-xs">Confirm & Assign</Button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </CrmShell>
  );
}

export function SalesManagerBookingsPage() {
  const sp = useSearchParams();
  const qc = useQueryClient();
  const [status, setStatus] = React.useState(sp.get('status') ?? 'all');
  const [selectedId, setSelectedId] = React.useState<number | null>(null);
  const [notes, setNotes] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const query = useQuery({ queryKey: ['sm-bk', status], queryFn: () => fetchSmBookings({ status, limit: 20 }) });
  const detailQuery = useQuery({ queryKey: ['sm-bk-detail', selectedId], queryFn: () => fetchSmBookingDetail(selectedId!), enabled: selectedId !== null });
  const rows = query.data?.data ?? [];
  const kpis = query.data?.kpis;
  const detail = detailQuery.data;

  const refreshAll = async (id?: number) => {
    await qc.invalidateQueries({ queryKey: ['sm-bk'] });
    if (id) await qc.invalidateQueries({ queryKey: ['sm-bk-detail', id] });
  };

  const handleVerify = async (id: number, code: string) => {
    setBusy(true);
    try {
      await verifySmBooking(id, notes.trim() || undefined);
      setNotes('');
      await refreshAll(id);
      feedbackModal.success({ title: 'Booking CRM-Verified', description: `${code} verified and confirmed.` });
    } catch {
      feedbackModal.error({ title: 'Verification Failed', description: 'Only builder-confirmed bookings can be CRM-verified.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (id: number, code: string) => {
    if (notes.trim().length < 10) {
      feedbackModal.warning({ title: 'Reason Required', description: 'Enter at least 10 characters in notes to reject.' });
      return;
    }
    setBusy(true);
    try {
      await rejectSmBooking(id, notes.trim());
      setNotes('');
      await refreshAll(id);
      feedbackModal.success({ title: 'Booking Rejected', description: `${code} rejected and unit released.` });
    } catch {
      feedbackModal.error({ title: 'Reject Failed', description: 'Unable to reject booking.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (id: number, code: string) => {
    setBusy(true);
    try {
      await cancelSmBooking(id, notes.trim().length >= 10 ? notes.trim() : 'Cancelled by Sales Manager from oversight panel');
      setNotes('');
      await refreshAll(id);
      feedbackModal.success({ title: 'Booking Cancelled', description: `${code} cancelled and unit released.` });
    } catch {
      feedbackModal.error({ title: 'Action Failed', description: 'Unable to cancel booking.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <CrmShell workspaceTag="Sales Mgr" roleLabel="Sales Manager" allowedRoles={SM_ALLOWED_ROLES} navItems={SM_NAV_ITEMS} activeNavId="bookings" headerTitle="Bookings Oversight">
      {() => (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { l: 'Total', v: String(kpis?.total ?? 0) },
              { l: 'Pending Builder', v: String(kpis?.pending_builder ?? 0) },
              { l: 'Pending CRM', v: String(kpis?.pending_crm ?? 0) },
              { l: 'Confirmed', v: String(kpis?.confirmed ?? 0) },
              { l: 'Cancelled', v: String(kpis?.cancelled ?? 0) },
              { l: 'Revenue', v: formatCompactInr(kpis?.revenue_confirmed ?? 0) },
            ].map((k) => (
              <Card key={k.l} className="border-border bg-card shadow-card"><CardContent className="p-3.5"><p className="text-[11px] font-bold uppercase text-muted-foreground">{k.l}</p><p className="mt-1 text-xl font-bold tabular-nums">{k.v}</p></CardContent></Card>
            ))}
          </div>

          <div className="w-56"><StaticDropdown options={[{ value: 'all', label: 'All Statuses' }, { value: 'pending', label: 'Pending Builder' }, { value: 'builder_confirmed', label: 'Pending CRM Verify' }, { value: 'confirmed', label: 'Confirmed' }, { value: 'cancelled', label: 'Cancelled' }, { value: 'rejected', label: 'Rejected' }]} value={status} onChange={(v) => { if (typeof v === 'string') setStatus(v); }} searchable={false} clearable={false} className="h-9 bg-card text-xs" /></div>

          <Card className="border-border bg-card shadow-card"><CardContent className="p-0">
            {query.isLoading ? <div className="p-6"><LoadingState label="Loading bookings..." /></div> : query.isError ? <div className="p-6"><ErrorState onRetry={() => void query.refetch()} /></div> : rows.length === 0 ? <div className="p-8"><EmptyState title="No bookings found" /></div> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-xs">
                <thead className="border-b border-border bg-portal-surface-low/60 text-[11px] font-bold uppercase text-muted-foreground"><tr><th className="px-4 py-3">Booking</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Project / Unit</th><th className="px-4 py-3">Builder</th><th className="px-4 py-3">CRM Verify</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Value</th><th className="px-4 py-3 text-right">Action</th></tr></thead>
                <tbody className="divide-y divide-border">{rows.map((b) => (
                  <tr key={b.id} className="cursor-pointer hover:bg-portal-surface-low/40" onClick={() => setSelectedId(b.id)}>
                    <td className="px-4 py-3 font-mono font-bold text-gold-bronze">{b.booking_code}</td>
                    <td className="px-4 py-3">{b.customer.name}</td>
                    <td className="px-4 py-3">{b.project.name} ({b.unit.unit_number})</td>
                    <td className="px-4 py-3">{b.builder_confirmed_at ? 'Confirmed' : 'Pending'}</td>
                    <td className="px-4 py-3">{b.crm_verified_at ? (b.crm_verified_by_name ?? 'Verified') : 'Pending'}</td>
                    <td className="px-4 py-3">{b.status_display}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold">{formatCompactInr(b.total_value)}</td>
                    <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-1.5">
                        {b.status === 'builder_confirmed' ? <Button type="button" size="sm" disabled={busy} onClick={() => void handleVerify(b.id, b.booking_code)} className="h-7 gap-1 text-xs"><CheckCircle2 className="h-3 w-3" />Verify</Button> : null}
                        <Button type="button" variant="outline" size="sm" onClick={() => setSelectedId(b.id)} className="h-7 text-xs">Audit</Button>
                      </div>
                    </td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </CardContent></Card>

          {/* Booking Verification & Audit Drawer */}
          {selectedId !== null ? (
            <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={() => setSelectedId(null)}>
              <div className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-border bg-card p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between border-b border-border pb-4">
                  <div>
                    <h3 className="text-base font-bold text-foreground">{detail ? `Booking Audit · ${detail.booking_code}` : 'Loading booking…'}</h3>
                    {detail ? <p className="text-xs text-muted-foreground">{detail.project.name} · Unit {detail.unit.unit_number} ({detail.unit.status ?? '—'})</p> : null}
                  </div>
                  <Button type="button" variant="ghost" size="icon" onClick={() => setSelectedId(null)}><X className="h-4 w-4" /></Button>
                </div>

                {detailQuery.isLoading ? <div className="py-10"><LoadingState label="Loading booking audit..." /></div> : detail ? (
                  <div className="mt-4 space-y-5 text-xs">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-lg border border-border bg-background p-3"><p className="text-muted-foreground">Builder Confirmation</p><p className="mt-1 font-semibold">{detail.builder_confirmed_at ? fmtDateTime(detail.builder_confirmed_at) : 'Pending'}</p></div>
                      <div className="rounded-lg border border-border bg-background p-3"><p className="text-muted-foreground">CRM Verification</p><p className="mt-1 font-semibold">{detail.crm_verified_at ? `${detail.crm_verified_by_name ?? 'Verified'} · ${fmtDateTime(detail.crm_verified_at)}` : 'Pending'}</p></div>
                      <div className="rounded-lg border border-border bg-background p-3"><p className="text-muted-foreground">Total Value</p><p className="mt-1 font-mono font-bold">{formatCompactInr(detail.total_value)}</p></div>
                      <div className="rounded-lg border border-border bg-background p-3"><p className="text-muted-foreground">Commission Status</p><p className="mt-1 font-semibold capitalize">{detail.commission_status ?? '—'}</p></div>
                    </div>

                    <div className="space-y-2 rounded-xl border border-border bg-background p-4">
                      <p className="font-bold text-foreground">CRM Verification / Exception Action</p>
                      <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes / reason (min 10 chars to reject or cancel)" className="h-9 bg-card text-xs" />
                      <div className="flex flex-wrap gap-2">
                        {detail.can_verify ? <Button type="button" size="sm" disabled={busy} onClick={() => void handleVerify(detail.id, detail.booking_code)} className="h-8 text-xs">CRM Verify & Confirm</Button> : null}
                        {detail.can_reject ? <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void handleReject(detail.id, detail.booking_code)} className="h-8 text-xs text-destructive">Reject Booking</Button> : null}
                        {detail.can_cancel ? <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void handleCancel(detail.id, detail.booking_code)} className="h-8 text-xs text-destructive">Cancel & Release Unit</Button> : null}
                      </div>
                    </div>

                    <div>
                      <p className="mb-2 font-bold text-foreground">Booking Status History ({detail.status_history.length})</p>
                      <div className="space-y-2">
                        {detail.status_history.length === 0 ? <p className="text-muted-foreground">No status history entries yet.</p> : detail.status_history.map((h) => (
                          <div key={h.id} className="rounded-lg border border-border bg-background p-2.5">
                            <p className="font-semibold capitalize">{h.from_status ?? 'new'} → {h.to_status.replace(/_/g, ' ')}</p>
                            <p className="text-muted-foreground">{h.actor_name ?? h.actor_type ?? 'System'} · {fmtDateTime(h.created_at)}</p>
                            {h.notes ? <p className="mt-1 text-muted-foreground">{h.notes}</p> : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </CrmShell>
  );
}

export function SalesManagerReportsPage() {
  const [selected, setSelected] = React.useState('conversion_funnel');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const catalogQuery = useQuery({ queryKey: ['sm-reports', 'catalog'], queryFn: fetchSmReportsCatalog });
  const reportQuery = useQuery({
    queryKey: ['sm-reports', 'data', selected, dateFrom, dateTo],
    queryFn: () => fetchSmReport(selected, { date_from: dateFrom || undefined, date_to: dateTo || undefined }),
    enabled: Boolean(selected),
  });

  return (
    <CrmShell workspaceTag="Sales Mgr" roleLabel="Sales Manager" allowedRoles={SM_ALLOWED_ROLES} navItems={SM_NAV_ITEMS} activeNavId="reports" headerTitle="Sales Reports Center">
      {() => (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-9 w-40 bg-card text-xs" aria-label="Report start date" />
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-9 w-40 bg-card text-xs" aria-label="Report end date" />
            {(dateFrom || dateTo) ? <Button type="button" variant="ghost" size="sm" onClick={() => { setDateFrom(''); setDateTo(''); }} className="h-9 text-xs">Clear Dates</Button> : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {(catalogQuery.data?.reports ?? []).map((r) => (
              <button key={r.code} type="button" onClick={() => setSelected(r.code)} className={`rounded-xl border p-4 text-left transition-colors ${selected === r.code ? 'border-gold bg-gold-tint/40' : 'border-border bg-card hover:border-gold'}`}>
                <div className="flex items-center gap-2"><BarChart3 className="h-4 w-4 text-gold-bronze" /><span className="text-xs font-bold text-foreground">{r.title}</span></div>
                <p className="mt-1 text-[11px] text-muted-foreground">{r.description}</p>
              </button>
            ))}
          </div>

          <Card className="border-border bg-card shadow-card"><CardContent className="p-0">
            {reportQuery.isLoading ? <div className="p-6"><LoadingState label="Generating report..." /></div> : reportQuery.isError || !reportQuery.data ? <div className="p-6"><ErrorState onRetry={() => void reportQuery.refetch()} /></div> : reportQuery.data.rows.length === 0 ? <div className="p-8"><EmptyState title="No data for this report" /></div> : (
              <div className="overflow-x-auto"><table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-portal-surface-low/60 text-[11px] font-bold uppercase text-muted-foreground"><tr>{reportQuery.data.columns.map((c) => (<th key={c} className="px-4 py-3">{c}</th>))}</tr></thead>
                <tbody className="divide-y divide-border">{reportQuery.data.rows.map((row, i) => (<tr key={i}>{row.map((cell, j) => (<td key={j} className="px-4 py-3 font-mono">{String(cell)}</td>))}</tr>))}</tbody>
              </table></div>
            )}
          </CardContent></Card>
        </div>
      )}
    </CrmShell>
  );
}
