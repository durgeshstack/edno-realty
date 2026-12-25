'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  LogOut,
  MoreVertical,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldOff,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  DropdownOption,
  EmployeeListResponse,
  EmployeeRecord,
  EmployeeRoleSlug,
} from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { formatRelativeTime } from '@/features/super-admin-dashboard/utils/dashboard-utils';
import { encodeRouteId } from '@/lib/url-id';
import { cn } from '@/lib/utils';
import { employeesApi } from '../api/employees-api';
import {
  AddEmployeeModal,
  DeleteEmployeeModal,
  EditEmployeeModal,
  ImpersonateEmployeeModal,
} from './employee-modals';

const ROLE_FILTER_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Roles' },
  { value: 'call_center', label: 'Call Center Team (All)' },
  { value: 'call_center_manager', label: 'Call Center Manager' },
  { value: 'call_center_executive', label: 'Call Center Executive' },
  { value: 'sales', label: 'Sales Team (All)' },
  { value: 'sales_manager', label: 'Sales Manager' },
  { value: 'sales_executive', label: 'Sales Executive' },
];

function roleMatchesFilter(roleSlug: EmployeeRoleSlug, filter: string): boolean {
  if (filter === 'all') return true;
  if (filter === 'call_center') {
    return roleSlug === 'call_center_manager' || roleSlug === 'call_center_executive';
  }
  if (filter === 'sales') {
    return roleSlug === 'sales_manager' || roleSlug === 'sales_executive';
  }
  return roleSlug === filter;
}

const STATUS_FILTER_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'pending_setup', label: 'Pending Setup' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'suspended', label: 'Suspended' },
];

function getRoleBadgeClass(roleSlug: EmployeeRoleSlug): string {
  if (roleSlug === 'call_center_manager' || roleSlug === 'sales_manager') {
    return 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300';
  }
  return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
}

function getStatusBadge(status: EmployeeRecord['status']) {
  switch (status) {
    case 'active':
      return { label: 'Active', cls: 'bg-success/15 text-success' };
    case 'pending_setup':
      return { label: 'Pending Setup', cls: 'bg-warning/15 text-warning-foreground' };
    case 'suspended':
      return { label: 'Suspended', cls: 'bg-destructive/15 text-destructive' };
    case 'deleted':
      return { label: 'Deleted', cls: 'bg-muted text-muted-foreground' };
    default:
      return { label: 'Inactive', cls: 'bg-muted text-muted-foreground' };
  }
}

export function EmployeesListPage({
  initialRoleFilter = 'all',
  pageTitle = 'Employees',
  pageDescription = 'Manage your city internal Call Center and Sales team members.',
  defaultAddRole = 'sales_executive',
}: {
  initialRoleFilter?: string;
  pageTitle?: string;
  pageDescription?: string;
  defaultAddRole?: EmployeeRoleSlug;
}) {
  const [search, setSearch] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState(initialRoleFilter);
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [showDeleted, setShowDeleted] = React.useState(false);
  const [page, setPage] = React.useState(1);

  const [data, setData] = React.useState<EmployeeListResponse | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const [isExporting, setIsExporting] = React.useState(false);

  const [addOpen, setAddOpen] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState<EmployeeRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<EmployeeRecord | null>(null);
  const [impersonateTarget, setImpersonateTarget] = React.useState<EmployeeRecord | null>(null);

  const showToast = React.useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const latestReqIdRef = React.useRef(0);

  const loadEmployees = React.useCallback(
    async (overrides?: {
      search?: string;
      role?: string;
      status?: string;
      showDeleted?: boolean;
      page?: number;
    }) => {
      const reqId = ++latestReqIdRef.current;
      const nextSearch = overrides?.search !== undefined ? overrides.search : search;
      const nextRole = overrides?.role !== undefined ? overrides.role : roleFilter;
      const nextStatus = overrides?.status !== undefined ? overrides.status : statusFilter;
      const nextShowDeleted =
        overrides?.showDeleted !== undefined ? overrides.showDeleted : showDeleted;
      const nextPage = overrides?.page !== undefined ? overrides.page : page;

      setIsLoading(true);
      setError(null);
      try {
        const res = await employeesApi.list({
          search: nextSearch.trim() || undefined,
          role: nextRole,
          status: nextStatus,
          show_deleted: nextShowDeleted,
          page: nextPage,
          limit: 20,
        });
        if (reqId === latestReqIdRef.current) {
          setData(res);
        }
      } catch (err) {
        if (reqId === latestReqIdRef.current) {
          setError(err instanceof Error ? err.message : 'Failed to load employees');
        }
      } finally {
        if (reqId === latestReqIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [page, roleFilter, search, showDeleted, statusFilter],
  );

  React.useEffect(() => {
    void loadEmployees();
  }, [loadEmployees]);

  const handleToggleStatus = async (emp: EmployeeRecord) => {
    const nextStatus = emp.status === 'active' ? 'inactive' : 'active';
    try {
      await employeesApi.updateStatus(emp.id, { status: nextStatus });
      showToast(
        nextStatus === 'active'
          ? `Activated ${emp.first_name}`
          : `Deactivated ${emp.first_name} and revoked sessions`,
      );
      void loadEmployees();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Status update failed';
      showToast(msg);
      feedbackModal.error({
        title: 'Action Failed',
        description: msg,
        referenceCode: 'ERR_EMP_STATUS',
        onPrimary: () => handleToggleStatus(emp),
      });
    }
  };

  const handleResendInvite = async (emp: EmployeeRecord) => {
    try {
      const res = await employeesApi.resendInvite(emp.id);
      showToast(`Invite resent to ${res.sent_to}`);
      void loadEmployees();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to resend invite');
    }
  };

  const handleForceLogout = async (emp: EmployeeRecord) => {
    try {
      const res = await employeesApi.forceLogout(emp.id);
      showToast(`Revoked ${res.sessions_revoked} active session(s) for ${emp.first_name}`);
      void loadEmployees();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Force logout failed');
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const { blob, fileName } = await employeesApi.exportExcel({
        search: search.trim() || undefined,
        role: roleFilter,
        status: statusFilter,
        show_deleted: showDeleted,
      });
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }
      showToast(`Exported ${fileName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setIsExporting(false);
    }
  };

  const cityLabel = data?.city ? `${data.city.name} (${data.city.state_code})` : 'Own City';

  return (
    <PageContainer className="max-w-[1440px] space-y-5">
      <PageHeader
        title={`${pageTitle} · ${cityLabel}`}
        description={pageDescription}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleExport()}
              disabled={isExporting}
              className="gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isExporting ? 'Exporting...' : 'Export Excel'}</span>
            </Button>
            <Button type="button" size="sm" onClick={() => setAddOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" />
              <span>Add Employee</span>
            </Button>
          </div>
        }
      />

      {toast ? (
        <div className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-xs font-medium text-foreground">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
          <span>{toast}</span>
        </div>
      ) : null}

      {/* Filter Bar */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search name, email, mobile..."
                className="pl-9"
              />
            </div>

            <div className="w-48">
              <StaticDropdown<string>
                options={ROLE_FILTER_OPTIONS}
                value={roleFilter}
                onChange={(val) => {
                  setRoleFilter(typeof val === 'string' ? val : 'all');
                  setPage(1);
                }}
                clearable={false}
              />
            </div>

            <div className="w-44">
              <StaticDropdown<string>
                options={STATUS_FILTER_OPTIONS}
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(typeof val === 'string' ? val : 'all');
                  setPage(1);
                }}
                clearable={false}
              />
            </div>

            <Button
              type="button"
              variant={showDeleted ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => {
                setShowDeleted((prev) => !prev);
                setPage(1);
              }}
              className="h-9 gap-1.5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{showDeleted ? 'Showing Deleted' : 'Show Deleted'}</span>
            </Button>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void loadEmployees()}
            className="h-9 gap-1.5 self-start lg:self-auto"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </Button>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded-lg bg-muted/60" />
              ))}
            </div>
          ) : error ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-destructive">{error}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => void loadEmployees()}
              >
                Retry
              </Button>
            </div>
          ) : !data || data.data.length === 0 ? (
            <div className="p-10 text-center">
              <Users className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-2 text-sm font-semibold text-foreground">
                {search || roleFilter !== 'all' || statusFilter !== 'all'
                  ? 'No employees found matching filters'
                  : 'No employees yet'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {search || roleFilter !== 'all' || statusFilter !== 'all'
                  ? 'Try clearing your search or filter selections.'
                  : 'Invite your Call Center and Sales team members to get started.'}
              </p>
              {search || roleFilter !== 'all' || statusFilter !== 'all' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => {
                    setSearch('');
                    setRoleFilter('all');
                    setStatusFilter('all');
                    setPage(1);
                  }}
                >
                  Clear Filters
                </Button>
              ) : (
                <Button type="button" size="sm" className="mt-3" onClick={() => setAddOpen(true)}>
                  Add Employee
                </Button>
              )}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/30 text-muted-foreground">
                      <th className="px-4 py-3 font-semibold">Code</th>
                      <th className="px-4 py-3 font-semibold">Name</th>
                      <th className="px-4 py-3 font-semibold">Role</th>
                      <th className="px-4 py-3 font-semibold">Manager</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Last Login</th>
                      <th className="px-4 py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.data.map((emp) => {
                      const statusBadge = getStatusBadge(emp.status);
                      const detailHref = `/city-admin/employees/${encodeRouteId(emp.id)}`;
                      return (
                        <tr key={emp.id} className="hover:bg-muted/20">
                          <td className="px-4 py-3 font-mono font-semibold text-foreground">
                            <Link href={detailHref} className="hover:text-primary hover:underline">
                              {emp.employee_code}
                            </Link>
                          </td>
                          <td className="px-4 py-3">
                            <Link
                              href={detailHref}
                              className="font-semibold text-foreground hover:text-primary hover:underline"
                            >
                              {emp.first_name} {emp.last_name}
                            </Link>
                            <p className="text-[11px] text-muted-foreground">
                              {emp.email} · {emp.mobile}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={cn(
                                'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                                getRoleBadgeClass(emp.role.slug),
                              )}
                            >
                              {emp.role.name}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {emp.manager?.name ?? '—'}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={cn(
                                'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                                statusBadge.cls,
                              )}
                            >
                              {statusBadge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {emp.last_login_at ? formatRelativeTime(emp.last_login_at) : 'Never'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  aria-label={`Actions for ${emp.first_name}`}
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem asChild>
                                  <Link href={detailHref}>
                                    <UserCheck className="mr-2 h-4 w-4" />
                                    View Details
                                  </Link>
                                </DropdownMenuItem>
                                {emp.status !== 'deleted' ? (
                                  <>
                                    <DropdownMenuItem onClick={() => setEditTarget(emp)}>
                                      <Edit3 className="mr-2 h-4 w-4" />
                                      Edit Employee
                                    </DropdownMenuItem>
                                    {emp.status === 'active' ? (
                                      <DropdownMenuItem onClick={() => setImpersonateTarget(emp)}>
                                        <Eye className="mr-2 h-4 w-4" />
                                        Impersonate
                                      </DropdownMenuItem>
                                    ) : null}
                                    {emp.status === 'pending_setup' ? (
                                      <DropdownMenuItem onClick={() => void handleResendInvite(emp)}>
                                        <Send className="mr-2 h-4 w-4" />
                                        Resend Invite
                                      </DropdownMenuItem>
                                    ) : null}
                                    <DropdownMenuItem onClick={() => void handleForceLogout(emp)}>
                                      <LogOut className="mr-2 h-4 w-4" />
                                      Force Logout
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => void handleToggleStatus(emp)}>
                                      <ShieldOff className="mr-2 h-4 w-4" />
                                      {emp.status === 'active' ? 'Deactivate' : 'Activate'}
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      onClick={() => setDeleteTarget(emp)}
                                      className="text-destructive focus:text-destructive"
                                    >
                                      <Trash2 className="mr-2 h-4 w-4" />
                                      Delete Employee
                                    </DropdownMenuItem>
                                  </>
                                ) : null}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
                <span>
                  Page {data.pagination.current_page} of {data.pagination.total_pages} (
                  {data.pagination.total} total)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page >= data.pagination.total_pages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <AddEmployeeModal
        open={addOpen}
        onOpenChange={setAddOpen}
        city={data?.city ?? null}
        managers={data?.managers ?? []}
        defaultRole={defaultAddRole}
        onSuccess={(msg, created) => {
          showToast(msg);
          const nextRole =
            created && !roleMatchesFilter(created.role.slug, roleFilter)
              ? 'all'
              : roleFilter;
          const nextStatus =
            created && statusFilter !== 'all' && statusFilter !== created.status
              ? 'all'
              : statusFilter;
          const nextSearch = created && search.trim() ? '' : search;
          const nextPage = 1;

          if (created) {
            setData((prev) => {
              if (!prev) return prev;
              const alreadyExists = prev.data.some((row) => row.id === created.id);
              const nextRows = alreadyExists ? prev.data : [created, ...prev.data];
              const isMgr =
                created.role.slug === 'call_center_manager' ||
                created.role.slug === 'sales_manager';
              const nextManagers =
                isMgr && !prev.managers.some((m) => m.id === created.id)
                  ? [
                      ...prev.managers,
                      {
                        id: created.id,
                        name: `${created.first_name} ${created.last_name}`.trim(),
                        role_slug: created.role.slug,
                      },
                    ]
                  : prev.managers;
              return {
                ...prev,
                data: nextRows,
                managers: nextManagers,
                pagination: alreadyExists
                  ? prev.pagination
                  : { ...prev.pagination, total: prev.pagination.total + 1 },
              };
            });
          }

          if (nextRole !== roleFilter) setRoleFilter(nextRole);
          if (nextStatus !== statusFilter) setStatusFilter(nextStatus);
          if (nextSearch !== search) setSearch(nextSearch);
          if (nextPage !== page) setPage(nextPage);

          void loadEmployees({
            role: nextRole,
            status: nextStatus,
            search: nextSearch,
            page: nextPage,
          });
          feedbackModal.success({
            title: 'Employee Added',
            description: msg,
            badgeLabel: 'Invite Sent',
          });
        }}
      />

      <EditEmployeeModal
        employee={editTarget}
        managers={data?.managers ?? []}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
        onSuccess={(msg, updated) => {
          showToast(msg);
          if (updated) {
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    data: prev.data.map((row) => (row.id === updated.id ? updated : row)),
                  }
                : prev,
            );
          }
          void loadEmployees();
        }}
      />

      <DeleteEmployeeModal
        employee={deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onSuccess={(msg) => {
          showToast(msg);
          void loadEmployees();
        }}
      />

      <ImpersonateEmployeeModal
        employee={impersonateTarget}
        onOpenChange={(open) => {
          if (!open) setImpersonateTarget(null);
        }}
        onSuccess={(msg) => showToast(msg)}
      />
    </PageContainer>
  );
}
