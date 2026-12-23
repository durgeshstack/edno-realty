'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Download,
  Eye,
  MoreVertical,
  RefreshCw,
  Search,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  SITE_VISIT_STATUSES,
  type DropdownOption,
  type SiteVisitListItem,
  type SiteVisitListResponse,
  type SiteVisitStatsResponse,
} from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { encodeRouteId } from '@/lib/url-id';
import { siteVisitsApi } from '../api/site-visits-api';
import { SiteVisitStatusBadge } from './site-visit-badges';
import {
  CancelSiteVisitModal,
  ReassignSiteVisitModal,
  RescheduleSiteVisitModal,
} from './site-visit-modals';

const STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Statuses' },
  ...SITE_VISIT_STATUSES.map((s) => ({
    value: s,
    label: s === 'no_show' ? 'No-show' : s.replace(/\b\w/g, (c) => c.toUpperCase()),
  })),
];

const FEEDBACK_OPTIONS: DropdownOption<'all' | 'true' | 'false'>[] = [
  { value: 'all', label: 'Feedback: All' },
  { value: 'true', label: 'Has Feedback' },
  { value: 'false', label: 'No Feedback' },
];

export function SiteVisitsListPage({ initialDate }: { initialDate?: string }) {
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [projectId, setProjectId] = React.useState('');
  const [assignedTo, setAssignedTo] = React.useState('');
  const [dateFrom, setDateFrom] = React.useState(initialDate ?? '');
  const [dateTo, setDateTo] = React.useState(initialDate ?? '');
  const [feedbackPresent, setFeedbackPresent] = React.useState<'all' | 'true' | 'false'>('all');
  const [page, setPage] = React.useState(1);

  const [data, setData] = React.useState<SiteVisitListResponse | null>(null);
  const [stats, setStats] = React.useState<SiteVisitStatsResponse | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const [isExporting, setIsExporting] = React.useState(false);

  const [cancelTarget, setCancelTarget] = React.useState<SiteVisitListItem | null>(null);
  const [reassignTarget, setReassignTarget] = React.useState<SiteVisitListItem | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = React.useState<SiteVisitListItem | null>(null);

  const showToast = React.useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const buildQueryParams = React.useCallback(
    () => ({
      search: search.trim() || undefined,
      status: statusFilter,
      project_id: projectId ? Number(projectId) : undefined,
      assigned_to: assignedTo ? Number(assignedTo) : undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      feedback_present: feedbackPresent,
      page,
      limit: 20,
    }),
    [search, statusFilter, projectId, assignedTo, dateFrom, dateTo, feedbackPresent, page],
  );

  const loadVisits = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [listRes, statsRes] = await Promise.all([
        siteVisitsApi.list(buildQueryParams()),
        siteVisitsApi.stats(),
      ]);
      setData(listRes);
      setStats(statsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load site visits');
    } finally {
      setIsLoading(false);
    }
  }, [buildQueryParams]);

  React.useEffect(() => {
    void loadVisits();
  }, [loadVisits]);

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setProjectId('');
    setAssignedTo('');
    setDateFrom('');
    setDateTo('');
    setFeedbackPresent('all');
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(search.trim()) ||
    statusFilter !== 'all' ||
    Boolean(projectId) ||
    Boolean(assignedTo) ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    feedbackPresent !== 'all';

  const projectOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'All Projects' },
      ...(data?.options.projects.map((p) => ({ value: String(p.id), label: p.name })) ?? []),
    ],
    [data],
  );

  const executiveOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'All Executives' },
      ...(data?.options.executives.map((e) => ({
        value: String(e.id),
        label: `${e.name} (${e.role})`,
      })) ?? []),
    ],
    [data],
  );

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await siteVisitsApi.exportExcel(buildQueryParams());
      showToast('Site visits exported to Excel');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title={`Site Visits${data?.city ? ` · ${data.city.name}` : ''}`}
        description="Track scheduled site visits, customer feedback, and perform admin overrides."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" asChild>
              <Link href="/city-admin/site-visits/calendar">
                <Calendar className="mr-1.5 h-4 w-4" />
                Calendar View
              </Link>
            </Button>
            <Button variant="outline" onClick={handleExport} disabled={isExporting}>
              <Download className="mr-1.5 h-4 w-4" />
              {isExporting ? 'Exporting...' : 'Export Excel'}
            </Button>
          </div>
        }
      />

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {stats && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted-foreground">Scheduled Today</div>
              <div className="mt-1 text-2xl font-semibold text-amber-600 dark:text-amber-400">
                {stats.today.scheduled}
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted-foreground">Completed This Week</div>
              <div className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
                {stats.this_week.completed}
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted-foreground">Month Completion Rate</div>
              <div className="mt-1 text-2xl font-semibold text-foreground">
                {stats.this_month.completion_rate_percent}%
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted-foreground">Month No-show Rate</div>
              <div className="mt-1 text-2xl font-semibold text-muted-foreground">
                {stats.this_month.no_show_rate_percent}%
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card className="mb-5 rounded-2xl border-border shadow-card">
        <CardContent className="space-y-3 p-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search visit code, lead code, customer name or mobile..."
                className="pl-9"
              />
            </div>
            <StaticDropdown
              options={STATUS_OPTIONS}
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(typeof v === 'string' ? v : 'all');
                setPage(1);
              }}
              placeholder="Status"
            />
            <StaticDropdown
              options={FEEDBACK_OPTIONS}
              value={feedbackPresent}
              onChange={(v) => {
                setFeedbackPresent(
                  v === 'true' || v === 'false' || v === 'all' ? v : 'all',
                );
                setPage(1);
              }}
              placeholder="Feedback"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StaticDropdown
                options={projectOptions}
                value={projectId}
                onChange={(v) => {
                  setProjectId(typeof v === 'string' ? v : '');
                  setPage(1);
                }}
                placeholder="Project"
              />
              <StaticDropdown
                options={executiveOptions}
                value={assignedTo}
                onChange={(v) => {
                  setAssignedTo(typeof v === 'string' ? v : '');
                  setPage(1);
                }}
                placeholder="Executive"
              />
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                aria-label="Date from"
              />
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                aria-label="Date to"
              />
            </div>

            <div className="flex items-center gap-2">
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Clear Filters
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => void loadVisits()}>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Refresh
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {error ? (
        <Card className="rounded-2xl border-destructive/30">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <AlertTriangle className="h-8 w-8 text-destructive" />
            <div className="text-sm font-medium text-foreground">{error}</div>
            <Button variant="outline" size="sm" onClick={() => void loadVisits()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : isLoading ? (
        <Card className="rounded-2xl border-border">
          <CardContent className="space-y-3 p-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-12 animate-pulse rounded-xl bg-muted/60" />
            ))}
          </CardContent>
        </Card>
      ) : !data || data.data.length === 0 ? (
        <Card className="rounded-2xl border-border">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <Calendar className="h-8 w-8 text-muted-foreground" />
            <div className="text-sm font-medium text-foreground">
              {hasActiveFilters
                ? 'No site visits found matching filters'
                : 'No site visits in your city yet'}
            </div>
            {hasActiveFilters && (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear Filters
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden rounded-2xl border-border shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Visit Code</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Project</th>
                  <th className="px-4 py-3 font-medium">Scheduled</th>
                  <th className="px-4 py-3 font-medium">Executive</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Feedback</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.data.map((sv) => {
                  const detailHref = `/city-admin/site-visits/${encodeRouteId(sv.id)}`;
                  return (
                    <tr key={sv.id} className="transition hover:bg-muted/30">
                      <td className="px-4 py-3 font-medium">
                        <Link href={detailHref} className="text-primary hover:underline">
                          {sv.site_visit_code}
                        </Link>
                        <div className="text-xs text-muted-foreground">{sv.lead.lead_code}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{sv.lead.customer.name}</div>
                        <div className="text-xs text-muted-foreground">{sv.lead.customer.mobile}</div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{sv.project.name}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{sv.scheduled_date}</div>
                        <div className="text-xs text-muted-foreground">
                          {sv.scheduled_time ?? '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-foreground">
                        {sv.assigned_sales_executive?.name ?? 'Unassigned'}
                      </td>
                      <td className="px-4 py-3">
                        <SiteVisitStatusBadge status={sv.status} />
                      </td>
                      <td className="max-w-[200px] truncate px-4 py-3 text-xs text-muted-foreground">
                        {sv.feedback ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Actions for ${sv.site_visit_code}`}
                            >
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild>
                              <Link href={detailHref}>
                                <Eye className="mr-2 h-4 w-4" />
                                View Detail
                              </Link>
                            </DropdownMenuItem>
                            {sv.actions_available.can_reassign && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => setReassignTarget(sv)}>
                                  <UserCheck className="mr-2 h-4 w-4" />
                                  Reassign
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setRescheduleTarget(sv)}>
                                  <CalendarClock className="mr-2 h-4 w-4" />
                                  Reschedule
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="text-destructive"
                                  onClick={() => setCancelTarget(sv)}
                                >
                                  <XCircle className="mr-2 h-4 w-4" />
                                  Cancel Visit
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground">
            <div>
              Showing {(data.pagination.current_page - 1) * data.pagination.per_page + 1}–
              {Math.min(
                data.pagination.current_page * data.pagination.per_page,
                data.pagination.total,
              )}{' '}
              of {data.pagination.total.toLocaleString('en-IN')} site visits
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span>
                Page {data.pagination.current_page} of {data.pagination.total_pages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.pagination.total_pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      <CancelSiteVisitModal
        open={Boolean(cancelTarget)}
        onOpenChange={(o) => !o && setCancelTarget(null)}
        visit={
          cancelTarget
            ? {
                id: cancelTarget.id,
                site_visit_code: cancelTarget.site_visit_code,
                customer_name: cancelTarget.lead.customer.name,
                scheduled_date: cancelTarget.scheduled_date,
                scheduled_time: cancelTarget.scheduled_time,
                executive_name: cancelTarget.assigned_sales_executive?.name ?? null,
              }
            : null
        }
        onSuccess={(msg) => {
          showToast(msg);
          void loadVisits();
        }}
      />

      <ReassignSiteVisitModal
        open={Boolean(reassignTarget)}
        onOpenChange={(o) => !o && setReassignTarget(null)}
        visit={
          reassignTarget
            ? {
                id: reassignTarget.id,
                site_visit_code: reassignTarget.site_visit_code,
                customer_name: reassignTarget.lead.customer.name,
                current_executive_id: reassignTarget.assigned_sales_executive?.id ?? null,
                current_executive_name: reassignTarget.assigned_sales_executive?.name ?? null,
              }
            : null
        }
        executives={data?.options.executives ?? []}
        onSuccess={(msg) => {
          showToast(msg);
          void loadVisits();
        }}
      />

      <RescheduleSiteVisitModal
        open={Boolean(rescheduleTarget)}
        onOpenChange={(o) => !o && setRescheduleTarget(null)}
        visit={
          rescheduleTarget
            ? {
                id: rescheduleTarget.id,
                site_visit_code: rescheduleTarget.site_visit_code,
                customer_name: rescheduleTarget.lead.customer.name,
                scheduled_date: rescheduleTarget.scheduled_date,
                scheduled_time: rescheduleTarget.scheduled_time,
                reschedule_count: rescheduleTarget.reschedule_count,
              }
            : null
        }
        onSuccess={(msg) => {
          showToast(msg);
          void loadVisits();
        }}
      />
    </PageContainer>
  );
}
