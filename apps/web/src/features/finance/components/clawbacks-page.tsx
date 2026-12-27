'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, FileSpreadsheet, FileText, Search, ShieldCheck, XCircle } from 'lucide-react';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { Textarea } from '@/components/ui/textarea';
import { apiClient, ApiClientError } from '@/lib/api-client';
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

function csvEscape(v: string | number | null | undefined): string {
  return `"${String(v ?? '').replace(/"/g, '""')}"`;
}

export function ClawbacksPage({
  backHref = '/super-admin/finance',
  backLabel = 'Back to Finance',
}: {
  backHref?: string;
  backLabel?: string;
} = {}): React.JSX.Element {
  const clawbacks = useFinanceStore((s) => s.clawbacks);
  const isLoading = useFinanceStore((s) => s.isLoading);
  const loadFinanceState = useFinanceStore((s) => s.loadFinanceState);
  const markClawbackManualInvoiceAsync = useFinanceStore((s) => s.markClawbackManualInvoiceAsync);

  React.useEffect(() => {
    void loadFinanceState(true);
  }, [loadFinanceState]);

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [invoiceTarget, setInvoiceTarget] = React.useState<ClawbackItem | null>(null);
  const [invoiceNum, setInvoiceNum] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [waiveTarget, setWaiveTarget] = React.useState<ClawbackItem | null>(null);
  const [waiveReason, setWaiveReason] = React.useState('');
  const [waiveError, setWaiveError] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<number | null>(null);

  const kpis = React.useMemo(() => {
    let total = 0;
    let recovered = 0;
    let outstanding = 0;
    let pendingCount = 0;
    for (const c of clawbacks) {
      total += c.clawback_amount;
      recovered += c.recovered_amount;
      outstanding += c.outstanding_amount;
      if (c.status === 'pending' || c.status === 'partially_recovered') pendingCount += 1;
    }
    return { total, recovered, outstanding, pendingCount };
  }, [clawbacks]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return clawbacks.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (q) {
        const hay = `${c.booking_code} ${c.partner_name} ${c.reason} ${c.manual_invoice_number ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [clawbacks, search, statusFilter]);

  async function runAction(id: number, path: string, okTitle: string) {
    setBusyId(id);
    try {
      await apiClient.post(`/finance/clawbacks/${id}/${path}`);
      await loadFinanceState(true);
      feedbackModal.success({ title: okTitle, description: 'Clawback updated successfully.' });
    } catch (err) {
      feedbackModal.error({
        title: 'Action Failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to update clawback.',
      });
    } finally {
      setBusyId(null);
    }
  }

  function handleExport() {
    const headers = ['Booking', 'Partner', 'Clawback Amount', 'Recovered', 'Outstanding', 'Reason', 'Status', 'Invoice #'];
    const lines = [
      headers.map(csvEscape).join(','),
      ...filtered.map((r) => [
        r.booking_code,
        r.partner_name,
        r.clawback_amount,
        r.recovered_amount,
        r.outstanding_amount,
        r.reason,
        r.status,
        r.manual_invoice_number ?? '',
      ].map(csvEscape).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Clawbacks_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const columns: DataTableColumn<ClawbackItem>[] = [
    {
      key: 'booking',
      header: 'Booking / Partner',
      cell: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-primary">{row.booking_code}</p>
          <p className="text-[11px] text-muted-foreground">{row.partner_name}</p>
        </div>
      ),
    },
    {
      key: 'amounts',
      header: 'Clawback / Recovered / Due',
      cell: (row) => (
        <div>
          <p className="tabular-nums text-xs font-semibold">{formatINR(row.clawback_amount)}</p>
          <p className="text-[11px] text-muted-foreground">
            Rec: {formatINR(row.recovered_amount)} · Due: {formatINR(row.outstanding_amount)}
          </p>
        </div>
      ),
    },
    {
      key: 'reason',
      header: 'Reason',
      cell: (row) => <span className="line-clamp-2 max-w-xs text-xs text-muted-foreground">{row.reason}</span>,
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
      cell: (row) => {
        const isResolved = row.status === 'resolved' || row.status === 'applied_to_payout';
        return (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {!isResolved ? (
              <>
                <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" disabled={busyId === row.id} onClick={() => void runAction(row.id, 'verify', 'Clawback Verified')}>
                  <ShieldCheck className="mr-1 h-3 w-3" /> Verify
                </Button>
                <Button size="sm" className="h-7 px-2 text-[11px]" disabled={busyId === row.id} onClick={() => void runAction(row.id, 'recover', 'Clawback Recovered')}>
                  <CheckCircle2 className="mr-1 h-3 w-3" /> Recover
                </Button>
                <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => { setInvoiceTarget(row); setInvoiceNum(row.manual_invoice_number ?? ''); setNotes(row.manual_notes ?? ''); }}>
                  <FileText className="mr-1 h-3 w-3" /> Invoice
                </Button>
                <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px] text-destructive" onClick={() => { setWaiveTarget(row); setWaiveReason(''); setWaiveError(null); }}>
                  <XCircle className="mr-1 h-3 w-3" /> Waive
                </Button>
              </>
            ) : null}
          </div>
        );
      },
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href={backHref}>
          <ArrowLeft className="mr-1.5 h-4 w-4" /> {backLabel}
        </Link>
      </Button>

      <PageHeader
        title="Commission Clawbacks"
        description="Track, verify, recover, waive, or invoice partner commission clawbacks company-wide."
        actions={
          <Button variant="outline" size="sm" onClick={handleExport} disabled={filtered.length === 0}>
            <FileSpreadsheet className="mr-1.5 h-4 w-4" /> Export Excel
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total Clawbacks', value: formatINR(kpis.total) },
          { label: 'Pending Count', value: String(kpis.pendingCount) },
          { label: 'Recovered', value: formatINR(kpis.recovered) },
          { label: 'Outstanding Due', value: formatINR(kpis.outstanding) },
        ].map((k) => (
          <Card key={k.label} className="border-border bg-card shadow-card">
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{k.label}</p>
              <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">{k.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-border bg-card shadow-card">
        <CardContent className="flex flex-wrap items-center gap-2.5 p-4">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search booking, partner, reason..." className="h-9 bg-background pl-9 text-xs" />
          </div>
          <div className="w-44">
            <StaticDropdown
              options={[
                { value: 'all', label: 'All Status' },
                { value: 'pending', label: 'Pending' },
                { value: 'partially_recovered', label: 'Partially Recovered' },
                { value: 'applied_to_payout', label: 'Applied to Payout' },
                { value: 'manual_invoice', label: 'Manual Invoice' },
                { value: 'resolved', label: 'Resolved / Waived' },
              ]}
              value={statusFilter}
              onChange={(v) => { if (typeof v === 'string') setStatusFilter(v); }}
              searchable={false}
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>
        </CardContent>
      </Card>

      <DataTable
        columns={columns}
        data={filtered}
        rowKey={(r) => String(r.id)}
        isLoading={isLoading && clawbacks.length === 0}
        emptyTitle="No clawbacks found"
      />

      <Dialog open={Boolean(invoiceTarget)} onOpenChange={(o) => !o && setInvoiceTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Log Manual Recovery Invoice</DialogTitle>
            <DialogDescription>{invoiceTarget?.booking_code} · {invoiceTarget?.partner_name}</DialogDescription>
          </DialogHeader>
          {invoiceTarget ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void markClawbackManualInvoiceAsync(invoiceTarget.id, invoiceNum, notes).then((res) => {
                  if (res.ok) {
                    setInvoiceTarget(null);
                    feedbackModal.success({ title: 'Invoice Logged', description: 'Manual recovery invoice saved.' });
                  } else {
                    feedbackModal.error({ title: 'Failed', description: res.error ?? 'Unable to save invoice.' });
                  }
                });
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="cb-inv">Invoice Number *</Label>
                <Input id="cb-inv" value={invoiceNum} onChange={(e) => setInvoiceNum(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cb-notes">Notes</Label>
                <Input id="cb-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setInvoiceTarget(null)}>Cancel</Button>
                <Button type="submit">Save Invoice</Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(waiveTarget)} onOpenChange={(o) => !o && setWaiveTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Waive Clawback</DialogTitle>
            <DialogDescription>{waiveTarget?.booking_code} · {waiveTarget?.partner_name}</DialogDescription>
          </DialogHeader>
          {waiveTarget ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setWaiveError(null);
                if (waiveReason.trim().length < 10) {
                  setWaiveError('Please enter at least 10 characters for the waiver reason.');
                  return;
                }
                setBusyId(waiveTarget.id);
                void apiClient
                  .post(`/finance/clawbacks/${waiveTarget.id}/waive`, { reason: waiveReason.trim() })
                  .then(async () => {
                    await loadFinanceState(true);
                    setWaiveTarget(null);
                    feedbackModal.success({ title: 'Clawback Waived', description: 'Clawback has been waived and audited.' });
                  })
                  .catch((err) => {
                    setWaiveError(err instanceof ApiClientError ? err.message : 'Unable to waive clawback.');
                  })
                  .finally(() => setBusyId(null));
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="cb-waive-reason">Waiver Reason * (min 10 chars)</Label>
                  <span className="text-[11px] text-muted-foreground">{waiveReason.trim().length} / 10</span>
                </div>
                <Textarea
                  id="cb-waive-reason"
                  rows={3}
                  value={waiveReason}
                  onChange={(e) => {
                    setWaiveReason(e.target.value);
                    if (waiveError && e.target.value.trim().length >= 10) setWaiveError(null);
                  }}
                />
              </div>
              {waiveError ? (
                <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">{waiveError}</p>
              ) : null}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setWaiveTarget(null)}>Cancel</Button>
                <Button type="submit" variant="destructive">Confirm Waive</Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
