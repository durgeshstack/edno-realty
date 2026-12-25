'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Clock, Download, Search, XCircle } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { DateRangePicker } from '@/components/common/date-range-picker';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  builderBookingsApi,
  type BuilderBookingListItem,
  type BuilderBookingsFiltersResponse,
  type BuilderBookingsStatsResponse,
  type BuilderBookingStatus,
} from '../api/builder-bookings-api';

const STATUS_BADGE: Record<BuilderBookingStatus, string> = {
  pending: 'border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400',
  builder_confirmed: 'border-blue-500/30 bg-blue-500/15 text-blue-700 dark:text-blue-400',
  crm_verified: 'border-blue-500/30 bg-blue-500/15 text-blue-700 dark:text-blue-400',
  confirmed: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  rejected: 'border-destructive/30 bg-destructive/15 text-destructive',
  cancelled: 'border-destructive/30 bg-destructive/15 text-destructive',
  auto_cancelled: 'border-border bg-muted text-muted-foreground',
};

const SORT_OPTIONS: DropdownOption<string>[] = [
  { value: 'newest', label: 'Newest Booking' },
  { value: 'deadline', label: 'Deadline (Earliest)' },
  { value: 'value', label: 'Total Value (High → Low)' },
  { value: 'status', label: 'Status' },
];

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function BuilderBookingsPage(): React.JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [status, setStatus] = React.useState(searchParams.get('status') || 'all');
  const [projectId, setProjectId] = React.useState(searchParams.get('project_id') || 'all');
  const [pendingOnly, setPendingOnly] = React.useState(searchParams.get('pending') === 'true');
  const [search, setSearch] = React.useState(searchParams.get('search') || '');
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [sort, setSort] = React.useState('newest');
  const [page, setPage] = React.useState(1);

  const [bookings, setBookings] = React.useState<BuilderBookingListItem[]>([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [stats, setStats] = React.useState<BuilderBookingsStatsResponse | null>(null);
  const [filtersData, setFiltersData] = React.useState<BuilderBookingsFiltersResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [exporting, setExporting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  // Confirm / Reject modal
  const [actionBooking, setActionBooking] = React.useState<{
    item: BuilderBookingListItem;
    mode: 'confirm' | 'reject';
  } | null>(null);
  const [actionText, setActionText] = React.useState('');
  const [acting, setActing] = React.useState(false);
  const [modalError, setModalError] = React.useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    showFeedbackFromNotice(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [listRes, statsRes, filtersRes] = await Promise.all([
        builderBookingsApi.list({
          status,
          project_id: projectId,
          pending_only: pendingOnly,
          search,
          from: from || undefined,
          to: to || undefined,
          sort,
          page,
          limit: 20,
        }),
        builderBookingsApi.getStats(),
        builderBookingsApi.getFilters(),
      ]);
      setBookings(listRes.bookings);
      setTotal(listRes.pagination.total);
      setTotalPages(listRes.pagination.total_pages);
      setStats(statsRes);
      setFiltersData(filtersRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load bookings.');
    } finally {
      setLoading(false);
    }
  }, [from, page, pendingOnly, projectId, search, sort, status, to]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const statusOptions = React.useMemo<DropdownOption<string>[]>(
    () => [{ value: 'all', label: 'All Statuses' }, ...(filtersData?.statuses ?? [])],
    [filtersData],
  );

  const projectOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: 'all', label: 'All Projects' },
      ...(filtersData?.projects.map((p) => ({ value: String(p.id), label: p.name })) ?? []),
    ],
    [filtersData],
  );

  const handleConfirmOrReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionBooking) return;
    setModalError(null);

    if (
      actionBooking.mode === 'reject' &&
      actionText.trim().length > 0 &&
      actionText.trim().length < 10
    ) {
      setModalError('Rejection reason must be at least 10 characters if provided.');
      return;
    }

    setActing(true);
    try {
      if (actionBooking.mode === 'confirm') {
        const res = await builderBookingsApi.confirm(
          actionBooking.item.id,
          actionText.trim() || undefined,
        );
        showToast(res.message);
      } else {
        const res = await builderBookingsApi.reject(
          actionBooking.item.id,
          actionText.trim() || undefined,
        );
        showToast(res.message);
      }
      setActionBooking(null);
      setActionText('');
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to process booking action.');
    } finally {
      setActing(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await builderBookingsApi.exportExcel({
        status,
        project_id: projectId,
        pending_only: pendingOnly,
        search,
        from: from || undefined,
        to: to || undefined,
        sort,
      });
      showToast('Bookings exported successfully.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to export bookings.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title="Bookings"
          description="Review customer bookings on your projects, confirm or reject pending bookings within the deadline, and track CRM verification."
        />
        <Button variant="outline" onClick={() => void handleExport()} disabled={exporting}>
          <Download className="mr-1.5 h-4 w-4" />
          {exporting ? 'Exporting...' : 'Export Excel'}
        </Button>
      </div>

      {toastMsg ? (
        <Card className="border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400">
          {toastMsg}
        </Card>
      ) : null}

      {errorMsg ? (
        <Card className="flex items-center justify-between border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <span>{errorMsg}</span>
          <Button variant="outline" size="sm" onClick={() => void loadAll()}>
            Retry
          </Button>
        </Card>
      ) : null}

      {/* KPI Mini Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: 'Total Bookings', value: stats?.total_bookings ?? 0 },
          { label: 'Pending Confirmation', value: stats?.pending_confirmations ?? 0 },
          { label: 'Confirmed', value: stats?.by_status.confirmed ?? 0 },
          { label: 'Rejected', value: stats?.by_status.rejected ?? 0 },
          {
            label: 'Cancelled',
            value: (stats?.by_status.cancelled ?? 0) + (stats?.by_status.auto_cancelled ?? 0),
          },
        ].map((k) => (
          <Card key={k.label} className="p-3">
            <p className="text-xs text-muted-foreground">{k.label}</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{k.value}</p>
          </Card>
        ))}
      </div>

      {stats && stats.urgent_pending > 0 ? (
        <Card className="flex items-center gap-2 border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            <strong>{stats.urgent_pending}</strong> booking(s) need urgent confirmation (&lt; 2 days
            remaining before auto-cancel).
          </span>
        </Card>
      ) : null}

      {/* Filters */}
      <Card className="space-y-3 p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Booking code, customer, unit..."
              className="pl-9"
            />
          </div>
          <StaticDropdown<string>
            options={statusOptions}
            value={status}
            onChange={(val) => {
              setStatus(typeof val === 'string' ? val : 'all');
              setPage(1);
            }}
          />
          <StaticDropdown<string>
            options={projectOptions}
            value={projectId}
            onChange={(val) => {
              setProjectId(typeof val === 'string' ? val : 'all');
              setPage(1);
            }}
          />
          <DateRangePicker
            from={from}
            to={to}
            onChange={(range) => {
              setFrom(range.from);
              setTo(range.to);
              setPage(1);
            }}
          />
          <StaticDropdown<string>
            options={SORT_OPTIONS}
            value={sort}
            onChange={(val) => {
              setSort(typeof val === 'string' ? val : 'newest');
              setPage(1);
            }}
          />
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={pendingOnly}
            onChange={(e) => {
              setPendingOnly(e.target.checked);
              setPage(1);
            }}
          />
          <span>Pending confirmation only</span>
        </label>
      </Card>

      {/* Table */}
      {loading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">Loading bookings...</Card>
      ) : bookings.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          No bookings yet. Bookings from your projects will appear here.
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="p-3">Booking Code</th>
                <th className="p-3">Customer</th>
                <th className="p-3">Project / Unit</th>
                <th className="p-3">Booking Date</th>
                <th className="p-3">Total Value</th>
                <th className="p-3">Status</th>
                <th className="p-3">Deadline</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {bookings.map((b) => (
                <tr
                  key={b.id}
                  className="cursor-pointer hover:bg-muted/30"
                  onClick={() => router.push(`/builder/bookings/${b.id}`)}
                >
                  <td className="p-3 font-mono font-semibold text-primary">{b.booking_code}</td>
                  <td className="p-3">
                    <p className="font-medium text-foreground">{b.customer.name}</p>
                    <p className="text-[11px] text-muted-foreground">{b.customer.mobile_masked}</p>
                  </td>
                  <td className="p-3">
                    <p className="font-medium">{b.project.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {b.unit.unit_number} · {b.unit.unit_type}
                    </p>
                  </td>
                  <td className="p-3 text-muted-foreground">{b.booking_date}</td>
                  <td className="p-3 font-semibold tabular-nums">{formatInr(b.total_value)}</td>
                  <td className="p-3">
                    <span
                      className={cn(
                        'inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium',
                        STATUS_BADGE[b.status],
                      )}
                    >
                      {b.status_display}
                    </span>
                  </td>
                  <td className="p-3">
                    {b.deadline && b.deadline.days_remaining !== null ? (
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 font-medium',
                          b.deadline.is_urgent ? 'text-destructive' : 'text-amber-600 dark:text-amber-400',
                        )}
                      >
                        <Clock className="h-3 w-3" />
                        {b.deadline.days_remaining}d {b.deadline.hours_remaining ?? 0}h
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1.5">
                      {b.status === 'pending' ? (
                        <>
                          <Button
                            size="sm"
                            onClick={() => {
                              setModalError(null);
                              setActionText('');
                              setActionBooking({ item: b, mode: 'confirm' });
                            }}
                          >
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Confirm
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setModalError(null);
                              setActionText('');
                              setActionBooking({ item: b, mode: 'reject' });
                            }}
                          >
                            <XCircle className="mr-1 h-3.5 w-3.5 text-destructive" /> Reject
                          </Button>
                        </>
                      ) : null}
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`/builder/bookings/${b.id}`}>View</Link>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {totalPages > 1 ? (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Page {page} of {totalPages} ({total} bookings)
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}

      {/* Confirm / Reject Modal */}
      <Dialog open={Boolean(actionBooking)} onOpenChange={(open) => !open && setActionBooking(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionBooking?.mode === 'confirm' ? 'Confirm Booking' : 'Reject Booking'} ·{' '}
              {actionBooking?.item.booking_code}
            </DialogTitle>
            <DialogDescription>
              {actionBooking?.item.customer.name} · {actionBooking?.item.unit.unit_number} ·{' '}
              {actionBooking?.item.project.name} ({formatInr(actionBooking?.item.total_value ?? 0)})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleConfirmOrReject(e)} className="space-y-4">
            {modalError ? (
              <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                {modalError}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="booking-action-input">
                {actionBooking?.mode === 'confirm'
                  ? 'Notes (optional)'
                  : 'Reason (optional, 10–500 chars if provided)'}
              </Label>
              <Input
                id="booking-action-input"
                value={actionText}
                onChange={(e) => setActionText(e.target.value)}
                placeholder={
                  actionBooking?.mode === 'confirm'
                    ? 'Confirmed. Customer paid token amount...'
                    : 'Unit already sold via direct channel...'
                }
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActionBooking(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={actionBooking?.mode === 'reject' ? 'destructive' : 'default'}
                disabled={acting}
              >
                {acting
                  ? 'Processing...'
                  : actionBooking?.mode === 'confirm'
                    ? 'Confirm Booking'
                    : 'Reject Booking'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
