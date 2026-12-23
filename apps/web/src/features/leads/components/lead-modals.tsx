'use client';

import * as React from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  LEAD_REASON_REQUIRED_STATUSES,
  type DropdownOption,
  type LeadAssignmentQueue,
  type LeadDuplicateResolveAction,
  type LeadStatus,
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ApiClientError } from '@/lib/api-client';
import { leadsApi } from '../api/leads-api';

export interface LeadModalEmployeeOption {
  id: number;
  name: string;
  role: string;
  role_slug: string;
}

const CALL_CENTER_ROLES = new Set(['call_center_manager', 'call_center_executive']);
const SALES_ROLES = new Set(['sales_manager', 'sales_executive']);

const MANUAL_STATUS_OPTIONS: DropdownOption<LeadStatus>[] = [
  { value: 'assigned', label: 'Assigned' },
  { value: 'first_call_completed', label: 'First Call Completed' },
  { value: 'interested', label: 'Interested' },
  { value: 'follow_up', label: 'Follow-up' },
  { value: 'site_visit_scheduled', label: 'Site Visit Scheduled' },
  { value: 'site_visit_completed', label: 'Site Visit Completed' },
  { value: 'not_interested', label: 'Not Interested' },
  { value: 'lost', label: 'Lost' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'invalid', label: 'Invalid' },
  { value: 'duplicate', label: 'Duplicate' },
];

export function AssignLeadModal({
  open,
  onOpenChange,
  lead,
  employees,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lead: {
    id: number;
    lead_code: string;
    customer_name: string;
    current_assigned_to_id: number | null;
    assignment_queue?: string | null;
  } | null;
  employees: LeadModalEmployeeOption[];
  onSuccess: (message: string) => void;
}) {
  const [queue, setQueue] = React.useState<LeadAssignmentQueue>('call_center');
  const [assignedTo, setAssignedTo] = React.useState<string>('');
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const isReassign = Boolean(lead?.current_assigned_to_id);

  React.useEffect(() => {
    if (open && lead) {
      const initialQueue: LeadAssignmentQueue =
        lead.assignment_queue === 'sales' ? 'sales' : 'call_center';
      setQueue(initialQueue);
      setAssignedTo(lead.current_assigned_to_id ? String(lead.current_assigned_to_id) : '');
      setReason('');
      setError(null);
    }
  }, [open, lead]);

  const employeeOptions = React.useMemo<DropdownOption<string>[]>(() => {
    const allowed = queue === 'sales' ? SALES_ROLES : CALL_CENTER_ROLES;
    return employees
      .filter((e) => allowed.has(e.role_slug))
      .map((e) => ({
        value: String(e.id),
        label: `${e.name} (${e.role})`,
      }));
  }, [employees, queue]);

  const handleQueueChange = (nextQueue: LeadAssignmentQueue) => {
    setQueue(nextQueue);
    const allowed = nextQueue === 'sales' ? SALES_ROLES : CALL_CENTER_ROLES;
    const stillValid = employees.some(
      (e) => String(e.id) === assignedTo && allowed.has(e.role_slug),
    );
    if (!stillValid) setAssignedTo('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    if (!assignedTo) {
      setError('Please select an employee');
      return;
    }
    if (isReassign && reason.trim().length < 3) {
      setError('Reason is required for reassignment');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await leadsApi.assign(lead.id, {
        assigned_to: Number(assignedTo),
        assignment_queue: queue,
        reason: isReassign ? reason.trim() : reason.trim() || undefined,
      });
      onOpenChange(false);
      onSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to assign lead');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isReassign ? 'Reassign Lead' : 'Assign Lead'}</DialogTitle>
          <DialogDescription>
            {lead ? `${lead.lead_code} · ${lead.customer_name}` : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Assignment Queue *</Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleQueueChange('call_center')}
                className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${
                  queue === 'call_center'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-background text-muted-foreground hover:bg-muted'
                }`}
              >
                Call Center
              </button>
              <button
                type="button"
                onClick={() => handleQueueChange('sales')}
                className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${
                  queue === 'sales'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-background text-muted-foreground hover:bg-muted'
                }`}
              >
                Sales
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Assign To *</Label>
            <StaticDropdown
              options={employeeOptions}
              value={assignedTo}
              onChange={(v) => setAssignedTo(typeof v === 'string' ? v : '')}
              placeholder="Select employee"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Reason {isReassign ? '*' : '(optional)'}</Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                isReassign
                  ? 'Required when reassigning lead...'
                  : 'Optional assignment note...'
              }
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
              {submitting ? 'Saving...' : isReassign ? 'Reassign' : 'Assign'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ChangeLeadStatusModal({
  open,
  onOpenChange,
  lead,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lead: {
    id: number;
    lead_code: string;
    customer_name: string;
    status: LeadStatus;
  } | null;
  onSuccess: (message: string) => void;
}) {
  const [status, setStatus] = React.useState<LeadStatus>('interested');
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open && lead) {
      const firstDifferent =
        MANUAL_STATUS_OPTIONS.find((o) => o.value !== lead.status)?.value ?? 'not_interested';
      setStatus(firstDifferent);
      setReason('');
      setError(null);
    }
  }, [open, lead]);

  const requiresReason = (LEAD_REASON_REQUIRED_STATUSES as readonly string[]).includes(status);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    if (requiresReason && (reason.trim().length < 10 || reason.trim().length > 500)) {
      setError('Reason (10–500 characters) is required for terminal statuses');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await leadsApi.changeStatus(lead.id, {
        status,
        reason: reason.trim() || undefined,
      });
      onOpenChange(false);
      onSuccess('Status updated');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update status');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change Lead Status</DialogTitle>
          <DialogDescription>
            {lead ? `${lead.lead_code} · ${lead.customer_name}` : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>New Status *</Label>
            <StaticDropdown
              options={MANUAL_STATUS_OPTIONS.filter((o) => o.value !== lead?.status)}
              value={status}
              onChange={(v) => {
                if (typeof v === 'string') setStatus(v as LeadStatus);
              }}
              placeholder="Select status"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Reason {requiresReason ? '* (10–500 chars)' : '(optional)'}</Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Provide reason for status change..."
              rows={3}
            />
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-foreground" />
            <div>
              This action is audit logged. Booking statuses are managed automatically by the
              booking workflow.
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
              {submitting ? 'Updating...' : 'Change Status'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TransferLeadModal({
  open,
  onOpenChange,
  lead,
  employees,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lead: {
    id: number;
    lead_code: string;
    customer_name: string;
    current_assigned_to_id: number | null;
    current_assigned_to_name: string | null;
  } | null;
  employees: LeadModalEmployeeOption[];
  onSuccess: (message: string) => void;
}) {
  const [toEmployeeId, setToEmployeeId] = React.useState<string>('');
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setToEmployeeId('');
      setReason('');
      setError(null);
    }
  }, [open, lead]);

  const options = React.useMemo<DropdownOption<string>[]>(() => {
    return employees
      .filter((e) => e.id !== lead?.current_assigned_to_id)
      .map((e) => ({
        value: String(e.id),
        label: `${e.name} (${e.role})`,
      }));
  }, [employees, lead]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    if (!toEmployeeId) {
      setError('Please select target employee');
      return;
    }
    if (reason.trim().length < 10 || reason.trim().length > 500) {
      setError('Reason must be between 10 and 500 characters');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await leadsApi.transfer(lead.id, {
        to_employee_id: Number(toEmployeeId),
        reason: reason.trim(),
      });
      onOpenChange(false);
      onSuccess('Lead transferred');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to transfer lead');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Transfer Lead</DialogTitle>
          <DialogDescription>
            {lead
              ? `${lead.lead_code} · ${lead.customer_name}${lead.current_assigned_to_name ? ` (From: ${lead.current_assigned_to_name})` : ''}`
              : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Transfer To *</Label>
            <StaticDropdown
              options={options}
              value={toEmployeeId}
              onChange={(v) => setToEmployeeId(typeof v === 'string' ? v : '')}
              placeholder="Select employee"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Reason * (10–500 chars)</Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this lead is being transferred..."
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
              {submitting ? 'Transferring...' : 'Transfer'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const DUPLICATE_ACTIONS: Array<{ value: LeadDuplicateResolveAction; label: string }> = [
  { value: 'reject', label: 'Reject new lead (original wins)' },
  { value: 'approve', label: 'Approve new lead' },
  { value: 'merge', label: 'Merge into original' },
  { value: 'keep_existing', label: 'Keep existing (close new)' },
];

export function ResolveDuplicateModal({
  open,
  onOpenChange,
  item,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: {
    id: number;
    lead_code: string;
    original_lead_code: string | null;
    customer_name: string;
    customer_mobile: string;
    project_name: string | null;
  } | null;
  onSuccess: (message: string) => void;
}) {
  const [action, setAction] = React.useState<LeadDuplicateResolveAction>('reject');
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setAction('reject');
      setReason('');
      setError(null);
    }
  }, [open, item]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return;
    if (reason.trim().length < 10 || reason.trim().length > 500) {
      setError('Reason must be between 10 and 500 characters');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await leadsApi.resolveDuplicate(item.id, { action, reason: reason.trim() });
      onOpenChange(false);
      onSuccess('Duplicate resolved');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to resolve duplicate');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Resolve Duplicate</DialogTitle>
          <DialogDescription>
            {item
              ? `${item.lead_code}${item.original_lead_code ? ` vs ${item.original_lead_code}` : ''} · ${item.customer_name} (${item.customer_mobile})`
              : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {item?.project_name && (
            <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              Project: <span className="font-medium text-foreground">{item.project_name}</span>
            </div>
          )}

          <div className="space-y-2">
            <Label>Action *</Label>
            <div className="space-y-2">
              {DUPLICATE_ACTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition ${
                    action === opt.value
                      ? 'border-primary bg-primary/10 font-medium text-foreground'
                      : 'border-border bg-background text-muted-foreground hover:bg-muted/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="duplicate-action"
                    value={opt.value}
                    checked={action === opt.value}
                    onChange={() => setAction(opt.value)}
                    className="accent-primary"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Reason * (10–500 chars)</Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Provide reason for duplicate resolution..."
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
              {submitting ? 'Resolving...' : 'Resolve'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
