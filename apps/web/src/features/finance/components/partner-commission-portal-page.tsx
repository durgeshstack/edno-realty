'use client';

import * as React from 'react';
import { FileSpreadsheet, Wallet } from 'lucide-react';
import { ACCOUNT_CODES, calculatePayoutBreakdown, computePartyLedger } from '@real-estate/shared';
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
import { formatINR } from '../data/mock-finance-data';
import { useFinanceStore } from '../stores/finance-store';
import { PayoutStatusBadge } from './partner-payouts-page';

export function PartnerCommissionPortalPage({
  partnerId = 10,
}: {
  partnerId?: number;
}): React.JSX.Element {
  const partnerCommissions = useFinanceStore((s) => s.partnerCommissions);
  const quarterlyTrueUps = useFinanceStore((s) => s.quarterlyTrueUps);
  const clawbacks = useFinanceStore((s) => s.clawbacks);
  const payouts = useFinanceStore((s) => s.payouts);
  const transactions = useFinanceStore((s) => s.transactions);
  const entries = useFinanceStore((s) => s.entries);
  const settings = useFinanceStore((s) => s.settings);
  const loadFinanceState = useFinanceStore((s) => s.loadFinanceState);
  const requestPayoutAsync = useFinanceStore((s) => s.requestPayoutAsync);

  React.useEffect(() => {
    void loadFinanceState(true);
  }, [loadFinanceState]);

  const [requestOpen, setRequestOpen] = React.useState(false);
  const [notes, setNotes] = React.useState('');
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string } | null>(null);

  const myComms = partnerCommissions.filter((c) => c.partner_id === partnerId);
  const myTrueUps = quarterlyTrueUps.filter(
    (tu) => tu.partner_id === partnerId && tu.delta_amount > 0 && tu.status !== 'reversed',
  );
  const totalEarned =
    myComms
      .filter((c) => c.status !== 'reversed')
      .reduce((s, c) => s + (c.total_amount - c.reversed_amount), 0) +
    myTrueUps.reduce((s, tu) => s + tu.delta_amount, 0);
  const totalPaid =
    myComms.reduce((s, c) => s + c.paid_amount, 0) +
    myTrueUps.reduce((s, tu) => s + tu.paid_amount, 0);
  const totalPayable =
    myComms
      .filter((c) => c.status === 'payable')
      .reduce((s, c) => s + (c.total_amount - c.reversed_amount - c.paid_amount - c.allocated_amount), 0) +
    myTrueUps
      .filter((tu) => tu.status === 'calculated')
      .reduce((s, tu) => s + (tu.delta_amount - tu.paid_amount - tu.allocated_amount), 0);
  const totalReserved =
    myComms.reduce((s, c) => s + c.allocated_amount, 0) +
    myTrueUps.reduce((s, tu) => s + tu.allocated_amount, 0);
  const pendingClawback = clawbacks
    .filter(
      (cb) =>
        cb.partner_id === partnerId &&
        cb.already_paid &&
        (cb.status === 'pending' || cb.status === 'partially_recovered') &&
        cb.outstanding_amount > 0,
    )
    .reduce((s, cb) => s + cb.outstanding_amount, 0);

  const breakdown = calculatePayoutBreakdown({
    total_payable: totalPayable,
    pending_clawback: pendingClawback,
    tds_percent: settings.partner_tds_percent,
  });

  const ledger = computePartyLedger({
    account_code: ACCOUNT_CODES.PAYABLE_PARTNER,
    party_type: 'partner',
    party_id: partnerId,
    normal_side: 'credit',
    transactions,
    entries,
  });

  const myPayouts = payouts.filter((p) => p.partner_id === partnerId);

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="My Commission (Partner Portal)"
        description="Commission is payable immediately on booking confirmation — no waiting for builder receipt."
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setNotice({ ok: true, text: 'Partner commission statement export queued.' })}
            >
              <FileSpreadsheet className="mr-1.5 h-4 w-4" /> Export Statement
            </Button>
            <Button
              size="sm"
              disabled={totalPayable < settings.min_payout_threshold}
              onClick={() => {
                setNotes('');
                setRequestOpen(true);
              }}
            >
              <Wallet className="mr-1.5 h-4 w-4" /> Request Payout ({formatINR(totalPayable)})
            </Button>
          </div>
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Total Earned</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{formatINR(totalEarned)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Paid</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatINR(totalPaid)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Payable Now</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-primary">{formatINR(totalPayable)}</p>
          {totalReserved > 0 ? (
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Reserved in payout: {formatINR(totalReserved)}
            </p>
          ) : null}
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Pending Clawback</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
            {formatINR(pendingClawback)}
          </p>
        </Card>
      </div>

      {myPayouts.length > 0 ? (
        <Card className="p-5">
          <h3 className="mb-3 text-sm font-semibold text-foreground">Payout History</h3>
          <div className="space-y-2 text-xs">
            {myPayouts.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                <div>
                  <span className="font-mono font-semibold">{p.payout_code}</span>
                  <span className="ml-2 text-muted-foreground">Net: {formatINR(p.net_amount)}</span>
                </div>
                <PayoutStatusBadge status={p.status} />
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Card className="overflow-x-auto p-5">
        <h3 className="mb-3 text-sm font-semibold text-foreground">Commission Ledger Entries</h3>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              <th className="py-2">Date</th>
              <th className="py-2">Txn Code</th>
              <th className="py-2">Description</th>
              <th className="py-2 text-right">Amount</th>
              <th className="py-2 text-right">Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {ledger.lines.map((line, i) => {
              const net = line.credit - line.debit;
              return (
                <tr key={`${line.transaction_id}-${i}`}>
                  <td className="py-2">{line.transaction_date}</td>
                  <td className="py-2 font-mono">{line.transaction_code}</td>
                  <td className="py-2 text-foreground">{line.description}</td>
                  <td
                    className={
                      net >= 0
                        ? 'py-2 text-right tabular-nums font-medium text-emerald-600 dark:text-emerald-400'
                        : 'py-2 text-right tabular-nums font-medium text-rose-600 dark:text-rose-400'
                    }
                  >
                    {net >= 0 ? '+' : ''}
                    {formatINR(net)}
                  </td>
                  <td className="py-2 text-right tabular-nums font-semibold">
                    {formatINR(line.running_balance)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Dialog open={requestOpen} onOpenChange={setRequestOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Request Payout</DialogTitle>
            <DialogDescription>
              Full payable balance is requested. Clawback &amp; TDS ({settings.partner_tds_percent}%) are auto-deducted.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-4 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Payable</span>
              <span className="tabular-nums font-medium">{formatINR(breakdown.total_payable)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Pending Clawback</span>
              <span className="tabular-nums text-rose-600">−{formatINR(breakdown.clawback_deduction)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">TDS ({settings.partner_tds_percent}%)</span>
              <span className="tabular-nums">−{formatINR(breakdown.tds_deduction)}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-2 font-bold text-foreground">
              <span>Net Payout</span>
              <span className="tabular-nums text-primary">{formatINR(breakdown.net_amount)}</span>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="partner-payout-notes">Notes (Optional)</Label>
            <Input
              id="partner-payout-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Requesting payout for December commissions"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRequestOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                void requestPayoutAsync(partnerId, notes).then((res) => {
                  setNotice(
                    res.ok
                      ? { ok: true, text: 'Payout request submitted for Accountant approval.' }
                      : { ok: false, text: res.error ?? 'Failed to request payout.' },
                  );
                  setRequestOpen(false);
                });
              }}
            >
              Request Payout
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
