'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  CheckCircle2,
  Kanban,
  Loader2,
  Lock,
  MessageSquare,
  Phone,
  Repeat,
  ShieldCheck,
  Verified,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { formatCompactInr } from '@/features/discovery/utils/format';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  createCrmBookingEntry,
  fetchSalesWorkspace,
  logCrmCommunication,
  updateCrmSiteVisitStatus,
  verifyCrmBooking,
  type CrmLeadItem,
} from '../api/crm-workspace.api';
import {
  formatLeadStatusLabel,
  getLeadStatusBadgeClass,
} from '../utils/crm-constants';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = [
  'sales_executive',
  'sales_manager',
  'city_admin',
  'super_admin',
] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'visits', label: 'Site Visits', icon: Calendar, href: '#site-visits-section' },
  { id: 'followups', label: 'Follow-Ups', icon: Repeat, href: '#followups-section' },
  { id: 'booking', label: 'Booking Entry', icon: Verified, href: '#booking-entry-section' },
  { id: 'pipeline', label: '16-Stage Pipeline', icon: Kanban, href: '#kanban-panel' },
];

export function SalesExecutivePage() {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = React.useState<'kanban' | 'table'>('kanban');
  const [selectedLeadId, setSelectedLeadId] = React.useState<number | null>(null);
  const [followupNote, setFollowupNote] = React.useState('');
  const [selectedUnitId, setSelectedUnitId] = React.useState<number | null>(null);
  const [bookingDate, setBookingDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [bookingAmount, setBookingAmount] = React.useState('100000');
  const [agreementValue, setAgreementValue] = React.useState('');
  const [allotmentNote, setAllotmentNote] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const query = useQuery({
    queryKey: ['crm-workspace', 'sales'],
    queryFn: fetchSalesWorkspace,
    staleTime: 30 * 1000,
  });

  const leads = React.useMemo(() => query.data?.leads ?? [], [query.data]);
  const visits = query.data?.site_visits ?? [];
  const units = React.useMemo(() => query.data?.units ?? [], [query.data]);
  const comms = query.data?.communications ?? [];

  const activeLead: CrmLeadItem | null = React.useMemo(() => {
    if (selectedLeadId !== null) {
      const found = leads.find((l) => l.id === selectedLeadId);
      if (found) return found;
    }
    return leads[0] ?? null;
  }, [leads, selectedLeadId]);

  const leadUnits = React.useMemo(() => {
    if (!activeLead?.project?.id) return units;
    return units.filter((u) => u.project_id === activeLead.project!.id);
  }, [activeLead, units]);

  React.useEffect(() => {
    if (leadUnits.length > 0 && !leadUnits.some((u) => u.id === selectedUnitId)) {
      const first = leadUnits[0]!;
      setSelectedUnitId(first.id);
      setAgreementValue(String(first.price));
    }
  }, [leadUnits, selectedUnitId]);

  const selectedUnit = leadUnits.find((u) => u.id === selectedUnitId) ?? null;

  const visitScheduledCol = leads.filter((l) =>
    ['assigned', 'interested', 'follow_up', 'site_visit_scheduled', 'site_visit_completed'].includes(l.status),
  );
  const negotiationCol = leads.filter((l) => ['first_call_completed', 'new'].includes(l.status));
  const bookingCol = leads.filter((l) =>
    ['booking_completed', 'booking_verified', 'commission_received', 'partner_paid'].includes(l.status),
  );

  const leadComms = activeLead ? comms.filter((c) => c.lead_id === activeLead.id) : comms.slice(0, 6);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['crm-workspace'] });
  };

  const handleLogFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLead || !followupNote.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      await logCrmCommunication(activeLead.id, {
        channel: 'note',
        direction: 'internal',
        outcome: 'follow_up_logged',
        content: followupNote.trim(),
      });
      setFollowupNote('');
      await refresh();
      setFeedback({ type: 'ok', text: `Follow-up logged for ${activeLead.lead_code}.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiClientError ? err.message : 'Unable to log note.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteVisit = async (visitId: number) => {
    setBusy(true);
    setFeedback(null);
    try {
      await updateCrmSiteVisitStatus(visitId, {
        status: 'completed',
        feedback: 'Site visit marked completed by Sales Executive.',
      });
      await refresh();
      setFeedback({ type: 'ok', text: 'Site visit marked completed.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiClientError ? err.message : 'Unable to update visit.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateOrVerifyBooking = async () => {
    if (!activeLead) return;
    setBusy(true);
    setFeedback(null);
    try {
      if (activeLead.latest_booking && activeLead.latest_booking.status === 'builder_confirmed') {
        await verifyCrmBooking(
          activeLead.latest_booking.id,
          allotmentNote.trim() || 'CRM verified from Sales Executive workspace',
        );
        setFeedback({ type: 'ok', text: `Booking ${activeLead.latest_booking.booking_code} CRM-verified.` });
        feedbackModal.success({
          title: 'Booking Dual-Verified',
          description: `Booking ${activeLead.latest_booking.booking_code} is now CRM verified and the unit status has been updated.`,
          badgeLabel: 'Verified & Logged',
        });
      } else if (!activeLead.latest_booking && selectedUnitId) {
        const created = await createCrmBookingEntry({
          lead_id: activeLead.id,
          unit_id: selectedUnitId,
          booking_date: bookingDate,
          booking_amount: Number(bookingAmount) || 0,
          agreement_value: Number(agreementValue) || selectedUnit?.price || 0,
          notes: allotmentNote.trim() || 'Offline allotment submitted via Sales CRM',
        });
        setFeedback({
          type: 'ok',
          text: `Offline booking ${created.booking_code} created. Awaiting builder confirmation.`,
        });
        feedbackModal.success({
          title: 'Booking Entry Created',
          description: `Offline booking ${created.booking_code} has been created and is awaiting builder confirmation.`,
          badgeLabel: 'Unit On Hold',
        });
      }
      await refresh();
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Booking action failed.';
      setFeedback({ type: 'err', text: msg });
      feedbackModal.error({
        title: 'Action Failed',
        description: msg,
        referenceCode: err instanceof ApiClientError ? err.code : 'ERR_BOOKING_ACTION',
        onPrimary: () => handleCreateOrVerifyBooking(),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <CrmShell
      workspaceTag="Sales"
      roleLabel="Sales Executive"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="visits"
      headerTitle="Sales Executive Pipeline & Bookings"
      headerBadge={
        <>
          <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
            Sales Desk
          </span>
          <span className="font-mono text-[11px] font-bold text-emerald-verified">
            16-STAGE PIPELINE · DUAL-VERIFICATION
          </span>
        </>
      }
      headerActions={
        <div
          role="tablist"
          aria-label="Pipeline view mode"
          className="flex items-center gap-1 rounded-lg border border-border bg-portal-surface-low p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'kanban'}
            onClick={() => setViewMode('kanban')}
            className={cn(
              'rounded px-3 py-1 text-xs font-semibold transition-colors',
              viewMode === 'kanban'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Kanban
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'table'}
            onClick={() => setViewMode('table')}
            className={cn(
              'rounded px-3 py-1 text-xs font-semibold transition-colors',
              viewMode === 'table'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Table
          </button>
        </div>
      }
    >
      {() =>
        query.isLoading ? (
          <LoadingState label="Loading sales pipeline..." />
        ) : query.isError ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
            {/* Left Column (7 cols) */}
            <div className="space-y-6 xl:col-span-7">
              {/* Site Visits Strip */}
              <section
                id="site-visits-section"
                className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                      Site Visit Desk
                    </p>
                    <h2 className="text-xl font-bold text-foreground">
                      Scheduled Site Visits ({visits.length})
                    </h2>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-emerald-verified">
                    GUIDED TOURS
                  </span>
                </div>

                {visits.length === 0 ? (
                  <EmptyState
                    title="No site visits assigned"
                    description="Visits requested or scheduled for your leads will appear here."
                  />
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {visits.slice(0, 6).map((sv) => (
                      <div
                        key={sv.id}
                        onClick={() => setSelectedLeadId(sv.lead_id)}
                        className="cursor-pointer space-y-2 rounded-xl border border-border bg-background p-3.5 transition-colors hover:border-gold"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold tabular-nums text-gold-bronze">
                            {sv.scheduled_date}
                            {sv.scheduled_time ? ` · ${sv.scheduled_time}` : ''}
                          </span>
                          <span
                            className={cn(
                              'rounded px-2 py-0.5 text-[10px] font-bold capitalize',
                              sv.status === 'completed'
                                ? 'bg-emerald-tint text-emerald-tint-foreground'
                                : 'bg-gold-tint text-gold-tint-foreground',
                            )}
                          >
                            {sv.status}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-foreground">
                          {sv.customer_name} ·{' '}
                          <span className="font-mono text-xs text-muted-foreground">
                            {sv.lead_code}
                          </span>
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{sv.project_name}</p>
                        {sv.status !== 'completed' && sv.status !== 'cancelled' ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleCompleteVisit(sv.id);
                            }}
                            className="h-7 w-full text-[11px] font-semibold"
                          >
                            Mark Visit Completed
                          </Button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Kanban / Table View */}
              {viewMode === 'kanban' ? (
                <section id="kanban-panel" className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {[
                    { title: 'Active / Visit', items: visitScheduledCol, accent: 'border-gold' },
                    { title: 'Discussion / New', items: negotiationCol, accent: 'border-border' },
                    { title: 'Booking Stage', items: bookingCol, accent: 'border-emerald-verified/40' },
                  ].map((col) => (
                    <Card key={col.title} className="space-y-3 rounded-xl p-4 shadow-card">
                      <div className="flex items-center justify-between border-b border-border pb-2">
                        <span className="text-xs font-bold text-foreground">{col.title}</span>
                        <span className="font-mono text-xs font-bold tabular-nums text-gold-bronze">
                          {col.items.length}
                        </span>
                      </div>
                      {col.items.length === 0 ? (
                        <p className="py-4 text-center text-xs text-muted-foreground">No leads</p>
                      ) : (
                        <div className="space-y-2.5">
                          {col.items.slice(0, 6).map((lead) => (
                            <article
                              key={lead.id}
                              onClick={() => setSelectedLeadId(lead.id)}
                              className={cn(
                                'cursor-pointer space-y-1 rounded-lg border bg-background p-3 transition-colors hover:border-gold',
                                activeLead?.id === lead.id ? 'border-gold ring-1 ring-gold/40' : col.accent,
                              )}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono text-[11px] font-bold tabular-nums text-gold-bronze">
                                  {lead.lead_code}
                                </span>
                                <span
                                  className={cn(
                                    'rounded px-1.5 py-0.5 text-[10px] font-bold',
                                    getLeadStatusBadgeClass(lead.status),
                                  )}
                                >
                                  {formatLeadStatusLabel(lead.status)}
                                </span>
                              </div>
                              <p className="truncate text-sm font-bold text-foreground">
                                {lead.customer.name}
                              </p>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {lead.project?.name ?? 'General Enquiry'}
                              </p>
                              {lead.partner ? (
                                <p className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                                  <Lock className="h-3 w-3 text-gold-bronze" />
                                  {lead.partner.partner_code} ({lead.lock_days_remaining}d)
                                </p>
                              ) : null}
                            </article>
                          ))}
                        </div>
                      )}
                    </Card>
                  ))}
                </section>
              ) : (
                <section className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-border bg-portal-surface-low">
                          <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            Lead &amp; Customer
                          </th>
                          <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            16-Status
                          </th>
                          <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            Attribution Lock
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {leads.map((lead) => (
                          <tr
                            key={lead.id}
                            onClick={() => setSelectedLeadId(lead.id)}
                            className={cn(
                              'cursor-pointer hover:bg-portal-surface-low/60',
                              activeLead?.id === lead.id && 'bg-gold-tint/25',
                            )}
                          >
                            <td className="px-4 py-3">
                              <p className="text-sm font-bold text-foreground">{lead.customer.name}</p>
                              <p className="font-mono text-[11px] text-muted-foreground">
                                {lead.lead_code} · {lead.project?.name ?? 'General'}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={cn(
                                  'rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                                  getLeadStatusBadgeClass(lead.status),
                                )}
                              >
                                {formatLeadStatusLabel(lead.status)}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                              {lead.partner
                                ? `${lead.partner.partner_code} (${lead.lock_days_remaining}d Lock)`
                                : 'Company Direct'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Follow-Up Log */}
              <section
                id="followups-section"
                className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                      Customer Follow-Ups
                    </p>
                    <h2 className="text-xl font-bold text-foreground">
                      Follow-Up Log {activeLead ? `— ${activeLead.customer.name}` : ''}
                    </h2>
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">AUDIT LOGGED</span>
                </div>

                {activeLead ? (
                  <form onSubmit={(e) => void handleLogFollowup(e)} className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      value={followupNote}
                      onChange={(e) => setFollowupNote(e.target.value)}
                      placeholder="Log follow-up note..."
                      className="flex-1 bg-background text-sm"
                    />
                    <Button type="submit" size="sm" disabled={busy || !followupNote.trim()}>
                      Log Follow-Up
                    </Button>
                  </form>
                ) : null}

                {leadComms.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No interactions logged yet for this lead.</p>
                ) : (
                  <div className="space-y-2">
                    {leadComms.slice(0, 6).map((c) => (
                      <div
                        key={c.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-border bg-portal-surface-low p-3 text-xs"
                      >
                        <div className="flex items-start gap-2.5">
                          {c.channel === 'call' ? (
                            <Phone className="mt-0.5 h-4 w-4 shrink-0 text-gold-bronze" />
                          ) : (
                            <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-verified" />
                          )}
                          <div>
                            <p className="font-bold text-foreground">
                              {c.channel.toUpperCase()} · {c.user_name ?? 'Team'}
                            </p>
                            <p className="text-muted-foreground">{c.content}</p>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
                          {new Date(c.created_at).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Right Booking Entry & Dual-Control Panel (5 cols) */}
            <aside
              id="booking-entry-section"
              className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card xl:sticky xl:top-24 xl:col-span-5"
            >
              {!activeLead ? (
                <EmptyState
                  title="No lead selected"
                  description="Pick a lead from the pipeline to prepare an offline booking entry."
                />
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                        Booking Entry in CRM
                      </p>
                      <h2 className="text-xl font-bold text-foreground">
                        {activeLead.customer.name} ·{' '}
                        <span className="font-mono text-sm text-muted-foreground">
                          {activeLead.lead_code}
                        </span>
                      </h2>
                    </div>
                    {activeLead.partner ? (
                      <span className="inline-flex items-center gap-1 rounded border border-border bg-portal-surface-low px-2 py-0.5 font-mono text-[11px] font-semibold">
                        <Lock className="h-3 w-3 text-gold-bronze" />
                        {activeLead.partner.partner_code}
                      </span>
                    ) : null}
                  </div>

                  {/* Verified Unit Reference */}
                  <div className="space-y-2 rounded-xl border border-border bg-portal-surface-low p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Verified Unit Inventory
                      </span>
                      <span className="font-mono text-[10px] text-gold-bronze">READ-ONLY</span>
                    </div>

                    {activeLead.latest_booking ? (
                      <div className="space-y-1 text-sm">
                        <p className="font-bold text-foreground">
                          Unit {activeLead.latest_booking.unit_number} ·{' '}
                          {activeLead.latest_booking.booking_code}
                        </p>
                        <p className="text-xs tabular-nums text-muted-foreground">
                          Total Value: {formatCompactInr(activeLead.latest_booking.total_value)} ·
                          Agreement: {formatCompactInr(activeLead.latest_booking.agreement_value)}
                        </p>
                      </div>
                    ) : leadUnits.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No available/on-hold units found for this project.
                      </p>
                    ) : (
                      <>
                        <StaticDropdown
                          options={leadUnits.map((u) => ({
                            value: u.id,
                            label: `Unit ${u.unit_number} · ${u.unit_type} · ${formatCompactInr(u.price)}`,
                          }))}
                          value={selectedUnitId}
                          onChange={(val) => {
                            if (typeof val === 'number') {
                              setSelectedUnitId(val);
                              const u = leadUnits.find((item) => item.id === val);
                              if (u) setAgreementValue(String(u.price));
                            }
                          }}
                          clearable={false}
                          className="bg-background text-xs"
                        />
                        {selectedUnit ? (
                          <p className="text-xs tabular-nums text-muted-foreground">
                            {selectedUnit.area_sqft} sq. ft. · Floor {selectedUnit.floor || '—'} ·
                            Status: {selectedUnit.status}
                          </p>
                        ) : null}
                      </>
                    )}
                  </div>

                  {!activeLead.latest_booking ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="bk-date" className="text-xs font-bold text-muted-foreground">
                          Booking Date
                        </Label>
                        <Input
                          id="bk-date"
                          type="date"
                          value={bookingDate}
                          onChange={(e) => setBookingDate(e.target.value)}
                          className="h-9 bg-background text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="bk-amt" className="text-xs font-bold text-muted-foreground">
                          Token Amount (INR)
                        </Label>
                        <Input
                          id="bk-amt"
                          type="number"
                          value={bookingAmount}
                          onChange={(e) => setBookingAmount(e.target.value)}
                          className="h-9 bg-background text-xs tabular-nums"
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <Label htmlFor="bk-agr" className="text-xs font-bold text-muted-foreground">
                          Agreement Value (INR)
                        </Label>
                        <Input
                          id="bk-agr"
                          type="number"
                          value={agreementValue}
                          onChange={(e) => setAgreementValue(e.target.value)}
                          className="h-9 bg-background text-xs tabular-nums"
                        />
                      </div>
                    </div>
                  ) : null}

                  <div className="space-y-1">
                    <Label htmlFor="bk-notes" className="text-xs font-bold text-muted-foreground">
                      Builder Offline Allotment / Receipt Notes
                    </Label>
                    <Input
                      id="bk-notes"
                      value={allotmentNote}
                      onChange={(e) => setAllotmentNote(e.target.value)}
                      placeholder="e.g. ALLOT-2026-804 verified at builder office"
                      className="h-9 bg-background font-mono text-xs"
                    />
                  </div>

                  {/* Dual-Control Booking Card */}
                  <div className="space-y-3 rounded-xl border border-emerald-verified/40 bg-emerald-tint/30 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-verified">
                        Dual-Control Booking Verification
                      </span>
                      <span className="font-mono text-[10px] font-bold text-emerald-tint-foreground">
                        OFFLINE OFFICE
                      </span>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2.5">
                        <span className="font-bold text-foreground">1. Builder Confirmation</span>
                        <span
                          className={cn(
                            'rounded px-2 py-0.5 text-[11px] font-bold',
                            activeLead.latest_booking?.builder_confirmed_at
                              ? 'bg-emerald-tint text-emerald-tint-foreground'
                              : 'bg-gold-tint text-gold-tint-foreground',
                          )}
                        >
                          {activeLead.latest_booking?.builder_confirmed_at
                            ? 'Builder Confirmed ✓'
                            : 'Pending Builder'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2.5">
                        <span className="font-bold text-foreground">2. CRM Verification</span>
                        <span
                          className={cn(
                            'rounded px-2 py-0.5 text-[11px] font-bold',
                            activeLead.latest_booking?.crm_verified_at
                              ? 'bg-emerald-tint text-emerald-tint-foreground'
                              : 'bg-gold-tint text-gold-tint-foreground',
                          )}
                        >
                          {activeLead.latest_booking?.crm_verified_at
                            ? 'CRM Verified ✓'
                            : 'Pending CRM Verify'}
                        </span>
                      </div>
                    </div>

                    <Button
                      type="button"
                      disabled={
                        busy ||
                        (!activeLead.latest_booking && !selectedUnitId) ||
                        Boolean(activeLead.latest_booking?.crm_verified_at)
                      }
                      onClick={() => void handleCreateOrVerifyBooking()}
                      className="w-full text-xs font-semibold"
                    >
                      {busy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      {activeLead.latest_booking?.crm_verified_at
                        ? 'Dual-Verification Complete ✓'
                        : activeLead.latest_booking?.status === 'builder_confirmed'
                          ? 'Submit CRM Verification'
                          : 'Create Offline Booking Entry'}
                    </Button>

                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      Bookings close offline at the builder&apos;s office. Zero online payment or
                      checkout controls exist on this portal.
                    </p>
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
