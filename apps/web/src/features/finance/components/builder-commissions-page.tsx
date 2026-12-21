'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, FileSpreadsheet, RotateCcw } from 'lucide-react';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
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

export function BuilderCommissionsPage(): React.JSX.Element {
  const builderCommissions = useFinanceStore((s) => s.builderCommissions);
  const settings = useFinanceStore((s) => s.settings);
  const isLoading = useFinanceStore((s) => s.isLoading);
  const loadFinanceState = useFinanceStore((s) => s.loadFinanceState);
  const receiveBuilderCommissionAsync = useFinanceStore((s) => s.receiveBuilderCommissionAsync);
  const reverseBuilderCommissionAsync = useFinanceStore((s) => s.reverseBuilderCommissionAsync);

  React.useEffect(() => {
    void loadFinanceState(true);
  }, [loadFinanceState]);

  const [target, setTarget] = React.useState<BuilderCommissionItem | null>(null);
  const [grossAmount, setGrossAmount] = React.useState('');
  const [tdsAmount, setTdsAmount] = React.useState('');
  const [receivedDate, setReceivedDate] = React.useState('2026-12-21');
  const [paymentRef, setPaymentRef] = React.useState('');
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string } | null>(null);

  function openReceive(item: BuilderCommissionItem): void {
    const remaining = Math.max(0, item.expected_amount - item.received_amount);
    const autoTds = Math.round((remaining * settings.builder_tds_percent) / 100);
    setTarget(item);
    setGrossAmount(String(remaining));
    setTdsAmount(String(autoTds));
    setReceivedDate('2026-12-21');
    setPaymentRef('');
  }

  const columns: DataTableColumn<BuilderCommissionItem>[] = [
    {
      key: 'booking',
      header: 'Booking / Project',
      cell: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-foreground">{row.booking_code}</p>
          <p className="text-[11px] text-muted-foreground">
            {row.builder_name} · {row.project_name}
          </p>
        </div>
      ),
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
      header: 'Received / TDS',
      cell: (row) => (
        <div>
          <p className="tabular-nums text-foreground">{formatINR(row.received_amount)}</p>
          <p className="text-[11px] text-muted-foreground">TDS: {formatINR(row.tds_deducted)}</p>
        </div>
      ),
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
          {row.status === 'pending' || row.status === 'partial' ? (
            <Button size="sm" onClick={() => openReceive(row)}>
              <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Record Receipt
            </Button>
          ) : null}
          {row.status !== 'reversed' ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void reverseBuilderCommissionAsync(row.id, 'Booking cancelled').then((res) => {
                  if (res.ok) {
                    setNotice({
                      ok: true,
                      text: `Reversed ${row.booking_code}.`,
                    });
                  } else {
                    setNotice({
                      ok: false,
                      text: res.error ?? 'Failed to reverse builder commission.',
                    });
                  }
                });
              }}
            >
              <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reverse
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/super-admin/finance">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Finance
        </Link>
      </Button>

      <PageHeader
        title="Builder Commissions (Receivable)"
        description="Tracked separately from partner payouts (Q3: no builder-receipt gate). Supports partial or full receipt with TDS Receivable."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setNotice({ ok: true, text: 'BuilderCommissions_2026-12-21.xlsx export queued.' })
            }
          >
            <FileSpreadsheet className="mr-1.5 h-4 w-4" /> Export Excel
          </Button>
        }
      />

      {notice ? (
        <div
          className={
            notice.ok
              ? 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400'
              : 'rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'
          }
        >
          {notice.text}
        </div>
      ) : null}

      <DataTable
        columns={columns}
        data={builderCommissions}
        rowKey={(r) => String(r.id)}
        isLoading={isLoading && builderCommissions.length === 0}
        emptyTitle="No builder commissions"
      />

      <Dialog open={Boolean(target)} onOpenChange={(o) => !o && setTarget(null)}>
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
                void receiveBuilderCommissionAsync(target.id, {
                  received_amount: Number(grossAmount),
                  tds_deducted: Number(tdsAmount) || 0,
                  received_date: receivedDate,
                  payment_reference: paymentRef,
                }).then((res) => {
                  if (res.ok) {
                    setNotice({
                      ok: true,
                      text: `Receipt recorded for ${target.booking_code}.`,
                    });
                    setTarget(null);
                  } else {
                    setNotice({ ok: false, text: res.error ?? 'Failed to record receipt.' });
                  }
                });
              }}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="bc-gross">Gross Settled (₹) *</Label>
                  <Input
                    id="bc-gross"
                    type="number"
                    min={1}
                    value={grossAmount}
                    onChange={(e) => setGrossAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bc-tds">TDS Deducted (₹)</Label>
                  <Input
                    id="bc-tds"
                    type="number"
                    min={0}
                    value={tdsAmount}
                    onChange={(e) => setTdsAmount(e.target.value)}
                  />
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
                  <Input
                    id="bc-date"
                    type="date"
                    value={receivedDate}
                    onChange={(e) => setReceivedDate(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bc-ref">Reference *</Label>
                  <Input
                    id="bc-ref"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="NEFT-..."
                    required
                  />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit">Post Receipt</Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
