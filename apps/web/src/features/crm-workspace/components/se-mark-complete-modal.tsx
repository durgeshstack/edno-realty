'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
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
import { completeSeSiteVisit, type SeTodaySiteVisitItem } from '../api/sales-executive-dashboard.api';

const OUTCOME_OPTIONS = [
  { value: 'liked', label: 'Customer liked the property' },
  { value: 'interested', label: 'Customer interested' },
  { value: 'not_interested', label: 'Customer not interested' },
  { value: 'other', label: 'Other' },
];

const NEXT_STEP_OPTIONS = [
  { value: 'create_booking', label: 'Create booking' },
  { value: 'schedule_followup', label: 'Schedule follow-up' },
  { value: 'none', label: 'No further action' },
];

export function SeMarkCompleteModal({
  visit,
  onClose,
  onSuccess,
}: {
  visit: SeTodaySiteVisitItem | null;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}) {
  const [outcome, setOutcome] = React.useState<'liked' | 'interested' | 'not_interested' | 'other'>('liked');
  const [feedback, setFeedback] = React.useState('');
  const [nextStep, setNextStep] = React.useState<'create_booking' | 'schedule_followup' | 'none'>('none');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (visit) {
      setOutcome('liked');
      setFeedback('');
      setNextStep('none');
    }
  }, [visit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visit) return;
    if (feedback.trim().length < 5) {
      feedbackModal.warning({
        title: 'Feedback Required',
        description: 'Please enter at least 5 characters of visit feedback.',
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await completeSeSiteVisit(visit.id, {
        outcome,
        feedback: feedback.trim(),
        next_step: nextStep,
      });
      await onSuccess();
      onClose();
      feedbackModal.success({
        title: 'Site Visit Completed',
        description: res.message,
        badgeLabel: visit.site_visit_code,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Action Failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to mark site visit complete.',
        referenceCode: err instanceof ApiClientError ? err.code : 'ERR_SE_SV_COMPLETE',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={visit !== null} onOpenChange={(open) => { if (!open && !submitting) onClose(); }}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Mark Site Visit Complete</DialogTitle>
          <DialogDescription>
            {visit ? `${visit.site_visit_code} · ${visit.customer.name} · ${visit.project.name}` : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase text-muted-foreground">Outcome *</Label>
            <StaticDropdown
              options={OUTCOME_OPTIONS}
              value={outcome}
              onChange={(v) => { if (typeof v === 'string') setOutcome(v as typeof outcome); }}
              searchable={false}
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="se-sv-feedback" className="text-xs font-bold uppercase text-muted-foreground">
              Feedback *
            </Label>
            <Textarea
              id="se-sv-feedback"
              rows={3}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Customer liked the unit, requested parking details..."
              className="bg-background"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase text-muted-foreground">Next Step</Label>
            <StaticDropdown
              options={NEXT_STEP_OPTIONS}
              value={nextStep}
              onChange={(v) => { if (typeof v === 'string') setNextStep(v as typeof nextStep); }}
              searchable={false}
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Mark Complete
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
