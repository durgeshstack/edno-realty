'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  LayoutDashboard,
  ListFilter,
  Loader2,
  Phone,
  RefreshCw,
  Search,
  Send,
  Tag,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { ErrorState, EmptyState } from '@/components/common/states';
import { feedbackModal } from '@/components/common/feedback-modal';
import { cn } from '@/lib/utils';
import {
  claimCcePoolLead,
  downloadCceLeadsExcel,
  fetchCceLeadFilters,
  fetchCceLeads,
  fetchCcePoolLeads,
  transferCceLeadToBuilder,
  type CceLeadListItem,
  type CceLeadsQueryParams,
} from '../api/cc-executive-leads.api';
import { formatIstTimestamp, formatRelativeTime } from '../utils/cc-manager-dashboard.utils';
import {
  CceCallModal,
  CceStatusModal,
  type CceModalLeadTarget,
} from './cc-executive-lead-modals';
import {
  CceTransferToSalesModal,
  type CceTransferTarget,
} from './cce-transfer-to-sales-modal';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = ['call_center_executive'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/call-center' },
  { id: 'my-leads', label: 'My Leads', icon: ListFilter, href: '/crm/cc-executive/leads' },
  { id: 'followups', label: "Today's Follow-ups", icon: CalendarClock, href: '/crm/cc-executive/leads?followup_due=today' },
  { id: 'new-leads', label: 'First Call Queue', icon: Phone, href: '/crm/cc-executive/leads?status=assigned' },
  { id: 'activity', label: 'My Activity', icon: Activity, href: '/crm/cc-executive/activity' },
  { id: 'account', label: 'My Account', icon: User, href: '/crm/cc-executive/account' },
];

const SORT_OPTIONS = [
  { value: 'created_at:desc', label: 'Newest First' },
  { value: 'created_at:asc', label: 'Oldest First' },
  { value: 'action_deadline:asc', label: 'SLA Deadline (Soonest)' },
  { value: 'next_followup_at:asc', label: 'Follow-up Due (Soonest)' },
  { value: 'status:asc', label: 'Status (A–Z)' },
];

function SlaBadge({ status }: { status: string }) {
  const cls =
    status === 'breached'
      ? 'bg-destructive/15 text-destructive border-destructive/40'
      : status === 'at_risk'
        ? 'bg-gold-tint text-gold-tint-foreground border-gold/50'
        : 'bg-emerald-tint/60 text-emerald-tint-foreground border-emerald-verified/40';
  const label = status === 'breached' ? 'Breached' : status === 'at_risk' ? 'At Risk' : 'On Track';
  return (
    <span className={cn('inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold', cls)}>
      {label}
    </span>
  );
}

function StatusBadge({ status, display }: { status: string; display: string }) {
  const cls =
    status === 'interested'
      ? 'bg-emerald-tint/60 text-emerald-tint-foreground'
      : status === 'not_interested' || status === 'lost' || status === 'invalid' || status === 'cancelled'
        ? 'bg-destructive/10 text-destructive'
        : status === 'assigned' || status === 'new'
          ? 'bg-gold-tint text-gold-tint-foreground'
          : 'bg-portal-surface-low text-foreground';
  return (
    <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold', cls)}>
      {display}
    </span>
  );
}

export function CcExecutiveLeadsListPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = React.useState(searchParams.get('search') ?? '');
  const [search, setSearch] = React.useState(searchParams.get('search') ?? '');
  const [status, setStatus] = React.useState(searchParams.get('status') ?? 'all');
  const [sla, setSla] = React.useState(searchParams.get('sla') ?? 'all');
  const [followupDue, setFollowupDue] = React.useState(searchParams.get('followup_due') ?? 'all');
  const [source, setSource] = React.useState(searchParams.get('source') ?? 'all');
  const [projectId, setProjectId] = React.useState<string>(searchParams.get('project_id') ?? 'all');
  const [dateFrom, setDateFrom] = React.useState(searchParams.get('date_from') ?? '');
  const [dateTo, setDateTo] = React.useState(searchParams.get('date_to') ?? '');
  const [sortValue, setSortValue] = React.useState(
    `${searchParams.get('sort_by') ?? 'created_at'}:${searchParams.get('sort_order') ?? 'desc'}`,
  );
  const [page, setPage] = React.useState(Number(searchParams.get('page') ?? '1') || 1);
  const [exporting, setExporting] = React.useState(false);
  const [callTarget, setCallTarget] = React.useState<CceModalLeadTarget | null>(null);
  const [statusTarget, setStatusTarget] = React.useState<CceModalLeadTarget | null>(null);
  const [transferTarget, setTransferTarget] = React.useState<CceTransferTarget | null>(null);
  const [viewMode, setViewMode] = React.useState<'mine' | 'pool'>(
    searchParams.get('tab') === 'pool' ? 'pool' : 'mine',
  );
  const [claimingId, setClaimingId] = React.useState<number | null>(null);

  // Sync sidebar/link query param changes when already on this page
  const urlFollowup = searchParams.get('followup_due') ?? 'all';
  const urlSla = searchParams.get('sla') ?? 'all';
  const urlStatus = searchParams.get('status') ?? 'all';
  React.useEffect(() => {
    setFollowupDue(urlFollowup);
    setSla(urlSla);
    setStatus(urlStatus);
    setPage(1);
  }, [urlFollowup, urlSla, urlStatus]);

  // Debounce search
  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const [sortBy, sortOrder] = sortValue.split(':') as [string, string];

  const params: CceLeadsQueryParams = React.useMemo(
    () => ({
      search: search || undefined,
      status: status !== 'all' ? status : undefined,
      sla: sla !== 'all' ? sla : undefined,
      followup_due: followupDue !== 'all' ? followupDue : undefined,
      source: source !== 'all' ? source : undefined,
      project_id: projectId !== 'all' ? Number(projectId) : undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      sort_by: sortBy,
      sort_order: sortOrder,
      page,
      limit: 20,
    }),
    [search, status, sla, followupDue, source, projectId, dateFrom, dateTo, sortBy, sortOrder, page],
  );

  React.useEffect(() => {
    const next = new URLSearchParams();
    if (search) next.set('search', search);
    if (status !== 'all') next.set('status', status);
    if (sla !== 'all') next.set('sla', sla);
    if (followupDue !== 'all') next.set('followup_due', followupDue);
    if (source !== 'all') next.set('source', source);
    if (projectId !== 'all') next.set('project_id', projectId);
    if (dateFrom) next.set('date_from', dateFrom);
    if (dateTo) next.set('date_to', dateTo);
    if (sortBy !== 'created_at' || sortOrder !== 'desc') {
      next.set('sort_by', sortBy);
      next.set('sort_order', sortOrder);
    }
    if (page > 1) next.set('page', String(page));
    const qs = next.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
  }, [search, status, sla, followupDue, source, projectId, dateFrom, dateTo, sortBy, sortOrder, page, pathname, router]);

  const filtersQuery = useQuery({
    queryKey: ['cce-leads', 'filters'],
    queryFn: fetchCceLeadFilters,
    staleTime: 5 * 60 * 1000,
  });

  const leadsQuery = useQuery({
    queryKey: ['cce-leads', 'list', params],
    queryFn: () => fetchCceLeads(params),
    staleTime: 20 * 1000,
  });

  const poolQuery = useQuery({
    queryKey: ['cce-leads', 'pool', search, source, projectId, page],
    queryFn: () =>
      fetchCcePoolLeads({
        search: search || undefined,
        source: source !== 'all' ? source : undefined,
        project_id: projectId !== 'all' ? Number(projectId) : undefined,
        page,
        limit: 20,
      }),
    staleTime: 15 * 1000,
  });

  const handleClaimLead = async (leadId: number, leadCode: string) => {
    setClaimingId(leadId);
    try {
      const res = await claimCcePoolLead(leadId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['cce-leads'] }),
        queryClient.invalidateQueries({ queryKey: ['cce-dashboard'] }),
      ]);
      setViewMode('mine');
      feedbackModal.success({
        title: 'Lead Picked',
        description: res.message,
        badgeLabel: leadCode,
      });
    } catch (err) {
      await queryClient.invalidateQueries({ queryKey: ['cce-leads', 'pool'] });
      feedbackModal.error({
        title: 'Could Not Pick Lead',
        description:
          err instanceof Error ? err.message : 'This lead may already be picked by another executive.',
      });
    } finally {
      setClaimingId(null);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const fileName = await downloadCceLeadsExcel(params);
      feedbackModal.success({
        title: 'Export Complete',
        description: `Downloaded ${fileName}.`,
      });
    } catch {
      feedbackModal.error({
        title: 'Export Failed',
        description: 'Unable to export your leads right now. Please try again.',
        referenceCode: 'ERR_CCE_EXPORT',
      });
    } finally {
      setExporting(false);
    }
  };

  const resetFilters = () => {
    setSearchInput('');
    setSearch('');
    setStatus('all');
    setSla('all');
    setFollowupDue('all');
    setSource('all');
    setProjectId('all');
    setDateFrom('');
    setDateTo('');
    setSortValue('created_at:desc');
    setPage(1);
  };

  const filterOpts = filtersQuery.data;
  const listData = leadsQuery.data;
  const kpis = listData?.kpis;
  const pagination = listData?.pagination;
  const rows: CceLeadListItem[] = listData?.data ?? [];

  const statusDropdownOptions = [
    { value: 'all', label: 'All Statuses' },
    ...(filterOpts?.statuses ?? []),
  ];
  const slaDropdownOptions = [
    { value: 'all', label: 'All SLA' },
    ...(filterOpts?.sla_options ?? []),
  ];
  const followupDropdownOptions = [
    { value: 'all', label: 'All Follow-ups' },
    ...(filterOpts?.followup_options ?? []),
  ];
  const sourceDropdownOptions = [
    { value: 'all', label: 'All Sources' },
    ...(filterOpts?.sources ?? []),
  ];
  const projectDropdownOptions = [
    { value: 'all', label: 'All Projects' },
    ...(filterOpts?.projects ?? []).map((p) => ({ value: String(p.id), label: p.name })),
  ];

  return (
    <CrmShell
      workspaceTag="CC Exec"
      roleLabel="CC Executive"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId={
        followupDue === 'today'
          ? 'followups'
          : status === 'assigned'
            ? 'new-leads'
            : 'my-leads'
      }
      headerTitle={
        followupDue === 'today'
          ? "Today's Follow-ups"
          : status === 'assigned'
            ? 'First Call Queue'
            : 'My Leads'
      }
      headerBadge={
        pagination ? (
          <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
            {pagination.total} assigned
          </span>
        ) : null
      }
      headerActions={
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void leadsQuery.refetch()}
            disabled={leadsQuery.isFetching}
            className="h-9 gap-1.5 bg-card text-xs font-semibold"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', leadsQuery.isFetching && 'animate-spin')} />
            Refresh
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleExport()}
            disabled={exporting || (pagination?.total ?? 0) === 0}
            className="h-9 gap-1.5 bg-card text-xs font-semibold"
          >
            {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            Export Excel
          </Button>
        </div>
      }
    >
      {() => (
        <div className="space-y-6">
          {/* My Leads vs Lead Pool Switcher */}
          <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
            <Button
              type="button"
              variant={viewMode === 'mine' ? 'default' : 'outline'}
              size="sm"
              className="h-9 gap-2 text-xs font-semibold"
              onClick={() => { setViewMode('mine'); setPage(1); }}
            >
              My Leads
              <span className="rounded-full bg-background/20 px-2 py-0.5 text-[10px]">
                {kpis?.total ?? pagination?.total ?? 0}
              </span>
            </Button>
            <Button
              type="button"
              variant={viewMode === 'pool' ? 'default' : 'outline'}
              size="sm"
              className="h-9 gap-2 text-xs font-semibold"
              onClick={() => { setViewMode('pool'); setPage(1); }}
            >
              Fallback Pool (Unassigned)
              <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold">
                {poolQuery.data?.pagination.total ?? 0}
              </span>
            </Button>
          </div>

          {viewMode === 'pool' ? (
            <Card className="overflow-hidden border-border bg-card shadow-card">
              <CardContent className="p-0">
                {poolQuery.isLoading ? (
                  <div className="flex items-center justify-center p-10 text-xs text-muted-foreground">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading lead pool...
                  </div>
                ) : poolQuery.isError ? (
                  <div className="p-6">
                    <ErrorState onRetry={() => void poolQuery.refetch()} />
                  </div>
                ) : (poolQuery.data?.data ?? []).length === 0 ? (
                  <div className="p-8">
                    <EmptyState
                      title="Lead pool is empty"
                      description="New customer enquiries for your city will appear here for any executive to pick."
                    />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border bg-portal-surface-low/60 text-[11px] font-bold uppercase text-muted-foreground">
                        <tr>
                          <th className="whitespace-nowrap px-4 py-3">Lead ID</th>
                          <th className="whitespace-nowrap px-4 py-3">Customer</th>
                          <th className="whitespace-nowrap px-4 py-3">Project</th>
                          <th className="whitespace-nowrap px-4 py-3">Source</th>
                          <th className="whitespace-nowrap px-4 py-3">Added</th>
                          <th className="whitespace-nowrap px-4 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {(poolQuery.data?.data ?? []).map((pl) => (
                          <tr key={pl.id} className="hover:bg-portal-surface-low/40">
                            <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-primary">
                              {pl.lead_code}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <div className="font-medium text-foreground">{pl.customer.name}</div>
                              <div className="font-mono text-[11px] text-muted-foreground">{pl.customer.mobile}</div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">{pl.project?.name ?? '—'}</td>
                            <td className="whitespace-nowrap px-4 py-3">{pl.source_display}</td>
                            <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                              {formatRelativeTime(pl.created_at)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <Button
                                type="button"
                                size="sm"
                                disabled={claimingId === pl.id}
                                onClick={() => void handleClaimLead(pl.id, pl.lead_code)}
                                className="h-8 gap-1.5 px-3 text-xs"
                              >
                                {claimingId === pl.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : null}
                                Pick Lead
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
          <>
          {/* 6 KPI Mini Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Total Assigned', value: kpis?.total ?? 0, tone: 'text-foreground' },
              { label: 'New / First Call', value: kpis?.new_count ?? 0, tone: 'text-gold-bronze' },
              { label: 'Follow-up Due', value: kpis?.followup_due ?? 0, tone: 'text-gold-bronze' },
              { label: 'Overdue', value: kpis?.overdue ?? 0, tone: (kpis?.overdue ?? 0) > 0 ? 'text-destructive' : 'text-emerald-verified' },
              { label: 'SLA Breached', value: kpis?.sla_breached ?? 0, tone: (kpis?.sla_breached ?? 0) > 0 ? 'text-destructive' : 'text-emerald-verified' },
              { label: 'Interested', value: kpis?.interested ?? 0, tone: 'text-emerald-verified' },
            ].map((k) => (
              <Card key={k.label} className="border-border bg-card shadow-card">
                <CardContent className="p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {k.label}
                  </p>
                  <p className={cn('mt-1.5 text-2xl font-bold tabular-nums', k.tone)}>
                    {leadsQuery.isLoading ? '—' : k.value}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Filter Bar */}
          <Card className="border-border bg-card shadow-card">
            <CardContent className="space-y-3 p-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                <div className="relative lg:col-span-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search lead code, name, mobile..."
                    className="h-9 bg-background pl-8 text-xs"
                  />
                </div>
                <StaticDropdown
                  options={statusDropdownOptions}
                  value={status}
                  onChange={(v) => { if (typeof v === 'string') { setStatus(v); setPage(1); } }}
                  searchable={false}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
                <StaticDropdown
                  options={slaDropdownOptions}
                  value={sla}
                  onChange={(v) => { if (typeof v === 'string') { setSla(v); setPage(1); } }}
                  searchable={false}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
                <StaticDropdown
                  options={followupDropdownOptions}
                  value={followupDue}
                  onChange={(v) => { if (typeof v === 'string') { setFollowupDue(v); setPage(1); } }}
                  searchable={false}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
                <StaticDropdown
                  options={sourceDropdownOptions}
                  value={source}
                  onChange={(v) => { if (typeof v === 'string') { setSource(v); setPage(1); } }}
                  searchable={false}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="w-44">
                  <StaticDropdown
                    options={projectDropdownOptions}
                    value={projectId}
                    onChange={(v) => { if (typeof v === 'string') { setProjectId(v); setPage(1); } }}
                    searchable={false}
                    clearable={false}
                    className="h-9 bg-background text-xs"
                  />
                </div>
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
                  className="h-9 w-36 bg-background text-xs"
                  aria-label="Date from"
                />
                <span className="text-xs text-muted-foreground">to</span>
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
                  className="h-9 w-36 bg-background text-xs"
                  aria-label="Date to"
                />
                <div className="w-48">
                  <StaticDropdown
                    options={SORT_OPTIONS}
                    value={sortValue}
                    onChange={(v) => { if (typeof v === 'string') { setSortValue(v); setPage(1); } }}
                    searchable={false}
                    clearable={false}
                    className="h-9 bg-background text-xs"
                  />
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={resetFilters} className="h-9 text-xs">
                  Clear Filters
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Leads Table */}
          <Card className="border-border bg-card shadow-card">
            <CardContent className="p-0">
              {leadsQuery.isLoading ? (
                <div className="space-y-3 p-6">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-10 animate-pulse rounded bg-portal-surface-low" />
                  ))}
                </div>
              ) : leadsQuery.isError ? (
                <div className="p-6">
                  <ErrorState
                    title="Unable to load your leads"
                    description="Something went wrong while fetching your assigned leads."
                    onRetry={() => void leadsQuery.refetch()}
                  />
                </div>
              ) : rows.length === 0 ? (
                <div className="p-8">
                  <EmptyState
                    title="No leads found"
                    description="No assigned leads match the current filters."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[820px] text-left text-xs">
                    <thead className="border-b border-border bg-portal-surface-low/60 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3">Lead</th>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Project</th>
                        <th className="px-4 py-3">Source</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">SLA</th>
                        <th className="px-4 py-3">Next Follow-up</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {rows.map((lead) => (
                        <tr
                          key={lead.id}
                          onClick={() => router.push(`/crm/cc-executive/leads/${lead.id}`)}
                          className="cursor-pointer transition-colors hover:bg-portal-surface-low/50"
                        >
                          <td className="px-4 py-3">
                            <Link
                              href={`/crm/cc-executive/leads/${lead.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="font-mono font-semibold text-primary hover:underline"
                            >
                              {lead.lead_code}
                            </Link>
                            <p className="text-[11px] text-muted-foreground">
                              {formatRelativeTime(lead.created_at)}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-foreground">{lead.customer.name}</p>
                            <p className="font-mono text-[11px] text-muted-foreground">{lead.customer.mobile}</p>
                          </td>
                          <td className="px-4 py-3 text-foreground">
                            {lead.project?.name ?? '—'}
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-md bg-portal-surface-low px-2 py-0.5 text-[11px] font-medium text-foreground">
                              {lead.source_display}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={lead.status} display={lead.status_display} />
                          </td>
                          <td className="px-4 py-3">
                            <SlaBadge status={lead.sla.status} />
                          </td>
                          <td className="px-4 py-3">
                            {lead.next_followup_at ? (
                              <div>
                                <p
                                  className={cn(
                                    'font-medium',
                                    lead.followup_due === 'overdue'
                                      ? 'text-destructive'
                                      : lead.followup_due === 'today'
                                        ? 'text-gold-bronze'
                                        : 'text-foreground',
                                  )}
                                >
                                  {formatIstTimestamp(lead.next_followup_at)}
                                </p>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                onClick={() =>
                                  setCallTarget({
                                    id: lead.id,
                                    lead_code: lead.lead_code,
                                    customer_name: lead.customer.name,
                                    customer_mobile: lead.customer.mobile,
                                    project_name: lead.project?.name ?? null,
                                    current_status: lead.status,
                                  })
                                }
                                className="h-7 gap-1 px-2.5 text-[11px]"
                              >
                                <Phone className="h-3 w-3" />
                                Call
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setStatusTarget({
                                    id: lead.id,
                                    lead_code: lead.lead_code,
                                    customer_name: lead.customer.name,
                                    customer_mobile: lead.customer.mobile,
                                    project_name: lead.project?.name ?? null,
                                    current_status: lead.status,
                                  })
                                }
                                className="h-7 gap-1 px-2.5 text-[11px]"
                              >
                                <Tag className="h-3 w-3" />
                                Status
                              </Button>
                              {lead.project?.billing_model === 'lead_sale' ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    const priceLabel = lead.project?.lead_price
                                      ? `₹${Math.round(lead.project.lead_price).toLocaleString('en-IN')}`
                                      : 'the configured lead price';
                                    feedbackModal.warning({
                                      title: 'Send Qualified Lead to Builder?',
                                      description: `This will transfer ${lead.lead_code} directly to the Builder for "${lead.project?.name ?? 'this project'}" and record a postpaid charge of ${priceLabel}. This action cannot be undone.`,
                                      primaryLabel: 'Send to Builder',
                                      secondaryLabel: 'Cancel',
                                      onPrimary: async () => {
                                        try {
                                          const res = await transferCceLeadToBuilder(lead.id);
                                          void queryClient.invalidateQueries({ queryKey: ['cce-leads'] });
                                          feedbackModal.success({
                                            title: 'Sent to Builder',
                                            description: res.message,
                                          });
                                        } catch (err) {
                                          feedbackModal.error({
                                            title: 'Transfer Failed',
                                            description: err instanceof Error ? err.message : 'Unable to send lead to builder.',
                                          });
                                        }
                                      },
                                    });
                                  }}
                                  className="h-7 gap-1 border-emerald-500/30 bg-emerald-500/5 px-2.5 text-[11px] text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
                                >
                                  <Send className="h-3 w-3" />
                                  Send to Builder
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setTransferTarget({
                                      id: lead.id,
                                      lead_code: lead.lead_code,
                                      customer_name: lead.customer.name,
                                    })
                                  }
                                  className="h-7 gap-1 px-2.5 text-[11px]"
                                >
                                  <Send className="h-3 w-3" />
                                  Transfer
                                </Button>
                              )}
                              <Button
                                asChild
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 gap-1 px-2 text-[11px]"
                              >
                                <Link href={`/crm/cc-executive/leads/${lead.id}`}>
                                  <Eye className="h-3 w-3" />
                                  View
                                </Link>
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pagination */}
              {pagination && pagination.total > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground">
                  <span>
                    Page <strong className="text-foreground">{pagination.current_page}</strong> of{' '}
                    <strong className="text-foreground">{pagination.total_pages}</strong> ({pagination.total} total)
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="h-8 gap-1 text-xs"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> Prev
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page >= pagination.total_pages}
                      onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))}
                      className="h-8 gap-1 text-xs"
                    >
                      Next <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>
          </>
          )}

          <CceCallModal
            lead={callTarget}
            onClose={() => setCallTarget(null)}
            onSuccess={async () => {
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['cce-leads'] }),
                queryClient.invalidateQueries({ queryKey: ['cce-dash'] }),
              ]);
            }}
          />
          <CceStatusModal
            lead={statusTarget}
            onClose={() => setStatusTarget(null)}
            onSuccess={async () => {
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['cce-leads'] }),
                queryClient.invalidateQueries({ queryKey: ['cce-dash'] }),
              ]);
            }}
          />
          <CceTransferToSalesModal
            lead={transferTarget}
            onOpenChange={(open) => {
              if (!open) setTransferTarget(null);
            }}
            onSuccess={async () => {
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['cce-leads'] }),
                queryClient.invalidateQueries({ queryKey: ['cce-dash'] }),
              ]);
            }}
          />
        </div>
      )}
    </CrmShell>
  );
}
