'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Landmark,
  RefreshCw,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState, ErrorState } from '@/components/common/states';
import { feedbackModal } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { apiClient, getAccessToken, getApiBaseUrl } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface KpiMetric {
  total: number;
  previous_total: number;
  delta_percent: number;
}

interface SummaryData {
  user: { id: number; name: string; employee_code: string; role: string };
  company: { name: string };
  filters: { from: string; to: string; previous_period: { from: string; to: string } };
  kpi: {
    builder_receivable: KpiMetric;
    partner_payable: KpiMetric;
    cash_balance: KpiMetric;
    total_income: KpiMetric;
    total_expenses: KpiMetric;
    profit: KpiMetric;
  };
  pending_actions: {
    builder_commission_pending: number;
    payouts_pending: number;
    expenses_to_approve: number;
    gst_tds_due: number;
    overdue_invoices: number;
    clawbacks_pending: number;
  };
  generated_at: string;
}

interface CashFlowData {
  bank_balance: number;
  receivables: number;
  payables: number;
  net_cash: number;
  bank_accounts: Array<{ account_code: string; account_name: string; balance: number }>;
}

interface RevExpData {
  income: number;
  expenses: number;
  profit: number;
  profit_percent: number;
  expense_breakdown: Record<string, number>;
}

interface TopPendingData {
  builder_commission_pending: Array<{
    id: number;
    builder_name: string;
    booking_code: string;
    pending_amount: number;
    status: string;
  }>;
  partner_payouts_pending: Array<{
    id: number;
    payout_code: string;
    partner_name: string;
    net_amount: number;
    status: string;
  }>;
}

interface ProfitTrendData {
  trend: Array<{ month: string; income: number; expense: number; profit: number }>;
}

interface RecentTxData {
  transactions: Array<{
    id: number;
    transaction_code: string;
    transaction_date: string;
    description: string;
    reference_type: string;
    amount: number;
    direction: 'credit' | 'debit';
  }>;
}

interface ActivityFeedData {
  events: Array<{
    type: string;
    title: string;
    description: string;
    timestamp: string;
    link: string;
  }>;
}

function fmtInr(v: number): string {
  return `₹${Math.round(v).toLocaleString('en-IN')}`;
}

function defaultDates() {
  const now = new Date();
  const from = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`;
  const to = now.toISOString().slice(0, 10);
  return { from, to };
}

function SkeletonBlock({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-muted/60', className)} />;
}

export function AccountantDashboardPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const defs = React.useMemo(() => defaultDates(), []);

  const [from, setFrom] = React.useState(searchParams.get('from') ?? defs.from);
  const [to, setTo] = React.useState(searchParams.get('to') ?? defs.to);
  const [bypassFlag, setBypassFlag] = React.useState(0);
  const [exporting, setExporting] = React.useState(false);

  React.useEffect(() => {
    const next = new URLSearchParams();
    next.set('from', from);
    next.set('to', to);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }, [from, to, pathname, router]);

  const params = { from, to, bypass_cache: bypassFlag > 0 ? 'true' : 'false' };

  const summaryQ = useQuery({
    queryKey: ['acc-dash', 'summary', from, to, bypassFlag],
    queryFn: async () => (await apiClient.get<ApiSuccessResponse<SummaryData>>('/finance/dashboard/summary', { params })).data,
  });
  const cashFlowQ = useQuery({
    queryKey: ['acc-dash', 'cash-flow', bypassFlag],
    queryFn: async () => (await apiClient.get<ApiSuccessResponse<CashFlowData>>('/finance/dashboard/cash-flow', { params })).data,
  });
  const revExpQ = useQuery({
    queryKey: ['acc-dash', 'revenue-expense', from, to, bypassFlag],
    queryFn: async () => (await apiClient.get<ApiSuccessResponse<RevExpData>>('/finance/dashboard/revenue-expense', { params })).data,
  });
  const topPendingQ = useQuery({
    queryKey: ['acc-dash', 'top-pending', bypassFlag],
    queryFn: async () => (await apiClient.get<ApiSuccessResponse<TopPendingData>>('/finance/dashboard/top-pending', { params })).data,
  });
  const profitTrendQ = useQuery({
    queryKey: ['acc-dash', 'profit-trend', bypassFlag],
    queryFn: async () => (await apiClient.get<ApiSuccessResponse<ProfitTrendData>>('/finance/dashboard/profit-trend', { params })).data,
  });
  const recentTxQ = useQuery({
    queryKey: ['acc-dash', 'recent-transactions', bypassFlag],
    queryFn: async () => (await apiClient.get<ApiSuccessResponse<RecentTxData>>('/finance/dashboard/recent-transactions', { params })).data,
  });
  const activityQ = useQuery({
    queryKey: ['acc-dash', 'activity-feed', bypassFlag],
    queryFn: async () => (await apiClient.get<ApiSuccessResponse<ActivityFeedData>>('/finance/dashboard/activity-feed', { params })).data,
  });

  const handleRefresh = () => {
    setBypassFlag((n) => n + 1);
    feedbackModal.success({ title: 'Data refreshed', description: 'Live finance metrics reloaded.' });
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const token = getAccessToken();
      const url = `${getApiBaseUrl()}/finance/dashboard/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `Accountant_Dashboard_${from}_${to}.xlsx`;
      a.click();
      URL.revokeObjectURL(objUrl);
    } catch {
      feedbackModal.error({ title: 'Export Failed', description: 'Unable to export dashboard summary.' });
    } finally {
      setExporting(false);
    }
  };

  const kpi = summaryQ.data?.kpi;
  const pa = summaryQ.data?.pending_actions;
  const trend = profitTrendQ.data?.trend ?? [];
  const maxTrendVal = Math.max(1, ...trend.map((t) => Math.max(Math.abs(t.income), Math.abs(t.expense), Math.abs(t.profit))));

  return (
    <PageContainer className="w-full min-w-0 max-w-full space-y-6">
      <PageHeader
        title="Accountant Dashboard"
        description={`${summaryQ.data?.company.name ?? 'Edno Realty'} · Company-wide finance snapshot`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-36 bg-card text-xs" />
            <span className="text-xs text-muted-foreground">to</span>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 w-36 bg-card text-xs" />
            <Button type="button" variant="outline" size="sm" onClick={handleRefresh} className="h-9 gap-1.5 text-xs">
              <RefreshCw className={cn('h-3.5 w-3.5', summaryQ.isFetching && 'animate-spin')} /> Refresh
            </Button>
            <Button type="button" size="sm" disabled={exporting} onClick={() => void handleExport()} className="h-9 gap-1.5 text-xs">
              <Download className="h-3.5 w-3.5" /> Export Excel
            </Button>
          </div>
        }
      />

      {/* Row 1 — 6 KPI Cards */}
      {summaryQ.isLoading ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => <SkeletonBlock key={i} className="h-24" />)}
        </div>
      ) : summaryQ.isError ? (
        <Card><CardContent className="p-6"><ErrorState onRetry={() => void summaryQ.refetch()} /></CardContent></Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {[
            { label: 'Builder Receivable', metric: kpi?.builder_receivable },
            { label: 'Partner Payable', metric: kpi?.partner_payable },
            { label: 'Cash Balance', metric: kpi?.cash_balance },
            { label: 'Total Income', metric: kpi?.total_income },
            { label: 'Total Expenses', metric: kpi?.total_expenses },
            { label: 'Profit', metric: kpi?.profit },
          ].map((c) => {
            const delta = c.metric?.delta_percent ?? 0;
            const pos = delta >= 0;
            return (
              <Card key={c.label} className="min-w-0 border-border bg-card shadow-card">
                <CardContent className="p-4">
                  <p className="truncate text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{c.label}</p>
                  <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">{fmtInr(c.metric?.total ?? 0)}</p>
                  <p className={cn('mt-1 inline-flex items-center gap-0.5 text-[11px] font-semibold', pos ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive')}>
                    {pos ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                    {pos ? '+' : ''}{delta}%
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Row 2 — Pending Actions (2x3) */}
      <Card className="border-border bg-card shadow-card">
        <CardHeader className="pb-3"><CardTitle className="text-sm font-bold uppercase tracking-wider">Pending Actions</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { label: 'Builder Commission Pending', count: pa?.builder_commission_pending ?? 0, href: '/accountant/builder-commissions', icon: Wallet },
            { label: 'Payouts Pending', count: pa?.payouts_pending ?? 0, href: '/accountant/partner-payouts', icon: CheckCircle2 },
            { label: 'Expenses to Approve', count: pa?.expenses_to_approve ?? 0, href: '/accountant/expenses', icon: CreditCard },
            { label: 'GST / TDS Due', count: pa?.gst_tds_due ?? 0, href: '/accountant/gst-tds', icon: Landmark },
            { label: 'Overdue Invoices', count: pa?.overdue_invoices ?? 0, href: '/accountant/invoices', icon: FileText },
            { label: 'Clawbacks Pending', count: pa?.clawbacks_pending ?? 0, href: '/accountant/clawbacks', icon: RotateCcw },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.label} href={item.href} className="flex items-center justify-between rounded-xl border border-border bg-background px-4 py-3 transition hover:border-primary/40">
                <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  <span>{item.label}</span>
                </div>
                <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums', item.count > 0 ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400' : 'bg-muted text-muted-foreground')}>
                  {item.count}
                </span>
              </Link>
            );
          })}
        </CardContent>
      </Card>

      {/* Row 3 — Cash Flow + Revenue & Expense */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="border-border bg-card shadow-card">
          <CardHeader className="pb-3"><CardTitle className="text-sm font-bold uppercase tracking-wider">Cash Flow Summary</CardTitle></CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {cashFlowQ.isLoading ? <SkeletonBlock className="h-28" /> : cashFlowQ.isError ? <ErrorState onRetry={() => void cashFlowQ.refetch()} /> : (
              <>
                <div className="flex justify-between"><span className="text-muted-foreground">Bank Balance</span><span className="font-semibold tabular-nums">{fmtInr(cashFlowQ.data?.bank_balance ?? 0)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Receivables</span><span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">+{fmtInr(cashFlowQ.data?.receivables ?? 0)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Payables</span><span className="font-semibold tabular-nums text-destructive">-{fmtInr(cashFlowQ.data?.payables ?? 0)}</span></div>
                <div className="flex justify-between border-t border-border pt-2.5 font-bold"><span>Net Cash (Projected)</span><span className="tabular-nums">{fmtInr(cashFlowQ.data?.net_cash ?? 0)}</span></div>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-card">
          <CardHeader className="pb-3"><CardTitle className="text-sm font-bold uppercase tracking-wider">Revenue &amp; Expense</CardTitle></CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {revExpQ.isLoading ? <SkeletonBlock className="h-28" /> : revExpQ.isError ? <ErrorState onRetry={() => void revExpQ.refetch()} /> : (
              <>
                <div className="flex justify-between"><span className="text-muted-foreground">Income</span><span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{fmtInr(revExpQ.data?.income ?? 0)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Expenses</span><span className="font-semibold tabular-nums text-destructive">{fmtInr(revExpQ.data?.expenses ?? 0)}</span></div>
                <div className="flex justify-between border-t border-border pt-2.5 font-bold">
                  <span>Profit</span>
                  <span className="tabular-nums">{fmtInr(revExpQ.data?.profit ?? 0)} ({revExpQ.data?.profit_percent ?? 0}%)</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 4 — Top Pending Items */}
      <Card className="border-border bg-card shadow-card">
        <CardHeader className="pb-3"><CardTitle className="text-sm font-bold uppercase tracking-wider">Top Pending Items</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-bold uppercase text-muted-foreground">Builder Commission Pending</p>
              <Link href="/accountant/builder-commissions" className="text-xs font-semibold text-primary hover:underline">View All</Link>
            </div>
            {topPendingQ.isLoading ? <SkeletonBlock className="h-24" /> : (topPendingQ.data?.builder_commission_pending ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">All caught up! No pending items.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {(topPendingQ.data?.builder_commission_pending ?? []).map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2">
                    <div><p className="font-semibold text-foreground">{item.builder_name}</p><p className="font-mono text-muted-foreground">{item.booking_code}</p></div>
                    <span className="font-bold tabular-nums">{fmtInr(item.pending_amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-bold uppercase text-muted-foreground">Partner Payouts Pending</p>
              <Link href="/accountant/partner-payouts" className="text-xs font-semibold text-primary hover:underline">View All</Link>
            </div>
            {topPendingQ.isLoading ? <SkeletonBlock className="h-24" /> : (topPendingQ.data?.partner_payouts_pending ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">All caught up! No pending items.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {(topPendingQ.data?.partner_payouts_pending ?? []).map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2">
                    <div><p className="font-semibold text-foreground">{item.partner_name}</p><p className="font-mono text-muted-foreground">{item.payout_code}</p></div>
                    <span className="font-bold tabular-nums">{fmtInr(item.net_amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Row 5 — Profit Trend (6 months) */}
      <Card className="border-border bg-card shadow-card">
        <CardHeader className="pb-3"><CardTitle className="text-sm font-bold uppercase tracking-wider">Profit Trend (Last 6 Months)</CardTitle></CardHeader>
        <CardContent>
          {profitTrendQ.isLoading ? <SkeletonBlock className="h-40" /> : profitTrendQ.isError ? <ErrorState onRetry={() => void profitTrendQ.refetch()} /> : (
            <div className="grid grid-cols-6 gap-3 pt-4">
              {trend.map((t) => {
                const incH = Math.max(4, Math.round((Math.max(0, t.income) / maxTrendVal) * 110));
                const expH = Math.max(4, Math.round((Math.max(0, t.expense) / maxTrendVal) * 110));
                return (
                  <div key={t.month} className="flex flex-col items-center gap-2 text-center">
                    <div className="flex h-28 items-end gap-1">
                      <div title={`Income: ${fmtInr(t.income)}`} className="w-3 rounded-t bg-emerald-500/80" style={{ height: `${incH}px` }} />
                      <div title={`Expense: ${fmtInr(t.expense)}`} className="w-3 rounded-t bg-rose-500/80" style={{ height: `${expH}px` }} />
                    </div>
                    <div className="text-[11px] font-semibold text-foreground">{t.month}</div>
                    <div className="text-[10px] tabular-nums text-muted-foreground">{fmtInr(t.profit)}</div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Row 6 — Recent Transactions + Activity Feed */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="border-border bg-card shadow-card">
          <CardHeader className="pb-3"><CardTitle className="text-sm font-bold uppercase tracking-wider">Recent Transactions</CardTitle></CardHeader>
          <CardContent>
            {recentTxQ.isLoading ? <SkeletonBlock className="h-32" /> : (recentTxQ.data?.transactions ?? []).length === 0 ? (
              <EmptyState title="No financial transactions yet." />
            ) : (
              <div className="space-y-2 text-xs">
                {(recentTxQ.data?.transactions ?? []).map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{tx.transaction_code}</p>
                      <p className="truncate text-muted-foreground">{tx.description || tx.reference_type}</p>
                    </div>
                    <span className={cn('ml-3 shrink-0 font-bold tabular-nums', tx.direction === 'credit' ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive')}>
                      {tx.direction === 'credit' ? '+' : '-'}{fmtInr(tx.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-card">
          <CardHeader className="pb-3"><CardTitle className="text-sm font-bold uppercase tracking-wider">Activity Feed</CardTitle></CardHeader>
          <CardContent>
            {activityQ.isLoading ? <SkeletonBlock className="h-32" /> : (activityQ.data?.events ?? []).length === 0 ? (
              <EmptyState title="No recent activity." />
            ) : (
              <div className="space-y-2 text-xs">
                {(activityQ.data?.events ?? []).map((ev, i) => (
                  <Link key={`${ev.type}-${i}`} href={ev.link} className="flex items-start justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 transition hover:border-primary/40">
                    <div className="flex items-start gap-2">
                      <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <div>
                        <p className="font-semibold text-foreground">{ev.title}</p>
                        <p className="text-muted-foreground">{ev.description}</p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[10px] text-muted-foreground">{ev.timestamp.slice(0, 10)}</span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
