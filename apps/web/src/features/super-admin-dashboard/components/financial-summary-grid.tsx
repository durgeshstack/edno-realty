import Link from 'next/link';
import { ArrowRight, BadgeIndianRupee, Landmark } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatINR } from '../utils/dashboard-utils';
import type { CommissionSummaryPayload, FinanceSummaryPayload } from '../types';
import { DeltaBadge } from './delta-badge';

interface CommissionCardProps {
  commission: CommissionSummaryPayload;
}

export function CommissionCard({ commission }: CommissionCardProps) {
  const { builder_commission: builder, partner_commission: partner } = commission;

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-success/25 bg-success/10 text-success">
          <BadgeIndianRupee className="h-5 w-5" />
        </span>
        <div>
          <CardTitle>Commission</CardTitle>
          <CardDescription>Builder & partner commission summary</CardDescription>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between divide-y divide-border pt-2">
        <div className="py-3.5 first:pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Commission Received</span>
            <DeltaBadge value={builder.received_delta_percent} />
          </div>
          <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-foreground">
            {formatINR(builder.received_total)}
          </p>
          <div className="mt-1.5 flex items-center justify-between text-xs">
            <Link
              href="/super-admin/finance/builder-commissions?status=pending"
              className="text-warning hover:underline"
            >
              Pending: <span className="font-semibold tabular-nums">{formatINR(builder.pending_total)}</span>
            </Link>
            <Link
              href="/super-admin/finance/builder-commissions?status=received"
              className="inline-flex items-center gap-0.5 text-muted-foreground hover:text-foreground"
            >
              Details <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        <div className="py-3.5 last:pb-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Partner Payable</span>
            <DeltaBadge value={partner.payable_delta_percent} />
          </div>
          <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-foreground">
            {formatINR(partner.payable_total)}
          </p>
          <div className="mt-1.5 flex items-center justify-between text-xs">
            <span className="text-success">
              Paid: <span className="font-semibold tabular-nums">{formatINR(partner.paid_total)}</span>
            </span>
            <Link
              href="/super-admin/finance/payouts?status=payable"
              className="inline-flex items-center gap-0.5 text-muted-foreground hover:text-foreground"
            >
              Payables <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

interface FinanceCardProps {
  finance: FinanceSummaryPayload;
}

export function FinanceCard({ finance }: FinanceCardProps) {
  const expenseShare =
    finance.income > 0 ? Math.min(100, Math.max(0, (finance.expenses / finance.income) * 100)) : 0;
  const profitShare = Math.max(0, 100 - expenseShare);

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
          <Landmark className="h-5 w-5" />
        </span>
        <div>
          <CardTitle>Finance</CardTitle>
          <CardDescription>Income, expenses, and net profit</CardDescription>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-5 md:pt-6">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-border bg-muted/30 p-3">
            <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Company Income
            </span>
            <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
              {formatINR(finance.income)}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-muted/30 p-3">
            <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Expenses
            </span>
            <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
              {formatINR(finance.expenses)}
            </p>
          </div>
        </div>

        <div className="space-y-2.5 rounded-xl border border-success/25 bg-success/5 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Profit
            </span>
            <DeltaBadge value={finance.profit_delta_percent} />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-2xl font-bold tabular-nums tracking-tight text-foreground">
              {formatINR(finance.profit)}
            </p>
            <span className="text-xs font-semibold tabular-nums text-success">
              {finance.profit_percent.toFixed(2)}%
            </span>
          </div>
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-foreground/25"
              style={{ width: `${expenseShare}%` }}
              title={`Expenses: ${expenseShare.toFixed(2)}%`}
            />
            <div
              className="h-full bg-success"
              style={{ width: `${profitShare}%` }}
              title={`Profit margin: ${finance.profit_percent.toFixed(2)}%`}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
