'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Edit,
  Eye,
  History,
  Lock,
  Power,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { encodeRouteId } from '@/lib/url-id';
import {
  PERMISSION_MODULES,
  STANDARD_ACTIONS,
  calculatePermissionDiff,
  formatISTDateTime,
  formatPermissionKey,
} from '../data/permission-catalog';
import {
  isRoleClonableBySuperAdmin,
  isRoleDeactivatableBySuperAdmin,
  isRoleEditableBySuperAdmin,
  useRolesStore,
} from '../stores/roles-store';
import type { PermissionAction } from '../types';
import { CloneRoleModal, DeleteRoleModal, EditRoleModal } from './role-modals';

interface RoleDetailPageProps {
  roleId: number;
}

export function RoleDetailPage({ roleId }: RoleDetailPageProps) {
  const router = useRouter();
  const roles = useRolesStore((s) => s.roles);
  const auditLogs = useRolesStore((s) => s.auditLogs);
  const loadRoleDetail = useRolesStore((s) => s.loadRoleDetail);
  const updateRoleInfoAsync = useRolesStore((s) => s.updateRoleInfoAsync);
  const updateRolePermissionsAsync = useRolesStore((s) => s.updateRolePermissionsAsync);
  const toggleRoleStatusAsync = useRolesStore((s) => s.toggleRoleStatusAsync);
  const cloneRoleAsync = useRolesStore((s) => s.cloneRoleAsync);
  const deleteRoleAsync = useRolesStore((s) => s.deleteRoleAsync);

  React.useEffect(() => {
    void loadRoleDetail(roleId);
  }, [loadRoleDetail, roleId]);

  const role = roles.find((r) => r.id === roleId);
  const roleLogs = React.useMemo(
    () => auditLogs.filter((l) => l.role_id === roleId),
    [auditLogs, roleId],
  );

  const [draftPermissions, setDraftPermissions] = React.useState<string[]>([]);
  const [editOpen, setEditOpen] = React.useState(false);
  const [cloneOpen, setCloneOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (role) {
      setDraftPermissions(role.permissions);
    }
  }, [role]);

  const showNotice = React.useCallback((msg: string) => {
    setNotice(msg);
    showFeedbackFromNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  }, []);

  if (!role) {
    return (
      <PageContainer className="max-w-4xl space-y-4">
        <Button asChild variant="outline" size="sm" className="gap-1.5">
          <Link href="/super-admin/roles">
            <ArrowLeft className="h-4 w-4" />
            Back to Roles
          </Link>
        </Button>
        <Card className="p-10 text-center">
          <p className="text-base font-semibold text-foreground">Role not found</p>
        </Card>
      </PageContainer>
    );
  }

  const editable = isRoleEditableBySuperAdmin(role);
  const isSuperAdmin = role.slug === 'super_admin';
  const isInternal = role.role_category === 'internal';
  const clonable = isRoleClonableBySuperAdmin(role);
  const deactivatable = isRoleDeactivatableBySuperAdmin(role);

  const draftSet = new Set(draftPermissions);
  const diff = calculatePermissionDiff(role, draftPermissions);
  const hasChanges = diff.added.length > 0 || diff.removed.length > 0;

  const togglePermission = (key: string) => {
    if (!editable) return;
    setDraftPermissions((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const toggleColumnAction = (action: PermissionAction) => {
    if (!editable) return;
    const columnKeys = PERMISSION_MODULES.filter((m) => m.actions.includes(action)).map(
      (m) => `${m.module}.${action}`,
    );
    const allChecked = columnKeys.every((k) => draftSet.has(k));
    if (allChecked) {
      const removeSet = new Set(columnKeys);
      setDraftPermissions((prev) => prev.filter((k) => !removeSet.has(k)));
    } else {
      setDraftPermissions((prev) => Array.from(new Set([...prev, ...columnKeys])));
    }
  };

  const handleClearAll = () => {
    if (!editable) return;
    setDraftPermissions([]);
  };

  const handleSaveClick = () => {
    if (!hasChanges) return;
    if (diff.warnings.length > 0) {
      setConfirmSaveOpen(true);
      return;
    }
    void updateRolePermissionsAsync(role.id, draftPermissions).then((res) => {
      if (res.ok) {
        showNotice("Changes applied. Users' next API call will use new permissions.");
      } else {
        showNotice(res.error ?? 'Failed to save permissions.');
      }
    });
  };

  const handleConfirmSave = () => {
    void updateRolePermissionsAsync(role.id, draftPermissions).then((res) => {
      setConfirmSaveOpen(false);
      if (res.ok) {
        showNotice("Changes applied. Users' next API call will use new permissions.");
      } else {
        showNotice(res.error ?? 'Failed to save permissions.');
      }
    });
  };

  return (
    <PageContainer className="max-w-[1440px] space-y-5">
      <div>
        <Button asChild variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
          <Link href="/super-admin/roles">
            <ArrowLeft className="h-4 w-4" />
            Back to Roles
          </Link>
        </Button>
      </div>

      <PageHeader
        title={`${role.name} (${role.role_category === 'external' ? 'External' : 'Internal'})`}
        description={`${role.is_system ? 'System role' : 'Custom role'} · ${role.users.length} users · ${role.permissions.length} permissions · ${role.description}`}
        className="border-b-0 pb-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {editable ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setEditOpen(true)}
              >
                <Edit className="h-3.5 w-3.5" />
                Edit
              </Button>
            ) : null}
            {clonable ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setCloneOpen(true)}
              >
                <Copy className="h-3.5 w-3.5" />
                Clone
              </Button>
            ) : null}
            {deactivatable ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => {
                  void toggleRoleStatusAsync(role.id, !role.is_active).then((res) => {
                    if (res.ok) showNotice(role.is_active ? 'Role deactivated' : 'Role reactivated');
                    else showNotice(res.error ?? 'Could not update role status');
                  });
                }}
              >
                <Power className="h-3.5 w-3.5" />
                {role.is_active ? 'Deactivate' : 'Activate'}
              </Button>
            ) : null}
            {!role.is_system && editable ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="gap-1.5"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            ) : null}
          </div>
        }
      />

      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-4 py-2.5 text-xs font-medium text-success"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {isSuperAdmin ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-foreground">
          <Lock className="h-4 w-4 shrink-0 text-warning" />
          <span>
            <strong>Super Admin role is locked.</strong> Permissions cannot be modified, cloned,
            deactivated, or deleted.
          </span>
        </div>
      ) : null}

      {isInternal ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-foreground">
          <Eye className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span>
            <strong>View only.</strong> This internal role is managed by City Admin.
          </span>
        </div>
      ) : null}

      {/* Permission Matrix */}
      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <CardTitle>Permission Matrix</CardTitle>
              <CardDescription>
                19 modules × 8 actions (V=View, C=Create, U=Update, D=Delete, A=Approve, As=Assign,
                E=Export, Cfg=Configure)
              </CardDescription>
            </div>
          </div>

          {editable ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => toggleColumnAction('view')}
              >
                Toggle All View
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={handleClearAll}>
                Clear All
              </Button>
            </div>
          ) : null}
        </CardHeader>

        <CardContent className="space-y-4 pt-4">
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b bg-muted/40">
                <tr>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Module
                  </th>
                  {STANDARD_ACTIONS.map((action) => (
                    <th
                      key={action.code}
                      className="px-2.5 py-3 text-center text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                    >
                      {editable ? (
                        <button
                          type="button"
                          onClick={() => toggleColumnAction(action.code)}
                          className="rounded px-1.5 py-0.5 transition-colors hover:bg-muted hover:text-foreground"
                          title={`Toggle all ${action.label}`}
                        >
                          {action.shortLabel}
                        </button>
                      ) : (
                        <span title={action.label}>{action.shortLabel}</span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {PERMISSION_MODULES.map((mod) => (
                  <tr key={mod.module} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5 font-medium text-foreground">{mod.label}</td>
                    {STANDARD_ACTIONS.map((action) => {
                      const supported = mod.actions.includes(action.code);
                      const key = `${mod.module}.${action.code}`;
                      if (!supported) {
                        return (
                          <td
                            key={key}
                            className="bg-muted/20 px-2.5 py-2.5 text-center text-xs text-muted-foreground/40"
                          >
                            —
                          </td>
                        );
                      }
                      const checked = draftSet.has(key);
                      return (
                        <td key={key} className="px-2.5 py-2.5 text-center">
                          <div className="inline-flex items-center justify-center">
                            <Checkbox
                              checked={checked}
                              disabled={!editable}
                              onCheckedChange={() => togglePermission(key)}
                              aria-label={`${mod.label} ${action.label}`}
                            />
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Diff preview before save */}
          {editable && hasChanges ? (
            <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">
                  Changes preview:{' '}
                  <span className="text-success">{diff.added.length} added</span>,{' '}
                  <span className="text-destructive">{diff.removed.length} removed</span>
                </p>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {diff.currentCount} → {diff.newCount} permissions
                </span>
              </div>

              <div className="grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
                {diff.added.map((k) => (
                  <span
                    key={`add-${k}`}
                    className="rounded-md bg-success/10 px-2 py-1 font-medium text-success"
                  >
                    + {formatPermissionKey(k)}
                  </span>
                ))}
                {diff.removed.map((k) => (
                  <span
                    key={`rem-${k}`}
                    className="rounded-md bg-destructive/10 px-2 py-1 font-medium text-destructive"
                  >
                    − {formatPermissionKey(k)}
                  </span>
                ))}
              </div>

              {diff.warnings.length > 0 ? (
                <div className="space-y-1 rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
                  <p className="flex items-center gap-1.5 font-semibold text-warning">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Warnings ({diff.warnings.length})
                  </p>
                  <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
                    {diff.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDraftPermissions(role.permissions)}
                >
                  Cancel
                </Button>
                <Button type="button" size="sm" onClick={handleSaveClick}>
                  Save Changes
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Assigned Users */}
        <Card>
          <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <CardTitle>Assigned Users ({role.users.length})</CardTitle>
              <CardDescription>Active users currently assigned to this role</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-border pt-2">
            {role.users.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No users assigned to this role
              </p>
            ) : (
              role.users.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-foreground">{u.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {u.email} {u.city_name ? `· ${u.city_name}` : ''}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold',
                      u.status === 'active'
                        ? 'bg-success/10 text-success'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {u.status}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Audit Log */}
        <Card>
          <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
              <History className="h-5 w-5" />
            </span>
            <div>
              <CardTitle>Recent Audit Log</CardTitle>
              <CardDescription>Immutable permission and role change history</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-border pt-2">
            {roleLogs.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No audit history yet
              </p>
            ) : (
              roleLogs.map((log) => (
                <div key={log.id} className="space-y-0.5 py-3 text-sm">
                  <p className="font-medium text-foreground">{log.summary}</p>
                  <p className="text-xs tabular-nums text-muted-foreground">
                    {formatISTDateTime(log.timestamp)} · {log.actor}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Warning confirmation modal before saving critical permission removals */}
      <Dialog open={confirmSaveOpen} onOpenChange={setConfirmSaveOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-warning" />
              Confirm Permission Changes
            </DialogTitle>
            <DialogDescription>
              Review these warnings before applying changes to {role.name}.
            </DialogDescription>
          </DialogHeader>
          <ul className="list-disc space-y-1.5 rounded-xl border border-warning/30 bg-warning/10 p-4 pl-8 text-xs text-foreground">
            {diff.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmSaveOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleConfirmSave}>
              Confirm & Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EditRoleModal
        role={editOpen ? role : null}
        onOpenChange={setEditOpen}
        onSubmit={async (id, input) => {
          const res = await updateRoleInfoAsync(id, input);
          if (res.ok) showNotice('Role updated');
          return res;
        }}
      />

      <CloneRoleModal
        sourceRole={cloneOpen ? role : null}
        onOpenChange={setCloneOpen}
        onClone={async (id, input) => {
          const res = await cloneRoleAsync(id, input);
          if (res.ok && res.createdId) {
            showNotice('Role cloned');
            router.push(`/super-admin/roles/${encodeRouteId(res.createdId)}`);
          }
          return res;
        }}
      />

      <DeleteRoleModal
        role={deleteOpen ? role : null}
        onOpenChange={setDeleteOpen}
        onConfirmDelete={(id) => {
          void deleteRoleAsync(id).then((res) => {
            if (res.ok) {
              router.push('/super-admin/roles');
            } else {
              showNotice(res.error ?? 'Could not delete role');
            }
          });
        }}
      />
    </PageContainer>
  );
}
