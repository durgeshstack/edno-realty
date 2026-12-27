'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Eye, FileSpreadsheet, Search } from 'lucide-react';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { StaticDropdown } from '@/components/common/static-dropdown';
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
import { cn } from '@/lib/utils';
import { formatINR } from '../data/mock-finance-data';
import { useFinanceStore } from '../stores/finance-store';
import type { PartnerCommissionItem } from '../types';

function csvEscape(v: string | number | null | undefined): string {
  return `"${String(v ?? '').replace(/"/g, '""')}"`;
}

export function AccountantPartnerCommissionsPage(): React.JSX.Element {
  const commissions = useFinanceStore((s) => s.partnerCommissions);
  const isLoading = useFinanceStore((s) => s.isLoading);
  const loadFinanceState = useFinanceStore((s) => s.loadFinanceState);

  React.useEffect(() => {
    void loadFinanceState(true);
  }, [loadFinanceState]);

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [partnerFilter, setPartnerFilter] = React.useState('all');
  const [selected, setSelected] = React.useState<PartnerCommissionItem | null>(null);

  const partnerOptions = React.useMemo(() => {
    const names = Array.from(new Set(commissions.map((c) => c.partner_name).filter(Boolean))).sort();
    return [{ value: 'all', label: 'All Partners' }, ...names.map((n) => ({ value: n, label: n }))];
  }, [commissions]);

  const kpis = React.useMemo(() => {
    let total = 0;
    let payable = 0;
    let paid = 0;
    let calculated = 0;
    for (const c of commissions) {
      total += c.total_amount;
      if (c.status === 'payable' || c.status === 'partially_paid') payable += Math.max(0, c.total_amount - c.paid_amount);
      if (c.status === 'paid') paid += c.total_amount;
      if (c.status === 'calculated') calculated += c.total_amount;
    }
    return { total, payable, paid, calculated };
  }, [commissions]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return commissions.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (partnerFilter !== 'all' && c.partner_name !== partnerFilter) return false;
      if (q) {
        const hay = `${c.booking_code} ${c.partner_name} ${c.project_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [commissions, search, statusFilter, partnerFilter]);

  const handleExport = () => {
    const headers = ['Booking', 'Partner', 'Project', 'Base Amount', 'Rate %', 'Total', 'Allocated', 'Paid', 'Reversed', 'Status'];
    const lines = [
      headers.map(csvEscape).join(','),
      ...filtered.map((r) => [
        r.booking_code,
        r.partner_name,
        r.project_name,
        r.base_amount,
        r.rate_percent,
        r.total_amount,
        r.allocated_amount,
        r.paid_amount,
        r.reversed_amount,
        r.status,
      ].map(csvEscape).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PartnerCommissions_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns: DataTableColumn<PartnerCommissionItem>[] = [
    {
      key: 'booking',
      header: 'Booking / Project',
      cell: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-primary">{row.booking_code}</p>
          <p className="text-[11px] text-muted-foreground">{row.project_name}</p>
        </div>
      ),
    },
    {
      key: 'partner',
      header: 'Partner',
      cell: (row) => (
        <div>
          <p className="text-xs font-semibold text-foreground">{row.partner_name}</p>
          <p className="text-[11px] capitalize text-muted-foreground">{row.entry_kind}</p>
        </div>
      ),
    },
    {
      key: 'base',
      header: 'Base / Rate',
      cell: (row) => (
        <div>
          <p className="tabular-nums text-xs">{formatINR(row.base_amount)}</p>
          <p className="text-[11px] text-muted-foreground">{row.rate_percent}%</p>
        </div>
      ),
    },
    {
      key: 'total',
      header: 'Total / Paid',
      cell: (row) => (
        <div>
          <p className="tabular-nums text-xs font-semibold text-foreground">{formatINR(row.total_amount)}</p>
          <p className="text-[11px] text-muted-foreground">Paid: {formatINR(row.paid_amount)}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <span className={cn('inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize',
          row.status === 'paid' ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
            : row.status === 'payable' ? 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400'
              : row.status === 'reversed' ? 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400'
                : 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400')}>
          {row.status.replace(/_/g, ' ')}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cell: (row) => (
        <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px]" onClick={() => setSelected(row)}>
          <Eye className="mr-1 h-3 w-3" /> Details
        </Button>
      ),
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/accountant/dashboard">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Dashboard
        </Link>
      </Button>

      <PageHeader
        title="Partner Commissions"
        description="Read-only company-wide partner commissions with immutable calculation snapshots."
        actions={
          <Button variant="outline" size="sm" onClick={handleExport} disabled={filtered.length === 0}>
            <FileSpreadsheet className="mr-1.5 h-4 w-4" /> Export Excel
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total Calculated', value: kpis.total },
          { label: 'Awaiting Trigger', value: kpis.calculated },
          { label: 'Payable Balance', value: kpis.payable },
          { label: 'Paid', value: kpis.paid },
        ].map((k) => (
          <Card key={k.label} className="border-border bg-card shadow-card">
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{k.label}</p>
              <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">{formatINR(k.value)}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-border bg-card shadow-card">
        <CardContent className="flex flex-wrap items-center gap-2.5 p-4">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search booking, partner, project..." className="h-9 bg-background pl-9 text-xs" />
          </div>
          <div className="w-40">
            <StaticDropdown
              options={[
                { value: 'all', label: 'All Status' },
                { value: 'calculated', label: 'Calculated' },
                { value: 'payable', label: 'Payable' },
                { value: 'partially_paid', label: 'Partially Paid' },
                { value: 'paid', label: 'Paid' },
                { value: 'reversed', label: 'Reversed' },
              ]}
              value={statusFilter}
              onChange={(v) => { if (typeof v === 'string') setStatusFilter(v); }}
              searchable={false}
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>
          <div className="w-44">
            <StaticDropdown
              options={partnerOptions}
              value={partnerFilter}
              onChange={(v) => { if (typeof v === 'string') setPartnerFilter(v); }}
              searchable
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
        isLoading={isLoading && commissions.length === 0}
        emptyTitle="No partner commissions found"
      />

      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Commission Details</DialogTitle>
            <DialogDescription>
              {selected?.partner_name} · {selected?.booking_code}
            </DialogDescription>
          </DialogHeader>
          {selected ? (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Project</span><span className="font-semibold">{selected.project_name}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Base Amount</span><span className="tabular-nums">{formatINR(selected.base_amount)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Rate</span><span className="tabular-nums">{selected.rate_percent}%</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Allocated</span><span className="tabular-nums">{formatINR(selected.allocated_amount)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Paid</span><span className="tabular-nums">{formatINR(selected.paid_amount)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Reversed</span><span className="tabular-nums">{formatINR(selected.reversed_amount)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Status</span><span className="capitalize">{selected.status.replace(/_/g, ' ')}</span></div>
              <div className="flex justify-between border-t border-border pt-2 font-bold"><span>Total Commission</span><span className="tabular-nums">{formatINR(selected.total_amount)}</span></div>
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setSelected(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
