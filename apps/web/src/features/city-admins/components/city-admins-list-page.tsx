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
  MapPin,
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
import { useCitiesStore } from '@/features/cities/stores/cities-store';
import { formatRelativeLogin } from '../data/mock-city-admins-data';
import { mergeAvailableCities, useCityAdminsStore } from '../stores/city-admins-store';
import type { CityAdminBlockedDetails, CityAdminRecord, CityAdminStatus } from '../types';
import {
  AddCityAdminModal,
  AssignCityModal,
  BlockedActionModal,
  EditCityAdminModal,
  ImpersonateModal,
} from './city-admin-modals';

const STATUS_FILTER_OPTIONS: DropdownOption<string>[] = [
  { value: 'active', label: 'Active' },
  { value: 'pending_setup', label: 'Pending Setup' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'suspended', label: 'Suspended' },
];

function StatusBadge({ status }: { status: CityAdminStatus }) {
  const styles: Record<CityAdminStatus, { label: string; className: string }> = {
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

export function CityAdminsListPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const records = useCityAdminsStore((s) => s.records);
  const isLoading = useCityAdminsStore((s) => s.isLoading);
  const loadError = useCityAdminsStore((s) => s.error);
  const isUnauthorized = useCityAdminsStore((s) => s.isUnauthorized);
  const loadCityAdmins = useCityAdminsStore((s) => s.loadCityAdmins);
  const storeCities = useCitiesStore((s) => s.cities);
  const loadCities = useCitiesStore((s) => s.loadCities);

  React.useEffect(() => {
    void loadCities(true);
    void loadCityAdmins(true);
  }, [loadCities, loadCityAdmins]);
  const createCityAdminAsync = useCityAdminsStore((s) => s.createCityAdminAsync);
  const updateCityAdminAsync = useCityAdminsStore((s) => s.updateCityAdminAsync);
  const changeStatusAsync = useCityAdminsStore((s) => s.changeStatusAsync);
  const softDeleteAsync = useCityAdminsStore((s) => s.softDeleteAsync);
  const restoreAsync = useCityAdminsStore((s) => s.restoreAsync);
  const assignCityAsync = useCityAdminsStore((s) => s.assignCityAsync);
  const resendInviteAsync = useCityAdminsStore((s) => s.resendInviteAsync);
  const forceLogoutAsync = useCityAdminsStore((s) => s.forceLogoutAsync);
  const startImpersonation = useCityAdminsStore((s) => s.startImpersonation);

  const search = searchParams.get('search') ?? '';
  const cityFilter = searchParams.get('city');
  const statusFilter = searchParams.get('status');
  const showDeleted = searchParams.get('show_deleted') === 'true';
  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);
  const perPage = 20;

  const [sortBy, setSortBy] = React.useState<string>('name');
  const [sortOrder, setSortOrder] = React.useState<SortDirection>('asc');

  const [addOpen, setAddOpen] = React.useState(false);
  const [editRecord, setEditRecord] = React.useState<CityAdminRecord | null>(null);
  const [assignRecord, setAssignRecord] = React.useState<CityAdminRecord | null>(null);
  const [impersonateRecord, setImpersonateRecord] = React.useState<CityAdminRecord | null>(null);
  const [blockedModal, setBlockedModal] = React.useState<{
    name: string;
    details: CityAdminBlockedDetails;
  } | null>(null);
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

  const availableCities = React.useMemo(
    () => mergeAvailableCities(storeCities),
    [storeCities],
  );

  const cityFilterOptions: DropdownOption<string>[] = React.useMemo(
    () => [
      { value: 'unassigned', label: 'Unassigned' },
      ...availableCities.map((c) => ({
        value: String(c.id),
        label: `${c.name} (${c.state_code})`,
      })),
    ],
    [availableCities],
  );

  const unassignedCities = React.useMemo(() => {
    const taken = new Set(
      records.filter((r) => r.status !== 'deleted' && r.city).map((r) => r.city!.id),
    );
    return availableCities.filter((c) => !taken.has(c.id));
  }, [availableCities, records]);

  const filteredRecords = React.useMemo(() => {
    const term = search.trim().toLowerCase();
    return records
      .filter((r) => {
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
        if (cityFilter === 'unassigned' && r.city !== null) return false;
        if (cityFilter && cityFilter !== 'unassigned' && String(r.city?.id) !== cityFilter) {
          return false;
        }
        if (statusFilter && r.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const mult = sortOrder === 'asc' ? 1 : -1;
        if (sortBy === 'created_at') {
          return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * mult;
        }
        if (sortBy === 'last_login_at') {
          const tA = a.last_login_at ? new Date(a.last_login_at).getTime() : 0;
          const tB = b.last_login_at ? new Date(b.last_login_at).getTime() : 0;
          return (tA - tB) * mult;
        }
        return `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`) * mult;
      });
  }, [records, showDeleted, search, cityFilter, statusFilter, sortBy, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / perPage));
  const paginatedRecords = filteredRecords.slice((page - 1) * perPage, page * perPage);
  const hasFilters = Boolean(search || cityFilter || statusFilter || showDeleted);

  const columns: DataTableColumn<CityAdminRecord>[] = React.useMemo(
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
              href={`/super-admin/users/city-admins/${encodeRouteId(row.id)}`}
              className="font-semibold text-foreground hover:text-primary hover:underline"
            >
              {row.first_name} {row.last_name}
            </Link>
            <p className="text-xs text-muted-foreground">
              {row.email} · {row.mobile}
            </p>
          </div>
        ),
      },
      {
        key: 'city',
        header: 'City',
        cell: (row) =>
          row.city ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium">
              {row.city.name} ({row.city.state_code})
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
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
            <span className="inline-flex items-center justify-center rounded-full bg-success/10 p-1 text-success" title="2FA Enabled">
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
                  <Link href={`/super-admin/users/city-admins/${encodeRouteId(row.id)}`}>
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
                    <DropdownMenuItem onClick={() => setAssignRecord(row)}>
                      <MapPin className="mr-2 h-4 w-4" />
                      {row.city ? 'Change City' : 'Assign City'}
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
                      <>
                        <DropdownMenuItem onClick={() => setImpersonateRecord(row)}>
                          <Eye className="mr-2 h-4 w-4" />
                          Impersonate
                        </DropdownMenuItem>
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
                      </>
                    ) : null}
                    <DropdownMenuSeparator />
                    {row.status !== 'pending_setup' ? (
                      <DropdownMenuItem
                        onClick={() => {
                          const next = row.status === 'active' ? 'inactive' : 'active';
                          void changeStatusAsync(row.id, next).then((res) => {
                            if (!res.ok && res.blocked) {
                              setBlockedModal({ name: fullName, details: res.blocked });
                              return;
                            }
                            if (res.ok) {
                              showNotice(
                                res.cityUnassigned
                                  ? `Deactivated & auto-unassigned city`
                                  : `Status updated to ${next}`,
                              );
                            } else {
                              showNotice(res.error ?? 'Could not update status', 'error');
                            }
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
                          if (!res.ok && res.blocked) {
                            setBlockedModal({ name: fullName, details: res.blocked });
                            return;
                          }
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
        title="City Admins"
        description="Invite-based onboarding with mandatory 2FA, 1 City Admin = 1 city, force logout, and audited impersonation."
        className="border-b-0 pb-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() =>
                showNotice(`Excel export preview: CityAdmins (${filteredRecords.length} rows)`)
              }
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export Excel
            </Button>
            <Button type="button" size="sm" className="gap-1.5" onClick={() => setAddOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add City Admin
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
            <Button type="button" variant="outline" size="sm" onClick={() => void loadCityAdmins(true)}>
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

      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="flex-1 lg:max-w-xs">
            <SearchInput
              value={search}
              onChange={(val) => setParams({ search: val || null, page: '1' })}
              placeholder="Search name, email, mobile..."
            />
          </div>
          <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2 lg:max-w-md">
            <StaticDropdown
              options={cityFilterOptions}
              value={cityFilter}
              onChange={(val) => setParams({ city: typeof val === 'string' ? val : null, page: '1' })}
              placeholder="All Cities"
            />
            <StaticDropdown
              options={STATUS_FILTER_OPTIONS}
              value={statusFilter}
              onChange={(val) => setParams({ status: typeof val === 'string' ? val : null, page: '1' })}
              placeholder="All Status"
              searchable={false}
            />
          </div>
          <div className="flex items-center justify-between gap-3 lg:justify-end">
            <div className="flex items-center gap-2">
              <Switch
                id="show-deleted-ca"
                checked={showDeleted}
                onCheckedChange={(checked) =>
                  setParams({ show_deleted: checked ? 'true' : null, page: '1' })
                }
              />
              <Label htmlFor="show-deleted-ca" className="cursor-pointer text-xs font-medium">
                Show Deleted
              </Label>
            </div>
            {hasFilters ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setParams({ search: null, city: null, status: null, show_deleted: null, page: '1' })
                }
                className="text-xs text-muted-foreground"
              >
                Clear
              </Button>
            ) : null}
          </div>
        </div>
      </Card>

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
          emptyTitle={hasFilters ? 'No City Admins found matching filters' : 'No City Admins yet'}
          emptyDescription={
            hasFilters
              ? 'Try clearing your filter criteria.'
              : 'Click "Add City Admin" to send your first invite.'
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

      <AddCityAdminModal
        open={addOpen}
        onOpenChange={setAddOpen}
        unassignedCities={unassignedCities}
        onSubmit={async (input) => {
          const res = await createCityAdminAsync(input);
          if (res.ok) showNotice(`Invite sent to ${input.email}`);
          return res;
        }}
      />

      <EditCityAdminModal
        record={editRecord}
        onOpenChange={(open) => {
          if (!open) setEditRecord(null);
        }}
        onSubmit={async (id, input) => {
          const res = await updateCityAdminAsync(id, input);
          if (res.ok) showNotice('City Admin updated');
          return res;
        }}
      />

      <AssignCityModal
        record={assignRecord}
        unassignedCities={unassignedCities}
        onOpenChange={(open) => {
          if (!open) setAssignRecord(null);
        }}
        onAssign={async (id, cityId) => {
          const res = await assignCityAsync(id, cityId);
          if (res.ok) showNotice('City assignment updated');
          return res;
        }}
      />

      <ImpersonateModal
        record={impersonateRecord}
        onOpenChange={(open) => {
          if (!open) setImpersonateRecord(null);
        }}
        onStart={(id, password, mode) => {
          const res = startImpersonation(id, password, mode);
          if (res.ok) {
            showNotice('Impersonation session started');
            router.push('/city-admin/dashboard');
          }
          return res;
        }}
      />

      <BlockedActionModal
        blocked={blockedModal}
        onOpenChange={(open) => {
          if (!open) setBlockedModal(null);
        }}
      />
    </PageContainer>
  );
}
