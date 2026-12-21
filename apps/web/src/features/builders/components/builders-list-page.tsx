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
import { formatBuilderType } from '../data/mock-builders-data';
import { useBuildersStore } from '../stores/builders-store';
import type { BuilderDeleteBlockDetails, BuilderRecord, BuilderStatus } from '../types';
import {
  AddBuilderCitiesModal,
  AddBuilderModal,
  DeleteBuilderBlockedModal,
  EditBuilderModal,
  mergeBuilderCities,
} from './builder-modals';

const TYPE_FILTER_OPTIONS: DropdownOption<string>[] = [
  { value: 'national', label: 'National' },
  { value: 'regional', label: 'Regional' },
  { value: 'local', label: 'Local' },
];

const STATUS_FILTER_OPTIONS: DropdownOption<string>[] = [
  { value: 'active', label: 'Active' },
  { value: 'pending_setup', label: 'Pending Setup' },
  { value: 'deactivated', label: 'Deactivated' },
  { value: 'suspended', label: 'Suspended' },
];

function StatusBadge({ status }: { status: BuilderStatus }) {
  const styles: Record<BuilderStatus, { label: string; className: string }> = {
    active: { label: 'Active', className: 'bg-success/10 text-success' },
    pending_setup: { label: 'Pending Setup', className: 'bg-warning/15 text-warning' },
    inactive: { label: 'Inactive', className: 'bg-muted text-muted-foreground' },
    suspended: { label: 'Suspended', className: 'bg-warning/15 text-warning' },
    deactivated: { label: 'Deactivated', className: 'bg-destructive/10 text-destructive' },
    deleted: { label: 'Deleted', className: 'bg-muted text-muted-foreground' },
  };
  const meta = styles[status];
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold', meta.className)}>
      {meta.label}
    </span>
  );
}

export function BuildersListPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const builders = useBuildersStore((s) => s.builders);
  const isLoading = useBuildersStore((s) => s.isLoading);
  const loadError = useBuildersStore((s) => s.error);
  const isUnauthorized = useBuildersStore((s) => s.isUnauthorized);
  const loadBuilders = useBuildersStore((s) => s.loadBuilders);
  const createBuilderAsync = useBuildersStore((s) => s.createBuilderAsync);
  const updateBuilderAsync = useBuildersStore((s) => s.updateBuilderAsync);
  const changeStatusAsync = useBuildersStore((s) => s.changeStatusAsync);
  const softDeleteAsync = useBuildersStore((s) => s.softDeleteAsync);
  const restoreAsync = useBuildersStore((s) => s.restoreAsync);
  const addCitiesAsync = useBuildersStore((s) => s.addCitiesAsync);
  const resendInviteAsync = useBuildersStore((s) => s.resendInviteAsync);
  const forceLogoutAsync = useBuildersStore((s) => s.forceLogoutAsync);
  const storeCities = useCitiesStore((s) => s.cities);
  const loadCities = useCitiesStore((s) => s.loadCities);

  React.useEffect(() => {
    void loadCities(true);
    void loadBuilders(true);
  }, [loadCities, loadBuilders]);

  const CITY_FILTER_OPTIONS = React.useMemo<DropdownOption<string>[]>(
    () => mergeBuilderCities(storeCities).map((c) => ({ value: String(c.value), label: c.label })),
    [storeCities],
  );

  const search = searchParams.get('search') ?? '';
  const typeFilter = searchParams.get('type');
  const cityFilter = searchParams.get('city_id');
  const statusFilter = searchParams.get('status');
  const showDeleted = searchParams.get('show_deleted') === 'true';
  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);
  const perPage = 20;

  const [sortBy, setSortBy] = React.useState<string>('name');
  const [sortOrder, setSortOrder] = React.useState<SortDirection>('asc');

  const [addOpen, setAddOpen] = React.useState(false);
  const [editBuilder, setEditBuilder] = React.useState<BuilderRecord | null>(null);
  const [citiesBuilder, setCitiesBuilder] = React.useState<BuilderRecord | null>(null);
  const [deleteBlocked, setDeleteBlocked] = React.useState<{
    name: string;
    details: BuilderDeleteBlockDetails;
  } | null>(null);
  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = React.useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setNotice({ type, message });
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setNotice(null), 3400);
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

  const filteredBuilders = React.useMemo(() => {
    const term = search.trim().toLowerCase();
    return builders
      .filter((b) => {
        if (!showDeleted && b.status === 'deleted') return false;
        if (
          term &&
          !b.name.toLowerCase().includes(term) &&
          !b.login_email.toLowerCase().includes(term) &&
          !b.contact_email.toLowerCase().includes(term) &&
          !b.contact_mobile.includes(term) &&
          !b.builder_code.toLowerCase().includes(term)
        ) {
          return false;
        }
        if (typeFilter && b.type !== typeFilter) return false;
        if (cityFilter && !b.cities.some((c) => String(c.id) === cityFilter)) return false;
        if (statusFilter && b.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const mult = sortOrder === 'asc' ? 1 : -1;
        if (sortBy === 'created_at') {
          return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * mult;
        }
        return a.name.localeCompare(b.name) * mult;
      });
  }, [builders, showDeleted, search, typeFilter, cityFilter, statusFilter, sortBy, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredBuilders.length / perPage));
  const paginatedBuilders = filteredBuilders.slice((page - 1) * perPage, page * perPage);
  const hasFilters = Boolean(search || typeFilter || cityFilter || statusFilter || showDeleted);

  const columns: DataTableColumn<BuilderRecord>[] = React.useMemo(
    () => [
      {
        key: 'builder_code',
        header: 'Code',
        cell: (row) => (
          <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium">
            {row.builder_code}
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
              href={`/super-admin/builders/${encodeRouteId(row.id)}`}
              className="font-semibold text-foreground hover:text-primary hover:underline"
            >
              {row.name}
            </Link>
            <p className="text-xs text-muted-foreground">
              {row.authorized_contact} · {row.login_email}
            </p>
          </div>
        ),
      },
      {
        key: 'type',
        header: 'Type',
        cell: (row) => (
          <span className="rounded-md border border-border bg-muted/40 px-2 py-0.5 text-xs font-medium">
            {formatBuilderType(row.type)}
          </span>
        ),
      },
      {
        key: 'cities',
        header: 'Cities',
        cell: (row) =>
          row.cities.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {row.cities.map((c) => (
                <span
                  key={c.id}
                  className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium"
                >
                  {c.name}
                </span>
              ))}
            </div>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        key: 'rera_number',
        header: 'RERA',
        cell: (row) =>
          row.rera_number ? (
            <span className="text-xs text-muted-foreground">{row.rera_number}</span>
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
        key: 'projects',
        header: 'Projects',
        className: 'text-right tabular-nums font-medium',
        cell: (row) => row.projects.length,
      },
      {
        key: 'actions',
        header: 'Actions',
        className: 'text-right',
        cell: (row) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={`Actions for ${row.name}`}
              >
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem asChild>
                <Link href={`/super-admin/builders/${encodeRouteId(row.id)}`}>
                  <Eye className="mr-2 h-4 w-4" />
                  View Detail
                </Link>
              </DropdownMenuItem>
              {row.status === 'deleted' ? (
                <DropdownMenuItem
                  onClick={() => {
                    void restoreAsync(row.id).then((res) => {
                      if (res.ok) showNotice(`${row.name} restored`);
                      else showNotice(res.error ?? 'Failed to restore', 'error');
                    });
                  }}
                >
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Restore
                </DropdownMenuItem>
              ) : (
                <>
                  <DropdownMenuItem onClick={() => setEditBuilder(row)}>
                    <Edit className="mr-2 h-4 w-4" />
                    Edit
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setCitiesBuilder(row)}>
                    <MapPin className="mr-2 h-4 w-4" />
                    Manage Cities
                  </DropdownMenuItem>
                  {row.status === 'pending_setup' ? (
                    <>
                      <DropdownMenuItem
                        onClick={() => {
                          void resendInviteAsync(row.id).then((res) => {
                            if (res.ok) showNotice(`Invite resent to ${row.login_email}`);
                            else showNotice(res.error ?? 'Failed to resend invite', 'error');
                          });
                        }}
                      >
                        <Mail className="mr-2 h-4 w-4" />
                        Resend Invite
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link href={`/builder-invite/${row.invite_status.invite_token}`}>
                          <Eye className="mr-2 h-4 w-4" />
                          Preview Builder Invite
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
                            showNotice(res.error ?? 'Failed to revoke sessions', 'error');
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
                        const next = row.status === 'active' ? 'deactivated' : 'active';
                        void changeStatusAsync(row.id, next).then((res) => {
                          if (res.ok) {
                            showNotice(
                              next === 'deactivated' && (res.projectsArchived ?? 0) > 0
                                ? `${row.name} deactivated (${res.projectsArchived} project(s) auto-archived)`
                                : `${row.name} status updated to ${next}`,
                            );
                          } else {
                            showNotice(res.error ?? 'Failed to update status', 'error');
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
                        if (!res.ok && res.deleteBlocked) {
                          setDeleteBlocked({ name: row.name, details: res.deleteBlocked });
                          return;
                        }
                        if (res.ok) showNotice(`${row.name} deleted`);
                        else showNotice(res.error ?? 'Cannot delete builder', 'error');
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
        ),
      },
    ],
    [changeStatusAsync, forceLogoutAsync, resendInviteAsync, restoreAsync, showNotice, softDeleteAsync],
  );

  return (
    <PageContainer className="max-w-[1440px] space-y-5">
      <PageHeader
        title="Builders"
        description="Onboard builder companies (separate entity, single Owner login with mandatory 2FA), multi-city mapping, and agreements."
        className="border-b-0 pb-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() =>
                showNotice(`Excel export preview: Builders (${filteredBuilders.length} rows)`)
              }
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export Excel
            </Button>
            <Button type="button" size="sm" className="gap-1.5" onClick={() => setAddOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add Builder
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
            <Button type="button" variant="outline" size="sm" onClick={() => void loadBuilders(true)}>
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
          <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-3">
            <StaticDropdown
              options={TYPE_FILTER_OPTIONS}
              value={typeFilter}
              onChange={(val) => setParams({ type: typeof val === 'string' ? val : null, page: '1' })}
              placeholder="All Types"
              searchable={false}
            />
            <StaticDropdown
              options={CITY_FILTER_OPTIONS}
              value={cityFilter}
              onChange={(val) => setParams({ city_id: typeof val === 'string' ? val : null, page: '1' })}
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
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Switch
                id="show-deleted-builders"
                checked={showDeleted}
                onCheckedChange={(checked) =>
                  setParams({ show_deleted: checked ? 'true' : null, page: '1' })
                }
              />
              <Label htmlFor="show-deleted-builders" className="cursor-pointer text-xs font-medium">
                Show Deleted
              </Label>
            </div>
            {hasFilters ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setParams({
                    search: null,
                    type: null,
                    city_id: null,
                    status: null,
                    show_deleted: null,
                    page: '1',
                  })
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
          data={paginatedBuilders}
          rowKey={(row) => row.id}
          isLoading={isLoading && builders.length === 0}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={(col) => {
            if (sortBy === col) setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
            else {
              setSortBy(col);
              setSortOrder('asc');
            }
          }}
          emptyTitle={hasFilters ? 'No builders found matching filters' : 'No builders yet'}
          emptyDescription={
            hasFilters
              ? 'Try clearing your filter criteria.'
              : 'Click "Add Builder" to send your first onboarding invite.'
          }
          pagination={
            filteredBuilders.length > 0
              ? {
                  page,
                  totalPages,
                  total: filteredBuilders.length,
                  onPageChange: (next) => setParams({ page: String(next) }),
                }
              : undefined
          }
        />
      </Card>

      <AddBuilderModal
        open={addOpen}
        onOpenChange={setAddOpen}
        onSubmit={async (input) => {
          const res = await createBuilderAsync(input);
          if (res.ok) showNotice(`Invite sent to ${input.login_email}`);
          return res;
        }}
      />

      <EditBuilderModal
        builder={editBuilder}
        onOpenChange={(open) => {
          if (!open) setEditBuilder(null);
        }}
        onSubmit={async (id, input) => {
          const res = await updateBuilderAsync(id, input);
          if (res.ok) showNotice('Builder updated');
          return res;
        }}
      />

      <AddBuilderCitiesModal
        builder={citiesBuilder}
        onOpenChange={(open) => {
          if (!open) setCitiesBuilder(null);
        }}
        onAddCities={(id, cityIds) => {
          void addCitiesAsync(id, cityIds).then((res) => {
            if (res.ok) showNotice('Cities added');
            else showNotice(res.error ?? 'Failed to add cities', 'error');
          });
        }}
      />

      <DeleteBuilderBlockedModal
        blocked={deleteBlocked}
        onOpenChange={(open) => {
          if (!open) setDeleteBlocked(null);
        }}
      />
    </PageContainer>
  );
}
