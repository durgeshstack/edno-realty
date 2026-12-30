'use client';

import * as React from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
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
import { cn, formatProjectName } from '@/lib/utils';
import { MAX_REASON_LENGTH, MIN_REASON_LENGTH, validateProjectReason } from '../data/mock-projects-data';
import type { ArchiveBlockedDetails, ProjectRecord, ProjectStatus, ProjectType } from '../types';

export function ProjectStatusBadge({ status }: { status: ProjectStatus }): React.JSX.Element {
  const styles: Record<ProjectStatus, string> = {
    published: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    pending_approval: 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
    rejected: 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400',
    draft: 'border-slate-500/20 bg-slate-500/10 text-slate-700 dark:text-slate-400',
    archived: 'border-zinc-500/30 bg-zinc-500/15 text-zinc-700 dark:text-zinc-300',
  };
  const labels: Record<ProjectStatus, string> = {
    published: 'Published',
    pending_approval: 'Pending Approval',
    rejected: 'Rejected',
    draft: 'Draft',
    archived: 'Archived',
  };
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium', styles[status])}>
      {labels[status]}
    </span>
  );
}

export function ProjectTypeBadge({ type }: { type: ProjectType }): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize',
        type === 'residential'
          ? 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400'
          : 'border-violet-500/20 bg-violet-500/10 text-violet-700 dark:text-violet-400',
      )}
    >
      {type}
    </span>
  );
}

interface ApproveProjectModalProps {
  project: ProjectRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (options: {
    billing_model: 'commission' | 'lead_sale';
    builder_commission_percent?: number;
    lead_price?: number;
  }) => void;
}

export function ApproveProjectModal({
  project,
  open,
  onOpenChange,
  onConfirm,
}: ApproveProjectModalProps): React.JSX.Element {
  const [billingModel, setBillingModel] = React.useState<'commission' | 'lead_sale'>('commission');
  const [commissionPct, setCommissionPct] = React.useState('');
  const [leadPrice, setLeadPrice] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setBillingModel(project?.billing_model === 'lead_sale' ? 'lead_sale' : 'commission');
      setCommissionPct(
        project?.builder_commission_percent ? String(project.builder_commission_percent) : '',
      );
      setLeadPrice(project?.lead_price ? String(project.lead_price) : '');
      setError(null);
    }
  }, [open, project?.id, project?.billing_model, project?.builder_commission_percent, project?.lead_price]);

  if (!project) return <></>;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Approve &amp; Publish Project</DialogTitle>
          <DialogDescription>
            &ldquo;{formatProjectName(project.name)}&rdquo; · {project.project_code}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">
              Billing Model <span className="text-destructive">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setBillingModel('commission');
                  setError(null);
                }}
                className={cn(
                  'rounded-md border px-3 py-2 text-left text-xs transition-colors',
                  billingModel === 'commission'
                    ? 'border-primary bg-primary/10 font-semibold text-foreground'
                    : 'border-border bg-background text-muted-foreground hover:bg-muted',
                )}
              >
                <div>Commission (%)</div>
                <div className="text-[10px] font-normal text-muted-foreground">
                  Pay on confirmed booking
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBillingModel('lead_sale');
                  setError(null);
                }}
                className={cn(
                  'rounded-md border px-3 py-2 text-left text-xs transition-colors',
                  billingModel === 'lead_sale'
                    ? 'border-primary bg-primary/10 font-semibold text-foreground'
                    : 'border-border bg-background text-muted-foreground hover:bg-muted',
                )}
              >
                <div>Lead Sale (₹)</div>
                <div className="text-[10px] font-normal text-muted-foreground">
                  Pay per qualified lead
                </div>
              </button>
            </div>
          </div>

          {billingModel === 'commission' ? (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Default Builder Commission (%) <span className="text-destructive">*</span>
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max="100"
                value={commissionPct}
                onChange={(e) => {
                  setCommissionPct(e.target.value);
                  setError(null);
                }}
                placeholder="e.g. 3.5"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              <p className="text-[11px] text-muted-foreground">
                Required before publishing so no booking is confirmed without a commission rule.
              </p>
              {error ? <p className="text-[11px] text-destructive">{error}</p> : null}
            </div>
          ) : (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Price per Qualified Lead (₹) <span className="text-destructive">*</span>
              </label>
              <input
                type="number"
                step="1"
                min="1"
                value={leadPrice}
                onChange={(e) => {
                  setLeadPrice(e.target.value);
                  setError(null);
                }}
                placeholder="e.g. 1000"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              <p className="text-[11px] text-muted-foreground">
                Postpaid charge billed each time a Call Center Executive transfers a qualified lead to the Builder. No partner payout or booking commission applies.
              </p>
              {error ? <p className="text-[11px] text-destructive">{error}</p> : null}
            </div>
          )}

          <div className="space-y-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-foreground">
            <p className="font-semibold">Once approved:</p>
            <ul className="space-y-1.5 text-muted-foreground">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                Project will be visible on the customer portal
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                Partners in {project.city.name} can submit leads for this project
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                {billingModel === 'lead_sale'
                  ? 'Qualified leads are sent directly to the Builder'
                  : `Inventory (${project.units.total} units) becomes bookable`}
              </li>
            </ul>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => {
              if (billingModel === 'lead_sale') {
                const parsedLeadPrice = Number(leadPrice);
                if (!leadPrice.trim() || !Number.isFinite(parsedLeadPrice) || parsedLeadPrice <= 0) {
                  setError('Enter a valid price per qualified lead greater than 0.');
                  return;
                }
                onConfirm({ billing_model: 'lead_sale', lead_price: parsedLeadPrice });
                onOpenChange(false);
                return;
              }
              const parsed = Number(commissionPct);
              if (!commissionPct.trim() || !Number.isFinite(parsed) || parsed <= 0 || parsed > 100) {
                setError('Enter a valid commission percentage between 0.01 and 100.');
                return;
              }
              onConfirm({ billing_model: 'commission', builder_commission_percent: parsed });
              onOpenChange(false);
            }}
          >
            Approve &amp; Publish
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface ReasonActionModalProps {
  project: ProjectRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  confirmLabel: string;
  warningText: string;
  placeholder: string;
  destructive?: boolean;
  onConfirm: (
    reason: string,
  ) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
}

export function ReasonActionModal({
  project,
  open,
  onOpenChange,
  title,
  confirmLabel,
  warningText,
  placeholder,
  destructive = false,
  onConfirm,
}: ReasonActionModalProps): React.JSX.Element {
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open]);

  if (!project) return <></>;

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const validationError = validateProjectReason(reason);
    if (validationError) {
      setError(validationError);
      return;
    }
    const res = await onConfirm(reason.trim());
    if (!res.ok) {
      setError(res.error ?? 'Action failed.');
      return;
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            &ldquo;{formatProjectName(project.name)}&rdquo; · {project.project_code}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{warningText}</span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="project-action-reason">Reason * (mandatory)</Label>
            <textarea
              id="project-action-reason"
              rows={4}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder={placeholder}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>
                {MIN_REASON_LENGTH}–{MAX_REASON_LENGTH} characters
              </span>
              <span>{reason.trim().length} / {MAX_REASON_LENGTH}</span>
            </div>
            {error ? <p className="text-xs text-destructive">{error}</p> : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant={destructive ? 'destructive' : 'default'}>
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface ArchiveBlockedModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectName: string;
  details: ArchiveBlockedDetails | null;
}

export function ArchiveBlockedModal({
  open,
  onOpenChange,
  projectName,
  details,
}: ArchiveBlockedModalProps): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            Cannot Archive Project
          </DialogTitle>
          <DialogDescription>
            {projectName} cannot be archived because active bookings exist. Complete or cancel all active bookings first.
          </DialogDescription>
        </DialogHeader>
        {details ? (
          <div className="rounded-lg border border-border bg-muted/30 p-4 text-center">
            <p className="text-2xl font-bold tabular-nums text-foreground">
              {details.active_bookings_count}
            </p>
            <p className="text-xs text-muted-foreground">Active Booking(s)</p>
          </div>
        ) : null}
        <DialogFooter>
          <Button type="button" onClick={() => onOpenChange(false)}>
            Understood
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface SimpleReasonModalProps {
  project: ProjectRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
}

export function UnpublishProjectModal({
  project,
  open,
  onOpenChange,
  onConfirm,
}: SimpleReasonModalProps): React.JSX.Element {
  return (
    <ReasonActionModal
      project={project}
      open={open}
      onOpenChange={onOpenChange}
      title="Unpublish Project"
      confirmLabel="Unpublish"
      warningText="This will hide the project from customers & partners and move it to Draft so the builder can fix and resubmit."
      placeholder="e.g., RERA compliance issue — needs correction before continuing."
      onConfirm={(reason) => {
        onConfirm(reason);
        return { ok: true };
      }}
    />
  );
}

export function ArchiveProjectModal({
  project,
  open,
  onOpenChange,
  onConfirm,
}: SimpleReasonModalProps): React.JSX.Element {
  return (
    <ReasonActionModal
      project={project}
      open={open}
      onOpenChange={onOpenChange}
      title="Archive Project"
      confirmLabel="Archive Permanently"
      warningText="Archive is permanent and cannot be undone. Blocked if active bookings exist."
      placeholder="e.g., RERA expired or project discontinued permanently."
      destructive
      onConfirm={(reason) => {
        onConfirm(reason);
        return { ok: true };
      }}
    />
  );
}
