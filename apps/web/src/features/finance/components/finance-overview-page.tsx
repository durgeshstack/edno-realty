'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Banknote,
  BookOpen,
  Building2,
  CheckCircle2,
  FileBarChart2,
  RefreshCcw,
  Save,
  Wallet,
} from 'lucide-react';
import {
  ACCOUNT_CODES,
  computeBalanceSheet,
  computeProfitAndLoss,
  computeTrialBalance,
  runReconciliationCheck,
} from '@real-estate/shared';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatINR } from '../data/mock-finance-data';
import {
  computeExpectedPartnerPayableSubledger,
  computeExpectedPartnerReceivableSubledger,
  useFinanceStore,
} from '../stores/finance-store';

export function FinanceOverviewPage(): React.JSX.Element {
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const entries = useFinanceStore((s) => s.entries);
  const partnerCommissions = useFinanceStore((s) => s.partnerCommissions);
  const quarterlyTrueUps = useFinanceStore((s) => s.quarterlyTrueUps);
  const builderCommissions = useFinanceStore((s) => s.builderCommissions);
  const payouts = useFinanceStore((s) => s.payouts);
  const clawbacks = useFinanceStore((s) => s.clawbacks);
  const settings = useFinanceStore((s) => s.settings);
  const loadFinanceState = useFinanceStore((s) => s.loadFinanceState);
  const updateSettingsAsync = useFinanceStore((s) => s.updateSettingsAsync);

  React.useEffect(() => {
    void loadFinanceState(true);
  }, [loadFinanceState]);

  const [minPayout, setMinPayout] = React.useState(String(settings.min_payout_threshold));
  const [partnerTds, setPartnerTds] = React.useState(String(settings.partner_tds_percent));
  const [builderTds, setBuilderTds] = React.useState(String(settings.builder_tds_percent));
  const [trueUpDays, setTrueUpDays] = React.useState(String(settings.true_up_window_days));
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string } | null>(null);

  React.useEffect(() => {
    setMinPayout(String(settings.min_payout_threshold));
    setPartnerTds(String(settings.partner_tds_percent));
    setBuilderTds(String(settings.builder_tds_percent));
    setTrueUpDays(String(settings.true_up_window_days));
  }, [settings]);

  const tb = React.useMemo(
    () => computeTrialBalance({ accounts, transactions, entries }),
    [accounts, transactions, entries],
  );
  const bs = React.useMemo(
    () => computeBalanceSheet({ accounts, transactions, entries }),
    [accounts, transactions, entries],
  );
  const pnl = React.useMemo(
    () => computeProfitAndLoss({ accounts, transactions, entries }),
    [accounts, transactions, entries],
  );

  const expectedPartnerPayable = computeExpectedPartnerPayableSubledger(
    partnerCommissions,
    quarterlyTrueUps,
  );
  const expectedBuilderRecv = builderCommissions
    .filter((b) => b.status === 'pending' || b.status === 'partial')
    .reduce((s, b) => s + (b.expected_amount - b.received_amount), 0);
  const expectedPartnerRecv = computeExpectedPartnerReceivableSubledger(clawbacks);

  const recon = React.useMemo(
    () =>
      runReconciliationCheck({
        transactions,
        entries,
        expected_partner_payable_subledger: expectedPartnerPayable,
        expected_builder_receivable_subledger: expectedBuilderRecv,
        expected_partner_receivable_subledger: expectedPartnerRecv,
      }),
    [transactions, entries, expectedPartnerPayable, expectedBuilderRecv, expectedPartnerRecv],
  );

  const bankBalance = bs.assets.find((a) => a.account_code === ACCOUNT_CODES.BANK)?.amount ?? 0;
  const builderRecv =
    bs.assets.find((a) => a.account_code === ACCOUNT_CODES.RECEIVABLE_BUILDER)?.amount ?? 0;
  const partnerPayable =
    bs.liabilities.find((l) => l.account_code === ACCOUNT_CODES.PAYABLE_PARTNER)?.amount ?? 0;

  const pendingPayouts = payouts.filter((p) => p.status === 'pending' || p.status === 'approved').length;
  const pendingClawbacks = clawbacks.filter(
    (c) => (c.status === 'pending' || c.status === 'partially_recovered') && c.outstanding_amount > 0,
  ).length;

  function handleSaveSettings(e: React.FormEvent): void {
    e.preventDefault();
    void updateSettingsAsync({
      min_payout_threshold: Number(minPayout),
      partner_tds_percent: Number(partnerTds),
      builder_tds_percent: Number(builderTds),
      true_up_window_days: Number(trueUpDays),
      timezone: settings.timezone,
    }).then((res) => {
      setNotice(
        res.ok
          ? { ok: true, text: 'Finance settings saved.' }
          : { ok: false, text: res.error ?? 'Failed to save settings.' },
      );
    });
  }

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Finance & Double-Entry Accounting"
        description="Real-time balanced double-entry accounting: partner commission advances (independent of builder receipt), builder receivables, payouts, clawbacks, and financial reports."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {tb.balanced && bs.balanced && recon.ok ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" /> Ledger Balanced &amp; Reconciled
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-destructive/30 bg-destructive/10 px-3 py-1 text-xs font-medium text-destructive">
                <AlertTriangle className="h-3.5 w-3.5" /> Discrepancy Detected ({recon.discrepancies.length})
              </span>
            )}
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Bank Account (1001)</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{formatINR(bankBalance)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Receivable from Builder (1010)</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {formatINR(builderRecv)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Payable to Partner (2001)</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-primary">{formatINR(partnerPayable)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Net Profit / (Loss)</p>
          <p
            className={
              pnl.net_profit >= 0
                ? 'mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400'
                : 'mt-1 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400'
            }
          >
            {formatINR(pnl.net_profit)}
          </p>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[
          {
            title: 'Payout Requests',
            desc: `${pendingPayouts} pending/approved · Partner payouts & TDS`,
            href: '/super-admin/finance/payouts',
            icon: Banknote,
          },
          {
            title: 'Builder Commissions',
            desc: `${builderCommissions.filter((b) => b.status !== 'received').length} receivable · Partial/full receipt + TDS`,
            href: '/super-admin/finance/builder-commissions',
            icon: Building2,
          },
          {
            title: 'Clawbacks',
            desc: `${pendingClawbacks} pending recovery · Manual invoices`,
            href: '/super-admin/finance/clawbacks',
            icon: RefreshCcw,
          },
          {
            title: 'Transactions & COA',
            desc: `${transactions.length} posted txns · Reversals & adjustments`,
            href: '/super-admin/finance/transactions',
            icon: BookOpen,
          },
          {
            title: 'Financial Reports',
            desc: 'Trial Balance, Balance Sheet, P&L & Party Ledgers',
            href: '/super-admin/finance/reports',
            icon: FileBarChart2,
          },
          {
            title: 'Partner Portal View',
            desc: 'Preview Partner commission summary & payout request',
            href: '/partner/commissions',
            icon: Wallet,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.href} href={card.href}>
              <Card className="h-full p-5 transition-colors hover:border-primary/40 hover:bg-muted/30">
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-primary/10 p-2 text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">{card.title}</h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">{card.desc}</p>
                  </div>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card className="p-5">
        <h3 className="mb-4 text-sm font-semibold text-foreground">
          Accounting &amp; Payout Settings
        </h3>
        {notice ? (
          <div
            className={
              notice.ok
                ? 'mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400'
                : 'mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive'
            }
          >
            {notice.text}
          </div>
        ) : null}
        <form onSubmit={handleSaveSettings} className="grid gap-4 sm:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="fin-min-payout">Min Payout Threshold (₹)</Label>
            <Input
              id="fin-min-payout"
              type="number"
              min={0}
              value={minPayout}
              onChange={(e) => setMinPayout(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fin-partner-tds">Partner TDS (%)</Label>
            <Input
              id="fin-partner-tds"
              type="number"
              step="0.1"
              min={0}
              max={30}
              value={partnerTds}
              onChange={(e) => setPartnerTds(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fin-builder-tds">Builder TDS (%)</Label>
            <Input
              id="fin-builder-tds"
              type="number"
              step="0.1"
              min={0}
              max={30}
              value={builderTds}
              onChange={(e) => setBuilderTds(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fin-trueup-days">True-Up Window (Days)</Label>
            <Input
              id="fin-trueup-days"
              type="number"
              min={1}
              max={30}
              value={trueUpDays}
              onChange={(e) => setTrueUpDays(e.target.value)}
            />
          </div>
          <div className="flex justify-end sm:col-span-4">
            <Button type="submit" size="sm">
              <Save className="mr-1.5 h-4 w-4" /> Save Settings
            </Button>
          </div>
        </form>
      </Card>
    </PageContainer>
  );
}
