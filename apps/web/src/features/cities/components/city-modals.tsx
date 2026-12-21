'use client';

import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle, Lock } from 'lucide-react';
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
import { INDIAN_STATES, checkCityActiveData } from '../data/mock-cities-data';
import type { CityAdminUser, CityRecord, CityStatus } from '../types';

interface AddCityModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  states?: Array<{ id: number; name: string; code: string }>;
  unassignedAdmins: CityAdminUser[];
  onSubmit: (input: {
    state_id: number;
    name: string;
    city_admin_id: number | null;
    status: CityStatus;
  }) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
}

export function AddCityModal({
  open,
  onOpenChange,
  states,
  unassignedAdmins,
  onSubmit,
}: AddCityModalProps) {
  const [stateId, setStateId] = React.useState<number | null>(null);
  const [name, setName] = React.useState('');
  const [adminId, setAdminId] = React.useState<number | null>(null);
  const [status, setStatus] = React.useState<CityStatus>('active');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setStateId(null);
      setName('');
      setAdminId(null);
      setStatus('active');
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  const stateOptions: DropdownOption<number>[] = React.useMemo(
    () =>
      (states && states.length > 0 ? states : INDIAN_STATES).map((s) => ({
        value: s.id,
        label: `${s.name} (${s.code})`,
      })),
    [states],
  );

  const adminOptions: DropdownOption<number>[] = React.useMemo(
    () =>
      unassignedAdmins.map((a) => ({
        value: a.id,
        label: `${a.name} (${a.email})`,
      })),
    [unassignedAdmins],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stateId) {
      setError('Please select a state.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await onSubmit({
        state_id: stateId,
        name,
        city_admin_id: adminId,
        status,
      });
      if (!res.ok) {
        setError(res.error ?? 'Failed to create city.');
        return;
      }
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add City</DialogTitle>
          <DialogDescription>
            Create a new operating city. Slug is auto-generated from the city name.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>
              State <span className="text-destructive">*</span>
            </Label>
            <StaticDropdown<number>
              options={stateOptions}
              value={stateId}
              onChange={(val) => {
                setStateId(typeof val === 'number' ? val : null);
                setError(null);
              }}
              placeholder="Select state..."
              searchPlaceholder="Search Indian state..."
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-city-name">
              City Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="add-city-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder="e.g., Jaipur"
              maxLength={100}
            />
          </div>

          <div className="space-y-1.5">
            <Label>City Admin (Optional)</Label>
            {adminOptions.length > 0 ? (
              <StaticDropdown<number>
                options={adminOptions}
                value={adminId}
                onChange={(val) => setAdminId(typeof val === 'number' ? val : null)}
                placeholder="Assign later (unassigned only)"
                searchPlaceholder="Search unassigned admin..."
              />
            ) : (
              <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                No unassigned city_admin.{' '}
                <Link href="/super-admin/users/city-admins" className="font-medium text-primary hover:underline">
                  Create one first
                </Link>
                .
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label>Status</Label>
            <RadioGroup
              value={status}
              onValueChange={(v) => setStatus(v as CityStatus)}
              className="flex items-center gap-6"
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem value="active" id="add-status-active" />
                <Label htmlFor="add-status-active" className="font-normal">
                  Active
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="inactive" id="add-status-inactive" />
                <Label htmlFor="add-status-inactive" className="font-normal">
                  Inactive
                </Label>
              </div>
            </RadioGroup>
          </div>

          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : 'Create City'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface EditCityModalProps {
  city: CityRecord | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (
    cityId: number,
    input: { name: string },
  ) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
}

export function EditCityModal({ city, onOpenChange, onSubmit }: EditCityModalProps) {
  const [name, setName] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (city) {
      setName(city.name);
      setError(null);
    }
  }, [city]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!city) return;
    const res = await onSubmit(city.id, { name });
    if (!res.ok) {
      setError(res.error ?? 'Failed to update city.');
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={Boolean(city)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit City — {city?.name}</DialogTitle>
          <DialogDescription>
            State is locked after creation. Use row actions to change status or admin.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5 text-muted-foreground">
              <Lock className="h-3.5 w-3.5" />
              State (locked)
            </Label>
            <Input
              value={city ? `${city.state.name} (${city.state.code})` : ''}
              disabled
              className="bg-muted/50"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-city-name">
              City Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="edit-city-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              maxLength={100}
            />
          </div>

          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface DeleteCityModalProps {
  city: CityRecord | null;
  onOpenChange: (open: boolean) => void;
  onConfirmDelete: (cityId: number) => void;
}

export function DeleteCityModal({ city, onOpenChange, onConfirmDelete }: DeleteCityModalProps) {
  const check = city ? checkCityActiveData(city) : null;
  const blocked = Boolean(check && !check.can_delete);

  return (
    <Dialog open={Boolean(city)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {blocked ? <AlertTriangle className="h-5 w-5 text-warning" /> : null}
            {blocked ? `Cannot Delete "${city?.name}"` : `Delete "${city?.name}"?`}
          </DialogTitle>
          <DialogDescription>
            {blocked
              ? 'This city has active linked records and cannot be deleted.'
              : 'This city has no active data. It will be hidden from the list and preserved in the database.'}
          </DialogDescription>
        </DialogHeader>

        {blocked && check ? (
          <div className="space-y-2 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm">
            <p className="font-semibold text-foreground">Active data found:</p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground tabular-nums">
              <li>{check.active_data.active_partners} active partners</li>
              <li>{check.active_data.active_builders} active builders</li>
              <li>{check.active_data.active_projects} active projects</li>
            </ul>
            <p className="pt-1 text-xs text-muted-foreground">
              Deactivate or remove these before deleting the city.
            </p>
          </div>
        ) : null}

        <DialogFooter>
          {blocked ? (
            <Button type="button" onClick={() => onOpenChange(false)}>
              Understood
            </Button>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  if (city) onConfirmDelete(city.id);
                  onOpenChange(false);
                }}
              >
                Delete
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface StatusBlockedModalProps {
  city: CityRecord | null;
  onOpenChange: (open: boolean) => void;
}

export function StatusBlockedModal({ city, onOpenChange }: StatusBlockedModalProps) {
  const check = city ? checkCityActiveData(city) : null;

  return (
    <Dialog open={Boolean(city)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-warning" />
            Cannot Deactivate &ldquo;{city?.name}&rdquo;
          </DialogTitle>
          <DialogDescription>
            Active partners, builders, or published projects must be deactivated before changing
            this city to inactive.
          </DialogDescription>
        </DialogHeader>

        {check ? (
          <div className="space-y-2 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm">
            <p className="font-semibold text-foreground">This city has active data:</p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground tabular-nums">
              <li>{check.active_data.active_partners} active partners</li>
              <li>{check.active_data.active_builders} active builders</li>
              <li>{check.active_data.active_projects} active projects</li>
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

interface AssignAdminModalProps {
  city: CityRecord | null;
  currentAdmin: CityAdminUser | null;
  unassignedAdmins: CityAdminUser[];
  onOpenChange: (open: boolean) => void;
  onAssign: (
    cityId: number,
    adminId: number,
  ) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
}

export function AssignAdminModal({
  city,
  currentAdmin,
  unassignedAdmins,
  onOpenChange,
  onAssign,
}: AssignAdminModalProps) {
  const [selectedAdminId, setSelectedAdminId] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (city) {
      setSelectedAdminId(null);
      setError(null);
    }
  }, [city]);

  const adminOptions: DropdownOption<number>[] = React.useMemo(
    () =>
      unassignedAdmins.map((a) => ({
        value: a.id,
        label: `${a.name} (${a.email})`,
      })),
    [unassignedAdmins],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!city || !selectedAdminId) {
      setError('Please select a city admin.');
      return;
    }
    const res = await onAssign(city.id, selectedAdminId);
    if (!res.ok) {
      setError(res.error ?? 'Failed to assign admin.');
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={Boolean(city)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {currentAdmin ? `Reassign Admin — ${city?.name}` : `Assign Admin — ${city?.name}`}
          </DialogTitle>
          <DialogDescription>
            Only unassigned active city_admin users are listed. Reassigning automatically unassigns
            the previous admin.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {currentAdmin ? (
            <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs">
              <p className="text-muted-foreground">Currently assigned</p>
              <p className="mt-0.5 font-semibold text-foreground">{currentAdmin.name}</p>
              <p className="text-muted-foreground">{currentAdmin.email}</p>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label>Select New City Admin</Label>
            {adminOptions.length > 0 ? (
              <StaticDropdown<number>
                options={adminOptions}
                value={selectedAdminId}
                onChange={(val) => {
                  setSelectedAdminId(typeof val === 'number' ? val : null);
                  setError(null);
                }}
                placeholder="Choose unassigned admin..."
                searchPlaceholder="Search admin..."
              />
            ) : (
              <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                No unassigned city_admin.{' '}
                <Link href="/super-admin/users/city-admins" className="font-medium text-primary hover:underline">
                  Create one first
                </Link>
                .
              </p>
            )}
          </div>

          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!selectedAdminId || adminOptions.length === 0}>
              {currentAdmin ? 'Reassign Admin' : 'Assign Admin'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
