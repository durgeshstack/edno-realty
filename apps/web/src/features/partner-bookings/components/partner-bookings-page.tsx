'use client';

import * as React from 'react';
import Link from 'next/link';
import { Eye, Search } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { DateRangePicker } from '@/components/common/date-range-picker';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { encodeRouteId } from '@/lib/url-id';
import { cn } from '@/lib/utils';
import {
  partnerBookingsApi,
  type PartnerBookingFiltersResponse,
  type PartnerBookingListItem,
  type PartnerBookingStatsResponse,
} from '../api/partner-bookings-api';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function getBookingBadgeClass(status: string): string {
  switch (status) {
    case 'confirmed':
      return 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';
    case 'rejected':
    case 'cancelled':
    case 'auto_cancelled':
      return 'border-destructive/20 bg-destructive/10 text-destructive';
    default:
      return 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400';
  }
}

export function PartnerBookingsPage(): React.JSX.Element {
  const [bookings, setBookings] = React.useState<PartnerBookingListItem[]>([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [stats, setStats] = React.useState<PartnerBookingStatsResponse | null>(null);
  const [filtersData, setFiltersData] = React.useState<PartnerBookingFiltersResponse | null>(null);

  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [projectId, setProjectId] = React.useState('all');
  const [commissionStatus, setCommissionStatus] = React.useState('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadBookings = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [listRes, statsRes] = await Promise.all([
        partnerBookingsApi.list({
          search: search.trim() || undefined,
          status: status !== 'all' ? status : undefined,
          project_id: projectId !== 'all' ? Number(projectId) : undefined,
          commission_status: commissionStatus !== 'all' ? commissionStatus : undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          page,
          limit: 20,
        }),
        partnerBookingsApi.getStats(),
      ]);
      setBookings(listRes.data);
      setTotal(listRes.pagination.total);
      setTotalPages(listRes.pagination.total_pages);
      setStats(statsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load bookings. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [search, status, projectId, commissionStatus, dateFrom, dateTo, page]);

  React.useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  React.useEffect(() => {
    void partnerBookingsApi
      .getFilters()
      .then(setFiltersData)
      .catch(() => undefined);
  }, []);

  const statusOptions = React.useMemo<DropdownOption<string>[]>(
    () => [{ value: 'all', label: 'All Statuses' }, ...(filtersData?.statuses ?? [])],
    [filtersData],
  );

  const projectOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: 'all', label: 'All Projects' },
      ...(filtersData?.projects ?? []).map((p) => ({ value: String(p.id), label: p.name })),
    ],
    [filtersData],
  );

  const commStatusOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: 'all', label: 'All Commission Statuses' },
      ...(filtersData?.commission_statuses ?? []),
    ],
    [filtersData],
  );

  const columns: DataTableColumn<PartnerBookingListItem>[] = [
    {
      key: 'booking_code',
      header: 'Booking Code',
      cell: (row) => (
        <Link
          href={`/partner/bookings/${encodeRouteId(row.id)}`}
          className="font-mono text-xs font-semibold text-primary hover:underline"
        >
          {row.booking_code}
        </Link>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      cell: (row) => (
        <div>
          <p className="text-sm font-medium text-foreground">{row.customer.name}</p>
          <p className="font-mono text-xs text-muted-foreground">{row.customer.mobile}</p>
        </div>
      ),
    },
    {
      key: 'project',
      header: 'Project & Unit',
      cell: (row) => (
        <div>
          <p className="text-sm text-foreground">{row.project.name}</p>
          <p className="text-xs text-muted-foreground">
            {row.unit.unit_number} · {row.unit.unit_type}
          </p>
        </div>
      ),
    },
    {
      key: 'total_value',
      header: 'Booking Value',
      className: 'text-right tabular-nums font-medium',
      cell: (row) => formatInr(row.total_value),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <span
          className={cn(
            'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium',
            getBookingBadgeClass(row.status),
          )}
        >
          {row.status_display}
        </span>
      ),
    },
    {
      key: 'commission',
      header: 'Commission',
      cell: (row) =>
        row.commission ? (
          <div className="text-xs">
            <p className="font-semibold text-foreground tabular-nums">
              {formatInr(row.commission.amount)}
            </p>
            <p className="text-muted-foreground">{row.commission.status_display}</p>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">Pending calc</span>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cell: (row) => (
        <Button size="sm" variant="ghost" asChild>
          <Link href={`/partner/bookings/${encodeRouteId(row.id)}`}>
            <Eye className="mr-1 h-3.5 w-3.5" /> View
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="My Bookings"
        description="Read-only view of bookings attributed to your submitted leads and their commission status."
      />

      {/* 5 Mini KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Total Bookings</p>
          <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
            {stats?.total_bookings ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Confirmed</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {stats?.confirmed ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Under Verification</p>
          <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {stats?.under_verification ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Cancelled</p>
          <p className="mt-1 text-2xl font-bold text-destructive tabular-nums">
            {stats?.cancelled ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Total Commission</p>
          <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
            {formatInr(stats?.total_commission_earned ?? 0)}
          </p>
        </Card>
      </div>

      {/* Filters */}
      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="space-y-1">
          <Label className="text-xs">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Code, customer, unit..."
              className="pl-8"
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Status</Label>
          <StaticDropdown<string>
            options={statusOptions}
            value={status}
            onChange={(v) => {
              setStatus(typeof v === 'string' ? v : 'all');
              setPage(1);
            }}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Project</Label>
          <StaticDropdown<string>
            options={projectOptions}
            value={projectId}
            onChange={(v) => {
              setProjectId(typeof v === 'string' ? v : 'all');
              setPage(1);
            }}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Commission</Label>
          <StaticDropdown<string>
            options={commStatusOptions}
            value={commissionStatus}
            onChange={(v) => {
              setCommissionStatus(typeof v === 'string' ? v : 'all');
              setPage(1);
            }}
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-xs">Date Range</Label>
          <DateRangePicker
            id="pb-date-range"
            from={dateFrom}
            to={dateTo}
            onChange={(range) => {
              setDateFrom(range.from);
              setDateTo(range.to);
              setPage(1);
            }}
          />
        </div>
      </Card>

      {error ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => void loadBookings()}>
            Retry
          </Button>
        </Card>
      ) : null}

      <DataTable
        columns={columns}
        data={bookings}
        rowKey={(r) => String(r.id)}
        isLoading={loading && bookings.length === 0}
        pagination={{ page, totalPages, total, onPageChange: setPage }}
        emptyTitle="No bookings yet"
        emptyDescription="Bookings from your submitted leads will appear here."
      />
    </PageContainer>
  );
}
