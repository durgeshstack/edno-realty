'use client';

import * as React from 'react';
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
  escalateCceLead,
  logCceLeadCall,
  scheduleCceLeadFollowup,
  updateCceLeadStatus,
  type CceCallOutcome,
  type CceCallSubOutcome,
  type CceFollowupType,
} from '../api/cc-executive-leads.api';

export interface CceModalLeadTarget {
  id: number;
  lead_code: string;
  customer_name: string;
  customer_mobile: string;
  project_name: string | null;
  current_status?: string;
}

const OUTCOME_OPTIONS: Array<{ value: CceCallOutcome; label: string }> = [
  { value: 'connected', label: 'Connected' },
  { value: 'no_answer', label: 'No Answer' },
  { value: 'busy', label: 'Busy' },
  { value: 'wrong_number', label: 'Wrong Number' },
];

const SUB_OUTCOME_OPTIONS: Array<{ value: CceCallSubOutcome; label: string }> = [
  { value: 'interested', label: 'Interested' },
  { value: 'follow_up_needed', label: 'Follow-up Needed' },
  { value: 'site_visit_requested', label: 'Site Visit Requested' },
  { value: 'not_interested', label: 'Not Interested' },
  { value: 'other', label: 'Other' },
];

const FOLLOWUP_TYPE_OPTIONS: Array<{ value: CceFollowupType; label: string }> = [
  { value: 'call', label: 'Phone Call' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'sms', label: 'SMS' },
  { value: 'email', label: 'Email' },
  { value: 'meeting', label: 'Meeting' },
];

const CCE_STATUS_OPTIONS = [
  { value: 'first_call_completed', label: 'First Call Completed' },
  { value: 'interested', label: 'Interested' },
  { value: 'follow_up', label: 'Follow-up' },
  { value: 'not_interested', label: 'Not Interested' },
  { value: 'lost', label: 'Lost' },
  { value: 'invalid', label: 'Invalid' },
];

const TERMINAL_REASON_STATUSES = new Set(['not_interested', 'lost', 'invalid']);

function previewStatus(outcome: CceCallOutcome, subOutcome?: CceCallSubOutcome): string {
  if (outcome === 'connected') {
    if (subOutcome === 'interested' || subOutcome === 'site_visit_requested') return 'Interested';
    if (subOutcome === 'not_interested') return 'Not Interested';
    if (subOutcome === 'follow_up_needed') return 'Follow-up';
    return 'First Call Completed';
  }
  if (outcome === 'wrong_number') return 'Invalid';
  return 'Follow-up';
}

export function CceCallModal({
  lead,
  onClose,
  onSuccess,
}: {
  lead: CceModalLeadTarget | null;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}) {
  const [outcome, setOutcome] = React.useState<CceCallOutcome>('connected');
  const [subOutcome, setSubOutcome] = React.useState<CceCallSubOutcome>('interested');
  const [notes, setNotes] = React.useState('');
  const [durationSeconds, setDurationSeconds] = React.useState('');
  const [nextDate, setNextDate] = React.useState('');
  const [nextTime, setNextTime] = React.useState('11:00');
  const [followupType, setFollowupType] = React.useState<CceFollowupType>('call');
  const [copied, setCopied] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [notesError, setNotesError] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (lead) {
      setOutcome('connected');
      setSubOutcome('interested');
      setNotes('');
      setDurationSeconds('');
      setNextDate('');
      setNextTime('11:00');
      setFollowupType('call');
      setCopied(false);
      setNotesError(null);
      setSubmitError(null);
    }
  }, [lead]);

  const handleCopyMobile = async () => {
    if (!lead?.customer_mobile) return;
    try {
      await navigator.clipboard.writeText(lead.customer_mobile);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in non-secure context
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    setNotesError(null);
    setSubmitError(null);

    if (outcome === 'connected' && notes.trim().length < 10) {
      setNotesError('Please enter at least 10 characters of call notes for connected calls.');
      return;
    }

    let nextFollowupIso: string | undefined;
    if (nextDate) {
      const parsed = new Date(`${nextDate}T${nextTime || '11:00'}:00+05:30`);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
        setSubmitError('Next follow-up date and time must be in the future.');
        return;
      }
      nextFollowupIso = parsed.toISOString();
    }

    setSubmitting(true);
    try {
      const res = await logCceLeadCall(lead.id, {
        outcome,
        sub_outcome: outcome === 'connected' ? subOutcome : undefined,
        notes: notes.trim() || undefined,
        duration_seconds: durationSeconds ? Number(durationSeconds) : undefined,
        next_followup_at: nextFollowupIso,
        followup_type: nextFollowupIso ? followupType : undefined,
      });
      await onSuccess();
      onClose();
      feedbackModal.success({
        title: 'Call Logged',
        description: res.message,
        badgeLabel: lead.lead_code,
      });
    } catch (err) {
      setSubmitError(err instanceof ApiClientError ? err.message : 'Unable to save call log.');
    } finally {
      setSubmitting(false);
    }
  };

  const predicted = previewStatus(outcome, outcome === 'connected' ? subOutcome : undefined);

  return (
    <Dialog open={lead !== null} onOpenChange={(open) => { if (!open && !submitting) onClose(); }}>
      <DialogContent className="max-w-lg rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Log Call · {lead?.lead_code}</DialogTitle>
          <DialogDescription>
            {lead?.customer_name}
            {lead?.project_name ? ` · ${lead.project_name}` : ''}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-portal-surface-low px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold tabular-nums text-foreground">
              <Phone className="h-4 w-4 shrink-0 text-emerald-verified" />
              <span className="select-all">
                {lead?.customer_mobile?.trim() ? lead.customer_mobile : 'Not available'}
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 gap-1 px-2.5 text-[11px]"
              onClick={() => void handleCopyMobile()}
            >
              {copied ? <Check className="h-3 w-3 text-emerald-verified" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase text-muted-foreground">Outcome *</Label>
              <StaticDropdown
                options={OUTCOME_OPTIONS}
                value={outcome}
                onChange={(v) => { if (typeof v === 'string') setOutcome(v as CceCallOutcome); }}
                searchable={false}
                clearable={false}
                className="h-9 bg-background text-xs"
              />
            </div>

            {outcome === 'connected' ? (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase text-muted-foreground">Sub-outcome *</Label>
                <StaticDropdown
                  options={SUB_OUTCOME_OPTIONS}
                  value={subOutcome}
                  onChange={(v) => { if (typeof v === 'string') setSubOutcome(v as CceCallSubOutcome); }}
                  searchable={false}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="cce-call-duration" className="text-xs font-bold uppercase text-muted-foreground">
                  Duration (sec)
                </Label>
                <Input
                  id="cce-call-duration"
                  type="number"
                  min={1}
                  max={86400}
                  value={durationSeconds}
                  onChange={(e) => setDurationSeconds(e.target.value)}
                  placeholder="Optional"
                  className="h-9 bg-background text-xs"
                />
              </div>
            )}
          </div>

          {outcome === 'connected' ? (
            <div className="space-y-1.5">
              <Label htmlFor="cce-call-duration-c" className="text-xs font-bold uppercase text-muted-foreground">
                Duration (seconds, optional)
              </Label>
              <Input
                id="cce-call-duration-c"
                type="number"
                min={1}
                max={86400}
                value={durationSeconds}
                onChange={(e) => setDurationSeconds(e.target.value)}
                placeholder="e.g. 180"
                className="h-9 bg-background text-xs"
              />
            </div>
          ) : null}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="cce-call-notes" className="text-xs font-bold uppercase text-muted-foreground">
                Notes {outcome === 'connected' ? '* (min 10 chars)' : '(optional)'}
              </Label>
              {outcome === 'connected' ? (
                <span className={notes.trim().length >= 10 ? 'text-[11px] font-medium text-emerald-verified' : 'text-[11px] text-muted-foreground'}>
                  {notes.trim().length} / 10 min
                </span>
              ) : null}
            </div>
            <Textarea
              id="cce-call-notes"
              rows={3}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                if (notesError && e.target.value.trim().length >= 10) setNotesError(null);
              }}
              placeholder="Summarize key discussion points, budget, preferences..."
              className={notesError ? 'border-destructive bg-background focus-visible:ring-destructive' : 'bg-background'}
            />
            {notesError ? (
              <p className="text-xs font-medium text-destructive">{notesError}</p>
            ) : null}
          </div>

          <div className="rounded-xl border border-border bg-portal-surface-low/60 p-3">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              Next Follow-up (optional, IST)
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Input
                type="date"
                value={nextDate}
                onChange={(e) => setNextDate(e.target.value)}
                className="h-9 bg-background text-xs"
              />
              <Input
                type="time"
                value={nextTime}
                onChange={(e) => setNextTime(e.target.value)}
                className="h-9 bg-background text-xs"
              />
              <StaticDropdown
                options={FOLLOWUP_TYPE_OPTIONS}
                value={followupType}
                onChange={(v) => { if (typeof v === 'string') setFollowupType(v as CceFollowupType); }}
                searchable={false}
                clearable={false}
                className="h-9 bg-background text-xs"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-gold-tint/50 px-3.5 py-2 text-xs">
            <span className="text-muted-foreground">Auto-status after saving:</span>
            <span className="font-semibold text-gold-tint-foreground">{predicted}</span>
          </div>

          {submitError ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-medium text-destructive">
              {submitError}
            </div>
          ) : null}

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Save Call Log
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CceStatusModal({
  lead,
  onClose,
  onSuccess,
}: {
  lead: CceModalLeadTarget | null;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}) {
  const [status, setStatus] = React.useState('first_call_completed');
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (lead) {
      setStatus(
        CCE_STATUS_OPTIONS.some((o) => o.value === lead.current_status)
          ? (lead.current_status as string)
          : 'first_call_completed',
      );
      setReason('');
    }
  }, [lead]);

  const requiresReason = TERMINAL_REASON_STATUSES.has(status);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    if (requiresReason && reason.trim().length < 10) {
      feedbackModal.warning({
        title: 'Reason Required',
        description: 'Please enter a reason (10–500 characters) for terminal statuses.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await updateCceLeadStatus(lead.id, {
        status,
        reason: reason.trim() || undefined,
      });
      await onSuccess();
      onClose();
      feedbackModal.success({
        title: 'Status Updated',
        description: res.message,
        badgeLabel: lead.lead_code,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Status Update Failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to update status.',
        referenceCode: err instanceof ApiClientError ? err.code : 'ERR_CCE_STATUS',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={lead !== null} onOpenChange={(open) => { if (!open && !submitting) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Change Status · {lead?.lead_code}</DialogTitle>
          <DialogDescription>
            Update status for {lead?.customer_name}. Allowed statuses are restricted to call center workflow stages.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase text-muted-foreground">New Status *</Label>
            <StaticDropdown
              options={CCE_STATUS_OPTIONS}
              value={status}
              onChange={(v) => { if (typeof v === 'string') setStatus(v); }}
              searchable={false}
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cce-status-reason" className="text-xs font-bold uppercase text-muted-foreground">
              Reason {requiresReason ? '* (10–500 chars)' : '(optional)'}
            </Label>
            <Textarea
              id="cce-status-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                requiresReason
                  ? 'Provide clear reason for closing/marking invalid...'
                  : 'Optional note for status change'
              }
              className="bg-background"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Update Status
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CceScheduleFollowupModal({
  lead,
  onClose,
  onSuccess,
}: {
  lead: CceModalLeadTarget | null;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}) {
  const [date, setDate] = React.useState('');
  const [time, setTime] = React.useState('11:00');
  const [type, setType] = React.useState<CceFollowupType>('call');
  const [notes, setNotes] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (lead) {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      setDate(tomorrow);
      setTime('11:00');
      setType('call');
      setNotes('');
    }
  }, [lead]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead || !date || !time) return;
    setSubmitting(true);
    try {
      const res = await scheduleCceLeadFollowup(lead.id, {
        date,
        time,
        type,
        notes: notes.trim() || undefined,
      });
      await onSuccess();
      onClose();
      feedbackModal.success({
        title: 'Follow-up Scheduled',
        description: res.message,
        badgeLabel: lead.lead_code,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Schedule Failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to schedule follow-up.',
        referenceCode: err instanceof ApiClientError ? err.code : 'ERR_CCE_FOLLOWUP',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={lead !== null} onOpenChange={(open) => { if (!open && !submitting) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Schedule Follow-up · {lead?.lead_code}</DialogTitle>
          <DialogDescription>Set a future IST follow-up reminder for {lead?.customer_name}.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cce-fu-date" className="text-xs font-bold uppercase text-muted-foreground">Date *</Label>
              <Input id="cce-fu-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required className="h-9 bg-background text-xs" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cce-fu-time" className="text-xs font-bold uppercase text-muted-foreground">Time (IST) *</Label>
              <Input id="cce-fu-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} required className="h-9 bg-background text-xs" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase text-muted-foreground">Follow-up Type *</Label>
            <StaticDropdown
              options={FOLLOWUP_TYPE_OPTIONS}
              value={type}
              onChange={(v) => { if (typeof v === 'string') setType(v as CceFollowupType); }}
              searchable={false}
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cce-fu-notes" className="text-xs font-bold uppercase text-muted-foreground">Notes (optional)</Label>
            <Textarea id="cce-fu-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Agenda for this follow-up..." className="bg-background" />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Schedule
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CceEscalateModal({
  lead,
  onClose,
  onSuccess,
}: {
  lead: CceModalLeadTarget | null;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}) {
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (lead) setReason('');
  }, [lead]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    if (reason.trim().length < 10) {
      feedbackModal.warning({
        title: 'Reason Too Short',
        description: 'Please enter at least 10 characters explaining why you are escalating.',
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await escalateCceLead(lead.id, { reason: reason.trim() });
      await onSuccess();
      onClose();
      feedbackModal.success({
        title: 'Escalated to CC Manager',
        description: res.message,
        badgeLabel: lead.lead_code,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Escalation Failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to escalate lead.',
        referenceCode: err instanceof ApiClientError ? err.code : 'ERR_CCE_ESCALATE',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={lead !== null} onOpenChange={(open) => { if (!open && !submitting) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Escalate to CC Manager · {lead?.lead_code}</DialogTitle>
          <DialogDescription>
            This sends an escalation alert directly to your Call Center Manager.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cce-esc-reason" className="text-xs font-bold uppercase text-muted-foreground">
              Reason * (10–500 chars)
            </Label>
            <Textarea
              id="cce-esc-reason"
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why manager intervention is needed..."
              maxLength={500}
              className="bg-background"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting} variant="destructive">
              {submitting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Escalate
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
