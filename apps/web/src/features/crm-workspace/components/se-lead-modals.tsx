'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Copy, Loader2, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { ApiClientError } from '@/lib/api-client';
import {
  completeSeLeadSiteVisit,
  createSeBooking,
  editSeBooking,
  escalateSeLead,
  fetchSeAvailableUnits,
  logSeLeadCall,
  rescheduleSeSiteVisit,
  scheduleSeLeadFollowup,
  scheduleSeSiteVisit,
  updateSeLeadStatus,
  type SeCallOutcome,
  type SeCallSubOutcome,
  type SeFollowupType,
  type SeLeadBookingItem,
  type SeLeadSiteVisitItem,
} from '../api/sales-executive-leads.api';

export interface SeModalLeadTarget {
  id: number;
  lead_code: string;
  customer_name: string;
  customer_mobile: string;
  project_id: number | null;
  project_name: string | null;
  builder_name?: string | null;
  current_status?: string;
}

const CALL_OUTCOMES = [
  { value: 'connected', label: 'Connected' },
  { value: 'no_answer', label: 'No Answer' },
  { value: 'busy', label: 'Busy' },
  { value: 'wrong_number', label: 'Wrong Number' },
];
const CALL_SUB_OUTCOMES = [
  { value: 'interested', label: 'Interested' },
  { value: 'ready_for_booking', label: 'Ready for Booking' },
  { value: 'follow_up_needed', label: 'Follow-up Needed' },
  { value: 'not_interested', label: 'Not Interested' },
  { value: 'other', label: 'Other' },
];
const FOLLOWUP_TYPES = [
  { value: 'call', label: 'Phone Call' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'sms', label: 'SMS' },
  { value: 'email', label: 'Email' },
  { value: 'meeting', label: 'Meeting' },
];
const SE_STATUS_OPTIONS = [
  { value: 'interested', label: 'Interested' },
  { value: 'follow_up', label: 'Follow-up' },
  { value: 'site_visit_scheduled', label: 'Site Visit Scheduled' },
  { value: 'site_visit_completed', label: 'Site Visit Completed' },
  { value: 'ready_for_booking', label: 'Ready for Booking' },
  { value: 'booking_completed', label: 'Booking Completed' },
  { value: 'not_interested', label: 'Not Interested' },
  { value: 'lost', label: 'Lost' },
  { value: 'invalid', label: 'Invalid' },
];
const TERMINAL_STATUSES = new Set(['not_interested', 'lost', 'invalid']);

function showErr(err: unknown, fallback: string, code: string) {
  feedbackModal.error({
    title: 'Action Failed',
    description: err instanceof ApiClientError ? err.message : fallback,
    referenceCode: err instanceof ApiClientError ? err.code : code,
  });
}

export function SeCallModal({ lead, onClose, onSuccess }: { lead: SeModalLeadTarget | null; onClose: () => void; onSuccess: () => Promise<void> | void }) {
  const [outcome, setOutcome] = React.useState<SeCallOutcome>('connected');
  const [subOutcome, setSubOutcome] = React.useState<SeCallSubOutcome>('interested');
  const [notes, setNotes] = React.useState('');
  const [duration, setDuration] = React.useState('');
  const [nextDate, setNextDate] = React.useState('');
  const [nextTime, setNextTime] = React.useState('11:00');
  const [fuType, setFuType] = React.useState<SeFollowupType>('call');
  const [copied, setCopied] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [notesError, setNotesError] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (lead) {
      setOutcome('connected');
      setSubOutcome('interested');
      setNotes('');
      setDuration('');
      setNextDate('');
      setNextTime('11:00');
      setFuType('call');
      setCopied(false);
      setNotesError(null);
      setSubmitError(null);
    }
  }, [lead]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    setNotesError(null);
    setSubmitError(null);

    if (outcome === 'connected' && notes.trim().length < 10) {
      setNotesError('Enter at least 10 characters for connected calls.');
      return;
    }

    let nextIso: string | undefined;
    if (nextDate) {
      const parsed = new Date(`${nextDate}T${nextTime || '11:00'}:00+05:30`);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
        setSubmitError('Next follow-up date and time must be in the future.');
        return;
      }
      nextIso = parsed.toISOString();
    }

    setBusy(true);
    try {
      const res = await logSeLeadCall(lead.id, {
        outcome,
        sub_outcome: outcome === 'connected' ? subOutcome : undefined,
        notes: notes.trim() || undefined,
        duration_seconds: duration ? Number(duration) : undefined,
        next_followup_at: nextIso,
        followup_type: nextIso ? fuType : undefined,
      });
      await onSuccess();
      onClose();
      feedbackModal.success({ title: 'Call Logged', description: res.message, badgeLabel: lead.lead_code });
    } catch (err) {
      setSubmitError(err instanceof ApiClientError ? err.message : 'Unable to save call log.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={lead !== null} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-lg rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Call: {lead?.customer_name} · {lead?.lead_code}</DialogTitle>
          <DialogDescription>{lead?.project_name ?? 'Sales lead'}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border border-border bg-portal-surface-low px-3.5 py-2.5">
            <span className="inline-flex items-center gap-2 text-sm font-semibold tabular-nums text-foreground">
              <Phone className="h-4 w-4 shrink-0 text-emerald-verified" />
              <span className="select-all">
                {lead?.customer_mobile?.trim() ? lead.customer_mobile : 'Not available'}
              </span>
            </span>
            <Button type="button" variant="outline" size="sm" className="h-7 gap-1 text-[11px]" onClick={() => { void navigator.clipboard?.writeText(lead?.customer_mobile ?? ''); setCopied(true); window.setTimeout(() => setCopied(false), 1500); }}>
              {copied ? <Check className="h-3 w-3 text-emerald-verified" /> : <Copy className="h-3 w-3" />}{copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Outcome *</Label><StaticDropdown options={CALL_OUTCOMES} value={outcome} onChange={(v) => { if (typeof v === 'string') setOutcome(v as SeCallOutcome); }} searchable={false} clearable={false} className="h-9 bg-background text-xs" /></div>
            {outcome === 'connected' ? (
              <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Sub-outcome *</Label><StaticDropdown options={CALL_SUB_OUTCOMES} value={subOutcome} onChange={(v) => { if (typeof v === 'string') setSubOutcome(v as SeCallSubOutcome); }} searchable={false} clearable={false} className="h-9 bg-background text-xs" /></div>
            ) : (
              <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Duration (sec)</Label><Input type="number" min={1} value={duration} onChange={(e) => setDuration(e.target.value)} className="h-9 bg-background text-xs" /></div>
            )}
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold uppercase text-muted-foreground">Notes {outcome === 'connected' ? '* (min 10 chars)' : ''}</Label>
              {outcome === 'connected' ? (
                <span className={notes.trim().length >= 10 ? 'text-[11px] font-medium text-emerald-verified' : 'text-[11px] text-muted-foreground'}>
                  {notes.trim().length} / 10 min
                </span>
              ) : null}
            </div>
            <Textarea
              rows={3}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                if (notesError && e.target.value.trim().length >= 10) setNotesError(null);
              }}
              placeholder="Discussion notes..."
              className={notesError ? 'border-destructive bg-background focus-visible:ring-destructive' : 'bg-background'}
            />
            {notesError ? <p className="text-xs font-medium text-destructive">{notesError}</p> : null}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Input type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} className="h-9 bg-background text-xs" />
            <Input type="time" value={nextTime} onChange={(e) => setNextTime(e.target.value)} className="h-9 bg-background text-xs" />
            <StaticDropdown options={FOLLOWUP_TYPES} value={fuType} onChange={(v) => { if (typeof v === 'string') setFuType(v as SeFollowupType); }} searchable={false} clearable={false} className="h-9 bg-background text-xs" />
          </div>
          {submitError ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-medium text-destructive">
              {submitError}
            </div>
          ) : null}
          <DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}Save Call Log</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SeStatusModal({ lead, onClose, onSuccess }: { lead: SeModalLeadTarget | null; onClose: () => void; onSuccess: () => Promise<void> | void }) {
  const [status, setStatus] = React.useState('interested');
  const [reason, setReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => { if (lead) { setStatus(SE_STATUS_OPTIONS.some((o) => o.value === lead.current_status) ? (lead.current_status as string) : 'interested'); setReason(''); } }, [lead]);
  const reqReason = TERMINAL_STATUSES.has(status);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    if (reqReason && reason.trim().length < 10) { feedbackModal.warning({ title: 'Reason Required', description: 'Enter 10–500 characters for terminal statuses.' }); return; }
    setBusy(true);
    try {
      const res = await updateSeLeadStatus(lead.id, { status, reason: reason.trim() || undefined });
      await onSuccess(); onClose();
      feedbackModal.success({ title: 'Status Updated', description: res.message, badgeLabel: lead.lead_code });
    } catch (err) { showErr(err, 'Unable to update status.', 'ERR_SE_STATUS'); } finally { setBusy(false); }
  };

  return (
    <Dialog open={lead !== null} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader><DialogTitle>Change Status · {lead?.lead_code}</DialogTitle></DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Status *</Label><StaticDropdown options={SE_STATUS_OPTIONS} value={status} onChange={(v) => { if (typeof v === 'string') setStatus(v); }} searchable={false} clearable={false} className="h-9 bg-background text-xs" /></div>
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Reason {reqReason ? '* (10–500 chars)' : '(optional)'}</Label><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className="bg-background" /></div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}Update</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SeScheduleFollowupModal({ lead, onClose, onSuccess }: { lead: SeModalLeadTarget | null; onClose: () => void; onSuccess: () => Promise<void> | void }) {
  const [date, setDate] = React.useState('');
  const [time, setTime] = React.useState('11:00');
  const [type, setType] = React.useState<SeFollowupType>('call');
  const [notes, setNotes] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => { if (lead) { setDate(new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)); setTime('11:00'); setType('call'); setNotes(''); } }, [lead]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    setBusy(true);
    try {
      const res = await scheduleSeLeadFollowup(lead.id, { date, time, type, notes: notes.trim() || undefined });
      await onSuccess(); onClose();
      feedbackModal.success({ title: 'Follow-up Scheduled', description: res.message, badgeLabel: lead.lead_code });
    } catch (err) { showErr(err, 'Unable to schedule follow-up.', 'ERR_SE_FU'); } finally { setBusy(false); }
  };

  return (
    <Dialog open={lead !== null} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader><DialogTitle>Schedule Follow-up · {lead?.lead_code}</DialogTitle></DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Date *</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className="h-9 bg-background text-xs" /></div>
            <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Time (IST) *</Label><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} required className="h-9 bg-background text-xs" /></div>
          </div>
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Type *</Label><StaticDropdown options={FOLLOWUP_TYPES} value={type} onChange={(v) => { if (typeof v === 'string') setType(v as SeFollowupType); }} searchable={false} clearable={false} className="h-9 bg-background text-xs" /></div>
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Notes</Label><Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="bg-background" /></div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}Schedule</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SeScheduleSiteVisitModal({ lead, onClose, onSuccess }: { lead: SeModalLeadTarget | null; onClose: () => void; onSuccess: () => Promise<void> | void }) {
  const [date, setDate] = React.useState('');
  const [time, setTime] = React.useState('11:00');
  const [notes, setNotes] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => { if (lead) { setDate(new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)); setTime('11:00'); setNotes(''); } }, [lead]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    setBusy(true);
    try {
      const res = await scheduleSeSiteVisit(lead.id, { project_id: lead.project_id ?? undefined, date, time, notes: notes.trim() || undefined });
      await onSuccess(); onClose();
      feedbackModal.success({ title: 'Site Visit Scheduled', description: res.message, badgeLabel: res.site_visit_code });
    } catch (err) { showErr(err, 'Unable to schedule site visit.', 'ERR_SE_SV'); } finally { setBusy(false); }
  };

  return (
    <Dialog open={lead !== null} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader><DialogTitle>Schedule Site Visit · {lead?.lead_code}</DialogTitle><DialogDescription>{lead?.project_name ?? 'Project visit'} (09:00–18:00, tomorrow to 30 days)</DialogDescription></DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Date *</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className="h-9 bg-background text-xs" /></div>
            <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Time (09–18) *</Label><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} required className="h-9 bg-background text-xs" /></div>
          </div>
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Notes (optional)</Label><Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Customer prefers morning visit..." className="bg-background" /></div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}Schedule Visit</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SeCompleteSiteVisitModal({
  leadId,
  visit,
  onClose,
  onSuccess,
  onRequestBooking,
}: {
  leadId: number;
  visit: SeLeadSiteVisitItem | null;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
  onRequestBooking?: () => void;
}) {
  const [outcome, setOutcome] = React.useState<'liked_property' | 'interested' | 'not_interested' | 'no_show' | 'other'>('liked_property');
  const [feedback, setFeedback] = React.useState('');
  const [nextStep, setNextStep] = React.useState<'create_booking' | 'schedule_followup' | 'no_action'>('create_booking');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => { if (visit) { setOutcome('liked_property'); setFeedback(''); setNextStep('create_booking'); } }, [visit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visit) return;
    if (feedback.trim().length < 10) { feedbackModal.warning({ title: 'Feedback Required', description: 'Enter at least 10 characters.' }); return; }
    setBusy(true);
    try {
      const res = await completeSeLeadSiteVisit(leadId, visit.id, { outcome, feedback: feedback.trim(), next_step: nextStep });
      await onSuccess(); onClose();
      feedbackModal.success({ title: 'Site Visit Completed', description: res.message, badgeLabel: visit.site_visit_code });
      if (nextStep === 'create_booking') onRequestBooking?.();
    } catch (err) { showErr(err, 'Unable to complete site visit.', 'ERR_SE_SV_DONE'); } finally { setBusy(false); }
  };

  return (
    <Dialog open={visit !== null} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader><DialogTitle>Complete Site Visit · {visit?.site_visit_code}</DialogTitle></DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Outcome *</Label><StaticDropdown options={[
            { value: 'liked_property', label: 'Customer liked the property' },
            { value: 'interested', label: 'Interested — needs more info' },
            { value: 'not_interested', label: 'Not interested' },
            { value: 'no_show', label: 'No-show' },
            { value: 'other', label: 'Other' },
          ]} value={outcome} onChange={(v) => { if (typeof v === 'string') setOutcome(v as typeof outcome); }} searchable={false} clearable={false} className="h-9 bg-background text-xs" /></div>
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Feedback * (min 10 chars)</Label><Textarea rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} className="bg-background" /></div>
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Next Step</Label><StaticDropdown options={[
            { value: 'create_booking', label: 'Create booking' },
            { value: 'schedule_followup', label: 'Schedule follow-up' },
            { value: 'no_action', label: 'No further action' },
          ]} value={nextStep} onChange={(v) => { if (typeof v === 'string') setNextStep(v as typeof nextStep); }} searchable={false} clearable={false} className="h-9 bg-background text-xs" /></div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}Mark Complete</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SeRescheduleSiteVisitModal({ leadId, visit, onClose, onSuccess }: { leadId: number; visit: SeLeadSiteVisitItem | null; onClose: () => void; onSuccess: () => Promise<void> | void }) {
  const [date, setDate] = React.useState('');
  const [time, setTime] = React.useState('11:00');
  const [reason, setReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => { if (visit) { setDate(new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)); setTime(visit.scheduled_time ?? '11:00'); setReason(''); } }, [visit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visit) return;
    if (reason.trim().length < 10) { feedbackModal.warning({ title: 'Reason Required', description: 'Enter 10–500 characters.' }); return; }
    setBusy(true);
    try {
      const res = await rescheduleSeSiteVisit(leadId, visit.id, { date, time, reason: reason.trim() });
      await onSuccess(); onClose();
      feedbackModal.success({ title: 'Site Visit Rescheduled', description: res.message, badgeLabel: visit.site_visit_code });
    } catch (err) { showErr(err, 'Unable to reschedule.', 'ERR_SE_SV_RESCH'); } finally { setBusy(false); }
  };

  return (
    <Dialog open={visit !== null} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader><DialogTitle>Reschedule · {visit?.site_visit_code}</DialogTitle><DialogDescription>Current: {visit?.scheduled_date} {visit?.scheduled_time ?? ''}</DialogDescription></DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">New Date *</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className="h-9 bg-background text-xs" /></div>
            <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">New Time *</Label><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} required className="h-9 bg-background text-xs" /></div>
          </div>
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Reason * (10–500 chars)</Label><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className="bg-background" /></div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}Reschedule</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SeCreateBookingModal({ lead, open, onClose, onSuccess }: { lead: SeModalLeadTarget | null; open: boolean; onClose: () => void; onSuccess: () => Promise<void> | void }) {
  const [unitId, setUnitId] = React.useState('');
  const [bookingDate, setBookingDate] = React.useState('');
  const [bookingAmount, setBookingAmount] = React.useState('');
  const [totalValue, setTotalValue] = React.useState('');
  const [agreementValue, setAgreementValue] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const unitsQuery = useQuery({
    queryKey: ['se-leads', 'available-units', lead?.project_id],
    queryFn: () => fetchSeAvailableUnits(lead!.project_id!),
    enabled: open && Boolean(lead?.project_id),
  });

  React.useEffect(() => {
    if (open) { setUnitId(''); setBookingDate(new Date().toISOString().slice(0, 10)); setBookingAmount(''); setTotalValue(''); setAgreementValue(''); setNotes(''); }
  }, [open]);

  const unitOptions = (unitsQuery.data?.units ?? []).map((u) => ({
    value: String(u.id),
    label: `${u.unit_number}${u.unit_type ? ` · ${u.unit_type}` : ''} · ₹${u.price.toLocaleString('en-IN')}`,
  }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead || !unitId) return;
    setBusy(true);
    try {
      const res = await createSeBooking(lead.id, {
        unit_id: Number(unitId),
        booking_date: bookingDate,
        booking_amount: Number(bookingAmount),
        total_value: Number(totalValue),
        agreement_value: agreementValue ? Number(agreementValue) : undefined,
        notes: notes.trim() || undefined,
      });
      await onSuccess(); onClose();
      feedbackModal.success({ title: 'Booking Created', description: res.message, badgeLabel: res.booking_code });
    } catch (err) { showErr(err, 'Unable to create booking.', 'ERR_SE_BOOK'); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open && lead !== null} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-lg rounded-2xl p-6">
        <DialogHeader><DialogTitle>Create Booking · {lead?.lead_code}</DialogTitle><DialogDescription>{lead?.customer_name} · {lead?.project_name}{lead?.builder_name ? ` (${lead.builder_name})` : ''}</DialogDescription></DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1">
            <Label className="text-xs font-bold uppercase text-muted-foreground">Unit *</Label>
            <StaticDropdown
              options={unitOptions}
              value={unitId}
              placeholder={unitsQuery.isLoading ? 'Loading units...' : 'Select available unit'}
              onChange={(v) => {
                if (typeof v === 'string') {
                  setUnitId(v);
                  const u = unitsQuery.data?.units.find((item) => String(item.id) === v);
                  if (u) setTotalValue(String(u.price));
                }
              }}
              searchable={false}
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Booking Date *</Label><Input type="date" value={bookingDate} onChange={(e) => setBookingDate(e.target.value)} required className="h-9 bg-background text-xs" /></div>
            <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Booking Amount (₹) *</Label><Input type="number" min={1} value={bookingAmount} onChange={(e) => setBookingAmount(e.target.value)} required className="h-9 bg-background text-xs" /></div>
            <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Total Value (₹) *</Label><Input type="number" min={1} value={totalValue} onChange={(e) => setTotalValue(e.target.value)} required className="h-9 bg-background text-xs" /></div>
            <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Agreement Value (₹)</Label><Input type="number" min={1} value={agreementValue} onChange={(e) => setAgreementValue(e.target.value)} className="h-9 bg-background text-xs" /></div>
          </div>
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Notes</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="bg-background" /></div>
          <p className="rounded-lg bg-gold-tint/50 px-3 py-2 text-[11px] text-gold-tint-foreground">Creating a booking locks the unit (on_hold) and notifies the builder (7-day confirmation window).</p>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy || !unitId}>{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}Create Booking</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SeEditBookingModal({ leadId, booking, onClose, onSuccess }: { leadId: number; booking: SeLeadBookingItem | null; onClose: () => void; onSuccess: () => Promise<void> | void }) {
  const [amount, setAmount] = React.useState('');
  const [agreement, setAgreement] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (booking) { setAmount(String(booking.booking_amount)); setAgreement(booking.agreement_value !== null ? String(booking.agreement_value) : ''); setNotes(booking.notes ?? ''); }
  }, [booking]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setBusy(true);
    try {
      const res = await editSeBooking(leadId, booking.id, {
        booking_amount: amount ? Number(amount) : undefined,
        agreement_value: agreement ? Number(agreement) : undefined,
        notes: notes.trim(),
      });
      await onSuccess(); onClose();
      feedbackModal.success({ title: 'Booking Updated', description: res.message, badgeLabel: booking.booking_code });
    } catch (err) { showErr(err, 'Unable to update booking.', 'ERR_SE_BOOK_EDIT'); } finally { setBusy(false); }
  };

  return (
    <Dialog open={booking !== null} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader><DialogTitle>Edit Booking · {booking?.booking_code}</DialogTitle><DialogDescription>Locked: Customer, Unit ({booking?.unit.unit_number}), Date, Total Value</DialogDescription></DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Booking Amount (₹) *</Label><Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} required className="h-9 bg-background text-xs" /></div>
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Agreement Value (₹)</Label><Input type="number" min={1} value={agreement} onChange={(e) => setAgreement(e.target.value)} className="h-9 bg-background text-xs" /></div>
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Notes</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="bg-background" /></div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}Save Changes</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SeEscalateModal({ lead, onClose, onSuccess }: { lead: SeModalLeadTarget | null; onClose: () => void; onSuccess: () => Promise<void> | void }) {
  const [reason, setReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => { if (lead) setReason(''); }, [lead]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    if (reason.trim().length < 10) { feedbackModal.warning({ title: 'Reason Required', description: 'Enter at least 10 characters.' }); return; }
    setBusy(true);
    try {
      const res = await escalateSeLead(lead.id, { reason: reason.trim() });
      await onSuccess(); onClose();
      feedbackModal.success({ title: 'Escalated to Sales Manager', description: res.message, badgeLabel: lead.lead_code });
    } catch (err) { showErr(err, 'Unable to escalate lead.', 'ERR_SE_ESCALATE'); } finally { setBusy(false); }
  };

  return (
    <Dialog open={lead !== null} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader><DialogTitle>Escalate to Sales Manager · {lead?.lead_code}</DialogTitle></DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Reason * (10–500 chars)</Label><Textarea rows={4} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} className="bg-background" /></div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" variant="destructive" disabled={busy}>{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}Escalate</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
