'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, FileSpreadsheet, FileText, Search } from 'lucide-react';
import { DEFAULT_ROLE_REPORT_MATRIX, REPORT_CATALOG, type DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuthStore } from '@/stores/auth-store';
import { cityReportsApi } from '../api/reports-api';
import { formatISTDateTime } from '../lib/report-export';
import { useReportsStore } from '../stores/reports-store';
import type { ReportExportHistoryItem } from '../types';

const FORMAT_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Formats' },
  { value: 'pdf', label: 'PDF' },
  { value: 'excel', label: 'Excel' },
];

const REPORT_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Reports' },
  ...REPORT_CATALOG.filter((r) => !r.linked).map((r) => ({ value: r.code, label: r.name })),
];

export function ExportHistoryPage(): React.JSX.Element {
  const authUser = useAuthStore((s) => s.user);
  const isCityAdmin = authUser?.role === 'city_admin';
  const activePersona = useReportsStore((s) => s.activePersona);
  const exportHistory = useReportsStore((s) => s.exportHistory);
  const isLoading = useReportsStore((s) => s.isLoading);
  const loadReportsState = useReportsStore((s) => s.loadReportsState);
  const [cityHistory, setCityHistory] = React.useState<ReportExportHistoryItem[]>([]);

  React.useEffect(() => {
    if (isCityAdmin) {
      void cityReportsApi
        .listExportHistory()
        .then(setCityHistory)
        .catch(() => undefined);
    } else {
      void loadReportsState(true);
    }
  }, [isCityAdmin, loadReportsState]);

  const effectiveRole = isCityAdmin ? 'city_admin' : activePersona.role;
  const effectiveHistory = isCityAdmin ? cityHistory : exportHistory;
  const reportOptions = React.useMemo<DropdownOption<string>[]>(() => {
    if (!isCityAdmin) return REPORT_OPTIONS;
    const allowed = new Set(DEFAULT_ROLE_REPORT_MATRIX.city_admin ?? []);
    return [
      { value: 'all', label: 'All Reports' },
      ...REPORT_CATALOG.filter((r) => allowed.has(r.code)).map((r) => ({ value: r.code, label: r.name })),
    ];
  }, [isCityAdmin]);

  const [search, setSearch] = React.useState('');
  const [reportFilter, setReportFilter] = React.useState('all');
  const [formatFilter, setFormatFilter] = React.useState('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');

  // BR-17 RBAC scoping: Super Admin all; City Admin own city; others own only
  const scopedRows = React.useMemo(() => {
    return effectiveHistory.filter((item) => {
      if (!isCityAdmin) {
        if (activePersona.role === 'city_admin' && activePersona.city_id) {
          if (item.user_city_id !== activePersona.city_id) return false;
        } else if (activePersona.role !== 'super_admin') {
          if (item.user_id !== activePersona.id) return false;
        }
      }
      if (reportFilter !== 'all' && item.report_code !== reportFilter) return false;
      if (formatFilter !== 'all' && item.export_format !== formatFilter) return false;
      if (dateFrom && item.created_at.slice(0, 10) < dateFrom) return false;
      if (dateTo && item.created_at.slice(0, 10) > dateTo) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          item.file_name.toLowerCase().includes(q) ||
          item.report_name.toLowerCase().includes(q) ||
          item.user_name.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [effectiveHistory, isCityAdmin, activePersona, reportFilter, formatFilter, dateFrom, dateTo, search]);

  const columns: DataTableColumn<ReportExportHistoryItem>[] = [
    {
      key: 'date',
      header: 'Exported At',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">{formatISTDateTime(row.created_at)}</span>
      ),
    },
    {
      key: 'user',
      header: 'User',
      cell: (row) => <span className="font-medium text-foreground">{row.user_name}</span>,
    },
    {
      key: 'report',
      header: 'Report',
      cell: (row) => (
        <div>
          <p className="text-sm font-medium text-foreground">{row.report_name}</p>
          <p className="font-mono text-[11px] text-muted-foreground">{row.file_name}</p>
        </div>
      ),
    },
    {
      key: 'format',
      header: 'Format',
      cell: (row) => (
        <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] uppercase">
          {row.export_format === 'pdf' ? (
            <FileText className="h-3 w-3" />
          ) : (
            <FileSpreadsheet className="h-3 w-3" />
          )}
          {row.export_format}
        </span>
      ),
    },
    {
      key: 'rows',
      header: 'Rows',
      className: 'text-right tabular-nums',
      cell: (row) => row.row_count.toLocaleString('en-IN'),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <span className="inline-flex items-center rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium capitalize text-emerald-700 dark:text-emerald-400">
          {row.status}
        </span>
      ),
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/reports">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Reports Center
        </Link>
      </Button>

      <PageHeader
        title="Export History"
        description={`Audit log of PDF and Excel exports (scoped to ${effectiveRole.replace(/_/g, ' ')}).`}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const esc = (v: string) =>
                v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
              const headers = ['ID', 'Date', 'User', 'Report', 'Format', 'Rows', 'File', 'Status'];
              const headerRow = `<Row>${headers.map((h) => `<Cell><Data ss:Type="String">${h}</Data></Cell>`).join('')}</Row>`;
              const bodyRows = scopedRows
                .map(
                  (r) =>
                    `<Row><Cell><Data ss:Type="Number">${r.id}</Data></Cell>` +
                    `<Cell><Data ss:Type="String">${esc(r.created_at)}</Data></Cell>` +
                    `<Cell><Data ss:Type="String">${esc(r.user_name)}</Data></Cell>` +
                    `<Cell><Data ss:Type="String">${esc(r.report_name)}</Data></Cell>` +
                    `<Cell><Data ss:Type="String">${esc(r.export_format)}</Data></Cell>` +
                    `<Cell><Data ss:Type="Number">${r.row_count}</Data></Cell>` +
                    `<Cell><Data ss:Type="String">${esc(r.file_name)}</Data></Cell>` +
                    `<Cell><Data ss:Type="String">${esc(r.status)}</Data></Cell></Row>`,
                )
                .join('');
              const xml = `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="ExportHistory"><Table>${headerRow}${bodyRows}</Table></Worksheet></Workbook>`;
              const blob = new Blob([xml], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              });
              if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'ExportHistory_2026-12-21.xlsx';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
              }
            }}
          >
            <FileSpreadsheet className="mr-1.5 h-4 w-4" /> Export Excel
          </Button>
        }
      />

      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="space-y-1">
          <Label className="text-xs">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="File, report, user..."
              className="pl-8"
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Report</Label>
          <StaticDropdown<string>
            options={reportOptions}
            value={reportFilter}
            onChange={(v) => setReportFilter((v as string) ?? 'all')}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Format</Label>
          <StaticDropdown<string>
            options={FORMAT_OPTIONS}
            value={formatFilter}
            onChange={(v) => setFormatFilter((v as string) ?? 'all')}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="eh-from" className="text-xs">From</Label>
          <Input id="eh-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="eh-to" className="text-xs">To</Label>
          <Input id="eh-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={scopedRows}
        rowKey={(r) => String(r.id)}
        isLoading={isLoading && exportHistory.length === 0}
        emptyTitle="No exports yet"
        emptyDescription="PDF and Excel exports from Reports Center are logged here automatically."
      />
    </PageContainer>
  );
}
