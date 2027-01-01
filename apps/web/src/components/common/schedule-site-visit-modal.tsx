'use client';

import * as React from 'react';
import { CalendarCheck2, Loader2 } from 'lucide-react';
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
import { feedbackModal } from '@/components/common/feedback-modal';

export interface ScheduleSiteVisitPayload {
  date: string;
  time: string;
  notes?: string;
}

interface ScheduleSiteVisitModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leadCode: string;
  customerName: string;
  projectName?: string | null;
  onSubmit: (payload: ScheduleSiteVisitPayload) => Promise<{
    site_visit_code: string;
    message: string;
  }>;
  onSuccess?: () => void;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ScheduleSiteVisitModal({
  open,
  onOpenChange,
  leadCode,
  customerName,
  projectName,
  onSubmit,
  onSuccess,
}: ScheduleSiteVisitModalProps): React.JSX.Element {
  const [date, setDate] = React.useState(getTodayIso());
  const [time, setTime] = React.useState('11:00');
  const [notes, setNotes] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setDate(getTodayIso());
      setTime('11:00');
      setNotes('');
      setError(null);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !time) {
      setError('Please select both date and time.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await onSubmit({
        date,
        time,
        notes: notes.trim() || undefined,
      });
      feedbackModal.success({
        title: 'Site Visit Scheduled',
        description: res.message,
        badgeLabel: res.site_visit_code,
      });
      onOpenChange(false);
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to schedule site visit.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarCheck2 className="h-4 w-4 text-gold-bronze" />
            Schedule Site Visit
          </DialogTitle>
          <DialogDescription>
            {leadCode} · {customerName}
            {projectName ? ` · ${projectName}` : ''} — Visit is automatically scheduled and
            assigned to an active Sales Executive.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="sv-date" className="text-xs font-semibold">
                Visit Date *
              </Label>
              <Input
                id="sv-date"
                type="date"
                min={getTodayIso()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sv-time" className="text-xs font-semibold">
                Visit Time *
              </Label>
              <Input
                id="sv-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sv-notes" className="text-xs font-semibold">
              Customer Notes (optional)
            </Label>
            <Textarea
              id="sv-notes"
              rows={3}
              maxLength={1000}
              placeholder="Preferred meeting point, unit interest, pickup instructions..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {error ? (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submitting}>
              {submitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
              Schedule Visit
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
