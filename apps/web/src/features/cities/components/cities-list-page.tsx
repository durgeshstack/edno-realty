'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Download,
  Edit,
  Eye,
  FileSpreadsheet,
  FileText,
  MoreVertical,
  Plus,
  Power,
  RotateCcw,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import type { DropdownOption, SortDirection } from '@real-estate/shared';
import { SearchInput } from '@/components/common/search-input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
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
import { INDIAN_STATES } from '../data/mock-cities-data';
import { useCitiesStore } from '../stores/cities-store';
import type { CityRecord } from '../types';
import {
  AddCityModal,
  AssignAdminModal,
  DeleteCityModal,
  EditCityModal,
  StatusBlockedModal,
} from './city-modals';
import { CsvUploadModal } from './csv-upload-modal';

const STATE_FILTER_OPTIONS: DropdownOption<string>[] = INDIAN_STATES.map((s) => ({
  value: String(s.id),
  label: `${s.name} (${s.code})`,
}));

const STATUS_FILTER_OPTIONS: DropdownOption<string>[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const ADMIN_FILTER_OPTIONS: DropdownOption<string>[] = [
  { value: 'assigned', label: 'Assigned' },
  { value: 'unassigned', label: 'Unassigned' },
];

export function CitiesListPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const states = useCitiesStore((s) => s.states);
  const cities = useCitiesStore((s) => s.cities);
  const admins = useCitiesStore((s) => s.admins);
  const isLoading = useCitiesStore((s) => s.isLoading);
  const loadError = useCitiesStore((s) => s.error);
  const isUnauthorized = useCitiesStore((s) => s.isUnauthorized);
  const loadCities = useCitiesStore((s) => s.loadCities);
  const createCityAsync = useCitiesStore((s) => s.createCityAsync);
  const updateCityAsync = useCitiesStore((s) => s.updateCityAsync);
  const changeCityStatusAsync = useCitiesStore((s) => s.changeCityStatusAsync);
  const softDeleteCityAsync = useCitiesStore((s) => s.softDeleteCityAsync);
  const restoreCityAsync = useCitiesStore((s) => s.restoreCityAsync);
  const assignCityAdminAsync = useCitiesStore((s) => s.assignCityAdminAsync);
  const unassignCityAdminAsync = useCitiesStore((s) => s.unassignCityAdminAsync);
  const bulkCreateCitiesAsync = useCitiesStore((s) => s.bulkCreateCitiesAsync);

  React.useEffect(() => {
    void loadCities(true);
  }, [loadCities]);

  // URL-synced filters
  const search = searchParams.get('search') ?? '';
  const stateFilter = searchParams.get('state_id');
  const statusFilter = searchParams.get('status');
  const adminFilter = searchParams.get('admin');
  const showDeleted = searchParams.get('show_deleted') === 'true';
  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);
  const perPage = 20;

  const [sortBy, setSortBy] = React.useState<string>('name');
  const [sortOrder, setSortOrder] = React.useState<SortDirection>('asc');

  // Modals
  const [addOpen, setAddOpen] = React.useState(false);
  const [csvOpen, setCsvOpen] = React.useState(false);
  const [editCity, setEditCity] = React.useState<CityRecord | null>(null);
  const [deleteCity, setDeleteCity] = React.useState<CityRecord | null>(null);
  const [statusBlockedCity, setStatusBlockedCity] = React.useState<CityRecord | null>(null);
  const [assignCity, setAssignCity] = React.useState<CityRecord | null>(null);

  // Toast notice
  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const noticeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = React.useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setNotice({ type, message });
    showFeedbackFromNotice(message, type);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNotice(null), 3200);
  }, []);

  React.useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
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

  const adminById = React.useMemo(() => new Map(admins.map((a) => [a.id, a])), [admins]);
  const unassignedAdmins = React.useMemo(() => admins.filter((a) => a.city_id === null), [admins]);

  const filteredCities = React.useMemo(() => {
    const term = search.trim().toLowerCase();
    return cities
      .filter((city) => {
        if (!showDeleted && city.is_deleted) return false;
        if (term && !city.name.toLowerCase().includes(term) && !city.state.name.toLowerCase().includes(term)) {
          return false;
        }
        if (stateFilter && String(city.state.id) !== stateFilter) return false;
        if (statusFilter && city.status !== statusFilter) return false;
        if (adminFilter === 'assigned' && city.city_admin_id === null) return false;
        if (adminFilter === 'unassigned' && city.city_admin_id !== null) return false;
        return true;
      })
      .sort((a, b) => {
        const mult = sortOrder === 'asc' ? 1 : -1;
        switch (sortBy) {
          case 'state':
            return a.state.name.localeCompare(b.state.name) * mult;
          case 'status':
            return a.status.localeCompare(b.status) * mult;
          case 'created_at':
            return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * mult;
          case 'name':
          default:
            return a.name.localeCompare(b.name) * mult;
        }
      });
  }, [cities, showDeleted, search, stateFilter, statusFilter, adminFilter, sortBy, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredCities.length / perPage));
  const paginatedCities = filteredCities.slice((page - 1) * perPage, page * perPage);

  const hasFilters = Boolean(search || stateFilter || statusFilter || adminFilter || showDeleted);

  const handleSortChange = (colKey: string) => {
    if (sortBy === colKey) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(colKey);
      setSortOrder('asc');
    }
  };

  const handleToggleStatus = React.useCallback(
    async (city: CityRecord) => {
      const nextStatus = city.status === 'active' ? 'inactive' : 'active';
      const res = await changeCityStatusAsync(city.id, nextStatus);
      if (!res.ok) {
        if (res.blocked) {
          setStatusBlockedCity(city);
        } else {
          showNotice(res.error ?? 'Could not change status', 'error');
        }
        return;
      }
      showNotice(`Status updated to ${nextStatus}`);
    },
    [changeCityStatusAsync, showNotice],
  );

  const columns: DataTableColumn<CityRecord>[] = React.useMemo(
    () => [
      {
        key: 'name',
        header: 'Name',
        sortable: true,
        cell: (row) => (
          <div className={cn('space-y-0.5', row.is_deleted && 'opacity-60')}>
            <Link
              href={`/super-admin/cities/${encodeRouteId(row.id)}`}
              className="font-semibold text-foreground hover:text-primary hover:underline"
            >
              {row.name}
            </Link>
            <p className="text-[11px] text-muted-foreground">/{row.slug}</p>
          </div>
        ),
      },
      {
        key: 'state',
        header: 'State',
        sortable: true,
        cell: (row) => (
          <span
            title={row.state.name}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-foreground"
          >
            {row.state.code}
            <span className="hidden text-muted-foreground sm:inline">· {row.state.name}</span>
          </span>
        ),
      },
      {
        key: 'admin',
        header: 'Admin',
        cell: (row) => {
          const admin = row.city_admin_id ? adminById.get(row.city_admin_id) : null;
          if (!admin) return <span className="text-muted-foreground">—</span>;
          return (
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{admin.name}</p>
              <p className="truncate text-[11px] text-muted-foreground">{admin.email}</p>
            </div>
          );
        },
      },
      {
        key: 'partners',
        header: 'Partners',
        className: 'text-right tabular-nums',
        cell: (row) => row.stats.active_partners,
      },
      {
        key: 'builders',
        header: 'Builders',
        className: 'text-right tabular-nums',
        cell: (row) => row.stats.active_builders,
      },
      {
        key: 'projects',
        header: 'Projects',
        className: 'text-right tabular-nums',
        cell: (row) => row.stats.active_projects,
      },
      {
        key: 'status',
        header: 'Status',
        sortable: true,
        cell: (row) => {
          if (row.is_deleted) {
            return (
              <span className="inline-flex items-center rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-semibold text-destructive">
                Deleted
              </span>
            );
          }
          return (
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                row.status === 'active'
                  ? 'bg-success/10 text-success'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  row.status === 'active' ? 'bg-success' : 'bg-muted-foreground',
                )}
              />
              {row.status === 'active' ? 'Active' : 'Inactive'}
            </span>
          );
        },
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
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem asChild>
                <Link href={`/super-admin/cities/${encodeRouteId(row.id)}`}>
                  <Eye className="mr-2 h-4 w-4" />
                  View Detail
                </Link>
              </DropdownMenuItem>
              {row.is_deleted ? (
                <DropdownMenuItem
                  onClick={() => {
                    void restoreCityAsync(row.id).then((res) => {
                      if (res.ok) showNotice(`City "${row.name}" restored`);
                      else showNotice(res.error ?? 'Could not restore city', 'error');
                    });
                  }}
                >
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Restore City
                </DropdownMenuItem>
              ) : (
                <>
                  <DropdownMenuItem onClick={() => setEditCity(row)}>
                    <Edit className="mr-2 h-4 w-4" />
                    Edit City
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleToggleStatus(row)}>
                    <Power className="mr-2 h-4 w-4" />
                    {row.status === 'active' ? 'Deactivate' : 'Activate'}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setAssignCity(row)}>
                    <UserPlus className="mr-2 h-4 w-4" />
                    {row.city_admin_id ? 'Reassign Admin' : 'Assign Admin'}
                  </DropdownMenuItem>
                  {row.city_admin_id ? (
                    <DropdownMenuItem
                      onClick={() => {
                        void unassignCityAdminAsync(row.id).then((res) => {
                          if (res.ok) showNotice('Admin unassigned');
                          else showNotice(res.error ?? 'Could not unassign admin', 'error');
                        });
                      }}
                    >
                      <UserMinus className="mr-2 h-4 w-4" />
                      Unassign Admin
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={() => setDeleteCity(row)}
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
    [adminById, handleToggleStatus, restoreCityAsync, showNotice, unassignCityAdminAsync],
  );

  return (
    <PageContainer className="max-w-[1440px] space-y-5">
      <PageHeader
        title="Cities"
        description="Manage operating cities, assign city admins, and bulk import cities via CSV. States are pre-seeded (read-only dropdown)."
        className="border-b-0 pb-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="gap-1.5">
                  <Download className="h-3.5 w-3.5" />
                  Export
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                <DropdownMenuItem
                  onClick={() =>
                    showNotice(`Export preview: Cities (${filteredCities.length} rows) as PDF`)
                  }
                >
                  <FileText className="mr-2 h-4 w-4" />
                  Export PDF
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    showNotice(`Export preview: Cities (${filteredCities.length} rows) as Excel`)
                  }
                >
                  <FileSpreadsheet className="mr-2 h-4 w-4" />
                  Export Excel
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setCsvOpen(true)}
            >
              <Upload className="h-3.5 w-3.5" />
              Upload CSV
            </Button>

            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              onClick={() => setAddOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              Add City
            </Button>
          </div>
        }
      />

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

      {/* Filter Bar */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="flex-1 lg:max-w-xs">
            <SearchInput
              value={search}
              onChange={(val) => setParams({ search: val || null, page: '1' })}
              placeholder="Search city name..."
            />
          </div>

          <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-3">
            <StaticDropdown
              options={STATE_FILTER_OPTIONS}
              value={stateFilter}
              onChange={(val) =>
                setParams({ state_id: typeof val === 'string' ? val : null, page: '1' })
              }
              placeholder="All States"
              searchPlaceholder="Search state..."
            />
            <StaticDropdown
              options={STATUS_FILTER_OPTIONS}
              value={statusFilter}
              onChange={(val) =>
                setParams({ status: typeof val === 'string' ? val : null, page: '1' })
              }
              placeholder="All Status"
              searchable={false}
            />
            <StaticDropdown
              options={ADMIN_FILTER_OPTIONS}
              value={adminFilter}
              onChange={(val) =>
                setParams({ admin: typeof val === 'string' ? val : null, page: '1' })
              }
              placeholder="All Admin"
              searchable={false}
            />
          </div>

          <div className="flex items-center justify-between gap-3 lg:justify-end">
            <div className="flex items-center gap-2">
              <Switch
                id="show-deleted-cities"
                checked={showDeleted}
                onCheckedChange={(checked) =>
                  setParams({ show_deleted: checked ? 'true' : null, page: '1' })
                }
              />
              <Label htmlFor="show-deleted-cities" className="cursor-pointer text-xs font-medium">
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
                    state_id: null,
                    status: null,
                    admin: null,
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

      {/* Cities Table */}
      {loadError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs text-destructive"
        >
          <span>{loadError}</span>
          {isUnauthorized ? (
            <Button asChild size="sm" variant="default">
              <Link href="/login">Sign in</Link>
            </Button>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={() => void loadCities(true)}>
              Retry
            </Button>
          )}
        </div>
      ) : null}

      <Card className="p-4 md:p-5">
        <DataTable
          columns={columns}
          data={paginatedCities}
          isLoading={isLoading && cities.length === 0}
          rowKey={(row) => row.id}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={handleSortChange}
          emptyTitle={hasFilters ? 'No cities found matching filters' : 'No cities yet'}
          emptyDescription={
            hasFilters
              ? 'Try clearing or adjusting your filter criteria.'
              : 'Click "Add City" or upload a CSV to add your first city.'
          }
          pagination={
            filteredCities.length > 0
              ? {
                  page,
                  totalPages,
                  total: filteredCities.length,
                  onPageChange: (nextPage) => setParams({ page: String(nextPage) }),
                }
              : undefined
          }
        />
      </Card>

      {/* Modals */}
      <AddCityModal
        open={addOpen}
        onOpenChange={setAddOpen}
        states={states}
        unassignedAdmins={unassignedAdmins}
        onSubmit={async (input) => {
          const res = await createCityAsync(input);
          if (res.ok) showNotice('City created and saved to database');
          return res;
        }}
      />

      <EditCityModal
        city={editCity}
        onOpenChange={(open) => {
          if (!open) setEditCity(null);
        }}
        onSubmit={async (cityId, input) => {
          const res = await updateCityAsync(cityId, input);
          if (res.ok) showNotice('City updated');
          return res;
        }}
      />

      <DeleteCityModal
        city={deleteCity}
        onOpenChange={(open) => {
          if (!open) setDeleteCity(null);
        }}
        onConfirmDelete={(cityId) => {
          void softDeleteCityAsync(cityId).then((res) => {
            if (res.ok) showNotice('City deleted');
            else showNotice(res.error ?? 'Could not delete city', 'error');
          });
        }}
      />

      <StatusBlockedModal
        city={statusBlockedCity}
        onOpenChange={(open) => {
          if (!open) setStatusBlockedCity(null);
        }}
      />

      <AssignAdminModal
        city={assignCity}
        currentAdmin={
          assignCity?.city_admin_id ? (adminById.get(assignCity.city_admin_id) ?? null) : null
        }
        unassignedAdmins={unassignedAdmins}
        onOpenChange={(open) => {
          if (!open) setAssignCity(null);
        }}
        onAssign={async (cityId, adminId) => {
          const res = await assignCityAdminAsync(cityId, adminId);
          if (res.ok) showNotice('Admin reassigned');
          return res;
        }}
      />

      <CsvUploadModal
        open={csvOpen}
        onOpenChange={setCsvOpen}
        existingCities={cities}
        onConfirm={async (rows) => {
          const res = await bulkCreateCitiesAsync(rows);
          if (res.ok) {
            showNotice(`${res.created} cities created${res.skipped ? ` (${res.skipped} skipped)` : ''}`);
          } else {
            showNotice(res.error ?? 'Bulk upload failed', 'error');
          }
          return { created: res.created };
        }}
      />
    </PageContainer>
  );
}
