'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Download, Search } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { DateRangePicker } from '@/components/common/date-range-picker';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  builderCommissionApi,
  type BuilderCommissionFiltersResponse,
  type BuilderCommissionItem,
  type BuilderCommissionStatus,
  type BuilderCommissionSummaryResponse,
} from '../api/builder-commission-api';

const STATUS_BADGE: Record<BuilderCommissionStatus, string> = {
  pending: 'border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400',
  partial: 'border-blue-500/30 bg-blue-500/15 text-blue-700 dark:text-blue-400',
  received: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  reversed: 'border-destructive/30 bg-destructive/15 text-destructive',
};

const SORT_OPTIONS: DropdownOption<string>[] = [
  { value: 'newest', label: 'Newest First' },
  { value: 'highest_payable', label: 'Highest Payable' },
  { value: 'outstanding_first', label: 'Outstanding First' },
];

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function BuilderCommissionPage(): React.JSX.Element {
  const router = useRouter();

  const [status, setStatus] = React.useState('all');
  const [projectId, setProjectId] = React.useState('all');
  const [pendingOnly, setPendingOnly] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [sort, setSort] = React.useState('newest');
  const [page, setPage] = React.useState(1);

  const [summary, setSummary] = React.useState<BuilderCommissionSummaryResponse | null>(null);
  const [items, setItems] = React.useState<BuilderCommissionItem[]>([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [filtersData, setFiltersData] = React.useState<BuilderCommissionFiltersResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [exporting, setExporting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [sumRes, listRes, filtersRes] = await Promise.all([
        builderCommissionApi.getSummary(),
        builderCommissionApi.list({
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
        builderCommissionApi.getFilters(),
      ]);
      setSummary(sumRes);
      setItems(listRes.commissions);
      setTotal(listRes.pagination.total);
      setTotalPages(listRes.pagination.total_pages);
      setFiltersData(filtersRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load commission records.');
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

  const handleExport = async () => {
    setExporting(true);
    try {
      await builderCommissionApi.exportExcel({
        status,
        project_id: projectId,
        pending_only: pendingOnly,
        search,
        from: from || undefined,
        to: to || undefined,
        sort,
      });
      setToastMsg('Commission payable exported.');
      setTimeout(() => setToastMsg(null), 4000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to export commission.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title="My Commission Payable"
          description="Read-only breakdown of commission payable by your company to Edno Realty across confirmed bookings."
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

      {/* 4 All-time KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Total Payable (All-time)</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {summary ? formatInr(summary.total_payable) : '—'}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Paid to Company</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
            {summary ? formatInr(summary.paid_to_company) : '—'}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Outstanding (Pending)</p>
          <p className="mt-1 text-2xl font-bold text-amber-600 tabular-nums dark:text-amber-400">
            {summary ? formatInr(summary.outstanding) : '—'}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Reversed</p>
          <p className="mt-1 text-2xl font-bold text-destructive tabular-nums">
            {summary ? formatInr(summary.reversed) : '—'}
          </p>
        </Card>
      </div>

      {/* TDS & Net Cash Paid summary bar */}
      <Card className="flex flex-wrap items-center gap-6 px-4 py-3 text-xs">
        <span>
          TDS Deducted (by you):{' '}
          <strong className="tabular-nums">{summary ? formatInr(summary.tds_deducted) : '—'}</strong>
        </span>
        <span>
          Net Cash Paid:{' '}
          <strong className="tabular-nums">{summary ? formatInr(summary.net_cash_paid) : '—'}</strong>
        </span>
      </Card>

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
              placeholder="Booking code, project, ref..."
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
          <span>Pending payment only</span>
        </label>
      </Card>

      {/* Table */}
      {loading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Loading commission records...
        </Card>
      ) : items.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          No commission payable yet. Commission is calculated after booking confirmation.
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="p-3">Booking</th>
                <th className="p-3">Project</th>
                <th className="p-3">Agreement Value</th>
                <th className="p-3">Rate</th>
                <th className="p-3">Commission Payable</th>
                <th className="p-3">Paid to Company</th>
                <th className="p-3">TDS Deducted</th>
                <th className="p-3">Outstanding</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((c) => (
                <tr
                  key={c.id}
                  className="cursor-pointer hover:bg-muted/30"
                  onClick={() => router.push(`/builder/commissions/${c.id}`)}
                >
                  <td className="p-3 font-mono font-semibold text-primary">
                    {c.booking.booking_code}
                  </td>
                  <td className="p-3">{c.project.name}</td>
                  <td className="p-3 tabular-nums">{formatInr(c.calculation.base_amount)}</td>
                  <td className="p-3 tabular-nums">{c.calculation.commission_percent.toFixed(2)}%</td>
                  <td className="p-3 font-semibold tabular-nums">
                    {formatInr(c.calculation.commission_payable)}
                  </td>
                  <td className="p-3 tabular-nums">
                    {c.payment.paid_to_company > 0 ? formatInr(c.payment.paid_to_company) : '—'}
                  </td>
                  <td className="p-3 tabular-nums">
                    {c.payment.tds_deducted > 0 ? formatInr(c.payment.tds_deducted) : '—'}
                  </td>
                  <td className="p-3 font-medium tabular-nums">
                    {c.payment.outstanding > 0 ? formatInr(c.payment.outstanding) : '—'}
                  </td>
                  <td className="p-3">
                    <span
                      className={cn(
                        'inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium',
                        STATUS_BADGE[c.status],
                      )}
                    >
                      {c.status_display}
                    </span>
                  </td>
                  <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/builder/commissions/${c.id}`}>View</Link>
                    </Button>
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
            Page {page} of {totalPages} ({total} records)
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
    </PageContainer>
  );
}
