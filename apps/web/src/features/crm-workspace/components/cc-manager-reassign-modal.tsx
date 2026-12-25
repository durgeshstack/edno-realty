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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { ApiClientError } from '@/lib/api-client';
import {
  quickAssignCcmLead,
  type CcmTeamCapacityItem,
} from '../api/cc-manager-dashboard.api';

export interface ReassignTargetLead {
  lead_id: number;
  lead_code: string;
  customer_name: string;
  project_name: string | null;
  current_executive_name: string | null;
}

interface CcManagerReassignModalProps {
  lead: ReassignTargetLead | null;
  executives: CcmTeamCapacityItem[];
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

export function CcManagerReassignModal({
  lead,
  executives,
  onClose,
  onSuccess,
}: CcManagerReassignModalProps) {
  const [selectedExecId, setSelectedExecId] = React.useState<number | null>(null);
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (lead) {
      setSelectedExecId(executives[0]?.id ?? null);
      setReason('');
    }
  }, [executives, lead]);

  const selectedExec = React.useMemo(
    () => executives.find((e) => e.id === selectedExecId) ?? null,
    [executives, selectedExecId],
  );

  const isOverCapacity = selectedExec !== null && selectedExec.active_leads >= selectedExec.max;
  const isNearCapacity =
    selectedExec !== null && !isOverCapacity && selectedExec.percent >= 80;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead || !selectedExecId) return;
    setSubmitting(true);
    try {
      const res = await quickAssignCcmLead(lead.lead_id, {
        assigned_to: selectedExecId,
        reason: reason.trim() || undefined,
      });
      await onSuccess();
      onClose();
      if (res.capacity_warning) {
        feedbackModal.warning({
          title: res.action === 'reassign' ? 'Lead Reassigned (Capacity Alert)' : 'Lead Assigned (Capacity Alert)',
          description: `Lead ${res.lead_code} was assigned to ${res.assigned_to.name}. ${res.capacity_warning}`,
          badgeLabel: `${res.assigned_to.active_leads}/${res.assigned_to.max_capacity} Active`,
        });
      } else {
        feedbackModal.success({
          title: res.action === 'reassign' ? 'Lead Reassigned' : 'Lead Assigned',
          description: `Lead ${res.lead_code} assigned to ${res.assigned_to.name}. Executive notified and audit log recorded.`,
          badgeLabel: 'Assigned & Logged',
        });
      }
    } catch (err) {
      feedbackModal.error({
        title: 'Assignment Failed',
        description:
          err instanceof ApiClientError ? err.message : 'Unable to assign lead. Please try again.',
        referenceCode: err instanceof ApiClientError ? err.code : 'ERR_CCM_ASSIGN',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={lead !== null}
      onOpenChange={(open) => {
        if (!open && !submitting) onClose();
      }}
    >
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>
            {lead?.current_executive_name ? 'Reassign Lead' : 'Assign Lead to Executive'}
          </DialogTitle>
          <DialogDescription>
            {lead
              ? `${lead.lead_code} · ${lead.customer_name}${lead.project_name ? ` · ${lead.project_name}` : ''}`
              : ''}
          </DialogDescription>
        </DialogHeader>

        {executives.length === 0 ? (
          <div className="rounded-xl border border-border bg-portal-surface-low p-4 text-sm text-muted-foreground">
            No team members assigned. Contact City Admin.
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="rounded-lg border border-border bg-portal-surface-low px-3.5 py-2.5 text-xs">
              <span className="text-muted-foreground">Current Executive: </span>
              <span className="font-semibold text-foreground">
                {lead?.current_executive_name ?? 'Unassigned'}
              </span>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase text-muted-foreground">
                Assign To *
              </Label>
              <StaticDropdown
                options={executives.map((exec) => ({
                  value: exec.id,
                  label: `${exec.name} (${exec.active_leads}/${exec.max})`,
                }))}
                value={selectedExecId}
                onChange={(val) => setSelectedExecId(typeof val === 'number' ? val : null)}
                clearable={false}
                placeholder="Select CC Executive"
                className="bg-background"
              />
            </div>

            {isOverCapacity || isNearCapacity ? (
              <div className="flex items-start gap-2 rounded-lg border border-gold/50 bg-gold-tint px-3 py-2 text-xs text-gold-tint-foreground">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {isOverCapacity
                    ? `${selectedExec?.name} is at max capacity (${selectedExec?.active_leads}/${selectedExec?.max}). Assignment is still allowed with a logged warning.`
                    : `${selectedExec?.name} is nearing capacity (${selectedExec?.active_leads}/${selectedExec?.max}).`}
                </span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="ccm-assign-reason" className="text-xs font-bold uppercase text-muted-foreground">
                Reason (optional)
              </Label>
              <Input
                id="ccm-assign-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={250}
                placeholder="e.g. Balancing queue workload or SLA priority"
                className="bg-background"
              />
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting || !selectedExecId}>
                {submitting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                {lead?.current_executive_name ? 'Reassign' : 'Assign'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
