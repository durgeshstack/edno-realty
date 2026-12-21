'use client';

import * as React from 'react';
import { AlertTriangle } from 'lucide-react';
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
import type { CommissionRule } from '../types';

interface CloneRuleModalProps {
  rule: CommissionRule | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (input: {
    rule_name: string;
    effective_from: string;
    effective_to: string | null;
  }) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
}

export function CloneRuleModal({
  rule,
  open,
  onOpenChange,
  onConfirm,
}: CloneRuleModalProps): React.JSX.Element {
  const [name, setName] = React.useState('');
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open && rule) {
      setName(`${rule.rule_name} (Copy)`);
      setFrom('2027-01-01');
      setTo('2027-03-31');
      setError(null);
    }
  }, [open, rule]);

  if (!rule) return <></>;

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    const res = await onConfirm({
      rule_name: name,
      effective_from: from,
      effective_to: to || null,
    });
    if (!res.ok) {
      setError(res.error ?? 'Failed to clone rule.');
      return;
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Clone Commission Rule</DialogTitle>
          <DialogDescription>
            Copies slabs and base settings from {rule.rule_code}. Pick non-overlapping effective dates.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="clone-rule-name">New Rule Name *</Label>
            <Input
              id="clone-rule-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="clone-from">Effective From *</Label>
              <Input
                id="clone-from"
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="clone-to">Effective To (Optional)</Label>
              <Input
                id="clone-to"
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Clone Rule</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface DeactivateRuleModalProps {
  rule: CommissionRule | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
}

export function DeactivateRuleModal({
  rule,
  open,
  onOpenChange,
  onConfirm,
}: DeactivateRuleModalProps): React.JSX.Element {
  const [reason, setReason] = React.useState('');

  React.useEffect(() => {
    if (open) setReason('');
  }, [open]);

  if (!rule) return <></>;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Deactivate Commission Rule</DialogTitle>
          <DialogDescription>
            {rule.rule_code} · {rule.rule_name}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {rule.active_bookings_count > 0 ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {rule.active_bookings_count} booking(s) already reference this rule. They will keep their immutable snapshot.
              </span>
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="deactivate-rule-reason">Reason</Label>
            <Input
              id="deactivate-rule-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Q4 rule ended — new rule for Q1"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Rules cannot be hard-deleted. You can reactivate later if dates don&apos;t overlap.
          </p>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              onConfirm(reason);
              onOpenChange(false);
            }}
          >
            Deactivate Rule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
