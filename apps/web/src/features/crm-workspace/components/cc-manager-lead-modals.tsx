'use client';

import * as React from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { ApiClientError } from '@/lib/api-client';
import {
  assignCcmLead,
  bulkAssignCcmLeads,
  escalateCcmLead,
  overrideCcmLeadStatus,
  reassignCcmLead,
  transferCcmLeadToSales,
  type CcmTeamExecutiveOption,
} from '../api/cc-manager-leads.api';

export interface CcmModalLeadSummary {
  id: number;
  lead_code: string;
  customer_name: string;
  project_name: string | null;
  status: string;
  status_display: string;
  assigned_to_id: number | null;
  assigned_to_name: string | null;
}

function showError(err: unknown, fallback: string, code: string) {
  feedbackModal.error({
    title: 'Action Failed',
    description: err instanceof ApiClientError ? err.message : fallback,
    referenceCode: err instanceof ApiClientError ? err.code : code,
  });
}

export function CcmAssignReassignModal({
  lead,
  mode,
  executives,
  onClose,
  onSuccess,
}: {
  lead: CcmModalLeadSummary | null;
  mode: 'assign' | 'reassign';
  executives: CcmTeamExecutiveOption[];
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}) {
  const availableExecs = React.useMemo(
    () =>
      mode === 'reassign' && lead?.assigned_to_id
        ? executives.filter((e) => e.id !== lead.assigned_to_id)
        : executives,
    [executives, lead?.assigned_to_id, mode],
  );
  const [execId, setExecId] = React.useState<number | null>(null);
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (lead) {
      setExecId(availableExecs[0]?.id ?? null);
      setReason('');
    }
  }, [availableExecs, lead]);

  const selectedExec = availableExecs.find((e) => e.id === execId) ?? null;
  const reasonRequired = mode === 'reassign';
  const reasonValid = !reasonRequired || reason.trim().length >= 10;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead || !execId || !reasonValid) return;
    setSubmitting(true);
    try {
      const res =
        mode === 'reassign'
          ? await reassignCcmLead(lead.id, { assigned_to: execId, reason: reason.trim() })
          : await assignCcmLead(lead.id, { assigned_to: execId, reason: reason.trim() || undefined });
      await onSuccess();
      onClose();
      feedbackModal.success({
        title: mode === 'reassign' ? 'Lead Reassigned' : 'Lead Assigned',
        description: res.message,
        badgeLabel: 'Audit Logged',
      });
    } catch (err) {
      showError(err, 'Unable to update lead assignment.', 'ERR_CCM_ASSIGN');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={lead !== null} onOpenChange={(open) => { if (!open && !submitting) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>{mode === 'reassign' ? 'Reassign Lead' : 'Assign Lead'}</DialogTitle>
          <DialogDescription>
            {lead
              ? `${lead.lead_code} · ${lead.customer_name}${lead.project_name ? ` · ${lead.project_name}` : ''}`
              : ''}
          </DialogDescription>
        </DialogHeader>
        {availableExecs.length === 0 ? (
          <p className="rounded-lg border border-border bg-portal-surface-low p-4 text-sm text-muted-foreground">
            No eligible CC Executives available in your team.
          </p>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {mode === 'reassign' && lead?.assigned_to_name ? (
              <div className="rounded-lg border border-border bg-portal-surface-low px-3.5 py-2 text-xs">
                <span className="text-muted-foreground">Current Executive: </span>
                <span className="font-semibold text-foreground">{lead.assigned_to_name}</span>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase text-muted-foreground">Assign To *</Label>
              <StaticDropdown
                options={availableExecs.map((ex) => ({
                  value: ex.id,
                  label: `${ex.name} (${ex.active_leads}/${ex.max_capacity} · ${ex.capacity_percent}%)`,
                }))}
                value={execId}
                onChange={(v) => setExecId(typeof v === 'number' ? v : null)}
                clearable={false}
                placeholder="Select CC Executive"
                className="bg-background"
              />
            </div>
            {selectedExec && selectedExec.active_leads >= selectedExec.max_capacity ? (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>Executive is at max capacity ({selectedExec.active_leads}/{selectedExec.max_capacity}).</span>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="ccm-ar-reason" className="text-xs font-bold uppercase text-muted-foreground">
                Reason {reasonRequired ? '* (min 10 chars)' : '(optional)'}
              </Label>
              <Textarea
                id="ccm-ar-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required={reasonRequired}
                minLength={reasonRequired ? 10 : undefined}
                maxLength={500}
                placeholder={reasonRequired ? 'Explain why this lead is being reassigned...' : 'Optional assignment note...'}
                className="bg-background"
              />
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>Cancel</Button>
              <Button type="submit" disabled={submitting || !execId || !reasonValid}>
                {submitting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                {mode === 'reassign' ? 'Reassign' : 'Assign'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function CcmBulkAssignModal({
  open,
  leads,
  executives,
  onClose,
  onSuccess,
}: {
  open: boolean;
  leads: CcmModalLeadSummary[];
  executives: CcmTeamExecutiveOption[];
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}) {
  const [execId, setExecId] = React.useState<number | null>(null);
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setExecId(executives[0]?.id ?? null);
      setReason('');
    }
  }, [executives, open]);

  const selectedExec = executives.find((e) => e.id === execId) ?? null;
  const projected = selectedExec ? selectedExec.active_leads + leads.length : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!execId || leads.length === 0) return;
    setSubmitting(true);
    try {
      const res = await bulkAssignCcmLeads({
        lead_ids: leads.map((l) => l.id),
        assigned_to: execId,
        reason: reason.trim() || undefined,
      });
      await onSuccess();
      onClose();
      if (res.skipped.length > 0) {
        feedbackModal.warning({
          title: 'Bulk Assign Partially Completed',
          description: res.message,
          badgeLabel: `${res.assigned_count} Assigned · ${res.skipped.length} Skipped`,
        });
      } else {
        feedbackModal.success({
          title: 'Leads Assigned',
          description: res.message,
          badgeLabel: `${res.assigned_count} Assigned`,
        });
      }
    } catch (err) {
      showError(err, 'Unable to bulk assign leads.', 'ERR_CCM_BULK_ASSIGN');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && !submitting) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Bulk Assign ({leads.length} leads)</DialogTitle>
          <DialogDescription>Assign all selected unassigned leads to one CC Executive.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-border bg-portal-surface-low p-2.5 text-xs">
            {leads.map((l) => (
              <div key={l.id} className="truncate">
                <span className="font-mono font-bold text-gold-bronze">{l.lead_code}</span> · {l.customer_name}
                {l.project_name ? ` · ${l.project_name}` : ''}
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase text-muted-foreground">Assign All To *</Label>
            <StaticDropdown
              options={executives.map((ex) => ({
                value: ex.id,
                label: `${ex.name} (${ex.active_leads}/${ex.max_capacity} · ${ex.capacity_percent}%)`,
              }))}
              value={execId}
              onChange={(v) => setExecId(typeof v === 'number' ? v : null)}
              clearable={false}
              className="bg-background"
            />
          </div>
          {selectedExec ? (
            <p className="rounded-lg bg-portal-surface-low px-3 py-2 text-xs text-muted-foreground">
              After assignment: <span className="font-semibold text-foreground">{selectedExec.name}</span> will have{' '}
              <span className="font-mono font-bold text-foreground">{projected}/{selectedExec.max_capacity}</span> active leads.
            </p>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="ccm-bulk-reason" className="text-xs font-bold uppercase text-muted-foreground">Reason (optional)</Label>
            <Textarea
              id="ccm-bulk-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              placeholder="e.g. Morning batch assignment"
              className="bg-background"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>Cancel</Button>
            <Button type="submit" disabled={submitting || !execId || leads.length === 0}>
              {submitting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Assign {leads.length} Leads
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CcmStatusOverrideModal({
  lead,
  statusOptions,
  onClose,
  onSuccess,
}: {
  lead: CcmModalLeadSummary | null;
  statusOptions: Array<{ value: string; label: string }>;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}) {
  const [nextStatus, setNextStatus] = React.useState<string>('');
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (lead) {
      setNextStatus(statusOptions.find((s) => s.value !== lead.status)?.value ?? '');
      setReason('');
    }
  }, [lead, statusOptions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead || !nextStatus || reason.trim().length < 10) return;
    setSubmitting(true);
    try {
      const res = await overrideCcmLeadStatus(lead.id, { status: nextStatus, reason: reason.trim() });
      await onSuccess();
      onClose();
      feedbackModal.success({ title: 'Status Updated', description: res.message, badgeLabel: 'Audit Logged' });
    } catch (err) {
      showError(err, 'Unable to update status.', 'ERR_CCM_STATUS');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={lead !== null} onOpenChange={(v) => { if (!v && !submitting) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Change Status</DialogTitle>
          <DialogDescription>
            {lead ? `${lead.lead_code} · ${lead.customer_name} (Current: ${lead.status_display})` : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase text-muted-foreground">New Status *</Label>
            <StaticDropdown
              options={statusOptions}
              value={nextStatus}
              onChange={(v) => { if (typeof v === 'string') setNextStatus(v); }}
              clearable={false}
              className="bg-background"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ccm-status-reason" className="text-xs font-bold uppercase text-muted-foreground">
              Reason * (10–500 chars)
            </Label>
            <Textarea
              id="ccm-status-reason"
              rows={3}
              required
              minLength={10}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why status is being overridden..."
              className="bg-background"
            />
          </div>
          <p className="flex items-center gap-1.5 text-xs text-gold-bronze">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            This action is audit logged. Booking statuses cannot be set manually.
          </p>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>Cancel</Button>
            <Button type="submit" disabled={submitting || !nextStatus || reason.trim().length < 10}>
              {submitting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Change Status
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CcmTransferToSalesModal({
  lead,
  onClose,
  onSuccess,
}: {
  lead: CcmModalLeadSummary | null;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}) {
  const [reason, setReason] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (lead) {
      setReason('');
      setNotes('');
    }
  }, [lead]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead || reason.trim().length < 10) return;
    setSubmitting(true);
    try {
      const res = await transferCcmLeadToSales(lead.id, {
        reason: reason.trim(),
        notes: notes.trim() || undefined,
      });
      await onSuccess();
      onClose();
      feedbackModal.success({
        title: 'Transferred to Sales',
        description: res.message,
        badgeLabel: 'Sales Queue',
      });
    } catch (err) {
      showError(err, 'Unable to transfer lead to Sales.', 'ERR_CCM_TRANSFER');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={lead !== null} onOpenChange={(v) => { if (!v && !submitting) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Transfer to Sales Team</DialogTitle>
          <DialogDescription>
            {lead ? `${lead.lead_code} · ${lead.customer_name} (${lead.status_display})` : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ccm-tr-reason" className="text-xs font-bold uppercase text-muted-foreground">
              Reason * (10–500 chars)
            </Label>
            <Textarea
              id="ccm-tr-reason"
              rows={3}
              required
              minLength={10}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Customer is interested in 2 BHK and ready for a site visit"
              className="bg-background"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ccm-tr-notes" className="text-xs font-bold uppercase text-muted-foreground">
              Notes for Sales Team (optional)
            </Label>
            <Textarea
              id="ccm-tr-notes"
              rows={2}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Preferred visit timing or specific requirements..."
              className="bg-background"
            />
          </div>
          <p className="rounded-lg border border-gold/40 bg-gold-tint/60 px-3 py-2 text-xs text-gold-tint-foreground">
            Lead will move to the Sales queue. The Sales Manager will assign a Sales Executive.
          </p>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>Cancel</Button>
            <Button type="submit" disabled={submitting || reason.trim().length < 10}>
              {submitting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Transfer to Sales
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CcmEscalateModal({
  lead,
  onClose,
  onSuccess,
}: {
  lead: CcmModalLeadSummary | null;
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
    if (!lead || reason.trim().length < 10) return;
    setSubmitting(true);
    try {
      const res = await escalateCcmLead(lead.id, { reason: reason.trim() });
      await onSuccess();
      onClose();
      feedbackModal.warning({
        title: 'Lead Escalated',
        description: res.message,
        badgeLabel: 'City Admin Notified',
      });
    } catch (err) {
      showError(err, 'Unable to escalate lead.', 'ERR_CCM_ESCALATE');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={lead !== null} onOpenChange={(v) => { if (!v && !submitting) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Escalate to City Admin</DialogTitle>
          <DialogDescription>
            {lead ? `${lead.lead_code} · ${lead.customer_name}` : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ccm-esc-reason" className="text-xs font-bold uppercase text-muted-foreground">
              Reason * (10–500 chars)
            </Label>
            <Textarea
              id="ccm-esc-reason"
              rows={3}
              required
              minLength={10}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Describe why this lead requires City Admin attention..."
              className="bg-background"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>Cancel</Button>
            <Button type="submit" disabled={submitting || reason.trim().length < 10}>
              {submitting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Escalate
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
