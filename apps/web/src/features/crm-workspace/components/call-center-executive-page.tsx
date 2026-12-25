'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Copy,
  Loader2,
  Lock,
  MessageSquareText,
  MicOff,
  Pause,
  Phone,
  PhoneCall,
  Send,
  ShieldCheck,
  Verified,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  fetchCallCenterWorkspace,
  handoffCrmLeadToSales,
  logCrmCommunication,
  updateCrmLeadStatus,
  type CrmLeadItem,
} from '../api/crm-workspace.api';
import {
  formatLeadStatusLabel,
  formatSlaDuration,
  getLeadStatusBadgeClass,
  MANUAL_LEAD_STATUS_OPTIONS,
  SOURCE_FILTER_OPTIONS,
} from '../utils/crm-constants';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = [
  'call_center_executive',
  'call_center_manager',
  'city_admin',
  'super_admin',
] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'calling', label: 'First-Line Calling', icon: Phone },
  { id: 'followups', label: 'Follow-Ups', icon: PhoneCall },
  { id: 'qualification', label: 'Sales Handoff', icon: Verified },
  { id: 'duplicates', label: 'Duplicate Alerts', icon: Copy },
  { id: 'templates', label: 'Templates', icon: MessageSquareText },
];

const DISPOSITIONS = ['Interested', 'Call Back', 'Not Reachable', 'Duplicate', 'Qualified'];

const QUICK_TEMPLATES: Array<{ label: string; channel: 'whatsapp' | 'sms' | 'email'; text: string }> = [
  {
    label: 'WhatsApp Brochure',
    channel: 'whatsapp',
    text: 'Shared verified project brochure & floor plans over WhatsApp (consent logged).',
  },
  {
    label: 'SMS Visit Slot',
    channel: 'sms',
    text: 'Dispatched available site visit time slots over SMS.',
  },
  {
    label: 'Email Cost Sheet',
    channel: 'email',
    text: 'Sent project overview and indicative cost sheet via email.',
  },
];

function CallCenterExecutiveContent() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = React.useState('calling');
  const [sourceFilter, setSourceFilter] = React.useState('all');
  const [duplicatesOnly, setDuplicatesOnly] = React.useState(false);
  const [selectedLeadId, setSelectedLeadId] = React.useState<number | null>(null);
  const [selectedDisposition, setSelectedDisposition] = React.useState('Interested');
  const [callbackDate, setCallbackDate] = React.useState('');
  const [callbackTime, setCallbackTime] = React.useState('16:00');
  const [salesExecId, setSalesExecId] = React.useState<number | null>(null);
  const [checkBudget, setCheckBudget] = React.useState(true);
  const [checkConfig, setCheckConfig] = React.useState(true);
  const [checkIntent, setCheckIntent] = React.useState(true);
  const [callActive, setCallActive] = React.useState(false);
  const [muted, setMuted] = React.useState(false);
  const [onHold, setOnHold] = React.useState(false);
  const [actionBusy, setActionBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const workspaceQuery = useQuery({
    queryKey: ['crm-workspace', 'call-center'],
    queryFn: fetchCallCenterWorkspace,
    staleTime: 30 * 1000,
  });

  const leads = React.useMemo(() => workspaceQuery.data?.leads ?? [], [workspaceQuery.data]);
  const salesExecs = React.useMemo(
    () => workspaceQuery.data?.sales_executives ?? [],
    [workspaceQuery.data],
  );
  const comms = workspaceQuery.data?.communications ?? [];

  const filteredLeads = React.useMemo(() => {
    return leads.filter((l) => {
      if (sourceFilter !== 'all' && l.source !== sourceFilter) return false;
      if ((duplicatesOnly || activeTab === 'duplicates') && (!l.duplicate_status || l.duplicate_status === 'none')) {
        return false;
      }
      if (activeTab === 'followups' && l.status !== 'follow_up' && !l.next_followup_at) {
        return false;
      }
      return true;
    });
  }, [activeTab, duplicatesOnly, leads, sourceFilter]);

  const activeLead: CrmLeadItem | null = React.useMemo(() => {
    if (selectedLeadId !== null) {
      const found = leads.find((l) => l.id === selectedLeadId);
      if (found) return found;
    }
    return filteredLeads[0] ?? leads[0] ?? null;
  }, [filteredLeads, leads, selectedLeadId]);

  React.useEffect(() => {
    if (!salesExecId && salesExecs.length > 0) {
      setSalesExecId(salesExecs[0]!.id);
    }
  }, [salesExecId, salesExecs]);

  const readyChecks = [checkBudget, checkConfig, checkIntent].filter(Boolean).length;

  const refreshWorkspace = async () => {
    await queryClient.invalidateQueries({ queryKey: ['crm-workspace'] });
  };

  const handleStatusChange = async (leadId: number, status: string) => {
    setFeedback(null);
    setActionBusy(true);
    try {
      await updateCrmLeadStatus(leadId, status, `Updated from Call Center desk`);
      await refreshWorkspace();
      const label = formatLeadStatusLabel(status);
      setFeedback({ type: 'ok', text: `Lead status updated to ${label}.` });
      feedbackModal.success({
        title: 'Status Updated',
        description: `Lead status has been updated to "${label}" and logged to the audit trail.`,
        badgeLabel: 'Updated & Logged',
      });
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to update lead status.';
      setFeedback({ type: 'err', text: msg });
      feedbackModal.error({
        title: 'Action Failed',
        description: msg,
        referenceCode: err instanceof ApiClientError ? err.code : 'ERR_LEAD_STATUS',
        onPrimary: () => handleStatusChange(leadId, status),
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleLogDisposition = async () => {
    if (!activeLead) return;
    setFeedback(null);
    setActionBusy(true);
    try {
      const nextFollowupIso = callbackDate ? `${callbackDate}T${callbackTime || '16:00'}:00` : undefined;
      await logCrmCommunication(activeLead.id, {
        channel: 'call',
        direction: 'outbound',
        outcome: selectedDisposition.toLowerCase().replace(/\s+/g, '_'),
        content: `Call disposition: ${selectedDisposition}${callbackDate ? ` · Callback scheduled for ${callbackDate} ${callbackTime}` : ''}`,
        next_followup_at: nextFollowupIso,
      });
      await refreshWorkspace();
      setFeedback({ type: 'ok', text: `Disposition "${selectedDisposition}" logged for ${activeLead.lead_code}.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Failed to log call disposition.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleTemplateDispatch = async (tpl: (typeof QUICK_TEMPLATES)[number]) => {
    if (!activeLead) return;
    setFeedback(null);
    setActionBusy(true);
    try {
      await logCrmCommunication(activeLead.id, {
        channel: tpl.channel,
        direction: 'outbound',
        outcome: 'template_sent',
        content: tpl.text,
      });
      await refreshWorkspace();
      setFeedback({ type: 'ok', text: `${tpl.label} logged with consent audit trail.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Failed to log template.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const executeHandoff = async () => {
    if (!activeLead || !salesExecId) return;
    setFeedback(null);
    setActionBusy(true);
    try {
      await handoffCrmLeadToSales(activeLead.id, {
        sales_exec_id: salesExecId,
        notes: `Qualified (${readyChecks}/3 checks). Disposition: ${selectedDisposition}.`,
      });
      await refreshWorkspace();
      const execName = salesExecs.find((s) => s.id === salesExecId)?.name ?? 'Sales Executive';
      setFeedback({
        type: 'ok',
        text: `${activeLead.lead_code} qualified & handed off to ${execName}. Partner lock preserved.`,
      });
      feedbackModal.success({
        title: 'Lead Assigned',
        description: `${activeLead.lead_code} has been routed to ${execName} in the Sales queue with partner attribution lock preserved.`,
        badgeLabel: 'Routed & Logged',
      });
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Handoff failed.';
      setFeedback({ type: 'err', text: msg });
      feedbackModal.error({
        title: 'Action Failed',
        description: msg,
        referenceCode: err instanceof ApiClientError ? err.code : 'ERR_LEAD_HANDOFF',
        onPrimary: () => executeHandoff(),
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleHandoff = async () => {
    if (!activeLead || !salesExecId) return;
    if (activeLead.duplicate_status && activeLead.duplicate_status !== 'none') {
      feedbackModal.warning({
        title: 'Duplicate Lead Detected',
        description: `A matching record for ${activeLead.lead_code} already exists. Proceeding will flag this handoff for manager review.`,
        confirmCheckboxLabel: 'I confirm this is a distinct inquiry',
        primaryLabel: 'Submit for Review',
        onPrimary: () => executeHandoff(),
      });
      return;
    }
    await executeHandoff();
  };

  return (
    <CrmShell
      workspaceTag="CC Desk"
      roleLabel="CC Executive"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId={activeTab}
      onSelectNav={setActiveTab}
      headerTitle="Call Center Executive Workspace"
      headerBadge={
        <>
          <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
            First-Line Operations
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-tint px-2.5 py-0.5 text-[11px] font-bold text-emerald-tint-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-verified" />
            Cloud Dialer Ready
          </span>
          <span className="font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
            SLA TARGET: {workspaceQuery.data?.sla_target_minutes ?? 15} MIN
          </span>
        </>
      }
      headerActions={
        <span className="hidden rounded-lg border border-border bg-card px-3 py-1.5 text-[11px] text-muted-foreground xl:inline-block">
          Priority:{' '}
          <strong className="text-foreground">Partner &gt; Company &gt; Marketing &gt; Portal &gt; Walk-in</strong>
        </span>
      }
    >
      {() =>
        workspaceQuery.isLoading ? (
          <LoadingState label="Loading call center queue..." />
        ) : workspaceQuery.isError ? (
          <ErrorState onRetry={() => void workspaceQuery.refetch()} />
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
            {/* Left Queue Table (7 cols) */}
            <section className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card xl:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                    First-Response Queue
                  </p>
                  <h2 className="text-xl font-bold tracking-tight text-foreground">
                    Assigned Leads ({filteredLeads.length})
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-40">
                    <StaticDropdown
                      options={SOURCE_FILTER_OPTIONS}
                      value={sourceFilter}
                      onChange={(val) => setSourceFilter(typeof val === 'string' ? val : 'all')}
                      searchable={false}
                      clearable={false}
                      className="h-8 bg-background text-xs"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDuplicatesOnly((prev) => !prev)}
                    className={cn(
                      'h-8 text-xs font-semibold',
                      duplicatesOnly && 'border-gold bg-gold-tint text-gold-tint-foreground',
                    )}
                  >
                    Duplicates ({workspaceQuery.data?.duplicates_count ?? 0})
                  </Button>
                </div>
              </div>

              {filteredLeads.length === 0 ? (
                <EmptyState
                  title="No leads in this queue"
                  description="Clear filters or check back when new customer enquiries arrive."
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-border bg-portal-surface-low">
                        <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          Lead &amp; Customer
                        </th>
                        <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          Source &amp; Lock
                        </th>
                        <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          SLA
                        </th>
                        <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          16-Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredLeads.map((lead) => {
                        const selected = activeLead?.id === lead.id;
                        const isManualBlocked =
                          lead.status === 'booking_completed' || lead.status === 'booking_verified';
                        return (
                          <tr
                            key={lead.id}
                            onClick={() => setSelectedLeadId(lead.id)}
                            className={cn(
                              'cursor-pointer transition-colors hover:bg-portal-surface-low/70',
                              selected && 'bg-gold-tint/25',
                            )}
                          >
                            <td className="px-3 py-3">
                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-xs font-semibold tabular-nums text-gold-bronze">
                                    {lead.lead_code}
                                  </span>
                                  {lead.duplicate_status && lead.duplicate_status !== 'none' ? (
                                    <span className="rounded bg-gold-tint px-1.5 py-0.5 text-[10px] font-bold text-gold-tint-foreground">
                                      Duplicate
                                    </span>
                                  ) : null}
                                </div>
                                <p className="text-sm font-bold text-foreground">
                                  {lead.customer.name}
                                </p>
                                <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
                                  {lead.customer.mobile_masked}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {lead.project?.name ?? 'General Enquiry'} · {lead.city.name}
                                </p>
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={cn(
                                    'rounded px-2 py-0.5 text-[11px] font-bold',
                                    lead.source === 'partner'
                                      ? 'bg-emerald-tint text-emerald-tint-foreground'
                                      : lead.source === 'company_customer'
                                        ? 'bg-gold-tint text-gold-tint-foreground'
                                        : 'border border-border bg-portal-surface-low text-muted-foreground',
                                  )}
                                >
                                  {lead.source_priority_label}
                                </span>
                                {lead.partner ? (
                                  <span className="inline-flex items-center gap-1 rounded border border-border bg-portal-surface-low px-2 py-0.5 font-mono text-[10px] tabular-nums text-foreground">
                                    <Lock className="h-3 w-3 text-gold-bronze" />
                                    {lead.lock_days_remaining}d · {lead.partner.partner_code}
                                  </span>
                                ) : (
                                  <span className="font-mono text-[10px] text-muted-foreground">
                                    Direct Company
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={cn(
                                  'rounded px-2 py-1 font-mono text-[11px] font-bold tabular-nums',
                                  lead.sla_breached
                                    ? 'bg-destructive/10 text-destructive'
                                    : lead.sla_minutes_elapsed >= 12
                                      ? 'bg-gold-tint text-gold-tint-foreground'
                                      : 'bg-emerald-tint text-emerald-tint-foreground',
                                )}
                              >
                                {formatSlaDuration(lead.sla_minutes_elapsed)}
                              </span>
                            </td>
                            <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                              {isManualBlocked ? (
                                <span
                                  className={cn(
                                    'inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                                    getLeadStatusBadgeClass(lead.status),
                                  )}
                                >
                                  {formatLeadStatusLabel(lead.status)}
                                </span>
                              ) : (
                                <div className="w-40">
                                  <StaticDropdown
                                    options={MANUAL_LEAD_STATUS_OPTIONS}
                                    value={lead.status}
                                    disabled={actionBusy}
                                    searchable={false}
                                    clearable={false}
                                    onChange={(val) => {
                                      if (typeof val === 'string' && val !== lead.status) {
                                        void handleStatusChange(lead.id, val);
                                      }
                                    }}
                                    className="h-8 bg-background text-xs"
                                  />
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Recent Interaction Audit */}
              {comms.length > 0 ? (
                <div className="space-y-2 border-t border-border pt-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Recent Logged Calls &amp; Templates
                  </p>
                  <div className="space-y-2">
                    {comms.slice(0, 4).map((c) => (
                      <div
                        key={c.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-border bg-portal-surface-low px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-gold-bronze">{c.lead_code}</span>{' '}
                          <span className="font-semibold uppercase text-muted-foreground">
                            [{c.channel}]
                          </span>{' '}
                          <span className="text-foreground">{c.content}</span>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
                          {new Date(c.created_at).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>

            {/* Right Active Dialer & Handoff Panel (5 cols) */}
            <aside className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card xl:sticky xl:top-24 xl:col-span-5">
              {!activeLead ? (
                <EmptyState
                  title="Select a lead"
                  description="Choose any lead from the queue to dial, log disposition, or hand off to Sales."
                />
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold tabular-nums text-gold-bronze">
                        {activeLead.lead_code}
                      </p>
                      <h2 className="truncate text-xl font-bold text-foreground">
                        {activeLead.customer.name}
                      </h2>
                      <p className="truncate text-xs text-muted-foreground">
                        {activeLead.customer.mobile_masked} ·{' '}
                        {activeLead.project?.name ?? 'General Enquiry'} · {activeLead.city.name}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] font-bold',
                        callActive
                          ? 'bg-emerald-tint text-emerald-tint-foreground'
                          : 'border border-border bg-portal-surface-low text-muted-foreground',
                      )}
                    >
                      <span
                        className={cn(
                          'h-2 w-2 rounded-full',
                          callActive ? 'animate-pulse bg-emerald-verified' : 'bg-muted-foreground',
                        )}
                      />
                      {callActive ? (onHold ? 'ON HOLD' : 'LIVE REC') : 'STANDBY'}
                    </span>
                  </div>

                  {/* Read-only attribution protection banner */}
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-portal-surface-low px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                      <Lock className="h-3.5 w-3.5 text-gold-bronze" />
                      {activeLead.partner
                        ? `Partner Protected (${activeLead.partner.partner_code} · ${activeLead.lock_days_remaining}d)`
                        : 'Direct Company Attribution'}
                    </span>
                    <span className="font-mono text-[10px] font-bold text-muted-foreground">
                      READ-ONLY
                    </span>
                  </div>

                  {/* Dialer Controls */}
                  <div className="grid grid-cols-3 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setCallActive((p) => !p);
                        setOnHold(false);
                      }}
                      className="gap-1.5 text-xs"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {callActive ? 'End Call' : 'Start Call'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setMuted((p) => !p)}
                      className={cn('gap-1.5 text-xs', muted && 'border-gold bg-gold-tint')}
                    >
                      <MicOff className="h-3.5 w-3.5" />
                      {muted ? 'Muted' : 'Mute'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setOnHold((p) => !p)}
                      className={cn('gap-1.5 text-xs', onHold && 'border-gold bg-gold-tint')}
                    >
                      <Pause className="h-3.5 w-3.5" />
                      {onHold ? 'Resume' : 'Hold'}
                    </Button>
                  </div>

                  {/* Disposition Tags */}
                  <div className="space-y-2">
                    <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Call Disposition
                    </Label>
                    <div className="flex flex-wrap gap-1.5">
                      {DISPOSITIONS.map((disp) => (
                        <button
                          key={disp}
                          type="button"
                          onClick={() => setSelectedDisposition(disp)}
                          className={cn(
                            'rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors',
                            selectedDisposition === disp
                              ? 'border-gold bg-gold-tint text-gold-tint-foreground'
                              : 'border-border bg-background text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {disp}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Callback Scheduler */}
                  <div className="grid grid-cols-2 gap-2 border-t border-border pt-3">
                    <div className="space-y-1">
                      <Label htmlFor="cb-date" className="text-[11px] font-bold uppercase text-muted-foreground">
                        Callback Date
                      </Label>
                      <Input
                        id="cb-date"
                        type="date"
                        value={callbackDate}
                        onChange={(e) => setCallbackDate(e.target.value)}
                        className="h-8 bg-background text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="cb-time" className="text-[11px] font-bold uppercase text-muted-foreground">
                        Callback Time
                      </Label>
                      <Input
                        id="cb-time"
                        type="time"
                        value={callbackTime}
                        onChange={(e) => setCallbackTime(e.target.value)}
                        className="h-8 bg-background text-xs"
                      />
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={actionBusy}
                    onClick={() => void handleLogDisposition()}
                    className="w-full text-xs font-semibold"
                  >
                    {actionBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    Log Call Disposition &amp; Callback
                  </Button>

                  {/* Quick Templates */}
                  <div className="space-y-2 border-t border-border pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Quick Templates
                      </span>
                      <span className="font-mono text-[10px] font-bold text-emerald-verified">
                        WA ✓ · SMS ✓ · Email ✓
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {QUICK_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.label}
                          type="button"
                          disabled={actionBusy}
                          onClick={() => void handleTemplateDispatch(tpl)}
                          className="rounded-lg border border-border bg-portal-surface-low px-2 py-2 text-[11px] font-semibold text-foreground transition-colors hover:border-gold disabled:opacity-50"
                        >
                          {tpl.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Qualification & Sales Handoff */}
                  <div className="space-y-3 border-t border-border pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                        Qualification &amp; Handoff to Sales
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {readyChecks} / 3 READY
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-portal-surface-low p-2">
                        <Checkbox checked={checkBudget} onCheckedChange={(v) => setCheckBudget(Boolean(v))} />
                        <span>Budget &amp; Purchase Timeline Verified</span>
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-portal-surface-low p-2">
                        <Checkbox checked={checkConfig} onCheckedChange={(v) => setCheckConfig(Boolean(v))} />
                        <span>Project &amp; Unit Configuration Confirmed</span>
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-portal-surface-low p-2">
                        <Checkbox checked={checkIntent} onCheckedChange={(v) => setCheckIntent(Boolean(v))} />
                        <span>Site Visit / Sales Discussion Intent</span>
                      </label>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold uppercase text-muted-foreground">
                        Assign Sales Executive
                      </Label>
                      <StaticDropdown
                        options={salesExecs.map((s) => ({
                          value: s.id,
                          label: `${s.name} (${s.active_leads_count} active)`,
                        }))}
                        value={salesExecId}
                        onChange={(val) => setSalesExecId(typeof val === 'number' ? val : null)}
                        placeholder="Select Sales Executive"
                        clearable={false}
                        className="bg-background text-xs"
                      />
                    </div>

                    <Button
                      type="button"
                      disabled={actionBusy || !salesExecId}
                      onClick={() => void handleHandoff()}
                      className="w-full gap-1.5 text-xs font-semibold"
                    >
                      {actionBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      Qualify &amp; Hand Off to Sales
                    </Button>
                  </div>

                  {feedback ? (
                    <div
                      className={cn(
                        'flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold',
                        feedback.type === 'ok'
                          ? 'bg-emerald-tint text-emerald-tint-foreground'
                          : 'bg-destructive/10 text-destructive',
                      )}
                    >
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      {feedback.text}
                    </div>
                  ) : null}
                </>
              )}
            </aside>
          </div>
        )
      }
    </CrmShell>
  );
}

export function CallCenterExecutivePage() {
  return <CallCenterExecutiveContent />;
}
