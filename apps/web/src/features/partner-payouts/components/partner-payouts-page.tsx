'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Eye, Search } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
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
  partnerPayoutsApi,
  type PartnerPayoutFiltersResponse,
  type PartnerPayoutListItem,
  type PartnerPayoutSummaryResponse,
} from '../api/partner-payouts-api';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function getPayoutBadgeClass(status: string): string {
  switch (status) {
    case 'paid':
      return 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';
    case 'approved':
      return 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400';
    case 'cancelled':
    case 'failed':
      return 'border-destructive/20 bg-destructive/10 text-destructive';
    default:
      return 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400';
  }
}

export function PartnerPayoutsPage(): React.JSX.Element {
  const [summary, setSummary] = React.useState<PartnerPayoutSummaryResponse | null>(null);
  const [filtersData, setFiltersData] = React.useState<PartnerPayoutFiltersResponse | null>(null);
  const [payouts, setPayouts] = React.useState<PartnerPayoutListItem[]>([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);

  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [requestModalOpen, setRequestModalOpen] = React.useState(false);
  const [notes, setNotes] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [sumRes, fltRes, listRes] = await Promise.all([
        partnerPayoutsApi.getSummary(),
        partnerPayoutsApi.getFilters(),
        partnerPayoutsApi.list({
          search: search.trim() || undefined,
          status: status !== 'all' ? status : undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          page,
          limit: 20,
        }),
      ]);
      setSummary(sumRes);
      setFiltersData(fltRes);
      setPayouts(listRes.data);
      setTotal(listRes.pagination.total);
      setTotalPages(listRes.pagination.total_pages);
    } catch {
      setErrorMsg('Unable to load payout details. Please retry.');
    } finally {
      setLoading(false);
    }
  }, [search, status, dateFrom, dateTo, page]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const statusOptions = React.useMemo<DropdownOption[]>(() => [
    { value: 'all', label: 'All Statuses' },
    ...(filtersData?.statuses.map((s) => ({ value: s.value, label: s.label })) ?? []),
  ], [filtersData]);

  const tdsAmount = React.useMemo(() => {
    if (!summary) return 0;
    return Math.round((summary.payable_commission * summary.tds_rate_percent) / 100);
  }, [summary]);

  const estimatedNet = React.useMemo(() => {
    if (!summary) return 0;
    return Math.max(0, summary.payable_commission - summary.clawback_pending - tdsAmount);
  }, [summary, tdsAmount]);

  const handleConfirmRequest = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await partnerPayoutsApi.requestPayout(notes);
      setRequestModalOpen(false);
      setNotes('');
      setSuccessMsg(res.message);
      await loadAll();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to request payout.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns: DataTableColumn<PartnerPayoutListItem>[] = [
    {
      key: 'code',
      header: 'Payout Code',
      cell: (row) => (
        <Link
          href={`/partner/payouts/${encodeRouteId(row.id)}`}
          className="font-mono text-xs font-semibold text-primary hover:underline"
        >
          {row.payout_code}
        </Link>
      ),
    },
    {
      key: 'requested',
      header: 'Requested At',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {new Date(row.requested_at).toLocaleDateString('en-IN')}
        </span>
      ),
    },
    {
      key: 'payable',
      header: 'Total Payable',
      cell: (row) => <span className="text-sm tabular-nums">{formatInr(row.total_payable)}</span>,
    },
    {
      key: 'deductions',
      header: 'Clawback / TDS',
      cell: (row) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          -{formatInr(row.clawback_deduction)} / -{formatInr(row.tds_deduction)}
        </span>
      ),
    },
    {
      key: 'net',
      header: 'Net Amount',
      cell: (row) => (
        <span className="font-semibold text-foreground tabular-nums">
          {formatInr(row.net_amount)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <span
          className={cn(
            'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium',
            getPayoutBadgeClass(row.status),
          )}
        >
          {row.status_display}
        </span>
      ),
    },
    {
      key: 'paid_at',
      header: 'Paid At',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.paid_at ? new Date(row.paid_at).toLocaleDateString('en-IN') : '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cell: (row) => (
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/partner/payouts/${encodeRouteId(row.id)}`}>
            <Eye className="mr-1 h-3.5 w-3.5" /> View
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="My Payouts"
        description="Request on-demand payouts for payable commissions and track payout status."
      />

      {successMsg ? (
        <Card className="border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-400">
          {successMsg}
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

      {/* 3 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="flex flex-col justify-between p-5">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Available for Payout</p>
            <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
              {summary ? formatInr(summary.available_for_payout) : '—'}
            </p>
            {summary?.request_payout_blocked_message ? (
              <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">
                {summary.request_payout_blocked_message}
              </p>
            ) : null}
          </div>
          <div className="mt-4">
            <Button
              size="sm"
              disabled={!summary?.can_request_payout}
              onClick={() => {
                setSubmitError(null);
                setRequestModalOpen(true);
              }}
            >
              Request Payout
            </Button>
          </div>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Pending Payout</p>
          <p className="mt-1 text-2xl font-bold text-blue-600 tabular-nums dark:text-blue-400">
            {summary ? formatInr(summary.pending_payout) : '—'}
          </p>
          {summary?.active_pending_payout ? (
            <Link
              href={`/partner/payouts/${encodeRouteId(summary.active_pending_payout.id)}`}
              className="mt-2 inline-flex items-center text-xs font-medium text-primary hover:underline"
            >
              View {summary.active_pending_payout.payout_code} <ArrowRight className="ml-1 h-3 w-3" />
            </Link>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">No pending payout in review</p>
          )}
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Total Paid (All-time)</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
            {summary ? formatInr(summary.total_paid) : '—'}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {summary ? `${summary.total_payouts_count} payouts completed` : '—'}
          </p>
        </Card>
      </div>

      {/* Bank Details Display */}
      <Card className="flex flex-wrap items-center justify-between gap-4 p-4 text-sm">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Payout Bank Account (Read-only)</p>
          {summary?.bank_details.bank_name ? (
            <p className="mt-0.5 text-sm font-medium text-foreground">
              {summary.bank_details.bank_name} · {summary.bank_details.account_number} ·{' '}
              <span className="font-mono text-xs">{summary.bank_details.ifsc}</span>
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-destructive">
              Bank details missing. Please update your profile before requesting a payout.
            </p>
          )}
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href="/partner/profile">
            Edit Bank Details <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Link>
        </Button>
      </Card>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div className="space-y-1.5">
            <Label>Search</Label>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Payout code..."
                className="pl-9"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <StaticDropdown
              options={statusOptions}
              value={status}
              onChange={(val) => {
                setStatus(String(val || 'all'));
                setPage(1);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label>From</Label>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label>To</Label>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={payouts}
        isLoading={loading}
        rowKey={(row) => row.id}
        emptyTitle="No payouts yet"
        emptyDescription="Your first payout will appear here once you request it and it's processed."
        pagination={{
          page,
          totalPages,
          total,
          onPageChange: setPage,
        }}
      />

      {/* Request Payout Modal */}
      {requestModalOpen && summary ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-foreground">Request Payout</h3>
              <Button variant="ghost" size="sm" onClick={() => setRequestModalOpen(false)}>
                Close
              </Button>
            </div>

            {submitError ? (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                {submitError}
              </div>
            ) : null}

            <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Payable Commission</span>
                <span className="tabular-nums">{formatInr(summary.payable_commission)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Clawback Deduction</span>
                <span className="tabular-nums">-{formatInr(summary.clawback_pending)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">TDS ({summary.tds_rate_percent}%)</span>
                <span className="tabular-nums">-{formatInr(tdsAmount)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-1.5 font-bold text-foreground">
                <span>Net Payout</span>
                <span className="tabular-nums">{formatInr(estimatedNet)}</span>
              </div>
            </div>

            <div className="space-y-1 rounded-lg border border-border p-3 text-xs">
              <p className="font-medium text-foreground">Bank Details</p>
              <p className="text-muted-foreground">
                {summary.bank_details.bank_name} · {summary.bank_details.account_holder} ·{' '}
                {summary.bank_details.account_number} ({summary.bank_details.ifsc})
              </p>
            </div>

            {summary.itemized_preview.length > 0 ? (
              <div className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-border p-3 text-xs">
                <p className="font-medium text-foreground">
                  Itemized Commissions Included ({summary.itemized_preview.length})
                </p>
                {summary.itemized_preview.map((item) => (
                  <div key={item.commission_id} className="flex justify-between text-muted-foreground">
                    <span>{item.booking_code} · {item.project_name}</span>
                    <span className="tabular-nums">{formatInr(item.amount)}</span>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="payout-notes">Notes (optional)</Label>
              <Input
                id="payout-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note for Accountant..."
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setRequestModalOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" disabled={submitting} onClick={() => void handleConfirmRequest()}>
                {submitting ? 'Submitting...' : 'Confirm Payout Request'}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </PageContainer>
  );
}
