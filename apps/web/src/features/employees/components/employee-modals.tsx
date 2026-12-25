'use client';

import * as React from 'react';
import { AlertTriangle, Eye, Info, LockKeyhole, ShieldAlert } from 'lucide-react';
import type {
  DropdownOption,
  EmployeeCityRef,
  EmployeeDetailRecord,
  EmployeeManagerRef,
  EmployeeRecord,
  EmployeeRoleSlug,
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
import { ApiClientError } from '@/lib/api-client';
import { employeesApi } from '../api/employees-api';

export const EMPLOYEE_ROLE_OPTIONS: DropdownOption<EmployeeRoleSlug>[] = [
  { value: 'call_center_manager', label: 'Call Center Manager' },
  { value: 'call_center_executive', label: 'Call Center Executive' },
  { value: 'sales_manager', label: 'Sales Manager' },
  { value: 'sales_executive', label: 'Sales Executive' },
];

function filterManagersForRole(
  managers: EmployeeManagerRef[],
  role: EmployeeRoleSlug,
): DropdownOption<string>[] {
  const filtered = managers.filter((m) => {
    if (role === 'call_center_executive') return m.role_slug === 'call_center_manager';
    if (role === 'sales_executive') return m.role_slug === 'sales_manager';
    return true;
  });
  return filtered.map((m) => ({
    value: String(m.id),
    label: m.name,
  }));
}

export function AddEmployeeModal({
  open,
  onOpenChange,
  city,
  managers,
  defaultRole = 'sales_executive',
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  city: EmployeeCityRef | null;
  managers: EmployeeManagerRef[];
  defaultRole?: EmployeeRoleSlug;
  onSuccess: (message: string, created?: EmployeeDetailRecord) => void;
}) {
  const [role, setRole] = React.useState<EmployeeRoleSlug>(defaultRole);
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [managerId, setManagerId] = React.useState<string>('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setRole(defaultRole);
      setFirstName('');
      setLastName('');
      setEmail('');
      setMobile('');
      setManagerId('');
      setError(null);
    }
  }, [open, defaultRole]);

  const managerOptions = React.useMemo(
    () => filterManagersForRole(managers, role),
    [managers, role],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await employeesApi.create({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
        mobile: mobile.trim(),
        role,
        manager_id: managerId ? Number(managerId) : null,
        invite_expiry_hours: 48,
      });
      onOpenChange(false);
      onSuccess(`Invite sent to ${res.invite.sent_to}`, res.employee);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create employee');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add Employee</DialogTitle>
          <DialogDescription>
            Create an internal team member in your city via invite email.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Role *</Label>
            <StaticDropdown<EmployeeRoleSlug>
              options={EMPLOYEE_ROLE_OPTIONS}
              value={role}
              onChange={(val) => {
                if (typeof val === 'string') {
                  setRole(val);
                  setManagerId('');
                }
              }}
              clearable={false}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="emp-first-name">First Name *</Label>
              <Input
                id="emp-first-name"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Amit"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-last-name">Last Name</Label>
              <Input
                id="emp-last-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Kumar"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="emp-email">Email *</Label>
            <Input
              id="emp-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="amit@company.com"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="emp-mobile">Mobile (10 digits) *</Label>
            <Input
              id="emp-mobile"
              required
              pattern="\d{10}"
              maxLength={10}
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="9876543210"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Manager (Optional)</Label>
            <StaticDropdown<string>
              options={managerOptions}
              value={managerId || null}
              onChange={(val) => setManagerId(typeof val === 'string' ? val : '')}
              placeholder="Select reporting manager"
              clearable
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
            <span className="text-muted-foreground">City</span>
            <span className="inline-flex items-center gap-1 font-semibold text-foreground">
              <LockKeyhole className="h-3 w-3 text-muted-foreground" />
              {city ? `${city.name} (${city.state_code}) (auto-locked)` : 'Assigned City'}
            </span>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>
              Invite email will be sent to this address. Employee will set their password during
              setup.
            </span>
          </div>

          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Sending...' : 'Send Invite'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EditEmployeeModal({
  employee,
  managers,
  onOpenChange,
  onSuccess,
}: {
  employee: EmployeeRecord | null;
  managers: EmployeeManagerRef[];
  onOpenChange: (open: boolean) => void;
  onSuccess: (message: string, updated?: EmployeeDetailRecord) => void;
}) {
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [managerId, setManagerId] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (employee) {
      setFirstName(employee.first_name);
      setLastName(employee.last_name);
      setEmail(employee.email);
      setMobile(employee.mobile);
      setManagerId(employee.manager ? String(employee.manager.id) : '');
      setError(null);
    }
  }, [employee]);

  const managerOptions = React.useMemo(
    () => (employee ? filterManagersForRole(managers, employee.role.slug) : []),
    [managers, employee],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await employeesApi.update(employee.id, {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
        mobile: mobile.trim(),
        manager_id: managerId ? Number(managerId) : null,
      });
      onOpenChange(false);
      onSuccess(`Updated ${firstName.trim()}`, updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update employee');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={Boolean(employee)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Employee</DialogTitle>
          <DialogDescription>
            Role ({employee?.role.name}) and City ({employee?.city.name}) are locked.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-first-name">First Name *</Label>
              <Input
                id="edit-first-name"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-last-name">Last Name</Label>
              <Input
                id="edit-last-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-email">Email *</Label>
            <Input
              id="edit-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-mobile">Mobile *</Label>
            <Input
              id="edit-mobile"
              required
              pattern="\d{10}"
              maxLength={10}
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Manager (Optional)</Label>
            <StaticDropdown<string>
              options={managerOptions}
              value={managerId || null}
              onChange={(val) => setManagerId(typeof val === 'string' ? val : '')}
              placeholder="Select reporting manager"
              clearable
            />
          </div>

          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteEmployeeModal({
  employee,
  onOpenChange,
  onSuccess,
}: {
  employee: EmployeeRecord | null;
  onOpenChange: (open: boolean) => void;
  onSuccess: (message: string) => void;
}) {
  const [submitting, setSubmitting] = React.useState(false);
  const [blockError, setBlockError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setBlockError(null);
  }, [employee]);

  const handleDelete = async () => {
    if (!employee) return;
    setSubmitting(true);
    setBlockError(null);
    try {
      await employeesApi.softDelete(employee.id);
      onOpenChange(false);
      onSuccess(`Deleted ${employee.first_name} ${employee.last_name}`.trim());
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        setBlockError(err.message);
      } else {
        setBlockError(err instanceof Error ? err.message : 'Failed to delete employee');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={Boolean(employee)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <ShieldAlert className="h-5 w-5" />
            Delete Employee
          </DialogTitle>
          <DialogDescription>
            Soft delete {employee?.first_name} {employee?.last_name} ({employee?.employee_code}).
            Deletion is blocked if the employee has active leads or bookings.
          </DialogDescription>
        </DialogHeader>

        {blockError ? (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{blockError}</span>
          </div>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" variant="destructive" onClick={handleDelete} disabled={submitting}>
            {submitting ? 'Deleting...' : 'Delete Employee'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ImpersonateEmployeeModal({
  employee,
  onOpenChange,
  onSuccess,
}: {
  employee: EmployeeRecord | null;
  onOpenChange: (open: boolean) => void;
  onSuccess: (message: string) => void;
}) {
  const [password, setPassword] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setPassword('');
    setError(null);
  }, [employee]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) return;
    setSubmitting(true);
    setError(null);
    try {
      const session = await employeesApi.startImpersonation(employee.id, password);
      onOpenChange(false);
      onSuccess(
        `Impersonating ${session.target_name} (${session.target_role_name}) — Read-only (30 min max)`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start impersonation');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={Boolean(employee)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Eye className="h-5 w-5 text-primary" />
            Impersonate {employee?.first_name} {employee?.last_name}
          </DialogTitle>
          <DialogDescription>
            Re-enter your password to start a read-only impersonation session (max 30 min). All
            actions are audited with both user IDs.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="imp-password">Your Password *</Label>
            <Input
              id="imp-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
            />
          </div>

          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Starting...' : 'Start Impersonation'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
