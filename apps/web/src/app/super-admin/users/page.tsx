'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Pencil,
  RefreshCw,
  Search,
  UserPlus,
} from 'lucide-react';
import type { ApiSuccessResponse, CallCenterSystemRoleSlug } from '@real-estate/shared';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { feedbackModal } from '@/components/common/feedback-modal';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  CallCenterUserModal,
  type EditableCallCenterUser,
} from './call-center-user-modal';

interface UnifiedUserRow {
  id: number;
  employee_code: string;
  name: string;
  email: string;
  mobile: string;
  role_slug: string;
  role_name: string;
  city: { id: number; name: string } | null;
  cities?: Array<{ id: number; name: string }>;
  manager?: { id: number; name: string } | null;
  status: string;
  last_login_at: string | null;
  is_deleted: boolean;
}

interface UnifiedUsersResponse {
  data: UnifiedUserRow[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

function fmtRelative(iso: string | null): string {
  if (!iso) return 'Never';
  const ms = Date.now() - Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function csvEscape(v: string | number | null | undefined): string {
  return `"${String(v ?? '').replace(/"/g, '""')}"`;
}

function getDetailHref(row: UnifiedUserRow): string | null {
  if (row.role_slug === 'city_admin') return `/super-admin/users/city-admins/${row.id}`;
  if (row.role_slug === 'accountant' || row.role_slug === 'marketing') {
    return `/super-admin/users/external/${row.id}`;
  }
  return null;
}

export default function SuperAdminUsersPage() {
  const qc = useQueryClient();
  const [searchInput, setSearchInput] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [role, setRole] = React.useState('all');
  const [cityId, setCityId] = React.useState('all');
  const [status, setStatus] = React.useState('all');
  const [showDeleted, setShowDeleted] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const [busyId, setBusyId] = React.useState<number | null>(null);
  const [ccModalOpen, setCcModalOpen] = React.useState(false);
  const [editingCcUser, setEditingCcUser] = React.useState<EditableCallCenterUser | null>(null);

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const filtersQuery = useQuery({
    queryKey: ['sa-users', 'filters'],
    staleTime: 5 * 60 * 1000,
    queryFn: async () =>
      (
        await apiClient.get<
          ApiSuccessResponse<{
            roles: Array<{ value: string; label: string }>;
            cities: Array<{ id: number; name: string }>;
          }>
        >('/super-admin/users/filters')
      ).data,
  });

  const listQuery = useQuery({
    queryKey: ['sa-users', 'list', search, role, cityId, status, showDeleted, page],
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccessResponse<UnifiedUsersResponse>>('/super-admin/users', {
          params: {
            search: search || undefined,
            role,
            city_id: cityId !== 'all' ? Number(cityId) : undefined,
            status,
            show_deleted: showDeleted ? 'true' : 'false',
            page,
            limit: 20,
          },
        })
      ).data,
  });

  const rows = listQuery.data?.data ?? [];
  const pg = listQuery.data?.pagination;

  const handleStatusToggle = async (row: UnifiedUserRow, nextStatus: 'active' | 'inactive') => {
    setBusyId(row.id);
    try {
      await apiClient.patch(`/super-admin/users/${row.id}/status`, { status: nextStatus });
      await qc.invalidateQueries({ queryKey: ['sa-users', 'list'] });
      feedbackModal.success({
        title: nextStatus === 'active' ? 'User Activated' : 'User Deactivated',
        description: `${row.name} is now ${nextStatus}.`,
        badgeLabel: row.employee_code || undefined,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Action Failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to update user status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const openEditCallCenter = async (row: UnifiedUserRow) => {
    setBusyId(row.id);
    try {
      const res = await apiClient.get<
        ApiSuccessResponse<{
          id: number;
          first_name: string;
          last_name: string;
          email: string;
          mobile: string;
          role_slug: CallCenterSystemRoleSlug;
          cities: Array<{ id: number; name: string }>;
          manager: { id: number; name: string } | null;
        }>
      >(`/super-admin/users/call-center/${row.id}`);
      const d = res.data;
      setEditingCcUser({
        id: d.id,
        first_name: d.first_name,
        last_name: d.last_name,
        email: d.email,
        mobile: d.mobile,
        role_slug: d.role_slug,
        city_ids: d.cities.map((c) => c.id),
        manager_id: d.manager?.id ?? null,
      });
      setCcModalOpen(true);
    } catch (err) {
      feedbackModal.error({
        title: 'Unable to Load User',
        description: err instanceof ApiClientError ? err.message : 'Failed to load user details.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = () => {
    const headers = ['Code', 'Name', 'Email', 'Mobile', 'Role', 'City', 'Status', 'Last Login'];
    const lines = [
      headers.map(csvEscape).join(','),
      ...rows.map((r) =>
        [
          r.employee_code,
          r.name,
          r.email,
          r.mobile,
          r.role_name,
          r.city?.name ?? 'All Cities',
          r.status,
          r.last_login_at ?? '',
        ]
          .map(csvEscape)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Users_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PageContainer className="w-full min-w-0 max-w-full space-y-5">
      <PageHeader
        title="Users"
        description="Unified employee and admin management across all roles."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingCcUser(null);
                setCcModalOpen(true);
              }}
              className="h-9 gap-1.5 text-xs"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add Call Center User
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void filtersQuery.refetch();
                void listQuery.refetch();
              }}
              className="h-9 gap-1.5 text-xs"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', listQuery.isFetching && 'animate-spin')} />
              Refresh
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={rows.length === 0}
              onClick={handleExport}
              className="h-9 gap-1.5 text-xs"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export Excel
            </Button>
          </div>
        }
      />

      {/* Unified Filter Bar (vertically centered) */}
      <Card className="border-border bg-card shadow-card">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, email, mobile, code..."
              className="h-9 bg-background pl-9 text-xs"
            />
          </div>

          <div className="w-44">
            <StaticDropdown
              options={[
                { value: 'all', label: 'All Roles' },
                ...(filtersQuery.data?.roles ?? []),
              ]}
              value={role}
              onChange={(v) => {
                if (typeof v === 'string') {
                  setRole(v);
                  setPage(1);
                }
              }}
              placeholder="All Roles"
              searchable={false}
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>

          <div className="w-40">
            <StaticDropdown
              options={[
                { value: 'all', label: 'All Cities' },
                ...(filtersQuery.data?.cities ?? []).map((c) => ({
                  value: String(c.id),
                  label: c.name,
                })),
              ]}
              value={cityId}
              onChange={(v) => {
                if (typeof v === 'string') {
                  setCityId(v);
                  setPage(1);
                }
              }}
              placeholder="All Cities"
              searchable
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>

          <div className="w-40">
            <StaticDropdown
              options={[
                { value: 'all', label: 'All Status' },
                { value: 'active', label: 'Active' },
                { value: 'pending_setup', label: 'Pending Setup' },
                { value: 'inactive', label: 'Inactive' },
                { value: 'suspended', label: 'Suspended' },
              ]}
              value={status}
              onChange={(v) => {
                if (typeof v === 'string') {
                  setStatus(v);
                  setPage(1);
                }
              }}
              searchable={false}
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>

          <label className="flex h-9 shrink-0 cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <Switch
              checked={showDeleted}
              onCheckedChange={(checked) => {
                setShowDeleted(checked);
                setPage(1);
              }}
            />
            <span>Show Deleted</span>
          </label>
        </CardContent>
      </Card>

      {/* Single Unified Users Table */}
      <Card className="overflow-hidden border-border bg-card shadow-card">
        <CardContent className="p-0">
          {listQuery.isLoading ? (
            <div className="p-6">
              <LoadingState label="Loading users..." />
            </div>
          ) : listQuery.isError ? (
            <div className="p-6">
              <ErrorState onRetry={() => void listQuery.refetch()} />
            </div>
          ) : rows.length === 0 ? (
            <div className="p-8">
              <EmptyState title="No users found" description="Try adjusting the role or search filters." />
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/40 text-[11px] font-bold uppercase text-muted-foreground">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3">Code</th>
                    <th className="whitespace-nowrap px-4 py-3">Name</th>
                    <th className="whitespace-nowrap px-4 py-3">Role</th>
                    <th className="whitespace-nowrap px-4 py-3">City</th>
                    <th className="whitespace-nowrap px-4 py-3">Status</th>
                    <th className="whitespace-nowrap px-4 py-3">Last Login</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row) => {
                    const detailHref = getDetailHref(row);
                    return (
                      <tr key={row.id} className="hover:bg-muted/30">
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="rounded bg-muted px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                            {row.employee_code || `#${row.id}`}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <p className="font-semibold text-foreground">{row.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {row.email}
                            {row.mobile ? ` · ${row.mobile}` : ''}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-medium capitalize">
                            {row.role_name}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {row.cities && row.cities.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {row.cities.map((c) => (
                                <span
                                  key={c.id}
                                  className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-foreground"
                                >
                                  {c.name}
                                </span>
                              ))}
                            </div>
                          ) : row.city?.name ? (
                            row.city.name
                          ) : (
                            <span className="text-muted-foreground">All Cities</span>
                          )}
                          {row.manager ? (
                            <p className="mt-1 text-[10px] text-muted-foreground">
                              Mgr: {row.manager.name}
                            </p>
                          ) : null}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={cn(
                              'inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize',
                              row.status === 'active'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : row.status === 'pending_setup'
                                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                  : 'bg-muted text-muted-foreground',
                            )}
                          >
                            {row.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                          {fmtRelative(row.last_login_at)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {row.role_slug !== 'super_admin' && row.status !== 'active' ? (
                              <Button
                                type="button"
                                size="sm"
                                className="h-7 px-2.5 text-[11px]"
                                disabled={busyId === row.id}
                                onClick={() => void handleStatusToggle(row, 'active')}
                              >
                                Activate
                              </Button>
                            ) : row.role_slug !== 'super_admin' && row.status === 'active' ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-[11px]"
                                disabled={busyId === row.id}
                                onClick={() => void handleStatusToggle(row, 'inactive')}
                              >
                                Deactivate
                              </Button>
                            ) : null}
                            {row.role_slug === 'call_center_manager' ||
                            row.role_slug === 'call_center_executive' ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 gap-1 px-2 text-[11px]"
                                disabled={busyId === row.id}
                                onClick={() => void openEditCallCenter(row)}
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </Button>
                            ) : null}
                            {detailHref ? (
                              <Button asChild type="button" size="sm" variant="ghost" className="h-7 px-2 text-[11px]">
                                <Link href={detailHref}>
                                  View
                                </Link>
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {pg && pg.total > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span>
                Page <strong className="text-foreground">{pg.current_page}</strong> of{' '}
                <strong className="text-foreground">{pg.total_pages}</strong> ({pg.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 gap-1 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= pg.total_pages}
                  onClick={() => setPage((p) => Math.min(pg.total_pages, p + 1))}
                  className="h-8 gap-1 text-xs"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <CallCenterUserModal
        open={ccModalOpen}
        onOpenChange={setCcModalOpen}
        cities={filtersQuery.data?.cities ?? []}
        editUser={editingCcUser}
        onSuccess={async () => {
          await qc.invalidateQueries({ queryKey: ['sa-users'] });
        }}
      />
    </PageContainer>
  );
}
