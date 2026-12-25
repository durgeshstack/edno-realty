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
  reassignAllCcmExecutiveLeads,
  type CcmExecutiveDropdownItem,
} from '../api/cc-manager-team.api';

interface Props {
  open: boolean;
  sourceExecutive: { id: number; name: string; activeLeads: number };
  targets: CcmExecutiveDropdownItem[];
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

export function CcManagerReassignAllModal({
  open,
  sourceExecutive,
  targets,
  onClose,
  onSuccess,
}: Props) {
  const [targetId, setTargetId] = React.useState<number | null>(null);
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setTargetId(targets[0]?.id ?? null);
      setReason('');
    }
  }, [open, targets]);

  const selected = targets.find((t) => t.id === targetId) ?? null;
  const projected = selected ? selected.active_leads + sourceExecutive.activeLeads : 0;
  const projectedPct =
    selected && selected.max_capacity > 0
      ? Math.round((projected / selected.max_capacity) * 100)
      : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetId || reason.trim().length < 10) return;
    setSubmitting(true);
    try {
      const res = await reassignAllCcmExecutiveLeads(sourceExecutive.id, {
        target_executive_id: targetId,
        reason: reason.trim(),
      });
      await onSuccess();
      onClose();
      if (res.capacity_warning) {
        feedbackModal.warning({
          title: 'Leads Reassigned (Capacity Warning)',
          description: `${res.message}. ${res.capacity_warning}`,
          badgeLabel: `${res.reassigned_count} Reassigned`,
        });
      } else {
        feedbackModal.success({
          title: 'All Active Leads Reassigned',
          description: res.message,
          badgeLabel: `${res.reassigned_count} Reassigned`,
        });
      }
    } catch (err) {
      feedbackModal.error({
        title: 'Reassignment Failed',
        description:
          err instanceof ApiClientError ? err.message : 'Unable to reassign active leads.',
        referenceCode: err instanceof ApiClientError ? err.code : 'ERR_CCM_REASSIGN_ALL',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && !submitting) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Reassign All Leads</DialogTitle>
          <DialogDescription>
            From: {sourceExecutive.name} ({sourceExecutive.activeLeads} active leads). Terminal leads remain with the original executive.
          </DialogDescription>
        </DialogHeader>

        {sourceExecutive.activeLeads === 0 ? (
          <p className="rounded-lg bg-portal-surface-low p-4 text-sm text-muted-foreground">
            No active leads to reassign.
          </p>
        ) : targets.length === 0 ? (
          <p className="rounded-lg bg-portal-surface-low p-4 text-sm text-muted-foreground">
            No other active CC Executives in your team are available as targets.
          </p>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase text-muted-foreground">
                Reassign all active leads to *
              </Label>
              <StaticDropdown
                options={targets.map((t) => ({
                  value: t.id,
                  label: `${t.name} (${t.active_leads}/${t.max_capacity} · ${t.capacity_percent}%)`,
                }))}
                value={targetId}
                onChange={(v) => setTargetId(typeof v === 'number' ? v : null)}
                clearable={false}
                className="bg-background"
              />
            </div>

            {selected ? (
              <div
                className={
                  projectedPct > 80
                    ? 'flex items-start gap-2 rounded-lg border border-gold/60 bg-gold-tint/60 px-3 py-2 text-xs text-gold-tint-foreground'
                    : 'rounded-lg bg-portal-surface-low px-3 py-2 text-xs text-muted-foreground'
                }
              >
                {projectedPct > 80 ? <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : null}
                <span>
                  {sourceExecutive.activeLeads} lead(s) will be reassigned. After reassignment:{' '}
                  <strong className="text-foreground">{selected.name}</strong> will have{' '}
                  <span className="font-mono font-bold">
                    {projected}/{selected.max_capacity} ({projectedPct}%)
                  </span>
                  .
                </span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="ccm-ra-reason" className="text-xs font-bold uppercase text-muted-foreground">
                Reason * (10–500 chars)
              </Label>
              <Textarea
                id="ccm-ra-reason"
                rows={3}
                required
                minLength={10}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Executive on planned leave for 2 weeks"
                className="bg-background"
              />
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting || !targetId || reason.trim().length < 10}>
                {submitting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                Reassign {sourceExecutive.activeLeads} Leads
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
