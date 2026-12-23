'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bookmark,
  ChevronDown,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  ShieldAlert,
  Star,
  Table2,
  Trash2,
} from 'lucide-react';
import {
  EXPORT_CONFIRM_THRESHOLD,
  MAX_EXPORT_ROWS,
  canAccessReport,
  getReportBySlug,
  validateReportDateRange,
  type DropdownOption,
  type ReportExportFormat,
} from '@real-estate/shared';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { encodeRouteId } from '@/lib/url-id';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { useBuildersStore } from '@/features/builders/stores/builders-store';
import { useCitiesStore } from '@/features/cities/stores/cities-store';
import { usePartnersStore } from '@/features/partners/stores/partners-store';
import { useProjectsStore } from '@/features/projects/stores/projects-store';
import { cityReportsApi, type CityReportApiPayload } from '../api/reports-api';
import {
  REPORT_EMPLOYEE_OPTIONS,
  REPORT_SOURCE_OPTIONS,
  buildReportDataPayload,
  getDefaultReportFilters,
} from '../data/mock-reports-data';
import { formatCellValue, formatISTDateTime, triggerDownload } from '../lib/report-export';
import { useReportsStore } from '../stores/reports-store';
import type { ReportFilterState, ReportRow, SavedReportFilterItem } from '../types';
import { ReportChart } from './report-chart';

const PRESET_OPTIONS: DropdownOption<ReportFilterState['preset']>[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
  { value: 'quarter', label: 'This Quarter' },
  { value: 'year', label: 'This Year' },
  { value: 'custom', label: 'Custom Range' },
];

const SEVERITY_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Severities' },
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

const STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'new', label: 'New' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'interested', label: 'Interested' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'available', label: 'Available' },
  { value: 'booked', label: 'Booked' },
  { value: 'sold', label: 'Sold' },
  { value: 'cancelled', label: 'Cancelled' },
];

function getPresetDates(preset: ReportFilterState['preset']): { from: string; to: string } {
  switch (preset) {
    case 'today':
      return { from: '2026-12-21', to: '2026-12-21' };
    case 'week':
      return { from: '2026-12-15', to: '2026-12-21' };
    case 'quarter':
      return { from: '2026-10-01', to: '2026-12-31' };
    case 'year':
      return { from: '2026-01-01', to: '2026-12-31' };
    case 'month':
    default:
      return { from: '2026-12-01', to: '2026-12-31' };
  }
}

export function ReportViewPage({ reportSlug }: { reportSlug: string }): React.JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activePersona = useReportsStore((s) => s.activePersona);
  const savedFilters = useReportsStore((s) => s.savedFilters);
  const loadReportsState = useReportsStore((s) => s.loadReportsState);
  const saveFilterPresetAsync = useReportsStore((s) => s.saveFilterPresetAsync);
  const setDefaultFilterPresetAsync = useReportsStore((s) => s.setDefaultFilterPresetAsync);
  const deleteFilterPresetAsync = useReportsStore((s) => s.deleteFilterPresetAsync);
  const logExportAsync = useReportsStore((s) => s.logExportAsync);
  const cacheVersion = useReportsStore((s) => s.cacheVersion);
  const bustCache = useReportsStore((s) => s.bustCache);
  const cities = useCitiesStore((s) => s.cities);
  const loadCities = useCitiesStore((s) => s.loadCities);
  const builders = useBuildersStore((s) => s.builders);
  const loadBuilders = useBuildersStore((s) => s.loadBuilders);
  const projects = useProjectsStore((s) => s.projects);
  const loadProjects = useProjectsStore((s) => s.loadProjects);
  const partners = usePartnersStore((s) => s.partners);
  const loadPartners = usePartnersStore((s) => s.loadPartners);

  React.useEffect(() => {
    void loadReportsState(true);
    void loadCities(true);
    void loadBuilders(true);
    void loadProjects(true);
    void loadPartners(true);
  }, [loadReportsState, loadCities, loadBuilders, loadProjects, loadPartners]);

  const cityOptions = React.useMemo<DropdownOption<string>[]>(
    () => cities.map((c) => ({ value: String(c.id), label: `${c.name} (${c.state.code})` })),
    [cities],
  );
  const builderOptions = React.useMemo<DropdownOption<string>[]>(
    () => builders.map((b) => ({ value: String(b.id), label: b.name })),
    [builders],
  );
  const projectOptions = React.useMemo<DropdownOption<string>[]>(
    () => projects.map((p) => ({ value: String(p.id), label: p.name })),
    [projects],
  );
  const partnerOptions = React.useMemo<DropdownOption<string>[]>(
    () => partners.map((p) => ({ value: String(p.id), label: p.name })),
    [partners],
  );

  const authUser = useAuthStore((s) => s.user);
  const isCityAdmin = authUser?.role === 'city_admin';
  const effectiveRole = isCityAdmin ? 'city_admin' : activePersona.role;

  const reportDef = React.useMemo(() => getReportBySlug(reportSlug), [reportSlug]);

  const [citySavedFilters, setCitySavedFilters] = React.useState<SavedReportFilterItem[]>([]);
  const [cityPayload, setCityPayload] = React.useState<CityReportApiPayload | null>(null);

  const mySaved = React.useMemo(
    () =>
      isCityAdmin
        ? citySavedFilters
        : reportDef
          ? savedFilters.filter(
              (f) => f.user_id === activePersona.id && f.report_code === reportDef.code,
            )
          : [],
    [isCityAdmin, citySavedFilters, savedFilters, activePersona.id, reportDef],
  );

  const [filters, setFilters] = React.useState<ReportFilterState>(() => {
    const base = getDefaultReportFilters();
    const urlFrom = searchParams.get('from');
    const urlTo = searchParams.get('to');
    const urlCity = searchParams.get('city_id');
    const urlSource = searchParams.get('source');
    const urlStatus = searchParams.get('status');
    const urlSeverity = searchParams.get('severity');
    const urlCities = searchParams.get('cities');
    return {
      ...base,
      ...(urlFrom ? { from: urlFrom, preset: 'custom' as const } : {}),
      ...(urlTo ? { to: urlTo, preset: 'custom' as const } : {}),
      ...(urlCity ? { city_id: Number(urlCity) || null } : {}),
      ...(urlSource ? { source: urlSource } : {}),
      ...(urlStatus ? { status: urlStatus } : {}),
      ...(urlSeverity ? { severity: urlSeverity } : {}),
      ...(urlCities
        ? {
            cities: urlCities
              .split(',')
              .map(Number)
              .filter((n) => n > 0),
          }
        : {}),
    };
  });

  // Auto-apply default saved filter when no URL filter params are present
  const appliedDefaultRef = React.useRef(false);
  React.useEffect(() => {
    if (appliedDefaultRef.current || !reportDef) return;
    if (searchParams.get('from') || searchParams.get('to')) return;
    const defPreset = mySaved.find((f) => f.is_default);
    if (defPreset) {
      setFilters((prev) => ({ ...prev, ...defPreset.filter_config }));
      appliedDefaultRef.current = true;
    }
  }, [mySaved, reportDef, searchParams]);

  const [viewMode, setViewMode] = React.useState<'chart' | 'table'>(
    reportDef?.supports_chart ? 'chart' : 'table',
  );
  const [page, setPage] = React.useState(1);
  const [sortBy, setSortBy] = React.useState<string | undefined>(reportDef?.default_sort_by);
  const [sortOrder, setSortOrder] = React.useState<'asc' | 'desc'>(
    reportDef?.default_sort_order ?? 'desc',
  );
  const [dateError, setDateError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string } | null>(null);

  // Save filter dialog
  const [saveOpen, setSaveOpen] = React.useState(false);
  const [filterName, setFilterName] = React.useState('');
  const [isDefault, setIsDefault] = React.useState(false);

  // Export confirmation dialog (> 1,000 rows)
  const [pendingExport, setPendingExport] = React.useState<ReportExportFormat | null>(null);

  const hasAccess = reportDef
    ? canAccessReport(reportDef.code, { role: effectiveRole })
    : false;

  React.useEffect(() => {
    if (!isCityAdmin || !reportDef || reportDef.linked || !hasAccess) return;
    const dateCheck = validateReportDateRange(filters.from, filters.to);
    if (!dateCheck.valid) return;
    let active = true;
    void cityReportsApi
      .getReport(reportDef.code, {
        from: filters.from,
        to: filters.to,
        page,
        limit: 20,
        sort_by: sortBy,
        sort_order: sortOrder,
        source: filters.source,
        status: filters.status,
      })
      .then((data) => {
        if (active) setCityPayload(data);
      })
      .catch(() => {
        if (active) setCityPayload(null);
      });
    return () => {
      active = false;
    };
  }, [isCityAdmin, reportDef, hasAccess, filters, page, sortBy, sortOrder, cacheVersion]);

  React.useEffect(() => {
    if (!isCityAdmin || !reportDef || !hasAccess) return;
    let active = true;
    void cityReportsApi
      .listSavedFilters(reportDef.code)
      .then((rows) => {
        if (active) setCitySavedFilters(rows);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isCityAdmin, reportDef, hasAccess]);

  const mockPayload = React.useMemo(() => {
    if (isCityAdmin || !reportDef || reportDef.linked || !hasAccess) return null;
    const dateCheck = validateReportDateRange(filters.from, filters.to);
    if (!dateCheck.valid) return null;
    return buildReportDataPayload({
      reportCode: reportDef.code,
      filters,
      persona: activePersona,
      page,
      limit: 20,
      sortBy,
      sortOrder,
      cacheHit: cacheVersion === 1,
    });
  }, [isCityAdmin, reportDef, hasAccess, filters, activePersona, page, sortBy, sortOrder, cacheVersion]);

  const payload = isCityAdmin ? cityPayload : mockPayload;

  function syncUrl(next: ReportFilterState): void {
    if (!reportDef) return;
    const params = new URLSearchParams();
    params.set('from', next.from);
    params.set('to', next.to);
    if (next.city_id) params.set('city_id', String(next.city_id));
    if (next.source) params.set('source', next.source);
    if (next.status) params.set('status', next.status);
    if (next.severity) params.set('severity', next.severity);
    if (reportDef.filters.includes('cities') && next.cities.length > 0) {
      params.set('cities', next.cities.join(','));
    }
    router.replace(`/reports/${reportDef.slug}?${params.toString()}`, { scroll: false });
  }

  function applyFilters(next: ReportFilterState): void {
    const check = validateReportDateRange(next.from, next.to);
    if (!check.valid) {
      setDateError(check.error ?? 'Invalid date range.');
      return;
    }
    setDateError(null);
    setFilters(next);
    setPage(1);
    syncUrl(next);
  }

  function executeExport(format: ReportExportFormat): void {
    if (!payload || !reportDef) return;
    if (payload.export_estimated_rows > MAX_EXPORT_ROWS) {
      setNotice({
        ok: false,
        text: `Export limit exceeded (max ${MAX_EXPORT_ROWS.toLocaleString('en-IN')} rows). Narrow filters.`,
      });
      return;
    }
    if (isCityAdmin) {
      void cityReportsApi
        .exportExcel(reportDef.code, {
          from: filters.from,
          to: filters.to,
          source: filters.source,
          status: filters.status,
        })
        .then((fileName) => {
          setPendingExport(null);
          setNotice({
            ok: true,
            text: `Exported ${fileName} (${payload.export_estimated_rows.toLocaleString('en-IN')} rows) and logged to Export History.`,
          });
        })
        .catch((err: unknown) => {
          setNotice({
            ok: false,
            text: err instanceof Error ? err.message : 'Export failed.',
          });
        });
      return;
    }
    void logExportAsync({
      report_code: reportDef.code,
      export_format: format,
      filters,
      row_count: payload.export_estimated_rows,
      file_size_bytes: 0,
    }).then((logged) => {
      if (!logged.ok) {
        setNotice({ ok: false, text: logged.error ?? 'Export failed.' });
        return;
      }
      triggerDownload(payload, filters, format, logged.fileName!);
      setPendingExport(null);
      setNotice({
        ok: true,
        text: `Exported ${logged.fileName} (${payload.export_estimated_rows.toLocaleString('en-IN')} rows) and logged to Export History.`,
      });
    });
  }

  function handleExportClick(format: ReportExportFormat): void {
    if (!payload) return;
    if (payload.export_estimated_rows > EXPORT_CONFIRM_THRESHOLD) {
      setPendingExport(format);
    } else {
      executeExport(format);
    }
  }

  if (!reportDef) {
    return (
      <PageContainer className="space-y-4">
        <Card className="p-10 text-center">
          <h2 className="text-base font-semibold text-foreground">Report not found</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The requested report code &ldquo;{reportSlug}&rdquo; does not exist in the Phase 1 catalog.
          </p>
          <Button asChild className="mt-4" size="sm">
            <Link href="/reports">Back to Reports Center</Link>
          </Button>
        </Card>
      </PageContainer>
    );
  }

  if (reportDef.linked) {
    return (
      <PageContainer className="space-y-4">
        <Card className="p-10 text-center">
          <h2 className="text-base font-semibold text-foreground">{reportDef.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Financial statements are linked to the Finance &amp; Accounting module (no duplication).
          </p>
          <Button asChild className="mt-4" size="sm">
            <Link href={reportDef.url}>Open in Finance</Link>
          </Button>
        </Card>
      </PageContainer>
    );
  }

  if (!hasAccess) {
    return (
      <PageContainer className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/reports">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Reports Center
          </Link>
        </Button>
        <Card className="flex flex-col items-center p-10 text-center">
          <ShieldAlert className="h-10 w-10 text-destructive" />
          <h2 className="mt-3 text-base font-semibold text-foreground">
            You don&apos;t have access to this report
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Required permission: <span className="font-mono text-xs">{reportDef.permission}</span>
          </p>
        </Card>
      </PageContainer>
    );
  }

  const columns: DataTableColumn<ReportRow>[] = (payload?.columns ?? []).map((col) => ({
    key: col.key,
    header: col.label,
    sortable: col.sortable,
    className: col.align === 'right' ? 'text-right tabular-nums' : undefined,
    cell: (row) => {
      const formatted = formatCellValue(row[col.key], col.format);
      if (col.link_prefix && col.link_id_key && row[col.link_id_key]) {
        const encoded = encodeRouteId(Number(row[col.link_id_key]));
        return (
          <Link
            href={`${col.link_prefix}/${encoded}`}
            className="font-medium text-primary hover:underline"
          >
            {formatted}
          </Link>
        );
      }
      return (
        <span className={cn(col.format === 'status' && 'capitalize')}>
          {formatted}
        </span>
      );
    },
  }));

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/reports">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Reports Center
          </Link>
        </Button>
        {payload ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2.5 py-0.5">
              <Database className="h-3 w-3" />
              {payload.cache.source === 'db'
                ? 'Fresh (DB)'
                : payload.cache.source === 'mv'
                  ? 'Materialized View (15m)'
                  : payload.cache.hit
                    ? `Cached (${payload.cache.ttl_seconds}s)`
                    : 'Fresh (Cache refreshed)'}
            </span>
            <span>Updated {formatISTDateTime(payload.generated_at)}</span>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={bustCache}
              aria-label="Refresh report cache"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : null}
      </div>

      <PageHeader
        title={reportDef.name}
        description={reportDef.description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {reportDef.supports_chart ? (
              <div className="flex rounded-lg border border-border bg-muted/30 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('chart')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    viewMode === 'chart'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <BarChart3 className="h-3.5 w-3.5" /> Chart
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    viewMode === 'table'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Table2 className="h-3.5 w-3.5" /> Table
                </button>
              </div>
            ) : null}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" disabled={!payload}>
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  Export
                  <ChevronDown className="ml-1 h-3.5 w-3.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                {!isCityAdmin ? (
                  <DropdownMenuItem onClick={() => handleExportClick('pdf')}>
                    <FileText className="mr-2 h-4 w-4" /> Export PDF
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onClick={() => handleExportClick('excel')}>
                  <FileSpreadsheet className="mr-2 h-4 w-4" /> Export Excel
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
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

      {/* Filter Bar */}
      <Card className="space-y-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs">Preset</Label>
            <StaticDropdown<ReportFilterState['preset']>
              options={PRESET_OPTIONS}
              value={filters.preset}
              onChange={(v) => {
                const preset = (v as ReportFilterState['preset']) ?? 'month';
                const dates = getPresetDates(preset);
                applyFilters({ ...filters, preset, ...dates });
              }}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="rep-from" className="text-xs">From</Label>
            <Input
              id="rep-from"
              type="date"
              value={filters.from}
              onChange={(e) => setFilters((f) => ({ ...f, preset: 'custom', from: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="rep-to" className="text-xs">To</Label>
            <Input
              id="rep-to"
              type="date"
              value={filters.to}
              onChange={(e) => setFilters((f) => ({ ...f, preset: 'custom', to: e.target.value }))}
            />
          </div>

          {reportDef.filters.includes('city_id') && !isCityAdmin ? (
            <div className="space-y-1">
              <Label className="text-xs">City</Label>
              <StaticDropdown<string>
                options={[{ value: 'all', label: 'All Cities' }, ...cityOptions]}
                value={filters.city_id ? String(filters.city_id) : 'all'}
                onChange={(v) =>
                  setFilters((f) => ({
                    ...f,
                    city_id: !v || v === 'all' ? null : Number(v),
                  }))
                }
              />
            </div>
          ) : null}

          {reportDef.filters.includes('builder_id') ? (
            <div className="space-y-1">
              <Label className="text-xs">Builder</Label>
              <StaticDropdown<string>
                options={[{ value: 'all', label: 'All Builders' }, ...builderOptions]}
                value={filters.builder_id ? String(filters.builder_id) : 'all'}
                onChange={(v) =>
                  setFilters((f) => ({
                    ...f,
                    builder_id: !v || v === 'all' ? null : Number(v),
                  }))
                }
              />
            </div>
          ) : null}

          {reportDef.filters.includes('project_id') ? (
            <div className="space-y-1">
              <Label className="text-xs">Project</Label>
              <StaticDropdown<string>
                options={[{ value: 'all', label: 'All Projects' }, ...projectOptions]}
                value={filters.project_id ? String(filters.project_id) : 'all'}
                onChange={(v) =>
                  setFilters((f) => ({
                    ...f,
                    project_id: !v || v === 'all' ? null : Number(v),
                  }))
                }
              />
            </div>
          ) : null}

          {reportDef.filters.includes('partner_id') ? (
            <div className="space-y-1">
              <Label className="text-xs">Partner</Label>
              <StaticDropdown<string>
                options={[{ value: 'all', label: 'All Partners' }, ...partnerOptions]}
                value={filters.partner_id ? String(filters.partner_id) : 'all'}
                onChange={(v) =>
                  setFilters((f) => ({
                    ...f,
                    partner_id: !v || v === 'all' ? null : Number(v),
                  }))
                }
              />
            </div>
          ) : null}

          {reportDef.filters.includes('employee_id') ? (
            <div className="space-y-1">
              <Label className="text-xs">Employee</Label>
              <StaticDropdown<string>
                options={[{ value: 'all', label: 'All Employees' }, ...REPORT_EMPLOYEE_OPTIONS]}
                value={filters.employee_id ? String(filters.employee_id) : 'all'}
                onChange={(v) =>
                  setFilters((f) => ({
                    ...f,
                    employee_id: !v || v === 'all' ? null : Number(v),
                  }))
                }
              />
            </div>
          ) : null}

          {reportDef.filters.includes('source') ? (
            <div className="space-y-1">
              <Label className="text-xs">Lead Source</Label>
              <StaticDropdown<string>
                options={[{ value: 'all', label: 'All Sources' }, ...REPORT_SOURCE_OPTIONS]}
                value={filters.source ?? 'all'}
                onChange={(v) =>
                  setFilters((f) => ({
                    ...f,
                    source: typeof v === 'string' && v !== 'all' ? v : null,
                  }))
                }
              />
            </div>
          ) : null}

          {reportDef.filters.includes('status') ? (
            <div className="space-y-1">
              <Label className="text-xs">Status</Label>
              <StaticDropdown<string>
                options={STATUS_OPTIONS}
                value={filters.status ?? 'all'}
                onChange={(v) =>
                  setFilters((f) => ({
                    ...f,
                    status: typeof v === 'string' && v !== 'all' ? v : null,
                  }))
                }
              />
            </div>
          ) : null}

          {reportDef.filters.includes('severity') ? (
            <div className="space-y-1">
              <Label className="text-xs">Severity</Label>
              <StaticDropdown<string>
                options={SEVERITY_OPTIONS}
                value={filters.severity ?? 'all'}
                onChange={(v) =>
                  setFilters((f) => ({
                    ...f,
                    severity: typeof v === 'string' && v !== 'all' ? v : null,
                  }))
                }
              />
            </div>
          ) : null}
        </div>

        {reportDef.filters.includes('cities') ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <span className="text-xs font-medium text-muted-foreground">Compare Cities (2–5):</span>
            {cityOptions.map((opt) => {
              const id = Number(opt.value);
              const selected = filters.cities.includes(id);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setFilters((f) => {
                      const next = selected
                        ? f.cities.filter((c) => c !== id)
                        : f.cities.length < 5
                          ? [...f.cities, id]
                          : f.cities;
                      return { ...f, cities: next };
                    });
                  }}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    selected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border text-muted-foreground hover:text-foreground',
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        ) : null}

        {dateError ? (
          <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            {dateError}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => applyFilters(filters)}>
              Apply Filters
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => applyFilters(getDefaultReportFilters())}
            >
              Clear Filters
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setFilterName('');
                setIsDefault(false);
                setSaveOpen(true);
              }}
            >
              <Bookmark className="mr-1.5 h-3.5 w-3.5" /> Save Filter
            </Button>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline">
                Saved Filters ({mySaved.length})
                <ChevronDown className="ml-1.5 h-3.5 w-3.5 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              {mySaved.length === 0 ? (
                <div className="px-3 py-2 text-xs text-muted-foreground">
                  No saved filters yet.
                </div>
              ) : (
                mySaved.map((sf) => (
                  <div
                    key={sf.id}
                    className="flex items-center justify-between gap-1 px-2 py-1.5 text-xs hover:bg-muted/60"
                  >
                    <button
                      type="button"
                      className="flex flex-1 items-center gap-1.5 text-left font-medium text-foreground"
                      onClick={() => {
                        applyFilters({ ...filters, ...sf.filter_config });
                        setNotice({ ok: true, text: `Applied preset "${sf.filter_name}".` });
                      }}
                    >
                      {sf.is_default ? (
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      ) : null}
                      <span className="truncate">{sf.filter_name}</span>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      aria-label={`Set ${sf.filter_name} as default`}
                      onClick={() => {
                        if (isCityAdmin) {
                          void cityReportsApi
                            .updateSavedFilter(sf.id, { is_default: true })
                            .then(() => cityReportsApi.listSavedFilters(reportDef.code))
                            .then((rows) => {
                              setCitySavedFilters(rows);
                              setNotice({ ok: true, text: `"${sf.filter_name}" set as default.` });
                            })
                            .catch((err: unknown) => {
                              setNotice({
                                ok: false,
                                text: err instanceof Error ? err.message : 'Failed to update default.',
                              });
                            });
                          return;
                        }
                        void setDefaultFilterPresetAsync(sf.id).then((res) => {
                          setNotice(
                            res.ok
                              ? { ok: true, text: `"${sf.filter_name}" set as default.` }
                              : { ok: false, text: res.error ?? 'Failed to update default.' },
                          );
                        });
                      }}
                    >
                      <Star className="h-3 w-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-destructive"
                      aria-label={`Delete ${sf.filter_name}`}
                      onClick={() => {
                        if (isCityAdmin) {
                          void cityReportsApi
                            .deleteSavedFilter(sf.id)
                            .then(() => cityReportsApi.listSavedFilters(reportDef.code))
                            .then((rows) => {
                              setCitySavedFilters(rows);
                              setNotice({ ok: true, text: `Deleted "${sf.filter_name}".` });
                            })
                            .catch((err: unknown) => {
                              setNotice({
                                ok: false,
                                text: err instanceof Error ? err.message : 'Failed to delete filter.',
                              });
                            });
                          return;
                        }
                        void deleteFilterPresetAsync(sf.id).then((res) => {
                          setNotice(
                            res.ok
                              ? { ok: true, text: `Deleted preset "${sf.filter_name}".` }
                              : { ok: false, text: res.error ?? 'Failed to delete preset.' },
                          );
                        });
                      }}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                ))
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </Card>

      {/* Summary Cards */}
      {payload ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {payload.summary.map((card) => (
            <Card key={card.label} className="p-4">
              <p className="text-xs text-muted-foreground">{card.label}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{card.value}</p>
              {card.sublabel ? (
                <p className="mt-0.5 text-[11px] text-muted-foreground">{card.sublabel}</p>
              ) : null}
            </Card>
          ))}
        </div>
      ) : null}

      {/* Chart / Table Views */}
      {payload && viewMode === 'chart' && payload.charts.length > 0 ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {payload.charts.map((chart) => (
            <ReportChart key={chart.title} config={chart} />
          ))}
        </div>
      ) : null}

      {payload && (viewMode === 'table' || payload.charts.length === 0) ? (
        <DataTable
          columns={columns}
          data={payload.rows}
          rowKey={(r) => r.id}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={(colKey) => {
            if (sortBy === colKey) {
              setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
            } else {
              setSortBy(colKey);
              setSortOrder('desc');
            }
          }}
          pagination={{
            page: payload.page,
            totalPages: payload.total_pages,
            total: payload.total_rows,
            onPageChange: (nextPage) => setPage(nextPage),
          }}
          emptyTitle="No data found for selected filters"
          emptyDescription="Try widening your date range or clearing filters."
        />
      ) : null}

      {/* Save Filter Preset Modal */}
      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Save Filter Preset</DialogTitle>
            <DialogDescription>{reportDef.name}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (isCityAdmin) {
                void cityReportsApi
                  .createSavedFilter({
                    report_code: reportDef.code,
                    filter_name: filterName,
                    filter_config: filters,
                    is_default: isDefault,
                  })
                  .then(() => cityReportsApi.listSavedFilters(reportDef.code))
                  .then((rows) => {
                    setCitySavedFilters(rows);
                    setNotice({ ok: true, text: `Filter "${filterName}" saved.` });
                    setSaveOpen(false);
                  })
                  .catch((err: unknown) => {
                    setNotice({
                      ok: false,
                      text: err instanceof Error ? err.message : 'Failed to save filter.',
                    });
                  });
                return;
              }
              void saveFilterPresetAsync({
                report_code: reportDef.code,
                filter_name: filterName,
                filter_config: filters,
                is_default: isDefault,
              }).then((res) => {
                if (res.ok) {
                  setNotice({ ok: true, text: `Filter "${filterName}" saved.` });
                  setSaveOpen(false);
                } else {
                  setNotice({ ok: false, text: res.error ?? 'Failed to save filter.' });
                }
              });
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="save-filter-name">Filter Name *</Label>
              <Input
                id="save-filter-name"
                value={filterName}
                onChange={(e) => setFilterName(e.target.value)}
                placeholder="December Partner Leads"
                required
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
              />
              Set as default for this report
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSaveOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Large Export Confirmation Modal (> 1,000 rows) */}
      <Dialog open={Boolean(pendingExport)} onOpenChange={(o) => !o && setPendingExport(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Export Report</DialogTitle>
            <DialogDescription>Large export confirmation</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-4 text-xs">
            <p>
              <span className="text-muted-foreground">Report:</span>{' '}
              <span className="font-semibold text-foreground">{reportDef.name}</span>
            </p>
            <p>
              <span className="text-muted-foreground">Rows to export:</span>{' '}
              <span className="font-semibold text-foreground">
                {payload?.export_estimated_rows.toLocaleString('en-IN')}
              </span>
            </p>
            <p>
              <span className="text-muted-foreground">Format:</span>{' '}
              <span className="font-semibold uppercase text-foreground">{pendingExport}</span>
            </p>
            <p className="pt-1 text-amber-700 dark:text-amber-400">
              Large export may take 30–60 seconds. (Limit: 1,00,000 rows.)
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingExport(null)}>
              Cancel
            </Button>
            <Button onClick={() => pendingExport && executeExport(pendingExport)}>Export</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
