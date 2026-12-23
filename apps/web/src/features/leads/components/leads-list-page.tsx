'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  MoreVertical,
  RefreshCw,
  Search,
  SlidersHorizontal,
  UserPlus,
} from 'lucide-react';
import {
  LEAD_DUPLICATE_STATUSES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  LEAD_TERMINAL_STATUSES,
  type DropdownOption,
  type LeadListItem,
  type LeadListResponse,
  type LeadStatsResponse,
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
import { leadsApi } from '../api/leads-api';
import { formatDateOnly, LeadSourceBadge, LeadStatusBadge } from './lead-badges';
import {
  AssignLeadModal,
  ChangeLeadStatusModal,
  TransferLeadModal,
} from './lead-modals';

const STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Statuses' },
  ...LEAD_STATUSES.map((s) => ({
    value: s,
    label: s.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
  })),
];

const SOURCE_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Sources' },
  ...LEAD_SOURCES.map((s) => ({
    value: s,
    label: s.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
  })),
];

const DUPLICATE_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Duplicates' },
  ...LEAD_DUPLICATE_STATUSES.map((s) => ({
    value: s,
    label: s.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
  })),
];

function isTerminal(status: string): boolean {
  return (LEAD_TERMINAL_STATUSES as readonly string[]).includes(status);
}

export function LeadsListPage({
  initialStatus = 'all',
  pageTitle = 'Leads',
  pageDescription = 'Manage all leads in your city, assign team members, and monitor SLAs.',
}: {
  initialStatus?: string;
  pageTitle?: string;
  pageDescription?: string;
}) {
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState(initialStatus);
  const [sourceFilter, setSourceFilter] = React.useState('all');
  const [projectId, setProjectId] = React.useState<string>('');
  const [assignedTo, setAssignedTo] = React.useState<string>('');
  const [partnerId, setPartnerId] = React.useState<string>('');
  const [slaOnly, setSlaOnly] = React.useState(false);
  const [duplicateStatus, setDuplicateStatus] = React.useState('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [showTerminal, setShowTerminal] = React.useState(false);
  const [page, setPage] = React.useState(1);

  const [data, setData] = React.useState<LeadListResponse | null>(null);
  const [stats, setStats] = React.useState<LeadStatsResponse | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const [isExporting, setIsExporting] = React.useState(false);

  const [assignTarget, setAssignTarget] = React.useState<LeadListItem | null>(null);
  const [statusTarget, setStatusTarget] = React.useState<LeadListItem | null>(null);
  const [transferTarget, setTransferTarget] = React.useState<LeadListItem | null>(null);

  const showToast = React.useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const buildQueryParams = React.useCallback(
    () => ({
      search: search.trim() || undefined,
      status: statusFilter,
      source: sourceFilter,
      project_id: projectId ? Number(projectId) : undefined,
      assigned_to: assignedTo ? Number(assignedTo) : undefined,
      partner_id: partnerId ? Number(partnerId) : undefined,
      sla_breached: slaOnly ? true : undefined,
      duplicate_status: duplicateStatus,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      show_terminal: showTerminal,
      page,
      limit: 20,
    }),
    [
      search,
      statusFilter,
      sourceFilter,
      projectId,
      assignedTo,
      partnerId,
      slaOnly,
      duplicateStatus,
      dateFrom,
      dateTo,
      showTerminal,
      page,
    ],
  );

  const loadLeads = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [listRes, statsRes] = await Promise.all([
        leadsApi.list(buildQueryParams()),
        leadsApi.stats(),
      ]);
      setData(listRes);
      setStats(statsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load leads');
    } finally {
      setIsLoading(false);
    }
  }, [buildQueryParams]);

  React.useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  const clearFilters = () => {
    setSearch('');
    setStatusFilter(initialStatus);
    setSourceFilter('all');
    setProjectId('');
    setAssignedTo('');
    setPartnerId('');
    setSlaOnly(false);
    setDuplicateStatus('all');
    setDateFrom('');
    setDateTo('');
    setShowTerminal(false);
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(search.trim()) ||
    statusFilter !== 'all' ||
    sourceFilter !== 'all' ||
    Boolean(projectId) ||
    Boolean(assignedTo) ||
    Boolean(partnerId) ||
    slaOnly ||
    duplicateStatus !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    showTerminal;

  const projectOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'All Projects' },
      ...(data?.options.projects.map((p) => ({ value: String(p.id), label: p.name })) ?? []),
    ],
    [data],
  );

  const employeeOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'All Employees' },
      ...(data?.options.employees.map((e) => ({
        value: String(e.id),
        label: `${e.name} (${e.role})`,
      })) ?? []),
    ],
    [data],
  );

  const partnerOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'All Partners' },
      ...(data?.options.partners.map((p) => ({ value: String(p.id), label: p.name })) ?? []),
    ],
    [data],
  );

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await leadsApi.exportExcel(buildQueryParams());
      showToast('Leads exported to Excel');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title={`${pageTitle}${data?.city ? ` · ${data.city.name}` : ''}`}
        description={pageDescription}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" asChild>
              <Link href="/city-admin/leads/duplicates">
                <Copy className="mr-1.5 h-4 w-4" />
                Duplicate Queue
                {stats && stats.duplicate_pending_count > 0 && (
                  <span className="ml-1.5 rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                    {stats.duplicate_pending_count}
                  </span>
                )}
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
              <div className="text-xs font-medium text-muted-foreground">Total City Leads</div>
              <div className="mt-1 text-2xl font-semibold text-foreground">
                {stats.total_leads.toLocaleString('en-IN')}
              </div>
            </CardContent>
          </Card>
          <Card
            className="cursor-pointer rounded-2xl border-border shadow-card transition hover:border-primary/40"
            onClick={() => {
              setStatusFilter('new');
              setPage(1);
            }}
          >
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted-foreground">Unassigned (New)</div>
              <div className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
                {(stats.by_status.new ?? 0).toLocaleString('en-IN')}
              </div>
            </CardContent>
          </Card>
          <Card
            className="cursor-pointer rounded-2xl border-border shadow-card transition hover:border-destructive/40"
            onClick={() => {
              setSlaOnly((prev) => !prev);
              setPage(1);
            }}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>SLA Breached</span>
                <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
              </div>
              <div className="mt-1 text-2xl font-semibold text-destructive">
                {stats.sla_breached_count.toLocaleString('en-IN')}
              </div>
            </CardContent>
          </Card>
          <Link href="/city-admin/leads/duplicates">
            <Card className="h-full cursor-pointer rounded-2xl border-border shadow-card transition hover:border-amber-500/40">
              <CardContent className="p-4">
                <div className="text-xs font-medium text-muted-foreground">Pending Duplicates</div>
                <div className="mt-1 text-2xl font-semibold text-amber-600 dark:text-amber-400">
                  {stats.duplicate_pending_count.toLocaleString('en-IN')}
                </div>
              </CardContent>
            </Card>
          </Link>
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
                placeholder="Search lead code, customer name or mobile..."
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
              options={SOURCE_OPTIONS}
              value={sourceFilter}
              onChange={(v) => {
                setSourceFilter(typeof v === 'string' ? v : 'all');
                setPage(1);
              }}
              placeholder="Source"
            />
          </div>

          <div className="grid gap-3 md:grid-cols-4">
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
              options={employeeOptions}
              value={assignedTo}
              onChange={(v) => {
                setAssignedTo(typeof v === 'string' ? v : '');
                setPage(1);
              }}
              placeholder="Assigned To"
            />
            <StaticDropdown
              options={partnerOptions}
              value={partnerId}
              onChange={(v) => {
                setPartnerId(typeof v === 'string' ? v : '');
                setPage(1);
              }}
              placeholder="Partner"
            />
            <StaticDropdown
              options={DUPLICATE_OPTIONS}
              value={duplicateStatus}
              onChange={(v) => {
                setDuplicateStatus(typeof v === 'string' ? v : 'all');
                setPage(1);
              }}
              placeholder="Duplicate Status"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>From</span>
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 w-36 text-xs"
                />
                <span>To</span>
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 w-36 text-xs"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={slaOnly}
                  onChange={(e) => {
                    setSlaOnly(e.target.checked);
                    setPage(1);
                  }}
                  className="accent-primary"
                />
                <span>SLA Breached Only</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={showTerminal}
                  onChange={(e) => {
                    setShowTerminal(e.target.checked);
                    setPage(1);
                  }}
                  className="accent-primary"
                />
                <span>Show Terminal Leads</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Clear Filters
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => void loadLeads()}>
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
            <Button variant="outline" size="sm" onClick={() => void loadLeads()}>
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
            <SlidersHorizontal className="h-8 w-8 text-muted-foreground" />
            <div className="text-sm font-medium text-foreground">
              {hasActiveFilters
                ? 'No leads found matching filters'
                : 'No leads in your city yet'}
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
                  <th className="px-4 py-3 font-medium">Lead Code</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Project</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Assigned To</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.data.map((lead) => {
                  const detailHref = `/city-admin/leads/${encodeRouteId(lead.id)}`;
                  const terminal = isTerminal(lead.status);
                  return (
                    <tr key={lead.id} className="transition hover:bg-muted/30">
                      <td className="px-4 py-3 font-medium">
                        <Link href={detailHref} className="text-primary hover:underline">
                          {lead.lead_code}
                        </Link>
                        {lead.sla_breached && (
                          <span className="ml-2 inline-flex items-center rounded-full bg-destructive/15 px-2 py-0.5 text-[10px] font-semibold text-destructive">
                            SLA
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{lead.customer.name}</div>
                        <div className="text-xs text-muted-foreground">{lead.customer.mobile}</div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {lead.project?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <LeadSourceBadge source={lead.source} />
                        {lead.source_partner && (
                          <div className="mt-1 text-xs text-muted-foreground">
                            {lead.source_partner.name}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <LeadStatusBadge status={lead.status} />
                      </td>
                      <td className="px-4 py-3">
                        {lead.current_assigned_to ? (
                          <div>
                            <div className="font-medium text-foreground">
                              {lead.current_assigned_to.name}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {lead.current_assigned_to.role}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {formatDateOnly(lead.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={`Actions for ${lead.lead_code}`}>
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
                            {!terminal && (
                              <>
                                <DropdownMenuItem onClick={() => setAssignTarget(lead)}>
                                  <UserPlus className="mr-2 h-4 w-4" />
                                  {lead.current_assigned_to ? 'Reassign' : 'Assign'}
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setStatusTarget(lead)}>
                                  <SlidersHorizontal className="mr-2 h-4 w-4" />
                                  Change Status
                                </DropdownMenuItem>
                                {lead.current_assigned_to && (
                                  <DropdownMenuItem onClick={() => setTransferTarget(lead)}>
                                    <ArrowRightLeft className="mr-2 h-4 w-4" />
                                    Transfer
                                  </DropdownMenuItem>
                                )}
                              </>
                            )}
                            {lead.duplicate_status === 'pending_review' && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem asChild>
                                  <Link href="/city-admin/leads/duplicates">
                                    <ExternalLink className="mr-2 h-4 w-4" />
                                    Review Duplicate
                                  </Link>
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
              of {data.pagination.total.toLocaleString('en-IN')} leads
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

      <AssignLeadModal
        open={Boolean(assignTarget)}
        onOpenChange={(o) => !o && setAssignTarget(null)}
        lead={
          assignTarget
            ? {
                id: assignTarget.id,
                lead_code: assignTarget.lead_code,
                customer_name: assignTarget.customer.name,
                current_assigned_to_id: assignTarget.current_assigned_to?.id ?? null,
                assignment_queue: assignTarget.assignment_queue,
              }
            : null
        }
        employees={data?.options.employees ?? []}
        onSuccess={(msg) => {
          showToast(msg);
          void loadLeads();
        }}
      />

      <ChangeLeadStatusModal
        open={Boolean(statusTarget)}
        onOpenChange={(o) => !o && setStatusTarget(null)}
        lead={
          statusTarget
            ? {
                id: statusTarget.id,
                lead_code: statusTarget.lead_code,
                customer_name: statusTarget.customer.name,
                status: statusTarget.status,
              }
            : null
        }
        onSuccess={(msg) => {
          showToast(msg);
          void loadLeads();
        }}
      />

      <TransferLeadModal
        open={Boolean(transferTarget)}
        onOpenChange={(o) => !o && setTransferTarget(null)}
        lead={
          transferTarget
            ? {
                id: transferTarget.id,
                lead_code: transferTarget.lead_code,
                customer_name: transferTarget.customer.name,
                current_assigned_to_id: transferTarget.current_assigned_to?.id ?? null,
                current_assigned_to_name: transferTarget.current_assigned_to?.name ?? null,
              }
            : null
        }
        employees={data?.options.employees ?? []}
        onSuccess={(msg) => {
          showToast(msg);
          void loadLeads();
        }}
      />
    </PageContainer>
  );
}
