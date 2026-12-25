'use client';

import * as React from 'react';
import { Loader2, Phone } from 'lucide-react';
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
import { logCceQuickCall } from '../api/cc-executive-dashboard.api';

export interface QuickCallLeadTarget {
  lead_id: number;
  lead_code: string;
  customer_name: string;
  customer_mobile: string;
  project_name: string | null;
}

const CALL_OUTCOMES = [
  { value: 'connected', label: 'Connected' },
  { value: 'no_answer', label: 'No Answer' },
  { value: 'busy', label: 'Busy' },
  { value: 'wrong_number', label: 'Wrong Number' },
];

const OUTCOME_DETAILS = [
  { value: 'interested', label: 'Interested' },
  { value: 'not_interested', label: 'Not Interested' },
  { value: 'follow_up_needed', label: 'Follow-up Needed' },
  { value: 'site_visit_requested', label: 'Site Visit Requested' },
  { value: 'other', label: 'Other' },
];

export function CcExecutiveQuickCallModal({
  lead,
  onClose,
  onSuccess,
}: {
  lead: QuickCallLeadTarget | null;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}) {
  const [callOutcome, setCallOutcome] = React.useState<'connected' | 'no_answer' | 'busy' | 'wrong_number'>('connected');
  const [outcomeDetail, setOutcomeDetail] = React.useState<'interested' | 'not_interested' | 'follow_up_needed' | 'site_visit_requested' | 'other'>('interested');
  const [notes, setNotes] = React.useState('');
  const [nextDate, setNextDate] = React.useState('');
  const [nextTime, setNextTime] = React.useState('11:00');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (lead) {
      setCallOutcome('connected');
      setOutcomeDetail('interested');
      setNotes('');
      setNextDate('');
      setNextTime('11:00');
    }
  }, [lead]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    setSubmitting(true);
    try {
      const nextFollowupIso = nextDate
        ? new Date(`${nextDate}T${nextTime || '11:00'}:00+05:30`).toISOString()
        : undefined;
      const res = await logCceQuickCall(lead.lead_id, {
        call_outcome: callOutcome,
        outcome_detail: outcomeDetail,
        notes: notes.trim() || undefined,
        next_followup_at: nextFollowupIso,
      });
      await onSuccess();
      onClose();
      feedbackModal.success({
        title: 'Call Logged',
        description: res.message,
        badgeLabel: lead.lead_code,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Failed to Log Call',
        description: err instanceof ApiClientError ? err.message : 'Unable to save call log.',
        referenceCode: err instanceof ApiClientError ? err.code : 'ERR_CCE_CALL',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={lead !== null} onOpenChange={(open) => { if (!open && !submitting) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>
            Call: {lead?.customer_name} · {lead?.lead_code}
          </DialogTitle>
          <DialogDescription>
            {lead?.project_name ?? 'Call center lead'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-portal-surface-low px-3.5 py-2.5 text-sm font-mono font-semibold text-foreground">
            <Phone className="h-4 w-4 text-emerald-verified" />
            {lead?.customer_mobile}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase text-muted-foreground">Call Outcome *</Label>
              <StaticDropdown
                options={CALL_OUTCOMES}
                value={callOutcome}
                onChange={(v) => { if (typeof v === 'string') setCallOutcome(v as typeof callOutcome); }}
                searchable={false}
                clearable={false}
                className="h-9 bg-background text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase text-muted-foreground">Outcome Detail *</Label>
              <StaticDropdown
                options={OUTCOME_DETAILS}
                value={outcomeDetail}
                onChange={(v) => { if (typeof v === 'string') setOutcomeDetail(v as typeof outcomeDetail); }}
                searchable={false}
                clearable={false}
                className="h-9 bg-background text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cce-qc-notes" className="text-xs font-bold uppercase text-muted-foreground">
              Notes
            </Label>
            <Textarea
              id="cce-qc-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Summarize the call conversation..."
              className="bg-background"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase text-muted-foreground">
              Next Follow-up (optional, IST)
            </Label>
            <div className="grid grid-cols-2 gap-2">
              <Input type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} className="h-9 bg-background text-xs" />
              <Input type="time" value={nextTime} onChange={(e) => setNextTime(e.target.value)} className="h-9 bg-background text-xs" />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>Cancel</Button>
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
