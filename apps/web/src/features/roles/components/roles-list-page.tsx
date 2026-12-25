'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Copy,
  Edit,
  Eye,
  Lock,
  MoreVertical,
  Plus,
  Power,
  Shield,
  Trash2,
} from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { SearchInput } from '@/components/common/search-input';
import { LoadingState } from '@/components/common/states';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { encodeRouteId } from '@/lib/url-id';
import {
  isRoleClonableBySuperAdmin,
  isRoleDeactivatableBySuperAdmin,
  isRoleDeletableBySuperAdmin,
  isRoleEditableBySuperAdmin,
  useRolesStore,
} from '../stores/roles-store';
import type { RoleRecord } from '../types';
import { AddRoleModal, CloneRoleModal, DeleteRoleModal, EditRoleModal } from './role-modals';

const CATEGORY_OPTIONS: DropdownOption<string>[] = [
  { value: 'external', label: 'External' },
  { value: 'internal', label: 'Internal' },
];

const TYPE_OPTIONS: DropdownOption<string>[] = [
  { value: 'system', label: 'System' },
  { value: 'custom', label: 'Custom' },
];

export function RolesListPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const roles = useRolesStore((s) => s.roles);
  const isLoading = useRolesStore((s) => s.isLoading);
  const loadError = useRolesStore((s) => s.error);
  const isUnauthorized = useRolesStore((s) => s.isUnauthorized);
  const loadRoles = useRolesStore((s) => s.loadRoles);
  const createRoleAsync = useRolesStore((s) => s.createRoleAsync);
  const updateRoleInfoAsync = useRolesStore((s) => s.updateRoleInfoAsync);
  const toggleRoleStatusAsync = useRolesStore((s) => s.toggleRoleStatusAsync);
  const cloneRoleAsync = useRolesStore((s) => s.cloneRoleAsync);
  const deleteRoleAsync = useRolesStore((s) => s.deleteRoleAsync);

  React.useEffect(() => {
    void loadRoles(true);
  }, [loadRoles]);

  const search = searchParams.get('search') ?? '';
  const categoryFilter = searchParams.get('category');
  const typeFilter = searchParams.get('type');

  const [addOpen, setAddOpen] = React.useState(false);
  const [editRole, setEditRole] = React.useState<RoleRecord | null>(null);
  const [cloneSourceRole, setCloneSourceRole] = React.useState<RoleRecord | null>(null);
  const [deleteTargetRole, setDeleteTargetRole] = React.useState<RoleRecord | null>(null);
  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = React.useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setNotice({ type, message });
    showFeedbackFromNotice(message, type);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setNotice(null), 3200);
  }, []);

  React.useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const setParams = React.useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      Object.entries(updates).forEach(([k, v]) => {
        if (!v) next.delete(k);
        else next.set(k, v);
      });
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const filteredRoles = React.useMemo(() => {
    const term = search.trim().toLowerCase();
    return roles.filter((role) => {
      if (
        term &&
        !role.name.toLowerCase().includes(term) &&
        !role.description.toLowerCase().includes(term)
      ) {
        return false;
      }
      if (categoryFilter && role.role_category !== categoryFilter) return false;
      if (typeFilter === 'system' && !role.is_system) return false;
      if (typeFilter === 'custom' && role.is_system) return false;
      return true;
    });
  }, [roles, search, categoryFilter, typeFilter]);

  const externalRoles = filteredRoles.filter((r) => r.role_category === 'external');
  const internalRoles = filteredRoles.filter((r) => r.role_category === 'internal');
  const hasFilters = Boolean(search || categoryFilter || typeFilter);

  const renderRoleTable = (items: RoleRecord[], isInternalSection: boolean) => (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="border-b bg-muted/40">
          <tr>
            <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Name
            </th>
            <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Type
            </th>
            <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Users
            </th>
            <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Permissions
            </th>
            <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Status
            </th>
            <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((role) => {
            const isLocked = role.slug === 'super_admin';
            const editable = isRoleEditableBySuperAdmin(role);
            const clonable = isRoleClonableBySuperAdmin(role);
            const deactivatable = isRoleDeactivatableBySuperAdmin(role);
            const deletable = isRoleDeletableBySuperAdmin(role);

            return (
              <tr key={role.id} className="transition-colors hover:bg-muted/30">
                <td className="px-4 py-3">
                  <div className="flex flex-col">
                    <Link
                      href={`/super-admin/roles/${encodeRouteId(role.id)}`}
                      className="inline-flex w-fit items-center gap-1.5 font-semibold text-foreground hover:text-primary hover:underline"
                    >
                      <span>{role.name}</span>
                      {isLocked ? (
                        <Lock
                          className="h-3.5 w-3.5 text-muted-foreground"
                          aria-label="Locked role"
                        />
                      ) : null}
                    </Link>
                    <span className="max-w-md truncate text-xs text-muted-foreground">
                      {role.description}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
                      role.is_system
                        ? 'bg-muted text-foreground'
                        : 'bg-primary/10 text-primary',
                    )}
                  >
                    {role.is_system ? 'System' : 'Custom'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{role.users.length}</td>
                <td className="px-4 py-3 text-right font-medium tabular-nums">
                  {role.permissions.length}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                      role.is_active
                        ? 'bg-success/10 text-success'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        role.is_active ? 'bg-success' : 'bg-muted-foreground',
                      )}
                    />
                    {role.is_active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  {isLocked || isInternalSection ? (
                    <Button asChild variant="ghost" size="icon" className="h-8 w-8">
                      <Link
                        href={`/super-admin/roles/${encodeRouteId(role.id)}`}
                        aria-label={`View ${role.name}`}
                      >
                        <Eye className="h-4 w-4" />
                      </Link>
                    </Button>
                  ) : (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={`Actions for ${role.name}`}
                        >
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuItem asChild>
                          <Link href={`/super-admin/roles/${encodeRouteId(role.id)}`}>
                            <Eye className="mr-2 h-4 w-4" />
                            View / Permissions
                          </Link>
                        </DropdownMenuItem>
                        {editable ? (
                          <DropdownMenuItem onClick={() => setEditRole(role)}>
                            <Edit className="mr-2 h-4 w-4" />
                            Edit Info
                          </DropdownMenuItem>
                        ) : null}
                        {clonable ? (
                          <DropdownMenuItem onClick={() => setCloneSourceRole(role)}>
                            <Copy className="mr-2 h-4 w-4" />
                            Clone Role
                          </DropdownMenuItem>
                        ) : null}
                        {deactivatable ? (
                          <DropdownMenuItem
                            onClick={() => {
                              void toggleRoleStatusAsync(role.id, !role.is_active).then((res) => {
                                if (res.ok) {
                                  showNotice(
                                    role.is_active ? 'Role deactivated' : 'Role reactivated',
                                  );
                                } else {
                                  showNotice(res.error ?? 'Could not update status', 'error');
                                }
                              });
                            }}
                          >
                            <Power className="mr-2 h-4 w-4" />
                            {role.is_active ? 'Deactivate' : 'Activate'}
                          </DropdownMenuItem>
                        ) : null}
                        {!role.is_system ? (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => setDeleteTargetRole(role)}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              {deletable ? 'Delete' : 'Delete (Blocked)'}
                            </DropdownMenuItem>
                          </>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <PageContainer className="max-w-[1440px] space-y-5">
      <PageHeader
        title="Roles & Permissions"
        description="Manage external roles and permission matrices. Internal roles are view-only for Super Admin (managed by City Admin)."
        className="border-b-0 pb-0"
        actions={
          <Button type="button" size="sm" className="gap-1.5" onClick={() => setAddOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add Role
          </Button>
        }
      />

      {loadError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs font-medium text-destructive"
        >
          <span>{loadError}</span>
          {isUnauthorized ? (
            <Link href="/login" className="underline">
              Sign in
            </Link>
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={() => void loadRoles(true)}>
              Retry
            </Button>
          )}
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className={cn(
            'flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium',
            notice.type === 'success'
              ? 'border-success/30 bg-success/10 text-success'
              : 'border-destructive/30 bg-destructive/10 text-destructive',
          )}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice.message}</span>
        </div>
      ) : null}

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex-1 sm:max-w-xs">
            <SearchInput
              value={search}
              onChange={(val) => setParams({ search: val || null })}
              placeholder="Search role name..."
            />
          </div>
          <div className="grid flex-1 grid-cols-2 gap-2.5 sm:max-w-md">
            <StaticDropdown
              options={CATEGORY_OPTIONS}
              value={categoryFilter}
              onChange={(val) => setParams({ category: typeof val === 'string' ? val : null })}
              placeholder="All Categories"
              searchable={false}
            />
            <StaticDropdown
              options={TYPE_OPTIONS}
              value={typeFilter}
              onChange={(val) => setParams({ type: typeof val === 'string' ? val : null })}
              placeholder="All Types"
              searchable={false}
            />
          </div>
          {hasFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setParams({ search: null, category: null, type: null })}
              className="text-xs text-muted-foreground"
            >
              Clear Filters
            </Button>
          ) : null}
        </div>
      </Card>

      {isLoading && roles.length === 0 ? (
        <LoadingState label="Loading roles..." />
      ) : filteredRoles.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-base font-semibold text-foreground">No roles found matching filters</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => setParams({ search: null, category: null, type: null })}
          >
            Clear Filters
          </Button>
        </Card>
      ) : (
        <div className="space-y-5">
          {/* External Roles */}
          {externalRoles.length > 0 ? (
            <Card>
              <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-muted/60">
                  <Shield className="h-4 w-4" />
                </span>
                <div>
                  <CardTitle>External Roles ({externalRoles.length})</CardTitle>
                  <CardDescription>
                    Super Admin domain — Super Admin role itself is locked
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="pt-4">{renderRoleTable(externalRoles, false)}</CardContent>
            </Card>
          ) : null}

          {/* Internal Roles (view-only) */}
          {internalRoles.length > 0 ? (
            <Card>
              <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-muted/60">
                  <Eye className="h-4 w-4 text-muted-foreground" />
                </span>
                <div>
                  <CardTitle>Internal Roles ({internalRoles.length}) — View Only</CardTitle>
                  <CardDescription>
                    Managed by City Admin. Super Admin has read-only visibility.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="pt-4">{renderRoleTable(internalRoles, true)}</CardContent>
            </Card>
          ) : null}
        </div>
      )}

      {/* Modals */}
      <AddRoleModal
        open={addOpen}
        onOpenChange={setAddOpen}
        existingRoles={roles}
        onSubmit={async (input) => {
          const res = await createRoleAsync(input);
          if (res.ok && res.createdId) {
            showNotice('Role created');
            router.push(`/super-admin/roles/${encodeRouteId(res.createdId)}`);
          }
          return res;
        }}
      />

      <EditRoleModal
        role={editRole}
        onOpenChange={(open) => {
          if (!open) setEditRole(null);
        }}
        onSubmit={async (roleId, input) => {
          const res = await updateRoleInfoAsync(roleId, input);
          if (res.ok) showNotice('Role updated');
          return res;
        }}
      />

      <CloneRoleModal
        sourceRole={cloneSourceRole}
        onOpenChange={(open) => {
          if (!open) setCloneSourceRole(null);
        }}
        onClone={async (sourceRoleId, input) => {
          const res = await cloneRoleAsync(sourceRoleId, input);
          if (res.ok && res.createdId) {
            showNotice('Role cloned');
            router.push(`/super-admin/roles/${encodeRouteId(res.createdId)}`);
          }
          return res;
        }}
      />

      <DeleteRoleModal
        role={deleteTargetRole}
        onOpenChange={(open) => {
          if (!open) setDeleteTargetRole(null);
        }}
        onConfirmDelete={(roleId) => {
          void deleteRoleAsync(roleId).then((res) => {
            if (res.ok) showNotice('Role deleted');
            else showNotice(res.error ?? 'Could not delete role', 'error');
          });
        }}
      />
    </PageContainer>
  );
}
