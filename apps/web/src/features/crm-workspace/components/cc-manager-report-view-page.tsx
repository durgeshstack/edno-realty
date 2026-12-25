'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  BarChart3,
  Download,
  LayoutDashboard,
  ListChecks,
  Loader2,
  RefreshCw,
  Table2,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { Pagination } from '@/components/common/pagination';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  downloadCcmReportExcel,
  fetchCcmReport,
  fetchCcmReportFilters,
} from '../api/cc-manager-reports.api';
import {
  CCM_DATE_PRESET_OPTIONS,
  getCcmPresetRange,
  validateCcmClientRange,
  type CcmDatePreset,
} from '../utils/cc-manager-dashboard.utils';
import { CcmReportChart } from './cc-manager-report-chart';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = ['call_center_manager'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/call-center-manager' },
  { id: 'leads', label: 'Leads Queue', icon: ListChecks, href: '/crm/cc-manager/leads' },
  { id: 'team', label: 'Team Management', icon: Users, href: '/crm/cc-manager/team' },
  { id: 'reports', label: 'Reports Center', icon: BarChart3, href: '/crm/cc-manager/reports' },
];

export function CcManagerReportViewPage({ reportSlug }: { reportSlug: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const defaultRange = React.useMemo(() => getCcmPresetRange('this_month'), []);
  const [preset, setPreset] = React.useState<CcmDatePreset>('this_month');
  const [fromDate, setFromDate] = React.useState(searchParams.get('from') ?? defaultRange.from);
  const [toDate, setToDate] = React.useState(searchParams.get('to') ?? defaultRange.to);
  const [execId, setExecId] = React.useState<number | null>(
    searchParams.get('executive_id') ? Number(searchParams.get('executive_id')) : null,
  );
  const [projectId, setProjectId] = React.useState<number | null>(
    searchParams.get('project_id') ? Number(searchParams.get('project_id')) : null,
  );
  const [source, setSource] = React.useState(searchParams.get('source') ?? 'all');
  const [sla, setSla] = React.useState(searchParams.get('sla') ?? 'all');
  const [followupDue, setFollowupDue] = React.useState(searchParams.get('followup_due') ?? 'all');
  const [viewMode, setViewMode] = React.useState<'chart' | 'table'>('chart');
  const [page, setPage] = React.useState(1);
  const [sortBy, setSortBy] = React.useState<string | undefined>(undefined);
  const [sortOrder, setSortOrder] = React.useState<'asc' | 'desc'>('desc');
  const [exporting, setExporting] = React.useState(false);

  const rangeError = validateCcmClientRange(fromDate, toDate);

  const syncUrl = React.useCallback(
    (overrides?: Partial<{ from: string; to: string; exec: number | null; proj: number | null; src: string; slaVal: string; fu: string }>) => {
      const next = new URLSearchParams();
      next.set('from', overrides?.from ?? fromDate);
      next.set('to', overrides?.to ?? toDate);
      const e = overrides?.exec !== undefined ? overrides.exec : execId;
      const p = overrides?.proj !== undefined ? overrides.proj : projectId;
      const s = overrides?.src ?? source;
      const sl = overrides?.slaVal ?? sla;
      const f = overrides?.fu ?? followupDue;
      if (e) next.set('executive_id', String(e));
      if (p) next.set('project_id', String(p));
      if (s !== 'all') next.set('source', s);
      if (sl !== 'all') next.set('sla', sl);
      if (f !== 'all') next.set('followup_due', f);
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [execId, followupDue, fromDate, pathname, projectId, router, sla, source, toDate],
  );

  const filtersQuery = useQuery({
    queryKey: ['ccm-reports', 'filters'],
    queryFn: fetchCcmReportFilters,
    staleTime: 5 * 60 * 1000,
  });

  const queryParams = React.useMemo(
    () => ({
      from: fromDate,
      to: toDate,
      executive_id: execId ?? undefined,
      project_id: projectId ?? undefined,
      source,
      sla,
      followup_due: followupDue,
      page,
      limit: 20,
      sort_by: sortBy,
      sort_order: sortOrder,
    }),
    [execId, followupDue, fromDate, page, projectId, sla, sortBy, sortOrder, source, toDate],
  );

  const reportQuery = useQuery({
    queryKey: ['ccm-reports', 'data', reportSlug, queryParams],
    queryFn: () => fetchCcmReport(reportSlug, queryParams),
    enabled: rangeError === null,
    retry: false,
  });

  const report = reportQuery.data;
  const effectiveView = report?.chart ? viewMode : 'table';

  const handleExport = async () => {
    setExporting(true);
    try {
      const fileName = await downloadCcmReportExcel(reportSlug, queryParams);
      feedbackModal.success({
        title: 'Export Complete',
        description: `Downloaded ${fileName} (Excel, IST/INR).`,
        badgeLabel: 'Excel (.xlsx)',
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Export Failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to export report.',
        referenceCode: err instanceof ApiClientError ? err.code : 'ERR_CCM_RPT_EXPORT',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleSort = (colKey: string) => {
    if (sortBy === colKey) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(colKey);
      setSortOrder('desc');
    }
  };

  const filterOpts = filtersQuery.data;

  return (
    <CrmShell
      workspaceTag="CC Mgr"
      roleLabel="CC Manager"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="reports"
      headerTitle={report?.report_name ?? 'Call Center Report'}
      headerBadge={
        <Link
          href="/crm/cc-manager/reports"
          className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Reports
        </Link>
      }
      headerActions={
        <div className="flex items-center gap-2">
          {report?.cache.ttl_seconds ? (
            <span className="hidden rounded-full bg-portal-surface-low px-2.5 py-1 font-mono text-[10px] font-semibold text-muted-foreground sm:inline">
              {report.cache.source === 'cache' ? 'Cached' : 'Live'} · {report.cache.ttl_seconds}s TTL
            </span>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void reportQuery.refetch()}
            disabled={reportQuery.isFetching}
            className="h-9 gap-1.5 bg-card text-xs font-semibold"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', reportQuery.isFetching && 'animate-spin')} />
            Refresh
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleExport()}
            disabled={exporting || !report}
            className="h-9 gap-1.5 bg-card text-xs font-semibold"
          >
            {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            Export Excel
          </Button>
        </div>
      }
    >
      {() => (
        <div className="space-y-5">
          {/* Filters */}
          <Card className="border-border bg-card shadow-card">
            <CardContent className="flex flex-wrap items-center gap-2.5 p-4">
              <div className="w-36">
                <StaticDropdown
                  options={CCM_DATE_PRESET_OPTIONS}
                  value={preset}
                  onChange={(v) => {
                    if (typeof v === 'string') {
                      setPreset(v as CcmDatePreset);
                      if (v !== 'custom') {
                        const r = getCcmPresetRange(v as Exclude<CcmDatePreset, 'custom'>);
                        setFromDate(r.from);
                        setToDate(r.to);
                        setPage(1);
                        syncUrl({ from: r.from, to: r.to });
                      }
                    }
                  }}
                  searchable={false}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
              </div>
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setPreset('custom');
                  setFromDate(e.target.value);
                  setPage(1);
                  syncUrl({ from: e.target.value });
                }}
                className="h-9 w-36 bg-background text-xs"
              />
              <Input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setPreset('custom');
                  setToDate(e.target.value);
                  setPage(1);
                  syncUrl({ to: e.target.value });
                }}
                className="h-9 w-36 bg-background text-xs"
              />
              <div className="w-40">
                <StaticDropdown
                  options={[
                    { value: 0, label: 'All Executives' },
                    ...(filterOpts?.executives ?? []).map((e) => ({ value: e.id, label: e.name })),
                  ]}
                  value={execId ?? 0}
                  onChange={(v) => {
                    const next = typeof v === 'number' && v > 0 ? v : null;
                    setExecId(next);
                    setPage(1);
                    syncUrl({ exec: next });
                  }}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
              </div>
              <div className="w-40">
                <StaticDropdown
                  options={[
                    { value: 0, label: 'All Projects' },
                    ...(filterOpts?.projects ?? []).map((p) => ({ value: p.id, label: p.name })),
                  ]}
                  value={projectId ?? 0}
                  onChange={(v) => {
                    const next = typeof v === 'number' && v > 0 ? v : null;
                    setProjectId(next);
                    setPage(1);
                    syncUrl({ proj: next });
                  }}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
              </div>
              <div className="w-36">
                <StaticDropdown
                  options={[{ value: 'all', label: 'All Sources' }, ...(filterOpts?.sources ?? [])]}
                  value={source}
                  onChange={(v) => {
                    if (typeof v === 'string') {
                      setSource(v);
                      setPage(1);
                      syncUrl({ src: v });
                    }
                  }}
                  searchable={false}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
              </div>
              <div className="w-32">
                <StaticDropdown
                  options={[{ value: 'all', label: 'All SLA' }, ...(filterOpts?.sla_options ?? [])]}
                  value={sla}
                  onChange={(v) => {
                    if (typeof v === 'string') {
                      setSla(v);
                      setPage(1);
                      syncUrl({ slaVal: v });
                    }
                  }}
                  searchable={false}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
              </div>
              <div className="w-36">
                <StaticDropdown
                  options={[{ value: 'all', label: 'All Follow-ups' }, ...(filterOpts?.followup_options ?? [])]}
                  value={followupDue}
                  onChange={(v) => {
                    if (typeof v === 'string') {
                      setFollowupDue(v);
                      setPage(1);
                      syncUrl({ fu: v });
                    }
                  }}
                  searchable={false}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
              </div>
            </CardContent>
          </Card>

          {rangeError ? (
            <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-xs font-medium text-destructive">
              {rangeError}
            </div>
          ) : reportQuery.isLoading ? (
            <LoadingState label="Generating report..." />
          ) : reportQuery.isError || !report ? (
            <ErrorState
              description={
                reportQuery.error instanceof ApiClientError && reportQuery.error.status === 403
                  ? "You don't have access to this report scope."
                  : 'Unable to load report data.'
              }
              onRetry={() => void reportQuery.refetch()}
            />
          ) : (
            <>
              {/* Summary Strip */}
              <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {report.summary.map((item) => (
                  <Card key={item.key} className="border-border bg-card shadow-card">
                    <CardContent className="p-4">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {item.label}
                      </p>
                      <p className="mt-1 truncate text-xl font-bold tabular-nums text-foreground">
                        {item.value}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </section>

              {/* Toggle & Content */}
              <Card className="border-border bg-card shadow-card">
                <CardContent className="space-y-4 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">{report.report_description}</p>
                    {report.chart ? (
                      <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
                        <button
                          type="button"
                          onClick={() => setViewMode('chart')}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-semibold transition-colors',
                            effectiveView === 'chart'
                              ? 'bg-gold-tint text-gold-tint-foreground'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          <BarChart3 className="h-3.5 w-3.5" /> Chart
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('table')}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-semibold transition-colors',
                            effectiveView === 'table'
                              ? 'bg-gold-tint text-gold-tint-foreground'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          <Table2 className="h-3.5 w-3.5" /> Table
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {effectiveView === 'chart' && report.chart ? (
                    <CcmReportChart chart={report.chart} />
                  ) : report.table.rows.length === 0 ? (
                    <EmptyState
                      title="No data found for selected filters"
                      description="Try adjusting your date range or clearing filters."
                    />
                  ) : (
                    <>
                      <div className="overflow-x-auto rounded-xl border border-border">
                        <table className="w-full border-collapse text-left text-xs tabular-nums">
                          <thead>
                            <tr className="border-b border-border bg-portal-surface-low">
                              {report.table.columns.map((col) => (
                                <th
                                  key={col.key}
                                  className={cn(
                                    'px-3.5 py-2.5 text-[11px] font-bold uppercase text-muted-foreground',
                                    col.align === 'right' && 'text-right',
                                    col.sortable && 'cursor-pointer hover:text-foreground',
                                  )}
                                  onClick={() => col.sortable && handleSort(col.key)}
                                >
                                  {col.label}
                                  {sortBy === col.key ? (sortOrder === 'asc' ? ' ↑' : ' ↓') : ''}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {report.table.rows.map((row, idx) => (
                              <tr key={idx} className="hover:bg-portal-surface-low/60">
                                {report.table.columns.map((col) => {
                                  const raw = row[col.key];
                                  if (col.key === 'lead_code' && row.lead_id) {
                                    return (
                                      <td key={col.key} className="px-3.5 py-2.5">
                                        <Link
                                          href={`/crm/cc-manager/leads/${String(row.lead_id)}`}
                                          className="font-mono font-bold text-gold-bronze hover:underline"
                                        >
                                          {String(raw ?? '—')}
                                        </Link>
                                      </td>
                                    );
                                  }
                                  if (col.key === 'executive' && row.executive_id) {
                                    return (
                                      <td key={col.key} className="px-3.5 py-2.5">
                                        <Link
                                          href={`/crm/cc-manager/team/${String(row.executive_id)}`}
                                          className="font-semibold text-foreground hover:text-gold-bronze hover:underline"
                                        >
                                          {String(raw ?? '—')}
                                        </Link>
                                      </td>
                                    );
                                  }
                                  return (
                                    <td
                                      key={col.key}
                                      className={cn(
                                        'px-3.5 py-2.5 text-foreground',
                                        col.align === 'right' && 'text-right font-mono',
                                      )}
                                    >
                                      {raw === null || raw === undefined ? '—' : String(raw)}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <Pagination
                        page={report.pagination.current_page}
                        totalPages={report.pagination.total_pages}
                        total={report.pagination.total}
                        onPageChange={setPage}
                      />
                    </>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}
    </CrmShell>
  );
}
