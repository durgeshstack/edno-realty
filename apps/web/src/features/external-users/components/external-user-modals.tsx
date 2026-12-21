'use client';

import * as React from 'react';
import { Info, Lock } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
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
import { formatRoleLabel } from '../data/mock-external-users-data';
import type { ExternalUserRecord, ExternalUserRole } from '../types';

const ROLE_OPTIONS: DropdownOption<ExternalUserRole>[] = [
  { value: 'accountant', label: 'Accountant (2FA mandatory)' },
  { value: 'marketing', label: 'Marketing (2FA optional)' },
];

type MaybePromise<T> = T | Promise<T>;

interface AddExternalUserModalProps {
  open: boolean;
  defaultRole: ExternalUserRole;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: {
    first_name: string;
    last_name: string;
    email: string;
    mobile: string;
    role: ExternalUserRole;
    invite_expiry_hours: number;
  }) => MaybePromise<{ ok: boolean; error?: string }>;
}

export function AddExternalUserModal({
  open,
  defaultRole,
  onOpenChange,
  onSubmit,
}: AddExternalUserModalProps) {
  const [role, setRole] = React.useState<ExternalUserRole>(defaultRole);
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [expiryHours, setExpiryHours] = React.useState('48');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setRole(defaultRole);
      setFirstName('');
      setLastName('');
      setEmail('');
      setMobile('');
      setExpiryHours('48');
      setError(null);
      setSubmitting(false);
    }
  }, [open, defaultRole]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const res = await onSubmit({
      first_name: firstName,
      last_name: lastName,
      email,
      mobile,
      role,
      invite_expiry_hours: Number(expiryHours) || 48,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Failed to send invite.');
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add External User</DialogTitle>
          <DialogDescription>
            Central role (no city assignment). Only Accountant and Marketing are in Phase 1.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <Label>
              Role <span className="text-destructive">*</span>
            </Label>
            <StaticDropdown<ExternalUserRole>
              options={ROLE_OPTIONS}
              value={role}
              onChange={(val) => {
                if (val === 'accountant' || val === 'marketing') {
                  setRole(val);
                }
              }}
              searchable={false}
              clearable={false}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ext-first">
                First Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="ext-first"
                value={firstName}
                onChange={(e) => {
                  setFirstName(e.target.value);
                  setError(null);
                }}
                placeholder="Rajesh"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ext-last">Last Name</Label>
              <Input
                id="ext-last"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Kumar"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ext-email">
              Email <span className="text-destructive">*</span>
            </Label>
            <Input
              id="ext-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
              placeholder="rajesh@ednorealty.com"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ext-mobile">
                Mobile (10 digits) <span className="text-destructive">*</span>
              </Label>
              <Input
                id="ext-mobile"
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                  setError(null);
                }}
                placeholder="9876543210"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ext-expiry">Invite Validity (hrs)</Label>
              <Input
                id="ext-expiry"
                type="number"
                min={24}
                max={168}
                value={expiryHours}
                onChange={(e) => setExpiryHours(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <span>
              {role === 'accountant'
                ? 'An invite email will be sent. Accountant must complete mandatory 2FA setup.'
                : 'An invite email will be sent. Marketing users may optionally skip 2FA and enable it later from profile.'}
            </span>
          </div>

          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Sending...' : 'Send Invite'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface EditExternalUserModalProps {
  record: ExternalUserRecord | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (
    userId: number,
    input: { first_name: string; last_name: string; email: string; mobile: string },
  ) => MaybePromise<{ ok: boolean; error?: string }>;
}

export function EditExternalUserModal({
  record,
  onOpenChange,
  onSubmit,
}: EditExternalUserModalProps) {
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (record) {
      setFirstName(record.first_name);
      setLastName(record.last_name);
      setEmail(record.email);
      setMobile(record.mobile);
      setError(null);
      setSubmitting(false);
    }
  }, [record]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!record) return;
    setSubmitting(true);
    const res = await onSubmit(record.id, {
      first_name: firstName,
      last_name: lastName,
      email,
      mobile,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Failed to update user.');
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={Boolean(record)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit External User</DialogTitle>
          <DialogDescription>
            Editable fields: name, email, and mobile. Role is locked.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Lock className="h-3 w-3" /> Role (locked)
            </Label>
            <Input
              value={record ? formatRoleLabel(record.role) : ''}
              disabled
              className="bg-muted/50 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-ext-first">First Name</Label>
              <Input
                id="edit-ext-first"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-ext-last">Last Name</Label>
              <Input
                id="edit-ext-last"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-ext-email">Email</Label>
            <Input
              id="edit-ext-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-ext-mobile">Mobile</Label>
            <Input
              id="edit-ext-mobile"
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
            />
          </div>

          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Saving...' : 'Save Changes'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
