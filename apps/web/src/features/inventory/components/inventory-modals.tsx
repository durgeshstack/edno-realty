'use client';

import * as React from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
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
import { cn } from '@/lib/utils';
import {
  MAX_REJECT_REASON_LEN,
  MIN_REJECT_REASON_LEN,
  formatCompactINR,
  formatINR,
  validateRejectReason,
} from '../data/mock-inventory-data';
import type {
  BulkVerifyResult,
  ChangeRequestStatus,
  InventoryChangeType,
  UnitChangeRequest,
} from '../types';

export function ChangeTypeBadge({ type }: { type: InventoryChangeType }): React.JSX.Element {
  const styles: Record<InventoryChangeType, string> = {
    price: 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400',
    status: 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
    new_unit: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    removal: 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400',
  };
  const labels: Record<InventoryChangeType, string> = {
    price: 'Price',
    status: 'Status',
    new_unit: 'New Unit',
    removal: 'Removal',
  };
  return (
    <span className={cn('inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium', styles[type])}>
      {labels[type]}
    </span>
  );
}

export function ChangeStatusBadge({ status }: { status: ChangeRequestStatus }): React.JSX.Element {
  const styles: Record<ChangeRequestStatus, string> = {
    pending: 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
    verified: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    rejected: 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400',
    superseded: 'border-slate-500/20 bg-slate-500/10 text-slate-700 dark:text-slate-400',
  };
  const labels: Record<ChangeRequestStatus, string> = {
    pending: 'Pending',
    verified: 'Verified',
    rejected: 'Rejected',
    superseded: 'Superseded',
  };
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium', styles[status])}>
      {labels[status]}
    </span>
  );
}

export function formatChangeDiffSummary(req: UnitChangeRequest): string {
  if (req.change_type === 'price') {
    const oldP = req.old_value?.price ?? 0;
    const newP = req.new_value?.price ?? 0;
    return `${formatCompactINR(oldP)} → ${formatCompactINR(newP)}`;
  }
  if (req.change_type === 'status') {
    return `${req.old_value?.status ?? '—'} → ${req.new_value?.status ?? '—'}`;
  }
  if (req.change_type === 'new_unit') {
    return `— → ${formatCompactINR(req.new_value?.price ?? 0)}`;
  }
  return `${req.old_value?.status ?? 'available'} → Removed`;
}

interface VerifyChangeModalProps {
  request: UnitChangeRequest | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function VerifyChangeModal({
  request,
  open,
  onOpenChange,
  onConfirm,
}: VerifyChangeModalProps): React.JSX.Element {
  if (!request) return <></>;

  const title =
    request.change_type === 'new_unit'
      ? 'Verify New Unit'
      : request.change_type === 'removal'
        ? 'Verify Removal'
        : 'Verify Change';

  const confirmText =
    request.change_type === 'new_unit'
      ? 'Verify & Create Unit'
      : request.change_type === 'removal'
        ? 'Verify & Remove'
        : 'Verify & Apply';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Unit {request.unit_number} · {request.project.name}
          </DialogDescription>
        </DialogHeader>

        {request.change_type === 'removal' ? (
          <div className="space-y-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-foreground">
            <p className="flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Unit {request.unit_number} will be soft-deleted from inventory.
            </p>
            <p className="text-muted-foreground">
              Customer portal: unit hidden · Historical bookings/data preserved in DB.
            </p>
          </div>
        ) : request.change_type === 'new_unit' ? (
          <div className="space-y-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs">
            <p className="font-semibold text-foreground">
              {request.new_value?.unit_number} · {request.new_value?.unit_type} ·{' '}
              {request.new_value?.area_sqft} sqft
            </p>
            <p className="text-muted-foreground">
              Price: {formatINR(request.new_value?.price ?? 0)} · Status:{' '}
              <span className="capitalize">{request.new_value?.status ?? 'available'}</span>
            </p>
            <p className="pt-1 text-emerald-700 dark:text-emerald-400">
              Once verified, this unit will be visible on the customer portal.
            </p>
          </div>
        ) : (
          <div className="space-y-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs">
            <p className="font-semibold text-foreground">{formatChangeDiffSummary(request)}</p>
            <ul className="space-y-1 text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Customer portal will reflect the updated value
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Last verified timestamp updates to now
              </li>
            </ul>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant={request.change_type === 'removal' ? 'destructive' : 'default'}
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            {confirmText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface RejectChangeModalProps {
  request: UnitChangeRequest | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
}

export function RejectChangeModal({
  request,
  open,
  onOpenChange,
  onConfirm,
}: RejectChangeModalProps): React.JSX.Element {
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open]);

  if (!request) return <></>;

  function handleSubmit(e: React.FormEvent): void {
    e.preventDefault();
    const err = validateRejectReason(reason);
    if (err) {
      setError(err);
      return;
    }
    onConfirm(reason.trim());
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Reject Inventory Change</DialogTitle>
          <DialogDescription>
            Unit {request.unit_number} · {formatChangeDiffSummary(request)}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>Builder will see this reason. Customer-facing verified state remains unchanged.</span>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="reject-inv-reason">Reason * (mandatory)</Label>
            <textarea
              id="reject-inv-reason"
              rows={4}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g., Price revision not approved — exceeds approved launch bracket."
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>
                {MIN_REJECT_REASON_LEN}–{MAX_REJECT_REASON_LEN} characters
              </span>
              <span>
                {reason.trim().length} / {MAX_REJECT_REASON_LEN}
              </span>
            </div>
            {error ? <p className="text-xs text-destructive">{error}</p> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive">
              Reject Change
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface BulkVerifyModalProps {
  selectedRequests: UnitChangeRequest[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  result: BulkVerifyResult | null;
  onConfirm: () => void;
}

export function BulkVerifyModal({
  selectedRequests,
  open,
  onOpenChange,
  result,
  onConfirm,
}: BulkVerifyModalProps): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {result ? 'Bulk Verification Summary' : `Bulk Verify (${selectedRequests.length} items)`}
          </DialogTitle>
          <DialogDescription>
            {result
              ? `${result.summary.verified} verified, ${result.summary.failed} failed.`
              : 'Each selected change is verified independently. Booked/sold units will be skipped with an error.'}
          </DialogDescription>
        </DialogHeader>

        {!result ? (
          <>
            <div className="max-h-60 space-y-1.5 overflow-y-auto rounded-lg border border-border bg-muted/20 p-3 text-xs">
              {selectedRequests.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">
                    {r.unit_number} · {r.project.name}
                  </span>
                  <span className="text-muted-foreground">{formatChangeDiffSummary(r)}</span>
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="button" onClick={onConfirm}>
                Verify All ({selectedRequests.length})
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <div className="max-h-64 space-y-3 overflow-y-auto text-xs">
              {result.verified.length > 0 ? (
                <div className="space-y-1 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Verified ({result.verified.length})
                  </p>
                  {result.verified.map((v) => (
                    <div key={v.id} className="flex items-center gap-1.5 text-foreground">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        Unit {v.unit_number} ({v.change_type})
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

              {result.failed.length > 0 ? (
                <div className="space-y-1 rounded-lg border border-rose-500/20 bg-rose-500/5 p-3">
                  <p className="font-semibold text-rose-700 dark:text-rose-400">
                    Failed ({result.failed.length})
                  </p>
                  {result.failed.map((f) => (
                    <div key={f.id} className="flex items-start gap-1.5 text-foreground">
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                      <span>
                        <strong>{f.unit_number}</strong>: {f.message}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
            <DialogFooter>
              <Button type="button" onClick={() => onOpenChange(false)}>
                Done
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
