'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BookOpen,
  Eye,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type { DropdownOption, AccountType } from '@real-estate/shared';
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
import { formatINR } from '../data/mock-finance-data';
import { useFinanceStore } from '../stores/finance-store';
import type { AccountingTransactionRecord, ChartOfAccountRecord } from '@real-estate/shared';

const ACCOUNT_TYPE_OPTIONS: DropdownOption<AccountType>[] = [
  { value: 'asset', label: 'Asset' },
  { value: 'liability', label: 'Liability' },
  { value: 'equity', label: 'Equity' },
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expense' },
];

export function TransactionsLedgerPage(): React.JSX.Element {
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const entries = useFinanceStore((s) => s.entries);
  const reverseTransaction = useFinanceStore((s) => s.reverseTransaction);
  const createManualAdjustment = useFinanceStore((s) => s.createManualAdjustment);
  const createAccount = useFinanceStore((s) => s.createAccount);

  const [tab, setTab] = React.useState<'transactions' | 'coa'>('transactions');
  const [viewTxn, setViewTxn] = React.useState<AccountingTransactionRecord | null>(null);
  const [reverseTarget, setReverseTarget] = React.useState<AccountingTransactionRecord | null>(null);
  const [reverseReason, setReverseReason] = React.useState('');
  const [adjOpen, setAdjOpen] = React.useState(false);
  const [adjDesc, setAdjDesc] = React.useState('');
  const [adjDrCode, setAdjDrCode] = React.useState('5010');
  const [adjCrCode, setAdjCrCode] = React.useState('1001');
  const [adjAmount, setAdjAmount] = React.useState('1000');

  const [coaOpen, setCoaOpen] = React.useState(false);
  const [newCode, setNewCode] = React.useState('');
  const [newName, setNewName] = React.useState('');
  const [newType, setNewType] = React.useState<AccountType>('expense');
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string } | null>(null);

  const accountName = React.useCallback(
    (code: string) => accounts.find((a) => a.account_code === code)?.account_name ?? code,
    [accounts],
  );

  const accountOptions = React.useMemo<DropdownOption<string>[]>(
    () => accounts.map((a) => ({ value: a.account_code, label: `${a.account_code} — ${a.account_name}` })),
    [accounts],
  );

  const txnColumns: DataTableColumn<AccountingTransactionRecord>[] = [
    {
      key: 'code',
      header: 'Transaction',
      cell: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-foreground">{row.transaction_code}</p>
          <p className="text-[11px] text-muted-foreground">{row.transaction_date}</p>
        </div>
      ),
    },
    {
      key: 'desc',
      header: 'Description',
      cell: (row) => (
        <div>
          <p className="text-sm font-medium text-foreground">{row.description}</p>
          <p className="text-[11px] capitalize text-muted-foreground">
            {row.reference_type.replace(/_/g, ' ')}
            {row.is_reversal ? ' · Reversal' : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Total (Dr = Cr)',
      cell: (row) => {
        const sum = entries
          .filter((e) => e.transaction_id === row.id)
          .reduce((s, e) => s + e.debit_amount, 0);
        return <span className="font-semibold tabular-nums text-foreground">{formatINR(sum)}</span>;
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cell: (row) => {
        const alreadyReversed = transactions.some((t) => t.reversal_of_transaction_id === row.id);
        return (
          <div className="flex items-center justify-end gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setViewTxn(row)}
              aria-label={`View ${row.transaction_code}`}
            >
              <Eye className="h-4 w-4" />
            </Button>
            {!row.is_reversal && !alreadyReversed ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setReverseReason('');
                  setReverseTarget(row);
                }}
              >
                <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reverse
              </Button>
            ) : null}
          </div>
        );
      },
    },
  ];

  const coaColumns: DataTableColumn<ChartOfAccountRecord>[] = [
    {
      key: 'code',
      header: 'Code',
      cell: (r) => <span className="font-mono text-xs font-semibold text-foreground">{r.account_code}</span>,
    },
    {
      key: 'name',
      header: 'Account Name',
      cell: (r) => <span className="font-medium text-foreground">{r.account_name}</span>,
    },
    {
      key: 'type',
      header: 'Type',
      cell: (r) => <span className="capitalize text-xs text-muted-foreground">{r.account_type}</span>,
    },
    {
      key: 'system',
      header: 'Origin',
      cell: (r) => (
        <span className="text-xs text-muted-foreground">{r.is_system ? 'System (Locked)' : 'Custom'}</span>
      ),
    },
  ];

  const viewLines = viewTxn ? entries.filter((e) => e.transaction_id === viewTxn.id) : [];

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/super-admin/finance">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Finance
        </Link>
      </Button>

      <PageHeader
        title="Transactions, Immutable Ledger & COA"
        description="Every posted transaction satisfies Debit = Credit. Historical entries are immutable — corrections create reversal transactions."
        actions={
          <div className="flex gap-2">
            {tab === 'transactions' ? (
              <Button size="sm" variant="outline" onClick={() => setAdjOpen(true)}>
                <Plus className="mr-1.5 h-4 w-4" /> Manual Adjustment
              </Button>
            ) : (
              <Button size="sm" onClick={() => setCoaOpen(true)}>
                <Plus className="mr-1.5 h-4 w-4" /> Add Account
              </Button>
            )}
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

      <div className="flex gap-2 border-b border-border pb-2">
        {(
          [
            { key: 'transactions', label: `Transactions (${transactions.length})` },
            { key: 'coa', label: `Chart of Accounts (${accounts.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
              tab === item.key
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <BookOpen className="h-4 w-4" /> {item.label}
          </button>
        ))}
      </div>

      {tab === 'transactions' ? (
        <DataTable
          columns={txnColumns}
          data={[...transactions].reverse()}
          rowKey={(r) => String(r.id)}
          emptyTitle="No transactions"
        />
      ) : (
        <DataTable
          columns={coaColumns}
          data={accounts}
          rowKey={(r) => String(r.id)}
          emptyTitle="No accounts"
        />
      )}

      {/* Transaction detail modal */}
      <Dialog open={Boolean(viewTxn)} onOpenChange={(o) => !o && setViewTxn(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{viewTxn?.transaction_code}</DialogTitle>
            <DialogDescription>{viewTxn?.description}</DialogDescription>
          </DialogHeader>
          <Card className="overflow-x-auto p-3">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-1.5">Account</th>
                  <th className="py-1.5">Party</th>
                  <th className="py-1.5 text-right">Debit</th>
                  <th className="py-1.5 text-right">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {viewLines.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 font-medium text-foreground">
                      {l.account_code} — {accountName(l.account_code)}
                    </td>
                    <td className="py-2 capitalize text-muted-foreground">
                      {l.party_type ? `${l.party_type}${l.party_id ? ` #${l.party_id}` : ''}` : '—'}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {l.debit_amount > 0 ? formatINR(l.debit_amount) : '—'}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {l.credit_amount > 0 ? formatINR(l.credit_amount) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <DialogFooter>
            <Button onClick={() => setViewTxn(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reverse transaction modal */}
      <Dialog open={Boolean(reverseTarget)} onOpenChange={(o) => !o && setReverseTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reverse Transaction</DialogTitle>
            <DialogDescription>
              Creates a new immutable reversal entry swapping all Dr ↔ Cr lines for {reverseTarget?.transaction_code}.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!reverseTarget) return;
              const res = reverseTransaction(reverseTarget.id, reverseReason, 'Accountant');
              if (res.ok) {
                setNotice({ ok: true, text: `Reversal posted: ${res.transactionCode}` });
                setReverseTarget(null);
              } else {
                setNotice({ ok: false, text: res.error ?? 'Failed to reverse.' });
              }
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="rev-reason">Reason *</Label>
              <Input
                id="rev-reason"
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="e.g., Duplicate entry correction"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReverseTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive">
                Post Reversal
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Manual adjustment modal */}
      <Dialog open={adjOpen} onOpenChange={setAdjOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Manual Balanced Adjustment</DialogTitle>
            <DialogDescription>Creates a balanced 2-line journal entry (Debit = Credit).</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = Number(adjAmount);
              const res = createManualAdjustment({
                description: adjDesc,
                transaction_date: '2026-12-21',
                actor_name: 'Accountant',
                lines: [
                  {
                    account_code: adjDrCode,
                    party_type: 'company',
                    party_id: null,
                    debit_amount: amt,
                    credit_amount: 0,
                    narration: adjDesc,
                  },
                  {
                    account_code: adjCrCode,
                    party_type: 'company',
                    party_id: null,
                    debit_amount: 0,
                    credit_amount: amt,
                    narration: adjDesc,
                  },
                ],
              });
              if (res.ok) {
                setNotice({ ok: true, text: `Adjustment posted: ${res.transactionCode}` });
                setAdjOpen(false);
                setAdjDesc('');
              } else {
                setNotice({ ok: false, text: res.error ?? 'Adjustment failed.' });
              }
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="adj-desc">Description *</Label>
              <Input
                id="adj-desc"
                value={adjDesc}
                onChange={(e) => setAdjDesc(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Debit Account</Label>
              <StaticDropdown<string>
                options={accountOptions}
                value={adjDrCode}
                onChange={(v) => setAdjDrCode((v as string) ?? '5010')}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Credit Account</Label>
              <StaticDropdown<string>
                options={accountOptions}
                value={adjCrCode}
                onChange={(v) => setAdjCrCode((v as string) ?? '1001')}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adj-amt">Amount (₹) *</Label>
              <Input
                id="adj-amt"
                type="number"
                min={1}
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAdjOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Post Adjustment</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* New COA account modal */}
      <Dialog open={coaOpen} onOpenChange={setCoaOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Chart of Account</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = createAccount({
                account_code: newCode,
                account_name: newName,
                account_type: newType,
                account_subtype: 'custom',
              });
              if (res.ok) {
                setNotice({ ok: true, text: `Account ${newCode} created.` });
                setCoaOpen(false);
                setNewCode('');
                setNewName('');
              } else {
                setNotice({ ok: false, text: res.error ?? 'Failed.' });
              }
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="coa-code">Account Code *</Label>
              <Input id="coa-code" value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="5020" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="coa-name">Account Name *</Label>
              <Input id="coa-name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Marketing Incentives" required />
            </div>
            <div className="space-y-1.5">
              <Label>Type</Label>
              <StaticDropdown<AccountType>
                options={ACCOUNT_TYPE_OPTIONS}
                value={newType}
                onChange={(v) => setNewType((v as AccountType) ?? 'expense')}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCoaOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create Account</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
