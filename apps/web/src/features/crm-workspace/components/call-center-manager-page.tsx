'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  BellRing,
  Download,
  History,
  ListChecks,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  assignCrmLead,
  fetchCallCenterManagerDashboard,
  type CrmLeadItem,
} from '../api/crm-workspace.api';
import {
  exportRowsToCsv,
  formatSlaDuration,
  TRANSFER_REASON_OPTIONS,
} from '../utils/crm-constants';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = ['call_center_manager', 'city_admin', 'super_admin'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'queues', label: 'Call Center Queues', icon: ListChecks, href: '#cc-queues' },
  { id: 'escalations', label: 'SLA Escalations', icon: BellRing, href: '#sla-escalations' },
  { id: 'reports', label: 'Team Reports', icon: BarChart3, href: '#team-reports' },
  { id: 'audit', label: 'Audit Logs', icon: History, href: '/admin/audit-logs' },
];

type QueueFilter = 'all' | 'unassigned' | 'partner_locked' | 'duplicates';

export function CallCenterManagerPage() {
  const queryClient = useQueryClient();
  const [queueFilter, setQueueFilter] = React.useState<QueueFilter>('all');
  const [transferLead, setTransferLead] = React.useState<CrmLeadItem | null>(null);
  const [targetExecId, setTargetExecId] = React.useState<number | null>(null);
  const [reason, setReason] = React.useState(TRANSFER_REASON_OPTIONS[0]!.value);
  const [note, setNote] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const query = useQuery({
    queryKey: ['crm-workspace', 'call-center-manager'],
    queryFn: fetchCallCenterManagerDashboard,
    staleTime: 30 * 1000,
  });

  const data = query.data;
  const leads = React.useMemo(() => data?.leads ?? [], [data]);
  const team = React.useMemo(() => data?.team ?? [], [data]);

  const filteredLeads = React.useMemo(() => {
    return leads.filter((l) => {
      if (queueFilter === 'unassigned') return !l.assigned_to;
      if (queueFilter === 'partner_locked') return l.partner !== null && l.lock_days_remaining > 0;
      if (queueFilter === 'duplicates') return l.duplicate_status && l.duplicate_status !== 'none';
      return true;
    });
  }, [leads, queueFilter]);

  const openTransfer = (lead: CrmLeadItem) => {
    setTransferLead(lead);
    setTargetExecId(team[0]?.id ?? null);
    setReason(TRANSFER_REASON_OPTIONS[0]!.value);
    setNote('');
    setFeedback(null);
  };

  const handleConfirmTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferLead || !targetExecId || !note.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await assignCrmLead(transferLead.id, {
        assigned_to: targetExecId,
        reason,
        notes: note.trim(),
      });
      const routedLead = transferLead;
      const targetExecName = team.find((m) => m.id === targetExecId)?.name ?? 'executive';
      await queryClient.invalidateQueries({ queryKey: ['crm-workspace'] });
      setTransferLead(null);
      setFeedback({
        type: 'ok',
        text: `Transfer logged for ${routedLead.lead_code}. Attribution lock preserved.`,
      });
      feedbackModal.success({
        title: 'Lead Assigned',
        description: `Lead ${routedLead.lead_code} has been routed to ${targetExecName} and the audit log was updated.`,
        badgeLabel: 'Routed & Logged',
        detailsHref: '/admin/audit-logs',
      });
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to transfer lead.';
      setFeedback({ type: 'err', text: msg });
      feedbackModal.error({
        title: 'Action Failed',
        description: msg,
        referenceCode: err instanceof ApiClientError ? err.code : 'ERR_LEAD_TRANSFER',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      'call-center-queue.csv',
      ['Lead Code', 'Customer', 'Project', 'Source', 'Assigned To', 'Status', 'SLA (min)', 'Partner Code'],
      leads.map((l) => [
        l.lead_code,
        l.customer.name,
        l.project?.name ?? '',
        l.source,
        l.assigned_to?.name ?? 'Unassigned',
        l.status,
        l.sla_minutes_elapsed,
        l.partner?.partner_code ?? '',
      ]),
    );
  };

  return (
    <CrmShell
      workspaceTag="CC Mgr"
      roleLabel="CC Manager"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="queues"
      headerTitle="Call Center Manager Console"
      headerBadge={
        <>
          <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
            Call Center Operations
          </span>
          <span className="font-mono text-[11px] font-bold text-emerald-verified">
            15-MIN SLA MONITOR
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
            <LoadingState label="Loading call center analytics..." />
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

            {/* 4-Card KPI Strip */}
            <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="space-y-1 rounded-xl border border-border bg-card p-5 shadow-card">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Unassigned Queue
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="text-3xl font-bold tabular-nums text-foreground">
                    {data.kpis.unassigned_count}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">P1–P5</span>
                </div>
              </div>
              <div className="space-y-1 rounded-xl border border-gold bg-card p-5 shadow-card">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                  Active SLA Escalations
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="text-3xl font-bold tabular-nums text-gold-bronze">
                    {data.kpis.escalations_count}
                  </span>
                  <span className="font-mono text-[11px] text-gold-bronze">&gt;12m Alert</span>
                </div>
              </div>
              <div className="space-y-1 rounded-xl border border-border bg-card p-5 shadow-card">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Avg First-Response
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="text-3xl font-bold tabular-nums text-emerald-verified">
                    {data.kpis.avg_response_minutes}m
                  </span>
                  <span className="font-mono text-[11px] text-emerald-verified">Target 15m</span>
                </div>
              </div>
              <div className="space-y-1 rounded-xl border border-border bg-card p-5 shadow-card">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Qualified → Sales
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="text-3xl font-bold tabular-nums text-emerald-verified">
                    {data.kpis.qualified_rate_pct}%
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {data.kpis.qualified_count} / {data.kpis.total_active}
                  </span>
                </div>
              </div>
            </section>

            {/* Queues + SLA Escalations */}
            <section id="cc-queues" className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                      Priority: Partner &gt; Company &gt; Marketing &gt; Portal &gt; Walk-in
                    </p>
                    <h2 className="text-xl font-bold text-foreground">Call Center Queues</h2>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', `All Active (${data.kpis.total_active})`],
                      ['unassigned', `Unassigned (${data.kpis.unassigned_count})`],
                      ['partner_locked', `P1 Partner Lock (${data.kpis.partner_locked_count})`],
                      ['duplicates', `Duplicate Holds (${data.kpis.duplicates_count})`],
                    ] as Array<[QueueFilter, string]>
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setQueueFilter(val)}
                      className={cn(
                        'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                        queueFilter === val
                          ? 'bg-primary text-primary-foreground'
                          : 'border border-border bg-background text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {filteredLeads.length === 0 ? (
                  <EmptyState title="No leads in selected queue" description="Switch filter to view other leads." />
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-border bg-portal-surface-low">
                          <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            Lead &amp; Project
                          </th>
                          <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            Source &amp; Lock
                          </th>
                          <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            Assigned To
                          </th>
                          <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase text-muted-foreground">
                            Action
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {filteredLeads.slice(0, 12).map((lead) => (
                          <tr key={lead.id}>
                            <td className="px-3 py-3">
                              <span className="block font-mono text-xs font-bold tabular-nums text-gold-bronze">
                                {lead.lead_code}
                              </span>
                              <span className="text-sm text-foreground">
                                {lead.project?.name ?? lead.customer.name}
                              </span>
                            </td>
                            <td className="px-3 py-3">
                              <span className="inline-flex rounded bg-emerald-tint px-2 py-0.5 text-[10px] font-bold text-emerald-tint-foreground">
                                {lead.source_priority_label}
                              </span>
                              <span className="mt-1 block font-mono text-[10px] text-muted-foreground">
                                {lead.partner
                                  ? `${lead.partner.partner_code} (${lead.lock_days_remaining}d)`
                                  : 'Direct Company'}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-xs font-semibold text-foreground">
                              {lead.assigned_to?.name ?? (
                                <span className="text-gold-bronze">Unassigned</span>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openTransfer(lead)}
                                className="h-7 px-2.5 text-xs hover:border-gold"
                              >
                                {lead.assigned_to ? 'Transfer' : 'Assign'}
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* SLA Escalations Panel */}
              <div
                id="sla-escalations"
                className="space-y-4 rounded-xl border border-gold bg-card p-5 shadow-card lg:col-span-5"
              >
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                      15-Min Breach Prevention
                    </p>
                    <h2 className="text-xl font-bold text-foreground">
                      SLA Escalations ({data.escalations.length})
                    </h2>
                  </div>
                  <span className="rounded-full bg-gold-tint px-2.5 py-1 font-mono text-[11px] font-bold text-gold-tint-foreground">
                    Alert @ 12m
                  </span>
                </div>

                {data.escalations.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    All leads are within SLA target.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {data.escalations.slice(0, 6).map((lead) => (
                      <div
                        key={lead.id}
                        className="space-y-2 rounded-xl border border-gold/60 bg-background p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-xs font-bold text-gold-bronze">
                            {lead.lead_code} · {lead.project?.name ?? 'Enquiry'}
                          </span>
                          <span className="shrink-0 rounded bg-gold-tint px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-gold-tint-foreground">
                            {formatSlaDuration(lead.sla_minutes_elapsed)} / 15m
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {lead.assigned_to
                            ? `Assigned to ${lead.assigned_to.name} — follow up or reroute.`
                            : 'Unassigned lead awaiting immediate routing.'}
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {lead.partner
                              ? `Lock: ${lead.lock_days_remaining}d Preserved`
                              : lead.source_priority_label}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => openTransfer(lead)}
                            className="h-7 px-2.5 text-xs"
                          >
                            Route Now
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Team Reports */}
            <section id="team-reports" className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card lg:col-span-7">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                    Shift &amp; Compliance Metrics
                  </p>
                  <h2 className="text-xl font-bold text-foreground">Executive Team Report</h2>
                </div>
                {team.length === 0 ? (
                  <p className="py-4 text-xs text-muted-foreground">
                    No active call center executives found in your city.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full border-collapse text-left tabular-nums">
                      <thead>
                        <tr className="border-b border-border bg-portal-surface-low">
                          <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            Executive
                          </th>
                          <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            Active Leads
                          </th>
                          <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            Follow-Ups
                          </th>
                          <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            Qualified
                          </th>
                          <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            SLA Adherence
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border text-sm">
                        {team.map((m) => (
                          <tr key={m.id}>
                            <td className="px-3 py-3 font-bold text-foreground">{m.name}</td>
                            <td className="px-3 py-3">{m.active_leads_count}</td>
                            <td className="px-3 py-3">{m.followups_count}</td>
                            <td className="px-3 py-3 text-emerald-verified">{m.qualified_count}</td>
                            <td className="px-3 py-3 font-mono text-xs text-emerald-verified">
                              {m.sla_adherence_pct}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card lg:col-span-5">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                    Intake &amp; Qualification
                  </p>
                  <h2 className="text-xl font-bold text-foreground">Source-Wise Team Report</h2>
                </div>
                <div className="space-y-3">
                  {data.source_breakdown.map((src, idx) => (
                    <div key={src.key} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-foreground">{src.label}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {src.pct}% ({src.count})
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-portal-surface-low">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            idx === 0
                              ? 'bg-emerald-verified'
                              : idx === 1
                                ? 'bg-primary'
                                : idx === 2
                                  ? 'bg-gold'
                                  : 'bg-muted-foreground/40',
                          )}
                          style={{ width: `${Math.max(src.count > 0 ? 4 : 0, src.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
          )}

          <Dialog
            open={transferLead !== null}
            onOpenChange={(open) => {
              if (!open) setTransferLead(null);
            }}
          >
        <DialogContent className="max-w-md rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle>Permission-Gated Lead Transfer</DialogTitle>
            <DialogDescription>
              {transferLead?.partner
                ? `Partner Attribution Lock (${transferLead.partner.partner_code}) will be preserved automatically.`
                : `Reassign ${transferLead?.lead_code ?? ''} with immutable audit logging.`}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleConfirmTransfer(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase text-muted-foreground">
                Target Executive
              </Label>
              <StaticDropdown
                options={team.map((m) => ({
                  value: m.id,
                  label: `${m.name} (${m.active_leads_count} active)`,
                }))}
                value={targetExecId}
                onChange={(val) => setTargetExecId(typeof val === 'number' ? val : null)}
                clearable={false}
                className="bg-background"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase text-muted-foreground">
                Transfer Reason *
              </Label>
              <StaticDropdown
                options={TRANSFER_REASON_OPTIONS}
                value={reason}
                onChange={(val) => {
                  if (typeof val === 'string') setReason(val);
                }}
                searchable={false}
                clearable={false}
                className="bg-background"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tr-note" className="text-xs font-bold uppercase text-muted-foreground">
                Immutable Audit-Log Note *
              </Label>
              <Textarea
                id="tr-note"
                rows={3}
                required
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Required for audit trail..."
                className="bg-background"
              />
            </div>
            <Button type="submit" disabled={submitting || !targetExecId || !note.trim()} className="w-full">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Confirm Audited Transfer
            </Button>
          </form>
        </DialogContent>
      </Dialog>
        </>
      )}
    </CrmShell>
  );
}
