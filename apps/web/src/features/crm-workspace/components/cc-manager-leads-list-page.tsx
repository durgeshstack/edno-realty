'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Download,
  Eye,
  LayoutDashboard,
  ListChecks,
  Loader2,
  RefreshCw,
  User,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { Pagination } from '@/components/common/pagination';
import { SearchInput } from '@/components/common/search-input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { cn } from '@/lib/utils';
import {
  downloadCcmLeadsExcel,
  fetchCcmLeadFilters,
  fetchCcmLeads,
  fetchCcmTeamExecutives,
  type CcmLeadFollowupDue,
  type CcmLeadListItem,
  type CcmLeadSlaStatus,
} from '../api/cc-manager-leads.api';
import { formatRelativeTime } from '../utils/cc-manager-dashboard.utils';
import { getLeadStatusBadgeClass } from '../utils/crm-constants';
import {
  CcmAssignReassignModal,
  CcmBulkAssignModal,
  type CcmModalLeadSummary,
} from './cc-manager-lead-modals';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = ['call_center_manager'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/call-center-manager' },
  { id: 'leads', label: 'Leads Queue', icon: ListChecks, href: '/crm/cc-manager/leads' },
  { id: 'team', label: 'Team Management', icon: Users, href: '/crm/cc-manager/team' },
  { id: 'reports', label: 'Reports Center', icon: BarChart3, href: '/crm/cc-manager/reports' },
  { id: 'account', label: 'My Account', icon: User, href: '/crm/cc-manager/account' },
];

const ASSIGNMENT_OPTIONS = [
  { value: 'all', label: 'All Assignments' },
  { value: 'unassigned', label: 'Unassigned' },
  { value: 'assigned_to_team', label: 'Assigned to Team' },
  { value: 'transferred', label: 'Transferred to Sales' },
];

const SORT_OPTIONS = [
  { value: 'created_at:desc', label: 'Newest First' },
  { value: 'action_deadline:asc', label: 'SLA Deadline' },
  { value: 'next_followup_at:asc', label: 'Follow-up Due' },
  { value: 'status:asc', label: 'Status' },
];

function toSummary(item: CcmLeadListItem): CcmModalLeadSummary {
  return {
    id: item.id,
    lead_code: item.lead_code,
    customer_name: item.customer.name,
    project_name: item.project?.name ?? null,
    status: item.status,
    status_display: item.status_display,
    assigned_to_id: item.assigned_to?.id ?? null,
    assigned_to_name: item.assigned_to?.name ?? null,
  };
}

function SlaBadge({ status }: { status: CcmLeadSlaStatus }) {
  if (status === 'breached') {
    return (
      <span className="inline-flex rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-bold text-destructive">
        Breached
      </span>
    );
  }
  if (status === 'at_risk') {
    return (
      <span className="inline-flex rounded-full bg-gold-tint px-2 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
        At Risk
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full bg-emerald-tint px-2 py-0.5 text-[11px] font-bold text-emerald-tint-foreground">
      On Track
    </span>
  );
}

function FollowupBadge({ due, iso }: { due: CcmLeadFollowupDue; iso: string | null }) {
  if (due === 'none' || !iso) return <span className="text-xs text-muted-foreground">—</span>;
  const cls =
    due === 'overdue'
      ? 'text-destructive font-bold'
      : due === 'today'
        ? 'text-gold-bronze font-semibold'
        : 'text-foreground';
  return (
    <span className={cn('text-xs capitalize', cls)} title={iso}>
      {due}
    </span>
  );
}

export function CcManagerLeadsListPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  // Support both CCM-02 params and CCM-01 drill-down alias params
  const initialSla =
    searchParams.get('sla') ??
    (searchParams.get('sla_breached') === 'true'
      ? 'breached'
      : searchParams.get('at_risk') === 'true'
        ? 'at_risk'
        : 'all');
  const initialFollowup =
    searchParams.get('followup_due') ??
    (searchParams.get('overdue_followups') === 'true'
      ? 'overdue'
      : searchParams.get('followup') === 'today'
        ? 'today'
        : searchParams.get('followup') === 'tomorrow'
          ? 'tomorrow'
          : searchParams.get('followup') === 'week'
            ? 'upcoming'
            : 'all');
  const rawStatus = searchParams.get('status') ?? 'all';
  const initialAssignment =
    searchParams.get('assignment') ?? (rawStatus === 'unassigned' ? 'unassigned' : 'all');

  const [search, setSearch] = React.useState(searchParams.get('search') ?? '');
  const [status, setStatus] = React.useState(rawStatus === 'unassigned' ? 'all' : rawStatus);
  const [assignment, setAssignment] = React.useState(initialAssignment);
  const [assignedTo, setAssignedTo] = React.useState<number | null>(
    searchParams.get('assigned_to') ? Number(searchParams.get('assigned_to')) : null,
  );
  const [sla, setSla] = React.useState(initialSla);
  const [followupDue, setFollowupDue] = React.useState(initialFollowup);
  const [source, setSource] = React.useState(searchParams.get('source') ?? 'all');
  const [projectId, setProjectId] = React.useState<number | null>(
    searchParams.get('project_id') ? Number(searchParams.get('project_id')) : null,
  );
  const [dateFrom, setDateFrom] = React.useState(searchParams.get('from') ?? searchParams.get('date_from') ?? '');
  const [dateTo, setDateTo] = React.useState(searchParams.get('to') ?? searchParams.get('date_to') ?? '');
  const [sortValue, setSortValue] = React.useState('created_at:desc');
  const [page, setPage] = React.useState(1);

  const [selectedIds, setSelectedIds] = React.useState<number[]>([]);
  const [actionLead, setActionLead] = React.useState<{ lead: CcmModalLeadSummary; mode: 'assign' | 'reassign' } | null>(null);
  const [bulkOpen, setBulkOpen] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);

  const [sortBy, sortOrder] = sortValue.split(':') as [string, string];

  const queryParams = React.useMemo(
    () => ({
      search: search.trim() || undefined,
      status,
      assignment,
      assigned_to: assignedTo ?? undefined,
      sla,
      followup_due: followupDue,
      source,
      project_id: projectId ?? undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      page,
      limit: 20,
      sort_by: sortBy,
      sort_order: sortOrder,
    }),
    [assignedTo, assignment, dateFrom, dateTo, followupDue, page, projectId, search, sla, sortBy, sortOrder, source, status],
  );

  const listQuery = useQuery({
    queryKey: ['ccm-leads', 'list', queryParams],
    queryFn: () => fetchCcmLeads(queryParams),
    staleTime: 20 * 1000,
  });

  const filtersQuery = useQuery({
    queryKey: ['ccm-leads', 'filters'],
    queryFn: fetchCcmLeadFilters,
    staleTime: 5 * 60 * 1000,
  });

  const executivesQuery = useQuery({
    queryKey: ['ccm-leads', 'team-executives'],
    queryFn: fetchCcmTeamExecutives,
    staleTime: 60 * 1000,
  });

  const leads = React.useMemo(() => listQuery.data?.data ?? [], [listQuery.data]);
  const executives = React.useMemo(() => executivesQuery.data?.executives ?? [], [executivesQuery.data]);
  const unassignedOnPage = React.useMemo(() => leads.filter((l) => !l.assigned_to), [leads]);
  const selectedSummaries = React.useMemo(
    () => leads.filter((l) => selectedIds.includes(l.id) && !l.assigned_to).map(toSummary),
    [leads, selectedIds],
  );

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 50 ? [...prev, id] : prev,
    );
  };

  const toggleSelectAllUnassigned = () => {
    const ids = unassignedOnPage.map((l) => l.id);
    const allSelected = ids.length > 0 && ids.every((id) => selectedIds.includes(id));
    setSelectedIds(allSelected ? [] : ids.slice(0, 50));
  };

  const clearFilters = () => {
    setSearch('');
    setStatus('all');
    setAssignment('all');
    setAssignedTo(null);
    setSla('all');
    setFollowupDue('all');
    setSource('all');
    setProjectId(null);
    setDateFrom('');
    setDateTo('');
    setPage(1);
    setSelectedIds([]);
    router.replace(pathname, { scroll: false });
  };

  const invalidateAll = async () => {
    setSelectedIds([]);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['ccm-leads'] }),
      queryClient.invalidateQueries({ queryKey: ['ccm-dash'] }),
    ]);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const fileName = await downloadCcmLeadsExcel(queryParams);
      feedbackModal.success({
        title: 'Export Complete',
        description: `Downloaded ${fileName} with current filters applied.`,
        badgeLabel: 'Excel (.xlsx)',
      });
    } catch {
      feedbackModal.error({
        title: 'Export Failed',
        description: 'Could not export leads right now. Please try again.',
        referenceCode: 'ERR_CCM_EXPORT',
      });
    } finally {
      setExporting(false);
    }
  };

  const kpis = listQuery.data?.kpis;
  const pagination = listQuery.data?.pagination;
  const filterOpts = filtersQuery.data;

  return (
    <CrmShell
      workspaceTag="CC Mgr"
      roleLabel="CC Manager"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="leads"
      headerTitle="Leads · Call Center Queue"
      headerBadge={
        <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
          CCM-02 Queue Management
        </span>
      }
      headerActions={
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void listQuery.refetch()}
            disabled={listQuery.isFetching}
            className="h-9 gap-1.5 bg-card text-xs font-semibold"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', listQuery.isFetching && 'animate-spin')} />
            Refresh
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleExport()}
            disabled={exporting}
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
          {/* KPI Mini Cards */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Total', value: kpis?.total ?? 0, tone: 'text-foreground' },
              { label: 'Unassigned', value: kpis?.unassigned ?? 0, tone: 'text-gold-bronze' },
              { label: 'Assigned', value: kpis?.assigned ?? 0, tone: 'text-foreground' },
              { label: 'SLA Breached', value: kpis?.sla_breached ?? 0, tone: (kpis?.sla_breached ?? 0) > 0 ? 'text-destructive' : 'text-emerald-verified' },
              { label: 'Overdue F/U', value: kpis?.overdue_followups ?? 0, tone: (kpis?.overdue_followups ?? 0) > 0 ? 'text-destructive' : 'text-emerald-verified' },
              { label: 'Upcoming F/U', value: kpis?.upcoming_followups ?? 0, tone: 'text-emerald-verified' },
            ].map((card) => (
              <Card key={card.label} className="border-border bg-card shadow-card">
                <CardContent className="p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {card.label}
                  </p>
                  <p className={cn('mt-1 text-2xl font-bold tabular-nums', card.tone)}>{card.value}</p>
                </CardContent>
              </Card>
            ))}
          </section>

          {/* Filter Bar */}
          <Card className="border-border bg-card shadow-card">
            <CardContent className="space-y-3 p-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                <SearchInput
                  value={search}
                  onChange={(val) => {
                    setSearch(val);
                    setPage(1);
                  }}
                  placeholder="Search code, name, mobile..."
                />
                <StaticDropdown
                  options={[{ value: 'all', label: 'All Statuses' }, ...(filterOpts?.statuses ?? [])]}
                  value={status}
                  onChange={(v) => { if (typeof v === 'string') { setStatus(v); setPage(1); } }}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
                <StaticDropdown
                  options={ASSIGNMENT_OPTIONS}
                  value={assignment}
                  onChange={(v) => { if (typeof v === 'string') { setAssignment(v); setPage(1); setSelectedIds([]); } }}
                  clearable={false}
                  searchable={false}
                  className="h-9 bg-background text-xs"
                />
                <StaticDropdown
                  options={[
                    { value: 0, label: 'All Executives' },
                    ...executives.map((ex) => ({ value: ex.id, label: `${ex.name} (${ex.active_leads}/${ex.max_capacity})` })),
                  ]}
                  value={assignedTo ?? 0}
                  onChange={(v) => { setAssignedTo(typeof v === 'number' && v > 0 ? v : null); setPage(1); }}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
                <StaticDropdown
                  options={[{ value: 'all', label: 'All SLA' }, ...(filterOpts?.sla_options ?? [])]}
                  value={sla}
                  onChange={(v) => { if (typeof v === 'string') { setSla(v); setPage(1); } }}
                  clearable={false}
                  searchable={false}
                  className="h-9 bg-background text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="w-40">
                  <StaticDropdown
                    options={[{ value: 'all', label: 'All Follow-ups' }, ...(filterOpts?.followup_options ?? [])]}
                    value={followupDue}
                    onChange={(v) => { if (typeof v === 'string') { setFollowupDue(v); setPage(1); } }}
                    clearable={false}
                    searchable={false}
                    className="h-9 bg-background text-xs"
                  />
                </div>
                <div className="w-40">
                  <StaticDropdown
                    options={[{ value: 'all', label: 'All Sources' }, ...(filterOpts?.sources ?? [])]}
                    value={source}
                    onChange={(v) => { if (typeof v === 'string') { setSource(v); setPage(1); } }}
                    clearable={false}
                    searchable={false}
                    className="h-9 bg-background text-xs"
                  />
                </div>
                <div className="w-44">
                  <StaticDropdown
                    options={[
                      { value: 0, label: 'All Projects' },
                      ...(filterOpts?.projects ?? []).map((p) => ({ value: p.id, label: p.name })),
                    ]}
                    value={projectId ?? 0}
                    onChange={(v) => { setProjectId(typeof v === 'number' && v > 0 ? v : null); setPage(1); }}
                    clearable={false}
                    className="h-9 bg-background text-xs"
                  />
                </div>
                <Input
                  type="date"
                  aria-label="Date from"
                  value={dateFrom}
                  onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
                  className="h-9 w-36 bg-background text-xs"
                />
                <Input
                  type="date"
                  aria-label="Date to"
                  value={dateTo}
                  onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
                  className="h-9 w-36 bg-background text-xs"
                />
                <div className="w-40">
                  <StaticDropdown
                    options={SORT_OPTIONS}
                    value={sortValue}
                    onChange={(v) => { if (typeof v === 'string') { setSortValue(v); setPage(1); } }}
                    clearable={false}
                    searchable={false}
                    className="h-9 bg-background text-xs"
                  />
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={clearFilters} className="h-9 text-xs">
                  Clear Filters
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Bulk Action Bar */}
          {selectedSummaries.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold bg-gold-tint/50 px-4 py-2.5 text-xs">
              <span className="font-semibold text-gold-tint-foreground">
                {selectedSummaries.length} unassigned lead(s) selected
              </span>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setSelectedIds([])} className="h-8 bg-card text-xs">
                  Clear
                </Button>
                <Button type="button" size="sm" onClick={() => setBulkOpen(true)} className="h-8 text-xs">
                  Bulk Assign
                </Button>
              </div>
            </div>
          ) : null}

          {/* Table */}
          <Card className="border-border bg-card shadow-card">
            <CardContent className="p-0">
              {listQuery.isLoading ? (
                <div className="p-6">
                  <LoadingState label="Loading call center leads..." />
                </div>
              ) : listQuery.isError ? (
                <div className="p-6">
                  <ErrorState onRetry={() => void listQuery.refetch()} />
                </div>
              ) : leads.length === 0 ? (
                <div className="p-8">
                  <EmptyState
                    title={
                      assignment === 'unassigned'
                        ? 'All leads assigned!'
                        : (kpis?.total ?? 0) === 0
                          ? 'No leads in your call center queue yet.'
                          : 'No leads found matching filters'
                    }
                    description="Try clearing or adjusting your filter criteria."
                    action={
                      <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                        Clear Filters
                      </Button>
                    }
                  />
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-border bg-portal-surface-low">
                          <th className="w-10 px-4 py-3">
                            <input
                              type="checkbox"
                              aria-label="Select all unassigned leads"
                              disabled={unassignedOnPage.length === 0}
                              checked={
                                unassignedOnPage.length > 0 &&
                                unassignedOnPage.every((l) => selectedIds.includes(l.id))
                              }
                              onChange={toggleSelectAllUnassigned}
                              className="h-4 w-4 rounded border-border accent-gold"
                            />
                          </th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Lead Code</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Customer</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Project</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Source</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Status</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Assigned To</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">SLA</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">F/U Due</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Created</th>
                          <th className="px-4 py-3 text-right text-[11px] font-bold uppercase text-muted-foreground">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border text-sm">
                        {leads.map((lead) => {
                          const canCheck = !lead.assigned_to && lead.assignment_queue === 'call_center';
                          return (
                            <tr key={lead.id} className="transition-colors hover:bg-portal-surface-low/60">
                              <td className="px-4 py-3">
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${lead.lead_code}`}
                                  disabled={!canCheck}
                                  checked={selectedIds.includes(lead.id)}
                                  onChange={() => toggleSelect(lead.id)}
                                  className="h-4 w-4 rounded border-border accent-gold disabled:opacity-30"
                                />
                              </td>
                              <td className="px-3 py-3">
                                <Link
                                  href={`/crm/cc-manager/leads/${lead.id}`}
                                  className="font-mono text-xs font-bold text-gold-bronze hover:underline"
                                >
                                  {lead.lead_code}
                                </Link>
                              </td>
                              <td className="px-3 py-3">
                                <p className="font-medium text-foreground">{lead.customer.name}</p>
                                <p className="font-mono text-[11px] text-muted-foreground">{lead.customer.mobile}</p>
                              </td>
                              <td className="px-3 py-3 text-xs text-foreground">{lead.project?.name ?? '—'}</td>
                              <td className="px-3 py-3 text-xs capitalize text-muted-foreground">
                                {lead.source.replace(/_/g, ' ')}
                              </td>
                              <td className="px-3 py-3">
                                <span
                                  className={cn(
                                    'inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold',
                                    getLeadStatusBadgeClass(lead.status),
                                  )}
                                >
                                  {lead.status_display}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-xs font-medium text-foreground">
                                {lead.assigned_to ? (
                                  lead.assigned_to.name
                                ) : (
                                  <span className="font-semibold text-gold-bronze">Unassigned</span>
                                )}
                              </td>
                              <td className="px-3 py-3">
                                <SlaBadge status={lead.sla.status} />
                              </td>
                              <td className="px-3 py-3">
                                <FollowupBadge due={lead.followup_due} iso={lead.next_followup_at} />
                              </td>
                              <td className="px-3 py-3 font-mono text-[11px] text-muted-foreground">
                                {formatRelativeTime(lead.created_at)}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-xs">
                                    <Link href={`/crm/cc-manager/leads/${lead.id}`} aria-label={`View ${lead.lead_code}`}>
                                      <Eye className="h-3.5 w-3.5" />
                                    </Link>
                                  </Button>
                                  {lead.assignment_queue === 'call_center' ? (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() =>
                                        setActionLead({
                                          lead: toSummary(lead),
                                          mode: lead.assigned_to ? 'reassign' : 'assign',
                                        })
                                      }
                                      className="h-7 px-2.5 text-xs hover:border-gold"
                                    >
                                      {lead.assigned_to ? 'Reassign' : 'Assign'}
                                    </Button>
                                  ) : null}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {pagination ? (
                    <div className="border-t border-border p-4">
                      <Pagination
                        page={pagination.current_page}
                        totalPages={pagination.total_pages}
                        total={pagination.total}
                        onPageChange={(p) => {
                          setPage(p);
                          setSelectedIds([]);
                        }}
                      />
                    </div>
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>

          <CcmAssignReassignModal
            lead={actionLead?.lead ?? null}
            mode={actionLead?.mode ?? 'assign'}
            executives={executives}
            onClose={() => setActionLead(null)}
            onSuccess={invalidateAll}
          />
          <CcmBulkAssignModal
            open={bulkOpen}
            leads={selectedSummaries}
            executives={executives}
            onClose={() => setBulkOpen(false)}
            onSuccess={invalidateAll}
          />
        </div>
      )}
    </CrmShell>
  );
}
