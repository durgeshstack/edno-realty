'use client';

import * as React from 'react';
import { AlertTriangle, Lock } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import type { RoleRecord } from '../types';

type MaybePromise<T> = T | Promise<T>;

interface AddRoleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingRoles: RoleRecord[];
  onSubmit: (input: {
    name: string;
    description: string;
    copyFromRoleId: number | null;
  }) => MaybePromise<{ ok: boolean; error?: string; createdId?: number }>;
}

export function AddRoleModal({
  open,
  onOpenChange,
  existingRoles,
  onSubmit,
}: AddRoleModalProps) {
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [copyEnabled, setCopyEnabled] = React.useState(false);
  const [copyFromRoleId, setCopyFromRoleId] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setName('');
      setDescription('');
      setCopyEnabled(false);
      setCopyFromRoleId(null);
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  const roleOptions: DropdownOption<number>[] = React.useMemo(
    () =>
      existingRoles
        .filter((r) => r.role_category === 'external' && r.slug !== 'super_admin')
        .map((r) => ({
          value: r.id,
          label: `${r.name} (${r.permissions.length} perms)`,
        })),
    [existingRoles],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const res = await onSubmit({
      name,
      description,
      copyFromRoleId: copyEnabled ? copyFromRoleId : null,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Failed to create role.');
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add New Role</DialogTitle>
          <DialogDescription>
            Create a custom external role. Configure detailed permissions after creation.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="add-role-name">
              Role Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="add-role-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder="e.g., Regional Finance Lead"
              maxLength={50}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-role-desc">Description</Label>
            <Textarea
              id="add-role-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief responsibility summary..."
              rows={3}
              maxLength={500}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5 text-muted-foreground">
              <Lock className="h-3.5 w-3.5" />
              Category (fixed)
            </Label>
            <Input value="External" disabled className="bg-muted/50" />
          </div>

          <div className="space-y-2.5 rounded-xl border border-border bg-muted/20 p-3">
            <div className="flex items-center gap-2">
              <Checkbox
                id="copy-permissions"
                checked={copyEnabled}
                onCheckedChange={(checked) => setCopyEnabled(Boolean(checked))}
              />
              <Label htmlFor="copy-permissions" className="text-xs font-medium">
                Copy initial permissions from existing role
              </Label>
            </div>
            {copyEnabled ? (
              <StaticDropdown<number>
                options={roleOptions}
                value={copyFromRoleId}
                onChange={(val) => setCopyFromRoleId(typeof val === 'number' ? val : null)}
                placeholder="Select source role..."
                searchPlaceholder="Search role..."
              />
            ) : null}
          </div>

          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Creating...' : 'Create Role'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface EditRoleModalProps {
  role: RoleRecord | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (
    roleId: number,
    input: { name: string; description: string },
  ) => MaybePromise<{ ok: boolean; error?: string }>;
}

export function EditRoleModal({ role, onOpenChange, onSubmit }: EditRoleModalProps) {
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (role) {
      setName(role.name);
      setDescription(role.description);
      setError(null);
      setSubmitting(false);
    }
  }, [role]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!role) return;
    setSubmitting(true);
    const res = await onSubmit(role.id, { name, description });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Failed to update role.');
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={Boolean(role)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Role — {role?.name}</DialogTitle>
          <DialogDescription>
            Category, slug, and type are locked after creation.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="edit-role-name">
              Role Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="edit-role-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              maxLength={50}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-role-desc">Description</Label>
            <Textarea
              id="edit-role-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={500}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Category (locked)</Label>
              <Input value="External" disabled className="bg-muted/50 text-xs" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Type (locked)</Label>
              <Input
                value={role?.is_system ? 'System' : 'Custom'}
                disabled
                className="bg-muted/50 text-xs"
              />
            </div>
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

interface CloneRoleModalProps {
  sourceRole: RoleRecord | null;
  onOpenChange: (open: boolean) => void;
  onClone: (
    sourceRoleId: number,
    input: { name: string; description: string },
  ) => MaybePromise<{ ok: boolean; error?: string; createdId?: number }>;
}

export function CloneRoleModal({ sourceRole, onOpenChange, onClone }: CloneRoleModalProps) {
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (sourceRole) {
      setName(`${sourceRole.name} Copy`);
      setDescription(`Cloned from ${sourceRole.name}`);
      setError(null);
      setSubmitting(false);
    }
  }, [sourceRole]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceRole) return;
    setSubmitting(true);
    const res = await onClone(sourceRole.id, { name, description });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Failed to clone role.');
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={Boolean(sourceRole)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Clone Role — {sourceRole?.name}</DialogTitle>
          <DialogDescription>
            Creates a new custom external role with the same permissions (
            {sourceRole?.permissions.length ?? 0} permissions).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="clone-role-name">
              New Role Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="clone-role-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              maxLength={50}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="clone-role-desc">Description</Label>
            <Textarea
              id="clone-role-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={500}
            />
          </div>

          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Cloning...' : 'Clone Role'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface DeleteRoleModalProps {
  role: RoleRecord | null;
  onOpenChange: (open: boolean) => void;
  onConfirmDelete: (roleId: number) => void;
}

export function DeleteRoleModal({ role, onOpenChange, onConfirmDelete }: DeleteRoleModalProps) {
  const blocked = Boolean(role && (role.users.length > 0 || role.is_system));

  return (
    <Dialog open={Boolean(role)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {blocked ? <AlertTriangle className="h-5 w-5 text-warning" /> : null}
            {blocked ? `Cannot Delete "${role?.name}"` : `Delete "${role?.name}"?`}
          </DialogTitle>
          <DialogDescription>
            {role?.is_system
              ? 'System roles cannot be deleted.'
              : blocked
                ? `This role has ${role?.users.length ?? 0} assigned user(s). Reassign them before deleting.`
                : 'This role has no assigned users. It will be permanently deleted.'}
          </DialogDescription>
        </DialogHeader>

        {role && !role.is_system && role.users.length > 0 ? (
          <div className="space-y-2 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm">
            <p className="font-semibold text-foreground">Assigned users:</p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              {role.users.map((u) => (
                <li key={u.id}>
                  {u.name} ({u.email})
                </li>
              ))}
            </ul>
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
                  if (role) onConfirmDelete(role.id);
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
