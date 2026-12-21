'use client';

import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle, Eye, Info, Lock } from 'lucide-react';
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
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import type {
  CityAdminBlockedDetails,
  CityAdminCityRef,
  CityAdminRecord,
  ImpersonationMode,
} from '../types';

type MaybePromise<T> = T | Promise<T>;

interface AddCityAdminModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  unassignedCities: CityAdminCityRef[];
  onSubmit: (input: {
    first_name: string;
    last_name: string;
    email: string;
    mobile: string;
    city_id: number | null;
    invite_expiry_hours: number;
  }) => MaybePromise<{ ok: boolean; error?: string }>;
}

export function AddCityAdminModal({
  open,
  onOpenChange,
  unassignedCities,
  onSubmit,
}: AddCityAdminModalProps) {
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [cityId, setCityId] = React.useState<number | null>(null);
  const [expiryHours, setExpiryHours] = React.useState('48');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setFirstName('');
      setLastName('');
      setEmail('');
      setMobile('');
      setCityId(null);
      setExpiryHours('48');
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  const cityOptions: DropdownOption<number>[] = React.useMemo(
    () =>
      unassignedCities.map((c) => ({
        value: c.id,
        label: `${c.name} (${c.state_code})`,
      })),
    [unassignedCities],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const res = await onSubmit({
      first_name: firstName,
      last_name: lastName,
      email,
      mobile,
      city_id: cityId,
      invite_expiry_hours: Number(expiryHours) || 48,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Failed to create City Admin.');
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add City Admin</DialogTitle>
          <DialogDescription>
            Invite-based onboarding — user sets their own password and mandatory 2FA.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ca-first-name">
                First Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="ca-first-name"
                value={firstName}
                onChange={(e) => {
                  setFirstName(e.target.value);
                  setError(null);
                }}
                placeholder="Rahul"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ca-last-name">Last Name</Label>
              <Input
                id="ca-last-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Sharma"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ca-email">
              Email <span className="text-destructive">*</span>
            </Label>
            <Input
              id="ca-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
              placeholder="rahul@company.com"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ca-mobile">
                Mobile (10 digits) <span className="text-destructive">*</span>
              </Label>
              <Input
                id="ca-mobile"
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                  setError(null);
                }}
                placeholder="9876543210"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ca-expiry">Invite Validity (hrs)</Label>
              <Input
                id="ca-expiry"
                type="number"
                min={24}
                max={168}
                value={expiryHours}
                onChange={(e) => setExpiryHours(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>City (Optional — 1 city only)</Label>
            {cityOptions.length > 0 ? (
              <StaticDropdown<number>
                options={cityOptions}
                value={cityId}
                onChange={(val) => setCityId(typeof val === 'number' ? val : null)}
                placeholder="Unassigned (assign later)"
                searchPlaceholder="Search unassigned city..."
              />
            ) : (
              <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                No unassigned cities.{' '}
                <Link href="/super-admin/cities" className="font-medium text-primary hover:underline">
                  Create a city first
                </Link>
                .
              </p>
            )}
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <span>
              An invite email will be sent to this address. The user will set password + 2FA
              during setup.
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

interface EditCityAdminModalProps {
  record: CityAdminRecord | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (
    userId: number,
    input: { first_name: string; last_name: string; email: string; mobile: string },
  ) => MaybePromise<{ ok: boolean; error?: string }>;
}

export function EditCityAdminModal({ record, onOpenChange, onSubmit }: EditCityAdminModalProps) {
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
      setError(res.error ?? 'Failed to update City Admin.');
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={Boolean(record)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit City Admin</DialogTitle>
          <DialogDescription>
            Editable fields: name, email, and mobile. Role is locked to City Admin.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-ca-first">First Name</Label>
              <Input
                id="edit-ca-first"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-ca-last">Last Name</Label>
              <Input
                id="edit-ca-last"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-ca-email">Email</Label>
            <Input
              id="edit-ca-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-ca-mobile">Mobile</Label>
            <Input
              id="edit-ca-mobile"
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Lock className="h-3 w-3" /> Role (locked)
            </Label>
            <Input value="City Admin" disabled className="bg-muted/50 text-xs" />
          </div>

          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

          <DialogFooter className="pt-2">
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

interface BlockedActionModalProps {
  blocked: { name: string; details: CityAdminBlockedDetails } | null;
  onOpenChange: (open: boolean) => void;
}

export function BlockedActionModal({ blocked, onOpenChange }: BlockedActionModalProps) {
  const isCityAssigned = blocked?.details.reason === 'city_assigned';

  return (
    <Dialog open={Boolean(blocked)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-warning" />
            {isCityAssigned
              ? `Cannot Delete "${blocked?.name}"`
              : `Cannot Deactivate "${blocked?.name}"`}
          </DialogTitle>
          <DialogDescription>
            {isCityAssigned
              ? `This City Admin is currently assigned to ${blocked?.details.city_name}. Unassign the city first.`
              : `Assigned city "${blocked?.details.city_name}" has active data.`}
          </DialogDescription>
        </DialogHeader>

        {!isCityAssigned && blocked ? (
          <div className="space-y-2 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm">
            <p className="font-semibold text-foreground">Active data in {blocked.details.city_name}:</p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground tabular-nums">
              <li>{blocked.details.active_partners ?? 0} active partners</li>
              <li>{blocked.details.active_builders ?? 0} active builders</li>
              <li>{blocked.details.active_projects ?? 0} active projects</li>
            </ul>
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

interface AssignCityModalProps {
  record: CityAdminRecord | null;
  unassignedCities: CityAdminCityRef[];
  onOpenChange: (open: boolean) => void;
  onAssign: (userId: number, cityId: number) => MaybePromise<{ ok: boolean; error?: string }>;
}

export function AssignCityModal({
  record,
  unassignedCities,
  onOpenChange,
  onAssign,
}: AssignCityModalProps) {
  const [cityId, setCityId] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (record) {
      setCityId(null);
      setError(null);
      setSubmitting(false);
    }
  }, [record]);

  const options: DropdownOption<number>[] = React.useMemo(
    () => unassignedCities.map((c) => ({ value: c.id, label: `${c.name} (${c.state_code})` })),
    [unassignedCities],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!record || !cityId) {
      setError('Please select a city.');
      return;
    }
    setSubmitting(true);
    const res = await onAssign(record.id, cityId);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Failed to assign city.');
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={Boolean(record)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {record?.city ? 'Change Assigned City' : 'Assign City'} — {record?.first_name}
          </DialogTitle>
          <DialogDescription>1 City Admin can manage strictly 1 city.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {record?.city ? (
            <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs">
              <p className="text-muted-foreground">Currently assigned</p>
              <p className="mt-0.5 font-semibold text-foreground">
                {record.city.name} ({record.city.state_code})
              </p>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label>Select Unassigned City</Label>
            {options.length > 0 ? (
              <StaticDropdown<number>
                options={options}
                value={cityId}
                onChange={(val) => {
                  setCityId(typeof val === 'number' ? val : null);
                  setError(null);
                }}
                placeholder="Choose city..."
              />
            ) : (
              <p className="text-xs text-muted-foreground">
                No unassigned cities available right now.
              </p>
            )}
          </div>

          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!cityId || submitting}>
              {submitting ? 'Saving...' : 'Save City'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface ImpersonateModalProps {
  record: CityAdminRecord | null;
  onOpenChange: (open: boolean) => void;
  onStart: (
    userId: number,
    password: string,
    mode: ImpersonationMode,
  ) => { ok: boolean; error?: string };
}

export function ImpersonateModal({ record, onOpenChange, onStart }: ImpersonateModalProps) {
  const [mode, setMode] = React.useState<ImpersonationMode>('read_only');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (record) {
      setMode('read_only');
      setPassword('');
      setError(null);
    }
  }, [record]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!record) return;
    const res = onStart(record.id, password, mode);
    if (!res.ok) {
      setError(res.error ?? 'Failed to start impersonation.');
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={Boolean(record)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Eye className="h-5 w-5 text-warning" />
            Impersonate {record?.first_name} {record?.last_name}
          </DialogTitle>
          <DialogDescription>
            All actions during impersonation are audited with both Super Admin and City Admin IDs.
            Session expires automatically in 30 minutes.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs">
            <p className="font-semibold text-foreground">
              {record?.first_name} {record?.last_name} (City Admin
              {record?.city ? `, ${record.city.name}` : ''})
            </p>
            <p className="text-muted-foreground">{record?.email}</p>
          </div>

          <div className="space-y-2">
            <Label>Mode</Label>
            <RadioGroup
              value={mode}
              onValueChange={(v) => setMode(v as ImpersonationMode)}
              className="flex items-center gap-6"
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem value="read_only" id="imp-read-only" />
                <Label htmlFor="imp-read-only" className="font-normal">
                  Read-only (default)
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="full_access" id="imp-full-access" />
                <Label htmlFor="imp-full-access" className="font-normal">
                  Full access
                </Label>
              </div>
            </RadioGroup>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="imp-password">
              Re-enter your password <span className="text-destructive">*</span>
            </Label>
            <Input
              id="imp-password"
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
              placeholder="Enter Super Admin password"
            />
          </div>

          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Start Impersonation</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
