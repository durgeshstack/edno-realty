'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
} from 'lucide-react';
import {
  ACCOUNT_CODES,
  computeBalanceSheet,
  computePartyLedger,
  computeProfitAndLoss,
  computeTrialBalance,
  runReconciliationCheck,
} from '@real-estate/shared';
import type { DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { useBuildersStore } from '@/features/builders/stores/builders-store';
import { usePartnersStore } from '@/features/partners/stores/partners-store';
import { formatINR } from '../data/mock-finance-data';
import {
  computeExpectedPartnerPayableSubledger,
  computeExpectedPartnerReceivableSubledger,
  useFinanceStore,
} from '../stores/finance-store';

type ReportTab = 'trial_balance' | 'balance_sheet' | 'pnl' | 'party_ledger';

export function FinancialReportsPage(): React.JSX.Element {
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const entries = useFinanceStore((s) => s.entries);
  const partnerCommissions = useFinanceStore((s) => s.partnerCommissions);
  const quarterlyTrueUps = useFinanceStore((s) => s.quarterlyTrueUps);
  const builderCommissions = useFinanceStore((s) => s.builderCommissions);
  const clawbacks = useFinanceStore((s) => s.clawbacks);
  const loadFinanceState = useFinanceStore((s) => s.loadFinanceState);
  const partners = usePartnersStore((s) => s.partners);
  const loadPartners = usePartnersStore((s) => s.loadPartners);
  const builders = useBuildersStore((s) => s.builders);
  const loadBuilders = useBuildersStore((s) => s.loadBuilders);

  React.useEffect(() => {
    void loadFinanceState(true);
    void loadPartners(true);
    void loadBuilders(true);
  }, [loadFinanceState, loadPartners, loadBuilders]);

  const partyOptions = React.useMemo<DropdownOption<string>[]>(() => {
    const partnerMap = new Map<number, string>();
    for (const p of partners) partnerMap.set(p.id, p.name);
    for (const c of partnerCommissions) partnerMap.set(c.partner_id, c.partner_name);
    const builderMap = new Map<number, string>();
    for (const b of builders) builderMap.set(b.id, b.name);
    for (const bc of builderCommissions) builderMap.set(bc.builder_id, bc.builder_name);
    return [
      ...Array.from(partnerMap.entries()).map(([id, name]) => ({
        value: `partner:${id}`,
        label: `Partner — ${name} (2001)`,
      })),
      ...Array.from(builderMap.entries()).map(([id, name]) => ({
        value: `builder:${id}`,
        label: `Builder — ${name} (1010)`,
      })),
    ];
  }, [partners, builders, partnerCommissions, builderCommissions]);

  const [tab, setTab] = React.useState<ReportTab>('trial_balance');
  const [partySelection, setPartySelection] = React.useState('');

  React.useEffect(() => {
    if (!partySelection && partyOptions.length > 0) {
      setPartySelection(partyOptions[0]!.value);
    }
  }, [partySelection, partyOptions]);
  const [notice, setNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const requested = new URLSearchParams(window.location.search).get('tab');
    if (
      requested === 'trial_balance' ||
      requested === 'balance_sheet' ||
      requested === 'pnl' ||
      requested === 'party_ledger'
    ) {
      setTab(requested);
    }
  }, []);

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

  const [pType, pIdRaw] = partySelection.split(':');
  const partyLedger = React.useMemo(
    () =>
      computePartyLedger({
        account_code:
          pType === 'builder' ? ACCOUNT_CODES.RECEIVABLE_BUILDER : ACCOUNT_CODES.PAYABLE_PARTNER,
        party_type: pType === 'builder' ? 'builder' : 'partner',
        party_id: Number(pIdRaw),
        normal_side: pType === 'builder' ? 'debit' : 'credit',
        transactions,
        entries,
      }),
    [pType, pIdRaw, transactions, entries],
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

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/super-admin/finance">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Finance
        </Link>
      </Button>

      <PageHeader
        title="Financial Reports & Reconciliation"
        description="Live reports generated directly from immutable double-entry ledger lines."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => setNotice(`Report (${tab}) Excel export queued.`)}
          >
            <FileSpreadsheet className="mr-1.5 h-4 w-4" /> Export Excel
          </Button>
        }
      />

      {notice ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">
          {notice}
        </div>
      ) : null}

      {/* Reconciliation alert banner (never auto-adjusts) */}
      <Card
        className={cn(
          'flex items-center justify-between gap-3 p-4 text-xs',
          recon.ok ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-destructive/30 bg-destructive/5',
        )}
      >
        <div className="flex items-center gap-2">
          {recon.ok ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-destructive" />
          )}
          <span className="font-medium text-foreground">
            {recon.ok
              ? 'Reconciliation OK: All transactions balanced & control accounts match sub-ledgers.'
              : `Reconciliation Alert: ${recon.discrepancies.length} discrepancy(ies) detected (manual review required).`}
          </span>
        </div>
      </Card>

      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {(
          [
            { key: 'trial_balance', label: 'Trial Balance' },
            { key: 'balance_sheet', label: 'Balance Sheet' },
            { key: 'pnl', label: 'Profit & Loss' },
            { key: 'party_ledger', label: 'Party Ledger' },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
              tab === item.key
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'trial_balance' ? (
        <Card className="overflow-x-auto p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Trial Balance</h3>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {tb.balanced ? 'Balanced ✓' : 'Unbalanced ✗'}
            </span>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="py-2">Code</th>
                <th className="py-2">Account</th>
                <th className="py-2 text-right">Debit</th>
                <th className="py-2 text-right">Credit</th>
                <th className="py-2 text-right">Net Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {tb.rows.map((r) => (
                <tr key={r.account_code}>
                  <td className="py-2 font-mono">{r.account_code}</td>
                  <td className="py-2 font-medium text-foreground">{r.account_name}</td>
                  <td className="py-2 text-right tabular-nums">{formatINR(r.debit)}</td>
                  <td className="py-2 text-right tabular-nums">{formatINR(r.credit)}</td>
                  <td className="py-2 text-right tabular-nums font-medium">
                    {formatINR(r.net_balance)} {r.balance_type}
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-border font-bold text-foreground">
                <td className="py-2.5" colSpan={2}>Totals</td>
                <td className="py-2.5 text-right tabular-nums">{formatINR(tb.total_debits)}</td>
                <td className="py-2.5 text-right tabular-nums">{formatINR(tb.total_credits)}</td>
                <td className="py-2.5 text-right" />
              </tr>
            </tbody>
          </table>
        </Card>
      ) : null}

      {tab === 'balance_sheet' ? (
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-foreground">Assets</h3>
            <div className="space-y-2 text-xs">
              {bs.assets.map((a) => (
                <div key={a.account_code} className="flex justify-between">
                  <span className="text-muted-foreground">{a.account_name} ({a.account_code})</span>
                  <span className="tabular-nums font-medium text-foreground">{formatINR(a.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-border pt-2 font-bold text-foreground">
                <span>Total Assets</span>
                <span className="tabular-nums">{formatINR(bs.total_assets)}</span>
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-foreground">Liabilities &amp; Equity</h3>
            <div className="space-y-2 text-xs">
              <p className="font-semibold text-muted-foreground">Liabilities</p>
              {bs.liabilities.map((l) => (
                <div key={l.account_code} className="flex justify-between">
                  <span className="text-muted-foreground">{l.account_name} ({l.account_code})</span>
                  <span className="tabular-nums font-medium text-foreground">{formatINR(l.amount)}</span>
                </div>
              ))}
              <p className="pt-2 font-semibold text-muted-foreground">Equity</p>
              {bs.equity.map((eq, idx) => (
                <div key={`${eq.account_code}-${idx}`} className="flex justify-between">
                  <span className="text-muted-foreground">{eq.account_name}</span>
                  <span className="tabular-nums font-medium text-foreground">{formatINR(eq.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-border pt-2 font-bold text-foreground">
                <span>Total Liabilities + Equity</span>
                <span className="tabular-nums">
                  {formatINR(bs.total_liabilities_and_equity)} {bs.balanced ? '✓' : '✗'}
                </span>
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      {tab === 'pnl' ? (
        <Card className="space-y-4 p-5 text-xs">
          <div>
            <h3 className="mb-2 text-sm font-semibold text-foreground">Income</h3>
            {pnl.income_items.map((item) => (
              <div key={item.account_code} className="flex justify-between py-1">
                <span className="text-muted-foreground">{item.account_name}</span>
                <span className="tabular-nums font-medium text-foreground">{formatINR(item.amount)}</span>
              </div>
            ))}
            <div className="flex justify-between border-t border-border pt-2 font-semibold text-foreground">
              <span>Total Income</span>
              <span className="tabular-nums">{formatINR(pnl.total_income)}</span>
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-foreground">Expenses</h3>
            {pnl.expense_items.map((item) => (
              <div key={item.account_code} className="flex justify-between py-1">
                <span className="text-muted-foreground">{item.account_name}</span>
                <span className="tabular-nums font-medium text-foreground">{formatINR(item.amount)}</span>
              </div>
            ))}
            <div className="flex justify-between border-t border-border pt-2 font-semibold text-foreground">
              <span>Total Expenses</span>
              <span className="tabular-nums">{formatINR(pnl.total_expenses)}</span>
            </div>
          </div>

          <div className="flex justify-between border-t-2 border-border pt-3 text-sm font-bold">
            <span>Net Profit / (Loss)</span>
            <span
              className={
                pnl.net_profit >= 0
                  ? 'tabular-nums text-emerald-600 dark:text-emerald-400'
                  : 'tabular-nums text-rose-600 dark:text-rose-400'
              }
            >
              {formatINR(pnl.net_profit)}
            </span>
          </div>
        </Card>
      ) : null}

      {tab === 'party_ledger' ? (
        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="w-72">
              <StaticDropdown<string>
                options={partyOptions}
                value={partySelection}
                onChange={(v) => setPartySelection((v as string) ?? '')}
                placeholder="Select partner or builder..."
              />
            </div>
            <p className="text-xs font-semibold text-foreground">
              Closing Balance: {formatINR(partyLedger.closing_balance)} ({partyLedger.balance_type})
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2">Date</th>
                  <th className="py-2">Txn Code</th>
                  <th className="py-2">Description</th>
                  <th className="py-2 text-right">Dr</th>
                  <th className="py-2 text-right">Cr</th>
                  <th className="py-2 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {partyLedger.lines.map((line, i) => (
                  <tr key={`${line.transaction_id}-${i}`}>
                    <td className="py-2">{line.transaction_date}</td>
                    <td className="py-2 font-mono">{line.transaction_code}</td>
                    <td className="py-2 text-foreground">{line.description}</td>
                    <td className="py-2 text-right tabular-nums">
                      {line.debit > 0 ? formatINR(line.debit) : '—'}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {line.credit > 0 ? formatINR(line.credit) : '—'}
                    </td>
                    <td className="py-2 text-right tabular-nums font-semibold">
                      {formatINR(line.running_balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
    </PageContainer>
  );
}
