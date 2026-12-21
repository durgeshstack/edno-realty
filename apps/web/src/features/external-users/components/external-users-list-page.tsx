'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Edit,
  Eye,
  FileSpreadsheet,
  LogOut,
  Mail,
  MoreVertical,
  Plus,
  Power,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { DropdownOption, SortDirection } from '@real-estate/shared';
import { SearchInput } from '@/components/common/search-input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { encodeRouteId } from '@/lib/url-id';
import { formatRelativeLogin } from '../data/mock-external-users-data';
import { useExternalUsersStore } from '../stores/external-users-store';
import type { ExternalUserRecord, ExternalUserRole, ExternalUserStatus } from '../types';
import { AddExternalUserModal, EditExternalUserModal } from './external-user-modals';

const STATUS_FILTER_OPTIONS: DropdownOption<string>[] = [
  { value: 'active', label: 'Active' },
  { value: 'pending_setup', label: 'Pending Setup' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'suspended', label: 'Suspended' },
];

function StatusBadge({ status }: { status: ExternalUserStatus }) {
  const styles: Record<ExternalUserStatus, { label: string; className: string }> = {
    active: { label: 'Active', className: 'bg-success/10 text-success' },
    pending_setup: { label: 'Pending Setup', className: 'bg-warning/15 text-warning' },
    inactive: { label: 'Inactive', className: 'bg-destructive/10 text-destructive' },
    suspended: { label: 'Suspended', className: 'bg-warning/15 text-warning' },
    deleted: { label: 'Deleted', className: 'bg-muted text-muted-foreground' },
  };
  const meta = styles[status];
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold', meta.className)}>
      {meta.label}
    </span>
  );
}

export function ExternalUsersListPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const records = useExternalUsersStore((s) => s.records);
  const isLoading = useExternalUsersStore((s) => s.isLoading);
  const loadError = useExternalUsersStore((s) => s.error);
  const isUnauthorized = useExternalUsersStore((s) => s.isUnauthorized);
  const loadExternalUsers = useExternalUsersStore((s) => s.loadExternalUsers);
  const createExternalUserAsync = useExternalUsersStore((s) => s.createExternalUserAsync);
  const updateExternalUserAsync = useExternalUsersStore((s) => s.updateExternalUserAsync);
  const changeStatusAsync = useExternalUsersStore((s) => s.changeStatusAsync);
  const softDeleteAsync = useExternalUsersStore((s) => s.softDeleteAsync);
  const restoreAsync = useExternalUsersStore((s) => s.restoreAsync);
  const resendInviteAsync = useExternalUsersStore((s) => s.resendInviteAsync);
  const forceLogoutAsync = useExternalUsersStore((s) => s.forceLogoutAsync);

  React.useEffect(() => {
    void loadExternalUsers(true);
  }, [loadExternalUsers]);

  const activeTab: ExternalUserRole =
    searchParams.get('role') === 'marketing' ? 'marketing' : 'accountant';
  const search = searchParams.get('search') ?? '';
  const statusFilter = searchParams.get('status');
  const showDeleted = searchParams.get('show_deleted') === 'true';
  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);
  const perPage = 20;

  const [sortBy, setSortBy] = React.useState<string>('name');
  const [sortOrder, setSortOrder] = React.useState<SortDirection>('asc');
  const [addOpen, setAddOpen] = React.useState(false);
  const [editRecord, setEditRecord] = React.useState<ExternalUserRecord | null>(null);
  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = React.useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setNotice({ type, message });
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

  const accountantCount = React.useMemo(
    () => records.filter((r) => r.role === 'accountant' && (showDeleted || r.status !== 'deleted')).length,
    [records, showDeleted],
  );
  const marketingCount = React.useMemo(
    () => records.filter((r) => r.role === 'marketing' && (showDeleted || r.status !== 'deleted')).length,
    [records, showDeleted],
  );

  const filteredRecords = React.useMemo(() => {
    const term = search.trim().toLowerCase();
    return records
      .filter((r) => {
        if (r.role !== activeTab) return false;
        if (!showDeleted && r.status === 'deleted') return false;
        if (term) {
          const fullName = `${r.first_name} ${r.last_name}`.toLowerCase();
          if (
            !fullName.includes(term) &&
            !r.email.toLowerCase().includes(term) &&
            !r.mobile.includes(term) &&
            !r.employee_code.toLowerCase().includes(term)
          ) {
            return false;
          }
        }
        if (statusFilter && r.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const mult = sortOrder === 'asc' ? 1 : -1;
        if (sortBy === 'last_login_at') {
          const tA = a.last_login_at ? new Date(a.last_login_at).getTime() : 0;
          const tB = b.last_login_at ? new Date(b.last_login_at).getTime() : 0;
          return (tA - tB) * mult;
        }
        return `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`) * mult;
      });
  }, [records, activeTab, showDeleted, search, statusFilter, sortBy, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / perPage));
  const paginatedRecords = filteredRecords.slice((page - 1) * perPage, page * perPage);
  const hasFilters = Boolean(search || statusFilter || showDeleted);

  const columns: DataTableColumn<ExternalUserRecord>[] = React.useMemo(
    () => [
      {
        key: 'employee_code',
        header: 'Code',
        cell: (row) => (
          <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium">
            {row.employee_code}
          </code>
        ),
      },
      {
        key: 'name',
        header: 'Name',
        sortable: true,
        cell: (row) => (
          <div className={cn('space-y-0.5', row.status === 'deleted' && 'opacity-60')}>
            <Link
              href={`/super-admin/users/external/${encodeRouteId(row.id)}`}
              className="font-semibold text-foreground hover:text-primary hover:underline"
            >
              {row.first_name} {row.last_name}
            </Link>
            <p className="text-xs text-muted-foreground">{row.mobile}</p>
          </div>
        ),
      },
      {
        key: 'email',
        header: 'Email',
        cell: (row) => <span className="text-sm text-muted-foreground">{row.email}</span>,
      },
      {
        key: 'status',
        header: 'Status',
        cell: (row) => <StatusBadge status={row.status} />,
      },
      {
        key: 'twofa',
        header: '2FA',
        className: 'text-center',
        cell: (row) =>
          row.twofa_enabled ? (
            <span
              className="inline-flex items-center justify-center rounded-full bg-success/10 p-1 text-success"
              title="2FA Enabled"
            >
              <ShieldCheck className="h-4 w-4" />
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          ),
      },
      {
        key: 'last_login_at',
        header: 'Last Login',
        sortable: true,
        className: 'text-right tabular-nums text-xs text-muted-foreground',
        cell: (row) => formatRelativeLogin(row.last_login_at),
      },
      {
        key: 'actions',
        header: 'Actions',
        className: 'text-right',
        cell: (row) => {
          const fullName = `${row.first_name} ${row.last_name}`.trim();
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={`Actions for ${fullName}`}
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem asChild>
                  <Link href={`/super-admin/users/external/${encodeRouteId(row.id)}`}>
                    <Eye className="mr-2 h-4 w-4" />
                    View Detail
                  </Link>
                </DropdownMenuItem>
                {row.status === 'deleted' ? (
                  <DropdownMenuItem
                    onClick={() => {
                      void restoreAsync(row.id).then((res) => {
                        if (res.ok) showNotice(`${fullName} restored`);
                        else showNotice(res.error ?? 'Could not restore', 'error');
                      });
                    }}
                  >
                    <RotateCcw className="mr-2 h-4 w-4" />
                    Restore
                  </DropdownMenuItem>
                ) : (
                  <>
                    <DropdownMenuItem onClick={() => setEditRecord(row)}>
                      <Edit className="mr-2 h-4 w-4" />
                      Edit
                    </DropdownMenuItem>
                    {row.status === 'pending_setup' ? (
                      <>
                        <DropdownMenuItem
                          onClick={() => {
                            void resendInviteAsync(row.id).then((res) => {
                              if (res.ok) showNotice(`Invite resent to ${row.email}`);
                              else showNotice(res.error ?? 'Could not resend invite', 'error');
                            });
                          }}
                        >
                          <Mail className="mr-2 h-4 w-4" />
                          Resend Invite
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link href={`/invite/${row.invite_status.invite_token}`}>
                            <Eye className="mr-2 h-4 w-4" />
                            Preview Invite Link
                          </Link>
                        </DropdownMenuItem>
                      </>
                    ) : null}
                    {row.status === 'active' ? (
                      <DropdownMenuItem
                        onClick={() => {
                          void forceLogoutAsync(row.id).then((res) => {
                            if (res.ok) {
                              showNotice(`Force logout: ${res.sessionsRevoked ?? 0} session(s) revoked`);
                            } else {
                              showNotice(res.error ?? 'Could not revoke sessions', 'error');
                            }
                          });
                        }}
                      >
                        <LogOut className="mr-2 h-4 w-4" />
                        Force Logout
                      </DropdownMenuItem>
                    ) : null}
                    <DropdownMenuSeparator />
                    {row.status !== 'pending_setup' ? (
                      <DropdownMenuItem
                        onClick={() => {
                          const next = row.status === 'active' ? 'inactive' : 'active';
                          void changeStatusAsync(row.id, next).then((res) => {
                            if (res.ok) showNotice(`Status updated to ${next}`);
                            else showNotice(res.error ?? 'Could not update status', 'error');
                          });
                        }}
                      >
                        <Power className="mr-2 h-4 w-4" />
                        {row.status === 'active' ? 'Deactivate' : 'Activate'}
                      </DropdownMenuItem>
                    ) : null}
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => {
                        void softDeleteAsync(row.id).then((res) => {
                          if (res.ok) showNotice(`${fullName} deleted`);
                          else showNotice(res.error ?? 'Could not delete', 'error');
                        });
                      }}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      },
    ],
    [changeStatusAsync, forceLogoutAsync, resendInviteAsync, restoreAsync, showNotice, softDeleteAsync],
  );

  return (
    <PageContainer className="max-w-[1440px] space-y-5">
      <PageHeader
        title="External Users"
        description="Manage central Accountant (2FA mandatory) and Marketing (2FA optional) accounts. No city assignment."
        className="border-b-0 pb-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() =>
                showNotice(`Excel export preview: ExternalUsers (${filteredRecords.length} rows)`)
              }
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export Excel
            </Button>
            <Button type="button" size="sm" className="gap-1.5" onClick={() => setAddOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add User
            </Button>
          </div>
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
            <Button type="button" variant="outline" size="sm" onClick={() => void loadExternalUsers(true)}>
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

      {/* Role Tabs */}
      <div className="inline-flex w-fit items-center gap-1 rounded-full border border-border bg-muted/40 p-1">
        <Button
          type="button"
          size="sm"
          variant={activeTab === 'accountant' ? 'default' : 'ghost'}
          className="h-8 rounded-full px-4 text-xs"
          onClick={() => setParams({ role: 'accountant', page: '1' })}
        >
          Accountants ({accountantCount})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeTab === 'marketing' ? 'default' : 'ghost'}
          className="h-8 rounded-full px-4 text-xs"
          onClick={() => setParams({ role: 'marketing', page: '1' })}
        >
          Marketing ({marketingCount})
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex-1 sm:max-w-xs">
            <SearchInput
              value={search}
              onChange={(val) => setParams({ search: val || null, page: '1' })}
              placeholder="Search name, email, mobile..."
            />
          </div>
          <div className="w-full sm:w-48">
            <StaticDropdown
              options={STATUS_FILTER_OPTIONS}
              value={statusFilter}
              onChange={(val) => setParams({ status: typeof val === 'string' ? val : null, page: '1' })}
              placeholder="All Status"
              searchable={false}
            />
          </div>
          <div className="flex items-center gap-2 sm:ml-auto">
            <Switch
              id="show-deleted-ext"
              checked={showDeleted}
              onCheckedChange={(checked) =>
                setParams({ show_deleted: checked ? 'true' : null, page: '1' })
              }
            />
            <Label htmlFor="show-deleted-ext" className="cursor-pointer text-xs font-medium">
              Show Deleted
            </Label>
          </div>
          {hasFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setParams({ search: null, status: null, show_deleted: null, page: '1' })}
              className="text-xs text-muted-foreground"
            >
              Clear
            </Button>
          ) : null}
        </div>
      </Card>

      {/* Table */}
      <Card className="p-4 md:p-5">
        <DataTable
          columns={columns}
          data={paginatedRecords}
          rowKey={(row) => row.id}
          isLoading={isLoading && records.length === 0}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={(col) => {
            if (sortBy === col) setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
            else {
              setSortBy(col);
              setSortOrder('asc');
            }
          }}
          emptyTitle={
            hasFilters
              ? 'No users found matching filters'
              : activeTab === 'accountant'
                ? 'No Accountants yet'
                : 'No Marketing users yet'
          }
          emptyDescription={
            hasFilters
              ? 'Try clearing your filters.'
              : 'Click "Add User" to send your first invite.'
          }
          pagination={
            filteredRecords.length > 0
              ? {
                  page,
                  totalPages,
                  total: filteredRecords.length,
                  onPageChange: (next) => setParams({ page: String(next) }),
                }
              : undefined
          }
        />
      </Card>

      <AddExternalUserModal
        open={addOpen}
        defaultRole={activeTab}
        onOpenChange={setAddOpen}
        onSubmit={async (input) => {
          const res = await createExternalUserAsync(input);
          if (res.ok) {
            showNotice(`Invite sent to ${input.email}`);
            if (input.role !== activeTab) {
              setParams({ role: input.role, page: '1' });
            }
          }
          return res;
        }}
      />

      <EditExternalUserModal
        record={editRecord}
        onOpenChange={(open) => {
          if (!open) setEditRecord(null);
        }}
        onSubmit={async (id, input) => {
          const res = await updateExternalUserAsync(id, input);
          if (res.ok) showNotice('User updated');
          return res;
        }}
      />
    </PageContainer>
  );
}
