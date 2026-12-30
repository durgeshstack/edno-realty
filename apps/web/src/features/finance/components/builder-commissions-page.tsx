'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  RotateCcw,
  Search,
} from 'lucide-react';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { formatINR } from '../data/mock-finance-data';
import { useFinanceStore } from '../stores/finance-store';
import type { BuilderCommissionItem, BuilderCommissionStatus } from '../types';

function BuilderCommStatusBadge({ status }: { status: BuilderCommissionStatus }): React.JSX.Element {
  const styles: Record<BuilderCommissionStatus, string> = {
    pending: 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
    partial: 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400',
    received: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    reversed: 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400',
  };
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize', styles[status])}>
      {status}
    </span>
  );
}

function getAgingDays(item: BuilderCommissionItem): number {
  if (!item.received_date && (item.status === 'pending' || item.status === 'partial')) {
    return 0;
  }
  return 0;
}

function getAgingBucket(days: number): '0-30' | '31-60' | '61-90' | '90+' {
  if (days <= 30) return '0-30';
  if (days <= 60) return '31-60';
  if (days <= 90) return '61-90';
  return '90+';
}

function csvEscape(v: string | number | null | undefined): string {
  const s = String(v ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

export function BuilderCommissionsPage({
  backHref = '/super-admin/finance',
  backLabel = 'Back to Finance',
  detailBasePath,
}: {
  backHref?: string;
  backLabel?: string;
  detailBasePath?: string;
} = {}): React.JSX.Element {
  const builderCommissions = useFinanceStore((s) => s.builderCommissions);
  const settings = useFinanceStore((s) => s.settings);
  const isLoading = useFinanceStore((s) => s.isLoading);
  const loadFinanceState = useFinanceStore((s) => s.loadFinanceState);
  const receiveBuilderCommissionAsync = useFinanceStore((s) => s.receiveBuilderCommissionAsync);
  const reverseBuilderCommissionAsync = useFinanceStore((s) => s.reverseBuilderCommissionAsync);

  React.useEffect(() => {
    void loadFinanceState(true);
  }, [loadFinanceState]);

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [builderFilter, setBuilderFilter] = React.useState('all');
  const [projectFilter, setProjectFilter] = React.useState('all');
  const [agingFilter, setAgingFilter] = React.useState('all');
  const [sortBy, setSortBy] = React.useState('newest');

  const [target, setTarget] = React.useState<BuilderCommissionItem | null>(null);
  const [grossAmount, setGrossAmount] = React.useState('');
  const [tdsAmount, setTdsAmount] = React.useState('');
  const [receivedDate, setReceivedDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [paymentRef, setPaymentRef] = React.useState('');
  const [receiptError, setReceiptError] = React.useState<string | null>(null);
  const [receiptBusy, setReceiptBusy] = React.useState(false);

  const [reverseTarget, setReverseTarget] = React.useState<BuilderCommissionItem | null>(null);
  const [reverseReason, setReverseReason] = React.useState('');
  const [reverseError, setReverseError] = React.useState<string | null>(null);
  const [reverseBusy, setReverseBusy] = React.useState(false);

  const builderOptions = React.useMemo(() => {
    const names = Array.from(new Set(builderCommissions.map((b) => b.builder_name).filter(Boolean))).sort();
    return [{ value: 'all', label: 'All Builders' }, ...names.map((n) => ({ value: n, label: n.toUpperCase() }))];
  }, [builderCommissions]);

  const projectOptions = React.useMemo(() => {
    const names = Array.from(new Set(builderCommissions.map((b) => b.project_name).filter(Boolean))).sort();
    return [{ value: 'all', label: 'All Projects' }, ...names.map((n) => ({ value: n, label: n }))];
  }, [builderCommissions]);

  const kpis = React.useMemo(() => {
    let expected = 0;
    let received = 0;
    let pending = 0;
    let tds = 0;
    const aging = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
    for (const item of builderCommissions) {
      expected += item.expected_amount;
      received += item.received_amount;
      tds += item.tds_deducted;
      if (item.status === 'pending' || item.status === 'partial') {
        const rem = Math.max(0, item.expected_amount - item.received_amount);
        pending += rem;
        aging[getAgingBucket(getAgingDays(item))] += rem;
      }
    }
    return { expected, received, pending, tds, aging };
  }, [builderCommissions]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = builderCommissions.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (builderFilter !== 'all' && item.builder_name !== builderFilter) return false;
      if (projectFilter !== 'all' && item.project_name !== projectFilter) return false;
      if (agingFilter !== 'all') {
        if (item.status !== 'pending' && item.status !== 'partial') return false;
        if (getAgingBucket(getAgingDays(item)) !== agingFilter) return false;
      }
      if (q) {
        const hay = `${item.booking_code} ${item.builder_name} ${item.project_name} ${item.payment_reference ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'pending_desc') {
        return (b.expected_amount - b.received_amount) - (a.expected_amount - a.received_amount);
      }
      if (sortBy === 'builder_asc') return a.builder_name.localeCompare(b.builder_name);
      if (sortBy === 'oldest') return a.id - b.id;
      return b.id - a.id;
    });
  }, [builderCommissions, search, statusFilter, builderFilter, projectFilter, agingFilter, sortBy]);

  function openReceive(item: BuilderCommissionItem): void {
    const remaining = Math.max(0, item.expected_amount - item.received_amount);
    const autoTds = Math.round((remaining * settings.builder_tds_percent) / 100);
    setTarget(item);
    setGrossAmount(String(remaining));
    setTdsAmount(String(autoTds));
    setReceivedDate(new Date().toISOString().slice(0, 10));
    setPaymentRef('');
    setReceiptError(null);
  }

  function handleExport(): void {
    const headers = ['Booking Code', 'Builder', 'Project', 'Agreement Value', 'Rate %', 'Expected', 'Received', 'Pending', 'TDS Deducted', 'Status', 'Received Date', 'Reference'];
    const lines = [
      headers.map(csvEscape).join(','),
      ...filtered.map((r) => [
        r.booking_code,
        r.builder_name,
        r.project_name,
        r.base_amount_snapshot,
        r.builder_commission_percent,
        r.expected_amount,
        r.received_amount,
        Math.max(0, r.expected_amount - r.received_amount),
        r.tds_deducted,
        r.status,
        r.received_date ?? '',
        r.payment_reference ?? '',
      ].map(csvEscape).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BuilderCommissions_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const columns: DataTableColumn<BuilderCommissionItem>[] = [
    {
      key: 'booking',
      header: 'Booking / Builder',
      cell: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-primary">{row.booking_code}</p>
          <p className="text-[11px] text-muted-foreground">
            {row.builder_name} · {row.project_name}
          </p>
        </div>
      ),
    },
    {
      key: 'agreement',
      header: 'Agreement Value',
      cell: (row) => <span className="tabular-nums text-xs">{formatINR(row.base_amount_snapshot)}</span>,
    },
    {
      key: 'expected',
      header: 'Expected (Rate)',
      cell: (row) => (
        <div>
          <p className="font-medium tabular-nums text-foreground">{formatINR(row.expected_amount)}</p>
          <p className="text-[11px] text-muted-foreground">{row.builder_commission_percent}%</p>
        </div>
      ),
    },
    {
      key: 'received',
      header: 'Received / Pending / TDS',
      cell: (row) => (
        <div>
          <p className="tabular-nums text-foreground">{formatINR(row.received_amount)}</p>
          <p className="text-[11px] text-muted-foreground">
            Pend: {formatINR(Math.max(0, row.expected_amount - row.received_amount))} · TDS: {formatINR(row.tds_deducted)}
          </p>
        </div>
      ),
    },
    {
      key: 'received_date',
      header: 'Received Date',
      cell: (row) => <span className="text-xs text-muted-foreground">{row.received_date ?? '—'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <BuilderCommStatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cell: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          {detailBasePath ? (
            <Button size="sm" variant="ghost" asChild className="h-7 px-2 text-[11px]">
              <Link href={`${detailBasePath}/${row.id}`}>
                <Eye className="mr-1 h-3 w-3" /> View
              </Link>
            </Button>
          ) : null}
          {row.status === 'pending' || row.status === 'partial' ? (
            <Button size="sm" className="h-7 px-2.5 text-[11px]" onClick={() => openReceive(row)}>
              <CheckCircle2 className="mr-1 h-3 w-3" /> Record Receipt
            </Button>
          ) : null}
          {row.status !== 'reversed' ? (
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2.5 text-[11px]"
              onClick={() => {
                setReverseTarget(row);
                setReverseReason('');
                setReverseError(null);
              }}
            >
              <RotateCcw className="mr-1 h-3 w-3" /> Reverse
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href={backHref}>
          <ArrowLeft className="mr-1.5 h-4 w-4" /> {backLabel}
        </Link>
      </Button>

      <PageHeader
        title="Builder Commissions (Receivable)"
        description="Company-wide builder receivables. Supports partial or full receipt with TDS deduction and reversal."
        actions={
          <Button variant="outline" size="sm" onClick={handleExport} disabled={filtered.length === 0}>
            <FileSpreadsheet className="mr-1.5 h-4 w-4" /> Export Excel
          </Button>
        }
      />

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total Expected', value: kpis.expected },
          { label: 'Received', value: kpis.received },
          { label: 'Pending', value: kpis.pending },
          { label: 'TDS Deducted', value: kpis.tds },
        ].map((k) => (
          <Card key={k.label} className="border-border bg-card shadow-card">
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{k.label}</p>
              <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">{formatINR(k.value)}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 4 Aging Breakdown Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(['0-30', '31-60', '61-90', '90+'] as const).map((bucket) => {
          const active = agingFilter === bucket;
          return (
            <button
              key={bucket}
              type="button"
              onClick={() => setAgingFilter(active ? 'all' : bucket)}
              className={cn(
                'rounded-xl border px-4 py-3 text-left transition',
                active ? 'border-primary bg-primary/5' : 'border-border bg-card hover:border-primary/40',
              )}
            >
              <p className="text-[11px] font-bold uppercase text-muted-foreground">{bucket} days</p>
              <p className="mt-1 text-base font-bold tabular-nums text-foreground">{formatINR(kpis.aging[bucket])}</p>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <Card className="border-border bg-card shadow-card">
        <CardContent className="flex flex-wrap items-center gap-2.5 p-4">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search booking code, builder, reference..."
              className="h-9 bg-background pl-9 text-xs"
            />
          </div>
          <div className="w-36">
            <StaticDropdown
              options={[
                { value: 'all', label: 'All Status' },
                { value: 'pending', label: 'Pending' },
                { value: 'partial', label: 'Partial' },
                { value: 'received', label: 'Received' },
                { value: 'reversed', label: 'Reversed' },
              ]}
              value={statusFilter}
              onChange={(v) => { if (typeof v === 'string') setStatusFilter(v); }}
              searchable={false}
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>
          <div className="w-40">
            <StaticDropdown
              options={builderOptions}
              value={builderFilter}
              onChange={(v) => { if (typeof v === 'string') setBuilderFilter(v); }}
              searchable
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>
          <div className="w-40">
            <StaticDropdown
              options={projectOptions}
              value={projectFilter}
              onChange={(v) => { if (typeof v === 'string') setProjectFilter(v); }}
              searchable
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>
          <div className="w-36">
            <StaticDropdown
              options={[
                { value: 'newest', label: 'Newest First' },
                { value: 'pending_desc', label: 'Pending (High)' },
                { value: 'oldest', label: 'Oldest First' },
                { value: 'builder_asc', label: 'Builder (A–Z)' },
              ]}
              value={sortBy}
              onChange={(v) => { if (typeof v === 'string') setSortBy(v); }}
              searchable={false}
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>
        </CardContent>
      </Card>

      <DataTable
        columns={columns}
        data={filtered}
        rowKey={(r) => String(r.id)}
        isLoading={isLoading && builderCommissions.length === 0}
        emptyTitle="No builder commissions match these filters"
      />

      {/* Enter Receipt Dialog */}
      <Dialog open={Boolean(target)} onOpenChange={(o) => { if (!o && !receiptBusy) setTarget(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Builder Receipt</DialogTitle>
            <DialogDescription>
              {target?.builder_name} · {target?.booking_code}
            </DialogDescription>
          </DialogHeader>
          {target ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setReceiptError(null);
                const pending = Math.max(0, target.expected_amount - target.received_amount);
                const amt = Number(grossAmount);
                if (!Number.isFinite(amt) || amt <= 0 || amt > pending) {
                  setReceiptError(`Amount must be between ₹1 and ${formatINR(pending)}.`);
                  return;
                }
                setReceiptBusy(true);
                void receiveBuilderCommissionAsync(target.id, {
                  received_amount: amt,
                  tds_deducted: Number(tdsAmount) || 0,
                  received_date: receivedDate,
                  payment_reference: paymentRef,
                })
                  .then((res) => {
                    if (res.ok) {
                      setTarget(null);
                      feedbackModal.success({
                        title: 'Receipt Recorded',
                        description: `Receipt posted for ${target.booking_code}.`,
                        badgeLabel: target.booking_code,
                      });
                    } else {
                      setReceiptError(res.error ?? 'Failed to record receipt.');
                    }
                  })
                  .finally(() => setReceiptBusy(false));
              }}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="bc-gross">Gross Settled (₹) *</Label>
                  <Input id="bc-gross" type="number" min={1} value={grossAmount} onChange={(e) => setGrossAmount(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bc-tds">TDS Deducted (₹)</Label>
                  <Input id="bc-tds" type="number" min={0} value={tdsAmount} onChange={(e) => setTdsAmount(e.target.value)} />
                </div>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                Dr Bank (1001):{' '}
                <strong className="text-foreground">
                  {formatINR(Math.max(0, (Number(grossAmount) || 0) - (Number(tdsAmount) || 0)))}
                </strong>{' '}
                · Dr TDS Recv (1030): <strong className="text-foreground">{formatINR(Number(tdsAmount) || 0)}</strong> · Cr Builder Recv (1010):{' '}
                <strong className="text-foreground">{formatINR(Number(grossAmount) || 0)}</strong>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="bc-date">Received Date *</Label>
                  <Input id="bc-date" type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bc-ref">Reference *</Label>
                  <Input id="bc-ref" value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} placeholder="NEFT-..." required />
                </div>
              </div>
              {receiptError ? (
                <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">{receiptError}</p>
              ) : null}
              <DialogFooter>
                <Button type="button" variant="outline" disabled={receiptBusy} onClick={() => setTarget(null)}>Cancel</Button>
                <Button type="submit" disabled={receiptBusy}>Post Receipt</Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Reverse Confirmation Dialog */}
      <Dialog open={Boolean(reverseTarget)} onOpenChange={(o) => { if (!o && !reverseBusy) setReverseTarget(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reverse Builder Commission</DialogTitle>
            <DialogDescription>
              {reverseTarget?.builder_name} · {reverseTarget?.booking_code}
            </DialogDescription>
          </DialogHeader>
          {reverseTarget ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setReverseError(null);
                const reason = reverseReason.trim();
                if (reason.length < 10) {
                  setReverseError('Please enter at least 10 characters explaining the reversal reason.');
                  return;
                }
                setReverseBusy(true);
                void reverseBuilderCommissionAsync(reverseTarget.id, reason)
                  .then((res) => {
                    if (res.ok) {
                      setReverseTarget(null);
                      feedbackModal.success({
                        title: 'Commission Reversed',
                        description: `Reversed ${reverseTarget.booking_code}.`,
                        badgeLabel: reverseTarget.booking_code,
                      });
                    } else {
                      setReverseError(res.error ?? 'Failed to reverse builder commission.');
                    }
                  })
                  .finally(() => setReverseBusy(false));
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="bc-rev-reason">Reversal Reason * (min 10 chars)</Label>
                  <span className="text-[11px] text-muted-foreground">{reverseReason.trim().length} / 10</span>
                </div>
                <Textarea
                  id="bc-rev-reason"
                  rows={3}
                  value={reverseReason}
                  onChange={(e) => {
                    setReverseReason(e.target.value);
                    if (reverseError && e.target.value.trim().length >= 10) setReverseError(null);
                  }}
                  placeholder="Booking cancelled — refund to builder..."
                />
              </div>
              {reverseError ? (
                <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">{reverseError}</p>
              ) : null}
              <DialogFooter>
                <Button type="button" variant="outline" disabled={reverseBusy} onClick={() => setReverseTarget(null)}>Cancel</Button>
                <Button type="submit" variant="destructive" disabled={reverseBusy}>Confirm Reverse</Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
