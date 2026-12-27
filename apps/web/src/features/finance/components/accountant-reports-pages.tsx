'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BarChart3, Download, RefreshCw } from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { feedbackModal } from '@/components/common/feedback-modal';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiClient, getAccessToken, getApiBaseUrl } from '@/lib/api-client';

interface ReportMeta {
  slug: string;
  name: string;
  category: string;
  description: string;
}

interface ReportData {
  slug: string;
  title: string;
  headers: string[];
  rows: string[][];
}

export function AccountantReportsLandingPage() {
  const q = useQuery({
    queryKey: ['acc-reports', 'catalog'],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => (await apiClient.get<ApiSuccessResponse<{ reports: ReportMeta[] }>>('/finance/reports/catalog')).data,
  });

  return (
    <PageContainer className="space-y-6">
      <PageHeader title="Reports Center" description="Company-wide financial, compliance, aging, and commission reports (Excel export enabled)." />
      {q.isLoading ? <LoadingState label="Loading reports..." /> : q.isError ? <ErrorState onRetry={() => void q.refetch()} /> : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(q.data?.reports ?? []).map((r) => (
            <Link key={r.slug} href={`/accountant/reports/${r.slug}`} className="group rounded-xl border border-border bg-card p-5 shadow-card transition hover:border-primary/40">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{r.category}</span>
                <BarChart3 className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
              </div>
              <h3 className="mt-2 text-base font-bold text-foreground">{r.name}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{r.description}</p>
            </Link>
          ))}
        </div>
      )}
    </PageContainer>
  );
}

export function AccountantReportViewPage({ slug }: { slug: string }) {
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [exporting, setExporting] = React.useState(false);

  const q = useQuery({
    queryKey: ['acc-reports', slug, from, to],
    queryFn: async () =>
      (await apiClient.get<ApiSuccessResponse<ReportData>>(`/finance/reports/${slug}`, {
        params: { from: from || undefined, to: to || undefined },
      })).data,
  });

  const handleExport = async () => {
    setExporting(true);
    try {
      const qs = new URLSearchParams();
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const token = getAccessToken();
      const res = await fetch(`${getApiBaseUrl()}/finance/reports/${slug}/export${qs.toString() ? `?${qs.toString()}` : ''}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      feedbackModal.error({ title: 'Export Failed', description: 'Unable to export Excel report.' });
    } finally {
      setExporting(false);
    }
  };

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/accountant/reports"><ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Reports Center</Link>
      </Button>
      <PageHeader
        title={q.data?.title ?? slug.replace(/-/g, ' ')}
        description="Read-only company-wide report."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-36 bg-card text-xs" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 w-36 bg-card text-xs" />
            <Button variant="outline" size="sm" onClick={() => void q.refetch()} className="h-9 gap-1.5 text-xs"><RefreshCw className="h-3.5 w-3.5" /> Refresh</Button>
            <Button size="sm" disabled={exporting} onClick={() => void handleExport()} className="h-9 gap-1.5 text-xs"><Download className="h-3.5 w-3.5" /> Export Excel</Button>
          </div>
        }
      />
      <Card>
        <CardContent className="p-0">
          {q.isLoading ? <div className="p-6"><LoadingState label="Generating report..." /></div> : q.isError ? <div className="p-6"><ErrorState onRetry={() => void q.refetch()} /></div> : (q.data?.rows ?? []).length === 0 ? <div className="p-8"><EmptyState title="No data for selected range" /></div> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/40 text-[11px] font-bold uppercase text-muted-foreground">
                  <tr>
                    {(q.data?.headers ?? []).map((h) => <th key={h} className="whitespace-nowrap px-4 py-3">{h}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(q.data?.rows ?? []).map((row, idx) => (
                    <tr key={idx}>
                      {row.map((cell, ci) => <td key={ci} className="whitespace-nowrap px-4 py-3 tabular-nums">{cell}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}
