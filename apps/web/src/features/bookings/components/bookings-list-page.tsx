'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Edit,
  Eye,
  FileSpreadsheet,
  MoreVertical,
  Plus,
  Trash2,
  XCircle,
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { encodeRouteId } from '@/lib/url-id';
import { useBuildersStore } from '@/features/builders/stores/builders-store';
import { useCitiesStore } from '@/features/cities/stores/cities-store';
import { useProjectsStore } from '@/features/projects/stores/projects-store';
import { formatINR } from '../data/mock-bookings-data';
import { useBookingsStore } from '../stores/bookings-store';
import type { BookingRecord } from '../types';
import {
  BookingStatusBadge,
  CancelBookingModal,
  CreateBookingModal,
  CrmRejectModal,
  CrmVerifyModal,
  EditBookingModal,
} from './booking-modals';

const STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'pending', label: 'Pending Builder' },
  { value: 'builder_confirmed', label: 'Builder Confirmed' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'auto_cancelled', label: 'Auto-Cancelled' },
];

const PARTNER_FILTER_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Sources' },
  { value: 'attributed', label: 'Partner Attributed' },
  { value: 'direct', label: 'Direct (No Partner)' },
];

export interface BookingsListPageProps {
  roleScope: 'super_admin' | 'city_admin';
  scopedCityId?: number;
}

export function BookingsListPage({
  roleScope,
  scopedCityId,
}: BookingsListPageProps): React.JSX.Element {
  const bookings = useBookingsStore((s) => s.bookings);
  const isLoading = useBookingsStore((s) => s.isLoading);
  const loadBookings = useBookingsStore((s) => s.loadBookings);
  const editBookingAsync = useBookingsStore((s) => s.editBookingAsync);
  const crmVerifyAsync = useBookingsStore((s) => s.crmVerifyAsync);
  const rejectAsync = useBookingsStore((s) => s.rejectAsync);
  const cancelBookingAsync = useBookingsStore((s) => s.cancelBookingAsync);
  const cities = useCitiesStore((s) => s.cities);
  const loadCities = useCitiesStore((s) => s.loadCities);
  const builders = useBuildersStore((s) => s.builders);
  const loadBuilders = useBuildersStore((s) => s.loadBuilders);
  const projects = useProjectsStore((s) => s.projects);
  const loadProjects = useProjectsStore((s) => s.loadProjects);

  React.useEffect(() => {
    void loadBookings(true);
    void loadCities(true);
    void loadBuilders(true);
    void loadProjects(true);
  }, [loadBookings, loadCities, loadBuilders, loadProjects]);

  const [search, setSearch] = React.useState('');
  const [cityFilter, setCityFilter] = React.useState('all');
  const [builderFilter, setBuilderFilter] = React.useState('all');
  const [projectFilter, setProjectFilter] = React.useState('all');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [partnerFilter, setPartnerFilter] = React.useState('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [showCancelled, setShowCancelled] = React.useState(false);
  const [sortBy, setSortBy] = React.useState('created_at');
  const [sortOrder, setSortOrder] = React.useState<SortDirection>('desc');

  const [createOpen, setCreateOpen] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState<BookingRecord | null>(null);
  const [verifyTarget, setVerifyTarget] = React.useState<BookingRecord | null>(null);
  const [rejectTarget, setRejectTarget] = React.useState<BookingRecord | null>(null);
  const [cancelTarget, setCancelTarget] = React.useState<BookingRecord | null>(null);
  const [notice, setNotice] = React.useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const detailBasePath =
    roleScope === 'city_admin' ? '/city-admin/bookings' : '/super-admin/bookings';

  const showNotice = React.useCallback((type: 'ok' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4000);
  }, []);

  const cityOptions = React.useMemo<DropdownOption<string>[]>(() => {
    const map = new Map<number, string>();
    for (const c of cities) map.set(c.id, `${c.name} (${c.state.code})`);
    for (const b of bookings) map.set(b.project.city.id, b.project.city.name);
    return [
      { value: 'all', label: 'All Cities' },
      ...Array.from(map.entries()).map(([id, label]) => ({ value: String(id), label })),
    ];
  }, [cities, bookings]);

  const builderOptions = React.useMemo<DropdownOption<string>[]>(() => {
    const map = new Map<number, string>();
    for (const b of builders) map.set(b.id, b.name);
    for (const bk of bookings) map.set(bk.builder.id, bk.builder.name);
    return [
      { value: 'all', label: 'All Builders' },
      ...Array.from(map.entries()).map(([id, label]) => ({ value: String(id), label })),
    ];
  }, [builders, bookings]);

  const projectOptions = React.useMemo<DropdownOption<string>[]>(() => {
    const map = new Map<number, { name: string; city_id: number; builder_id: number }>();
    for (const p of projects) {
      map.set(p.id, { name: p.name, city_id: p.city.id, builder_id: p.builder.id });
    }
    for (const bk of bookings) {
      map.set(bk.project.id, {
        name: bk.project.name,
        city_id: bk.project.city.id,
        builder_id: bk.builder.id,
      });
    }
    const list = Array.from(map.entries()).filter(([, p]) => {
      if (roleScope === 'city_admin' && scopedCityId !== undefined && p.city_id !== scopedCityId) return false;
      if (roleScope === 'super_admin' && cityFilter !== 'all' && String(p.city_id) !== cityFilter) {
        return false;
      }
      if (builderFilter !== 'all' && String(p.builder_id) !== builderFilter) return false;
      return true;
    });
    return [
      { value: 'all', label: 'All Projects' },
      ...list.map(([id, p]) => ({ value: String(id), label: p.name })),
    ];
  }, [projects, bookings, roleScope, scopedCityId, cityFilter, builderFilter]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings
      .filter((b) => {
        if (roleScope === 'city_admin' && scopedCityId !== undefined && b.project.city.id !== scopedCityId) return false;
        if (
          !showCancelled &&
          statusFilter === 'all' &&
          ['cancelled', 'rejected', 'auto_cancelled'].includes(b.status)
        ) {
          return false;
        }
        if (roleScope === 'super_admin' && cityFilter !== 'all' && String(b.project.city.id) !== cityFilter) {
          return false;
        }
        if (builderFilter !== 'all' && String(b.builder.id) !== builderFilter) return false;
        if (projectFilter !== 'all' && String(b.project.id) !== projectFilter) return false;
        if (statusFilter !== 'all' && b.status !== statusFilter) return false;
        if (partnerFilter === 'attributed' && !b.partner) return false;
        if (partnerFilter === 'direct' && b.partner) return false;
        if (dateFrom && b.booking_date < dateFrom) return false;
        if (dateTo && b.booking_date > dateTo) return false;
        if (q) {
          const hay = `${b.booking_code} ${b.customer.name} ${b.customer.mobile} ${b.unit.unit_number} ${b.project.name}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortOrder === 'asc' ? 1 : -1;
        if (sortBy === 'booking_date') return a.booking_date.localeCompare(b.booking_date) * dir;
        return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * dir;
      });
  }, [
    bookings,
    roleScope,
    scopedCityId,
    showCancelled,
    cityFilter,
    builderFilter,
    projectFilter,
    statusFilter,
    partnerFilter,
    dateFrom,
    dateTo,
    search,
    sortBy,
    sortOrder,
  ]);

  const pendingCrmCount = React.useMemo(
    () =>
      bookings.filter(
        (b) =>
          b.status === 'builder_confirmed' &&
          (roleScope === 'super_admin' || scopedCityId === undefined || b.project.city.id === scopedCityId),
      ).length,
    [bookings, roleScope, scopedCityId],
  );

  function handleSort(col: string): void {
    if (sortBy === col) {
      setSortOrder((p) => (p === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortOrder('desc');
    }
  }

  const columns: DataTableColumn<BookingRecord>[] = [
    {
      key: 'booking_code',
      header: 'Booking',
      cell: (row) => (
        <div>
          <Link
            href={`${detailBasePath}/${encodeRouteId(row.id)}`}
            className="font-mono text-xs font-semibold text-primary hover:underline"
          >
            {row.booking_code}
          </Link>
          <p className="text-[11px] text-muted-foreground">{row.booking_date}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      cell: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.customer.name}</p>
          <p className="text-[11px] text-muted-foreground">{row.customer.mobile}</p>
        </div>
      ),
    },
    {
      key: 'project',
      header: 'Project & Unit',
      cell: (row) => (
        <div>
          <p className="text-sm font-medium text-foreground">{row.project.name}</p>
          <p className="text-[11px] text-muted-foreground">
            {row.unit.unit_number} ({row.unit.unit_type}) · {row.project.city.name}
          </p>
        </div>
      ),
    },
    {
      key: 'partner',
      header: 'Partner',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.partner ? row.partner.name : 'Direct'}
        </span>
      ),
    },
    {
      key: 'amounts',
      header: 'Amount / Total',
      cell: (row) => (
        <div>
          <p className="text-xs font-medium tabular-nums text-foreground">
            {formatINR(row.booking_amount)}
          </p>
          <p className="text-[11px] tabular-nums text-muted-foreground">
            of {formatINR(row.total_value)}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <BookingStatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cell: (row) => {
        const canCancellable = ['pending', 'builder_confirmed', 'crm_verified', 'confirmed'].includes(
          row.status,
        );
        return (
          <div className="flex items-center justify-end gap-1">
            <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
              <Link
                href={`${detailBasePath}/${encodeRouteId(row.id)}`}
                aria-label={`View ${row.booking_code}`}
              >
                <Eye className="h-4 w-4" />
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={`Actions for ${row.booking_code}`}
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem asChild>
                  <Link href={`${detailBasePath}/${encodeRouteId(row.id)}`}>
                    <Eye className="mr-2 h-4 w-4" /> View Details
                  </Link>
                </DropdownMenuItem>
                {row.status === 'pending' ? (
                  <DropdownMenuItem onClick={() => setEditTarget(row)}>
                    <Edit className="mr-2 h-4 w-4" /> Edit Booking
                  </DropdownMenuItem>
                ) : null}
                {row.status === 'builder_confirmed' ? (
                  <>
                    <DropdownMenuItem onClick={() => setVerifyTarget(row)}>
                      <CheckCircle2 className="mr-2 h-4 w-4" /> CRM Verify
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => setRejectTarget(row)}
                    >
                      <XCircle className="mr-2 h-4 w-4" /> CRM Reject
                    </DropdownMenuItem>
                  </>
                ) : null}
                {canCancellable ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => setCancelTarget(row)}
                    >
                      <Trash2 className="mr-2 h-4 w-4" /> Cancel Booking
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={`Bookings${pendingCrmCount > 0 ? ` (${pendingCrmCount} awaiting CRM verify)` : ''}`}
        description="Manage dual-verified bookings, unit locks, builder confirmation, CRM verification, and cancellations."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                showNotice('ok', 'Bookings_2026-12-20.xlsx export queued (preview mode).')
              }
            >
              <FileSpreadsheet className="mr-1.5 h-4 w-4" />
              Export Excel
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Add Booking
            </Button>
          </div>
        }
      />

      {notice ? (
        <div
          className={
            notice.type === 'ok'
              ? 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400'
              : 'rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'
          }
        >
          {notice.text}
        </div>
      ) : null}

      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-60">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search code, customer, unit..."
            />
          </div>
          {roleScope === 'super_admin' ? (
            <div className="w-36">
              <StaticDropdown<string>
                options={cityOptions}
                value={cityFilter}
                onChange={(val) => {
                  setCityFilter((val as string) ?? 'all');
                  setProjectFilter('all');
                }}
              />
            </div>
          ) : null}
          <div className="w-40">
            <StaticDropdown<string>
              options={builderOptions}
              value={builderFilter}
              onChange={(val) => {
                setBuilderFilter((val as string) ?? 'all');
                setProjectFilter('all');
              }}
            />
          </div>
          <div className="w-44">
            <StaticDropdown<string>
              options={projectOptions}
              value={projectFilter}
              onChange={(val) => setProjectFilter((val as string) ?? 'all')}
            />
          </div>
          <div className="w-40">
            <StaticDropdown<string>
              options={STATUS_OPTIONS}
              value={statusFilter}
              onChange={(val) => setStatusFilter((val as string) ?? 'all')}
            />
          </div>
          <div className="w-40">
            <StaticDropdown<string>
              options={PARTNER_FILTER_OPTIONS}
              value={partnerFilter}
              onChange={(val) => setPartnerFilter((val as string) ?? 'all')}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">Booking Date:</span>
            <Input
              type="date"
              aria-label="Date From"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-8 w-36 text-xs"
            />
            <span className="text-muted-foreground">to</span>
            <Input
              type="date"
              aria-label="Date To"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-8 w-36 text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id="show-cancelled-bookings"
              checked={showCancelled}
              onCheckedChange={setShowCancelled}
            />
            <Label htmlFor="show-cancelled-bookings" className="text-xs text-muted-foreground">
              Show Cancelled / Rejected
            </Label>
          </div>
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={filtered}
        rowKey={(row) => String(row.id)}
        isLoading={isLoading && bookings.length === 0}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortChange={handleSort}
        emptyTitle="No bookings found"
        emptyDescription="No bookings match the selected filters."
      />

      <CreateBookingModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        scopedCityId={roleScope === 'city_admin' ? scopedCityId : undefined}
        onSuccess={(msg) => showNotice('ok', msg)}
      />

      <EditBookingModal
        booking={editTarget}
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
        onSave={async (id, input) => {
          const res = await editBookingAsync(id, input);
          if (res.ok) showNotice('ok', 'Booking updated and builder notified.');
          return res;
        }}
      />

      <CrmVerifyModal
        booking={verifyTarget}
        open={Boolean(verifyTarget)}
        onOpenChange={(open) => {
          if (!open) setVerifyTarget(null);
        }}
        onConfirm={(notes) => {
          if (!verifyTarget) return;
          void crmVerifyAsync(verifyTarget.id, notes).then((res) => {
            if (res.ok) {
              showNotice('ok', 'Booking confirmed. Unit locked as booked & commission triggered.');
            } else {
              showNotice('error', res.error ?? 'Failed to verify booking.');
            }
          });
        }}
      />

      <CrmRejectModal
        booking={rejectTarget}
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null);
        }}
        onConfirm={(reason) => {
          if (!rejectTarget) return;
          void rejectAsync(rejectTarget.id, reason).then((res) => {
            if (res.ok) showNotice('ok', 'Booking rejected and unit released.');
            else showNotice('error', res.error ?? 'Failed to reject booking.');
          });
        }}
      />

      <CancelBookingModal
        booking={cancelTarget}
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
        onConfirm={(category, reason) => {
          if (!cancelTarget) return;
          void cancelBookingAsync(cancelTarget.id, category, reason).then((res) => {
            if (res.ok) {
              showNotice(
                'ok',
                res.clawbackStatus === 'triggered'
                  ? 'Booking cancelled, unit released, and commission clawback triggered.'
                  : 'Booking cancelled and unit released.',
              );
            } else {
              showNotice('error', res.error ?? 'Failed to cancel booking.');
            }
          });
        }}
      />
    </PageContainer>
  );
}
