'use client';

import * as React from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  SITE_VISIT_MAX_RESCHEDULES,
  type DropdownOption,
} from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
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
import { ApiClientError } from '@/lib/api-client';
import { siteVisitsApi } from '../api/site-visits-api';

export interface SiteVisitExecutiveOption {
  id: number;
  name: string;
  role: string;
  role_slug: string;
}

export function CancelSiteVisitModal({
  open,
  onOpenChange,
  visit,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visit: {
    id: number;
    site_visit_code: string;
    customer_name: string;
    scheduled_date: string;
    scheduled_time: string | null;
    executive_name: string | null;
  } | null;
  onSuccess: (message: string) => void;
}) {
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open, visit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visit) return;
    if (reason.trim().length < 10 || reason.trim().length > 500) {
      setError('Reason must be between 10 and 500 characters');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await siteVisitsApi.cancel(visit.id, { reason: reason.trim() });
      onOpenChange(false);
      onSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to cancel site visit');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel Site Visit</DialogTitle>
          <DialogDescription>
            {visit ? `${visit.site_visit_code} · ${visit.customer_name}` : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {visit && (
            <div className="rounded-xl bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              <div>
                Scheduled: <span className="font-medium text-foreground">{visit.scheduled_date}</span>{' '}
                {visit.scheduled_time ?? ''}
              </div>
              <div>
                Executive:{' '}
                <span className="font-medium text-foreground">
                  {visit.executive_name ?? 'Unassigned'}
                </span>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Reason * (10–500 chars)</Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Customer requested cancellation..."
              rows={3}
            />
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-foreground" />
            <div>Executive and customer will be notified. This action is audit logged.</div>
          </div>

          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={submitting}>
              {submitting ? 'Cancelling...' : 'Confirm Cancel'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ReassignSiteVisitModal({
  open,
  onOpenChange,
  visit,
  executives,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visit: {
    id: number;
    site_visit_code: string;
    customer_name: string;
    current_executive_id: number | null;
    current_executive_name: string | null;
  } | null;
  executives: SiteVisitExecutiveOption[];
  onSuccess: (message: string) => void;
}) {
  const [newExecId, setNewExecId] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setNewExecId('');
      setReason('');
      setError(null);
    }
  }, [open, visit]);

  const options = React.useMemo<DropdownOption<string>[]>(
    () =>
      executives
        .filter((e) => e.id !== visit?.current_executive_id)
        .map((e) => ({ value: String(e.id), label: `${e.name} (${e.role})` })),
    [executives, visit],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visit) return;
    if (!newExecId) {
      setError('Please select a sales executive');
      return;
    }
    if (reason.trim().length < 10 || reason.trim().length > 500) {
      setError('Reason must be between 10 and 500 characters');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await siteVisitsApi.reassign(visit.id, {
        new_executive_id: Number(newExecId),
        reason: reason.trim(),
      });
      onOpenChange(false);
      onSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to reassign site visit');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reassign Site Visit</DialogTitle>
          <DialogDescription>
            {visit
              ? `${visit.site_visit_code} · ${visit.customer_name}${visit.current_executive_name ? ` (Current: ${visit.current_executive_name})` : ''}`
              : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>New Executive *</Label>
            <StaticDropdown
              options={options}
              value={newExecId}
              onChange={(v) => setNewExecId(typeof v === 'string' ? v : '')}
              placeholder="Select Sales Executive"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Reason * (10–500 chars)</Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Assigned executive on leave..."
              rows={3}
            />
          </div>

          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Reassigning...' : 'Reassign'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RescheduleSiteVisitModal({
  open,
  onOpenChange,
  visit,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visit: {
    id: number;
    site_visit_code: string;
    customer_name: string;
    scheduled_date: string;
    scheduled_time: string | null;
    reschedule_count: number;
  } | null;
  onSuccess: (message: string) => void;
}) {
  const [newDate, setNewDate] = React.useState('');
  const [newTime, setNewTime] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open && visit) {
      setNewDate(visit.scheduled_date);
      setNewTime(visit.scheduled_time ?? '');
      setReason('');
      setError(null);
    }
  }, [open, visit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visit) return;
    if (!newDate) {
      setError('New date is required');
      return;
    }
    if (reason.trim().length < 10 || reason.trim().length > 500) {
      setError('Reason must be between 10 and 500 characters');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await siteVisitsApi.reschedule(visit.id, {
        new_date: newDate,
        new_time: newTime.trim() || undefined,
        reason: reason.trim(),
      });
      onOpenChange(false);
      onSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to reschedule site visit');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reschedule Site Visit</DialogTitle>
          <DialogDescription>
            {visit
              ? `${visit.site_visit_code} · ${visit.customer_name} (Current: ${visit.scheduled_date} ${visit.scheduled_time ?? ''})`
              : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>New Date *</Label>
              <Input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>New Time</Label>
              <Input type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Reason * (10–500 chars)</Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Customer requested a later date..."
              rows={3}
            />
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-foreground" />
            <div>
              Executive and customer will be notified. Reschedule count:{' '}
              {visit?.reschedule_count ?? 0}/{SITE_VISIT_MAX_RESCHEDULES}.
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Rescheduling...' : 'Reschedule'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
