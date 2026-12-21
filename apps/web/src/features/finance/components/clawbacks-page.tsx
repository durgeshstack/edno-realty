'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, FileSpreadsheet, FileText } from 'lucide-react';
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
import type { ClawbackItem, ClawbackStatus } from '../types';

function ClawbackBadge({ status }: { status: ClawbackStatus }): React.JSX.Element {
  const styles: Record<ClawbackStatus, string> = {
    pending: 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
    partially_recovered: 'border-orange-500/20 bg-orange-500/10 text-orange-700 dark:text-orange-400',
    applied_to_payout: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    manual_invoice: 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400',
    resolved: 'border-slate-500/20 bg-slate-500/10 text-slate-700 dark:text-slate-400',
  };
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize', styles[status])}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function ClawbacksPage(): React.JSX.Element {
  const clawbacks = useFinanceStore((s) => s.clawbacks);
  const isLoading = useFinanceStore((s) => s.isLoading);
  const loadFinanceState = useFinanceStore((s) => s.loadFinanceState);
  const markClawbackManualInvoiceAsync = useFinanceStore((s) => s.markClawbackManualInvoiceAsync);

  React.useEffect(() => {
    void loadFinanceState(true);
  }, [loadFinanceState]);

  const [invoiceTarget, setInvoiceTarget] = React.useState<ClawbackItem | null>(null);
  const [invoiceNum, setInvoiceNum] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string } | null>(null);

  const columns: DataTableColumn<ClawbackItem>[] = [
    {
      key: 'booking',
      header: 'Booking / Partner',
      cell: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-foreground">{row.booking_code}</p>
          <p className="text-[11px] text-muted-foreground">{row.partner_name}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Clawback / Outstanding',
      cell: (row) => (
        <div>
          <p className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
            {formatINR(row.clawback_amount)}
          </p>
          {row.already_paid ? (
            <p className="text-[11px] text-muted-foreground">
              Recovered: {formatINR(row.recovered_amount)} · Due: {formatINR(row.outstanding_amount)}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Handling',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.already_paid ? 'Partner Receivable (1020)' : 'Payable Reversal (2001)'}
          {row.beyond_window_manual ? ' · Manual Review (>30d)' : ''}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <ClawbackBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cell: (row) =>
        (row.status === 'pending' || row.status === 'partially_recovered') && row.outstanding_amount > 0 ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setInvoiceTarget(row);
              setInvoiceNum('');
              setNotes('');
            }}
          >
            <FileText className="mr-1 h-3.5 w-3.5" /> Manual Invoice
          </Button>
        ) : row.manual_invoice_number ? (
          <span className="font-mono text-[11px] text-muted-foreground">
            {row.manual_invoice_number}
          </span>
        ) : null,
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
        title="Commission Clawbacks"
        description="Pending clawbacks auto-deduct from the partner's next payout, or can be billed via manual recovery invoice."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => setNotice({ ok: true, text: 'Clawbacks_2026-12-21.xlsx export queued.' })}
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
        data={clawbacks}
        rowKey={(r) => String(r.id)}
        isLoading={isLoading && clawbacks.length === 0}
        emptyTitle="No clawbacks"
        emptyDescription="When a confirmed booking is cancelled within the 30-day window, clawback entries appear here."
      />

      <Dialog open={Boolean(invoiceTarget)} onOpenChange={(o) => !o && setInvoiceTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Issue Manual Recovery Invoice</DialogTitle>
            <DialogDescription>
              {invoiceTarget?.partner_name} · {formatINR(invoiceTarget?.clawback_amount ?? 0)}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!invoiceTarget) return;
              void markClawbackManualInvoiceAsync(invoiceTarget.id, invoiceNum, notes).then((res) => {
                if (res.ok) {
                  setNotice({ ok: true, text: `Clawback marked manual invoice (${invoiceNum}).` });
                  setInvoiceTarget(null);
                } else {
                  setNotice({ ok: false, text: res.error ?? 'Failed to update clawback.' });
                }
              });
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="cb-inv-num">Invoice Number *</Label>
              <Input
                id="cb-inv-num"
                value={invoiceNum}
                onChange={(e) => setInvoiceNum(e.target.value)}
                placeholder="INV-CB-2026-001"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cb-inv-notes">Notes</Label>
              <Input
                id="cb-inv-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setInvoiceTarget(null)}>
                Cancel
              </Button>
              <Button type="submit">Save Invoice</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
