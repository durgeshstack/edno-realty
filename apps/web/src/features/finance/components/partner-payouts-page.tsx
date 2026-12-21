'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  Receipt,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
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
import { formatINR, formatISTDateTime } from '../data/mock-finance-data';
import { useFinanceStore } from '../stores/finance-store';
import type { PartnerPayoutItem, PayoutPaymentMode, PayoutStatus } from '../types';

const MODE_OPTIONS: DropdownOption<PayoutPaymentMode>[] = [
  { value: 'NEFT', label: 'NEFT' },
  { value: 'RTGS', label: 'RTGS' },
  { value: 'UPI', label: 'UPI' },
  { value: 'Cheque', label: 'Cheque' },
];

export function PayoutStatusBadge({ status }: { status: PayoutStatus }): React.JSX.Element {
  const styles: Record<PayoutStatus, string> = {
    pending: 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
    approved: 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400',
    paid: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    cancelled: 'border-slate-500/20 bg-slate-500/10 text-slate-700 dark:text-slate-400',
    failed: 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400',
  };
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize', styles[status])}>
      {status}
    </span>
  );
}

export function PartnerPayoutsPage(): React.JSX.Element {
  const payouts = useFinanceStore((s) => s.payouts);
  const payoutAllocations = useFinanceStore((s) => s.payoutAllocations);
  const isLoading = useFinanceStore((s) => s.isLoading);
  const loadFinanceState = useFinanceStore((s) => s.loadFinanceState);
  const approvePayoutAsync = useFinanceStore((s) => s.approvePayoutAsync);
  const markPayoutPaidAsync = useFinanceStore((s) => s.markPayoutPaidAsync);
  const cancelPayoutRequestAsync = useFinanceStore((s) => s.cancelPayoutRequestAsync);

  React.useEffect(() => {
    void loadFinanceState(true);
  }, [loadFinanceState]);

  const [payTarget, setPayTarget] = React.useState<PartnerPayoutItem | null>(null);
  const [receiptTarget, setReceiptTarget] = React.useState<PartnerPayoutItem | null>(null);
  const [paymentMode, setPaymentMode] = React.useState<PayoutPaymentMode>('NEFT');
  const [paymentRef, setPaymentRef] = React.useState('');
  const [payoutDate, setPayoutDate] = React.useState('2026-12-21');
  const [payNotes, setPayNotes] = React.useState('');
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string } | null>(null);

  const pendingCount = payouts.filter((p) => p.status === 'pending').length;

  const columns: DataTableColumn<PartnerPayoutItem>[] = [
    {
      key: 'code',
      header: 'Payout Code',
      cell: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-foreground">{row.payout_code}</p>
          <p className="text-[11px] text-muted-foreground">{formatISTDateTime(row.requested_at)}</p>
        </div>
      ),
    },
    {
      key: 'partner',
      header: 'Partner',
      cell: (row) => <span className="font-medium text-foreground">{row.partner_name}</span>,
    },
    {
      key: 'breakdown',
      header: 'Payable / Clawback / TDS',
      cell: (row) => (
        <div className="text-xs text-muted-foreground">
          <span>Gross {formatINR(row.total_payable)}</span>
          {row.clawback_deduction > 0 ? <span> · −{formatINR(row.clawback_deduction)} CB</span> : null}
          {row.tds_deduction > 0 ? <span> · −{formatINR(row.tds_deduction)} TDS</span> : null}
        </div>
      ),
    },
    {
      key: 'net',
      header: 'Net Paid',
      cell: (row) => (
        <span className="font-semibold tabular-nums text-foreground">{formatINR(row.net_amount)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <PayoutStatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cell: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          {row.status === 'pending' ? (
            <>
              <Button
                size="sm"
                onClick={() => {
                  void approvePayoutAsync(row.id).then((res) => {
                    setNotice(
                      res.ok
                        ? { ok: true, text: `${row.payout_code} approved.` }
                        : { ok: false, text: res.error ?? 'Failed to approve payout.' },
                    );
                  });
                }}
              >
                <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  void cancelPayoutRequestAsync(row.id, 'Cancelled before approval').then((res) => {
                    setNotice(
                      res.ok
                        ? { ok: true, text: `${row.payout_code} cancelled.` }
                        : { ok: false, text: res.error ?? 'Failed to cancel payout.' },
                    );
                  });
                }}
              >
                <XCircle className="mr-1 h-3.5 w-3.5" /> Cancel
              </Button>
            </>
          ) : null}
          {row.status === 'approved' ? (
            <Button
              size="sm"
              onClick={() => {
                setPaymentMode('NEFT');
                setPaymentRef('');
                setPayoutDate('2026-12-21');
                setPayNotes('');
                setPayTarget(row);
              }}
            >
              <Wallet className="mr-1 h-3.5 w-3.5" /> Mark Paid
            </Button>
          ) : null}
          {row.status === 'paid' ? (
            <Button size="sm" variant="outline" onClick={() => setReceiptTarget(row)}>
              <Receipt className="mr-1 h-3.5 w-3.5" /> Receipt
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
        title={`Payout Requests (${pendingCount} pending)`}
        description="Approve and settle partner payouts. Marking paid posts a balanced double-entry journal entry (Dr 2001 / Cr 1001, 2020, 1020)."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setNotice({ ok: true, text: 'PartnerPayouts_2026-12-21.xlsx export queued.' })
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
        data={payouts}
        rowKey={(r) => String(r.id)}
        isLoading={isLoading && payouts.length === 0}
        emptyTitle="No payout requests yet"
        emptyDescription="Partners can request payouts directly from the Partner Commission Portal."
      />

      <Dialog open={Boolean(payTarget)} onOpenChange={(o) => !o && setPayTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Mark Payout Paid</DialogTitle>
            <DialogDescription>
              {payTarget?.payout_code} · {payTarget?.partner_name}
            </DialogDescription>
          </DialogHeader>
          {payTarget ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void markPayoutPaidAsync(payTarget.id, {
                  payment_mode: paymentMode,
                  payment_reference: paymentRef,
                  payout_date: payoutDate,
                  notes: payNotes,
                }).then((res) => {
                  if (res.ok) {
                    setNotice({
                      ok: true,
                      text: `Payout ${payTarget.payout_code} marked paid.`,
                    });
                    setPayTarget(null);
                  } else {
                    setNotice({ ok: false, text: res.error ?? 'Failed to post payout.' });
                  }
                });
              }}
              className="space-y-4"
            >
              <div className="space-y-1 rounded-lg border border-border bg-muted/30 p-3 text-xs">
                <p className="font-semibold text-foreground">Journal Entry Preview (Balanced)</p>
                <p className="text-muted-foreground">Dr Payable to Partner (2001): {formatINR(payTarget.total_payable)}</p>
                {payTarget.clawback_deduction > 0 ? (
                  <p className="text-muted-foreground">
                    Cr Receivable from Partner (1020): {formatINR(payTarget.clawback_deduction)}
                  </p>
                ) : null}
                {payTarget.tds_deduction > 0 ? (
                  <p className="text-muted-foreground">Cr TDS Payable (2020): {formatINR(payTarget.tds_deduction)}</p>
                ) : null}
                <p className="font-semibold text-foreground">
                  Cr Bank Account (1001): {formatINR(payTarget.net_amount)}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Payment Mode *</Label>
                  <StaticDropdown<PayoutPaymentMode>
                    options={MODE_OPTIONS}
                    value={paymentMode}
                    onChange={(v) => setPaymentMode((v as PayoutPaymentMode) ?? 'NEFT')}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pay-date">Payout Date *</Label>
                  <Input
                    id="pay-date"
                    type="date"
                    value={payoutDate}
                    onChange={(e) => setPayoutDate(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pay-ref">Payment Reference (UTR / Ref) *</Label>
                <Input
                  id="pay-ref"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="NEFT-20261221-0001"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pay-notes">Notes</Label>
                <Input
                  id="pay-notes"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setPayTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit">Mark Paid</Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(receiptTarget)} onOpenChange={(o) => !o && setReceiptTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Payout Receipt &amp; Statement</DialogTitle>
            <DialogDescription>{receiptTarget?.payout_code}</DialogDescription>
          </DialogHeader>
          {receiptTarget ? (
            <Card className="space-y-2 p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Partner</span>
                <span className="font-semibold text-foreground">{receiptTarget.partner_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Gross Payable</span>
                <span>{formatINR(receiptTarget.total_payable)}</span>
              </div>
              <div className="space-y-1 border-y border-border py-2">
                <p className="font-semibold text-foreground">Allocated Items</p>
                {payoutAllocations
                  .filter((a) => a.payout_id === receiptTarget.id && a.status === 'paid')
                  .map((a) => (
                    <div key={a.id} className="flex justify-between text-muted-foreground">
                      <span>{a.label}</span>
                      <span className="tabular-nums">{formatINR(a.allocated_amount)}</span>
                    </div>
                  ))}
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Clawback Deducted</span>
                <span>−{formatINR(receiptTarget.clawback_deduction)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">TDS Deducted</span>
                <span>−{formatINR(receiptTarget.tds_deduction)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 font-bold text-foreground">
                <span>Net Paid ({receiptTarget.payment_mode})</span>
                <span>{formatINR(receiptTarget.net_amount)}</span>
              </div>
              <p className="pt-1 font-mono text-[11px] text-muted-foreground">
                Ref: {receiptTarget.payment_reference} · Date: {receiptTarget.payout_date}
              </p>
            </Card>
          ) : null}
          <DialogFooter>
            <Button onClick={() => setReceiptTarget(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
