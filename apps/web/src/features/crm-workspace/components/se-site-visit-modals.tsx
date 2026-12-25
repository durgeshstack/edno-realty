'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Search } from 'lucide-react';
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
  cancelSeSv,
  completeSeSv,
  createSeSiteVisit,
  rescheduleSeSv,
  searchSeLeadsForPicker,
  type SeLeadPickerItem,
} from '../api/sales-executive-site-visits.api';

export interface SeSvModalTarget {
  id: number;
  site_visit_code: string;
  customer_name: string;
  project_name: string;
  scheduled_date: string;
  scheduled_time: string | null;
  reschedule_count: number;
}

function showErr(err: unknown, fallback: string, code: string) {
  feedbackModal.error({
    title: 'Action Failed',
    description: err instanceof ApiClientError ? err.message : fallback,
    referenceCode: err instanceof ApiClientError ? err.code : code,
  });
}

export function SeSvScheduleModal({
  open,
  defaultDate,
  onClose,
  onSuccess,
}: {
  open: boolean;
  defaultDate?: string;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}) {
  const [search, setSearch] = React.useState('');
  const [selectedLead, setSelectedLead] = React.useState<SeLeadPickerItem | null>(null);
  const [date, setDate] = React.useState('');
  const [time, setTime] = React.useState('11:00');
  const [notes, setNotes] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setSearch('');
      setSelectedLead(null);
      setDate(defaultDate || new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
      setTime('11:00');
      setNotes('');
    }
  }, [open, defaultDate]);

  const pickerQuery = useQuery({
    queryKey: ['se-sv', 'lead-picker', search],
    queryFn: () => searchSeLeadsForPicker(search),
    enabled: open,
    staleTime: 15 * 1000,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead) return;
    setBusy(true);
    try {
      const res = await createSeSiteVisit({
        lead_id: selectedLead.id,
        project_id: selectedLead.project_id ?? undefined,
        date,
        time,
        notes: notes.trim() || undefined,
      });
      await onSuccess();
      onClose();
      feedbackModal.success({
        title: 'Site Visit Scheduled',
        description: res.message,
        badgeLabel: res.site_visit_code,
      });
    } catch (err) {
      showErr(err, 'Unable to schedule site visit.', 'ERR_SE_SV_CREATE');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-lg rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Schedule Site Visit</DialogTitle>
          <DialogDescription>Select an assigned lead and pick a slot (09:00–18:00, tomorrow to 30 days).</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs font-bold uppercase text-muted-foreground">Select Lead *</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by code, name, or mobile..." className="h-9 bg-background pl-8 text-xs" />
            </div>
            <div className="max-h-36 overflow-y-auto rounded-lg border border-border divide-y divide-border">
              {(pickerQuery.data?.leads ?? []).length === 0 ? (
                <p className="p-3 text-center text-xs text-muted-foreground">No eligible assigned leads found.</p>
              ) : (
                pickerQuery.data!.leads.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setSelectedLead(l)}
                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors hover:bg-portal-surface-low ${selectedLead?.id === l.id ? 'bg-gold-tint/50 font-semibold' : ''}`}
                  >
                    <span><strong className="font-mono text-gold-bronze">{l.lead_code}</strong> · {l.customer_name}</span>
                    <span className="text-muted-foreground">{l.project_name ?? '—'}</span>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Date *</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className="h-9 bg-background text-xs" /></div>
            <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Time (09–18) *</Label><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} required className="h-9 bg-background text-xs" /></div>
          </div>

          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Notes (optional)</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="bg-background" /></div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy || !selectedLead}>
              {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Schedule Visit
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SeSvCompleteModal({
  visit,
  onClose,
  onSuccess,
}: {
  visit: SeSvModalTarget | null;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}) {
  const router = useRouter();
  const [outcome, setOutcome] = React.useState<'liked_property' | 'interested' | 'not_interested' | 'no_show' | 'other'>('liked_property');
  const [feedback, setFeedback] = React.useState('');
  const [nextStep, setNextStep] = React.useState<'create_booking' | 'schedule_followup' | 'no_action'>('no_action');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (visit) { setOutcome('liked_property'); setFeedback(''); setNextStep('no_action'); }
  }, [visit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visit) return;
    if (feedback.trim().length < 10) { feedbackModal.warning({ title: 'Feedback Required', description: 'Enter at least 10 characters.' }); return; }
    setBusy(true);
    try {
      const res = await completeSeSv(visit.id, { outcome, feedback: feedback.trim(), next_step: nextStep });
      await onSuccess();
      onClose();
      feedbackModal.success({ title: 'Site Visit Completed', description: res.message, badgeLabel: visit.site_visit_code });
      if (res.redirect_url) router.push(res.redirect_url);
    } catch (err) {
      showErr(err, 'Unable to complete site visit.', 'ERR_SE_SV_DONE');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={visit !== null} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Mark Complete · {visit?.site_visit_code}</DialogTitle>
          <DialogDescription>{visit?.customer_name} · {visit?.project_name}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1">
            <Label className="text-xs font-bold uppercase text-muted-foreground">Outcome *</Label>
            <StaticDropdown options={[
              { value: 'liked_property', label: 'Customer liked the property' },
              { value: 'interested', label: 'Interested — needs more info' },
              { value: 'not_interested', label: 'Not interested' },
              { value: 'no_show', label: 'No-show' },
              { value: 'other', label: 'Other' },
            ]} value={outcome} onChange={(v) => { if (typeof v === 'string') setOutcome(v as typeof outcome); }} searchable={false} clearable={false} className="h-9 bg-background text-xs" />
          </div>
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Feedback * (min 10 chars)</Label><Textarea rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} className="bg-background" /></div>
          <div className="space-y-1">
            <Label className="text-xs font-bold uppercase text-muted-foreground">Next Step</Label>
            <StaticDropdown options={[
              { value: 'create_booking', label: 'Create booking (redirects to lead)' },
              { value: 'schedule_followup', label: 'Schedule follow-up' },
              { value: 'no_action', label: 'No further action' },
            ]} value={nextStep} onChange={(v) => { if (typeof v === 'string') setNextStep(v as typeof nextStep); }} searchable={false} clearable={false} className="h-9 bg-background text-xs" />
          </div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}Mark Complete</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SeSvRescheduleModal({
  visit,
  onClose,
  onSuccess,
}: {
  visit: SeSvModalTarget | null;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}) {
  const [date, setDate] = React.useState('');
  const [time, setTime] = React.useState('11:00');
  const [reason, setReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (visit) { setDate(new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)); setTime(visit.scheduled_time ?? '11:00'); setReason(''); }
  }, [visit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visit) return;
    if (reason.trim().length < 10) { feedbackModal.warning({ title: 'Reason Required', description: 'Enter 10–500 characters.' }); return; }
    setBusy(true);
    try {
      const res = await rescheduleSeSv(visit.id, { date, time, reason: reason.trim() });
      await onSuccess(); onClose();
      feedbackModal.success({ title: 'Site Visit Rescheduled', description: res.message, badgeLabel: visit.site_visit_code });
    } catch (err) { showErr(err, 'Unable to reschedule.', 'ERR_SE_SV_RESCH'); } finally { setBusy(false); }
  };

  return (
    <Dialog open={visit !== null} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Reschedule · {visit?.site_visit_code}</DialogTitle>
          <DialogDescription>Current: {visit?.scheduled_date} {visit?.scheduled_time ?? ''} (Count: {visit?.reschedule_count ?? 0}/5)</DialogDescription>
        </DialogHeader>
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

export function SeSvCancelModal({
  visit,
  onClose,
  onSuccess,
}: {
  visit: SeSvModalTarget | null;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}) {
  const [reason, setReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => { if (visit) setReason(''); }, [visit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visit) return;
    if (reason.trim().length < 10) { feedbackModal.warning({ title: 'Reason Required', description: 'Enter 10–500 characters.' }); return; }
    setBusy(true);
    try {
      const res = await cancelSeSv(visit.id, { reason: reason.trim() });
      await onSuccess(); onClose();
      feedbackModal.success({ title: 'Site Visit Cancelled', description: res.message, badgeLabel: visit.site_visit_code });
    } catch (err) { showErr(err, 'Unable to cancel site visit.', 'ERR_SE_SV_CANCEL'); } finally { setBusy(false); }
  };

  return (
    <Dialog open={visit !== null} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Cancel Site Visit · {visit?.site_visit_code}</DialogTitle>
          <DialogDescription>This cannot be undone. Lead status remains unchanged.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1"><Label className="text-xs font-bold uppercase text-muted-foreground">Reason * (10–500 chars)</Label><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} className="bg-background" /></div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Keep Site Visit</Button><Button type="submit" variant="destructive" disabled={busy}>{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}Cancel Site Visit</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
