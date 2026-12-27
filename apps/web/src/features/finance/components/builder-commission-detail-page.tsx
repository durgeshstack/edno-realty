'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { EmptyState, LoadingState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatINR } from '../data/mock-finance-data';
import { useFinanceStore } from '../stores/finance-store';

export function BuilderCommissionDetailPage({
  id,
  backHref = '/accountant/builder-commissions',
}: {
  id: number;
  backHref?: string;
}) {
  const builderCommissions = useFinanceStore((s) => s.builderCommissions);
  const transactions = useFinanceStore((s) => s.transactions);
  const isLoading = useFinanceStore((s) => s.isLoading);
  const loadFinanceState = useFinanceStore((s) => s.loadFinanceState);

  React.useEffect(() => {
    void loadFinanceState(true);
  }, [loadFinanceState]);

  const item = builderCommissions.find((b) => b.id === id);

  if (isLoading && !item) {
    return (
      <PageContainer>
        <LoadingState label="Loading builder commission..." />
      </PageContainer>
    );
  }

  if (!item) {
    return (
      <PageContainer className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href={backHref}>
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Builder Commissions
          </Link>
        </Button>
        <EmptyState title="Builder commission not found" />
      </PageContainer>
    );
  }

  const pending = Math.max(0, item.expected_amount - item.received_amount);
  const netReceived = Math.max(0, item.received_amount - item.tds_deducted);
  const txIds = new Set(
    [item.receivable_transaction_id, item.receipt_transaction_id, item.reversal_transaction_id].filter(
      (x): x is number => typeof x === 'number' && x > 0,
    ),
  );
  const linkedTxns = transactions.filter((t) => txIds.has(t.id));

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href={backHref}>
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Builder Commissions
        </Link>
      </Button>

      <PageHeader
        title={`Builder Commission · ${item.booking_code}`}
        description={`${item.builder_name} · ${item.project_name} · Status: ${item.status.toUpperCase()}`}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="border-border bg-card shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold uppercase tracking-wider">Booking &amp; Builder</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Booking Code</span><span className="font-mono font-semibold">{item.booking_code}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Builder</span><span className="font-semibold">{item.builder_name}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Project</span><span>{item.project_name}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Agreement Value</span><span className="tabular-nums font-semibold">{formatINR(item.base_amount_snapshot)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Commission %</span><span className="tabular-nums">{item.builder_commission_percent}%</span></div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold uppercase tracking-wider">Receivable Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Expected Amount</span><span className="tabular-nums font-semibold">{formatINR(item.expected_amount)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Received Amount</span><span className="tabular-nums text-emerald-600 dark:text-emerald-400">{formatINR(item.received_amount)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Pending Amount</span><span className="tabular-nums font-semibold">{formatINR(pending)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">TDS Deducted</span><span className="tabular-nums">{formatINR(item.tds_deducted)}</span></div>
            <div className="flex justify-between border-t border-border pt-2 font-bold"><span>Net Received</span><span className="tabular-nums">{formatINR(netReceived)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Received Date</span><span>{item.received_date ?? '—'}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Payment Reference</span><span className="font-mono text-xs">{item.payment_reference ?? '—'}</span></div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border bg-card shadow-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold uppercase tracking-wider">Linked Ledger Transactions ({linkedTxns.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {linkedTxns.length === 0 ? (
            <p className="text-xs text-muted-foreground">No ledger transactions linked yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {linkedTxns.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2">
                  <div>
                    <p className="font-mono font-semibold text-foreground">{tx.transaction_code}</p>
                    <p className="text-muted-foreground">{tx.description}</p>
                  </div>
                  <span className="capitalize text-muted-foreground">{tx.status} · {tx.transaction_date}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}
