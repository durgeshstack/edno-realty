'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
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
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { Pagination } from '@/components/common/pagination';
import { SearchInput } from '@/components/common/search-input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { cn } from '@/lib/utils';
import {
  downloadCcmTeamExcel,
  fetchCcmTeam,
  fetchCcmTeamSummary,
} from '../api/cc-manager-team.api';
import {
  formatRelativeTime,
  getCapacityBarClass,
  getCapacityTextClass,
} from '../utils/cc-manager-dashboard.utils';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = ['call_center_manager'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/call-center-manager' },
  { id: 'leads', label: 'Leads Queue', icon: ListChecks, href: '/crm/cc-manager/leads' },
  { id: 'team', label: 'Team Management', icon: Users, href: '/crm/cc-manager/team' },
  { id: 'reports', label: 'Reports Center', icon: BarChart3, href: '/crm/cc-manager/reports' },
  { id: 'account', label: 'My Account', icon: User, href: '/crm/cc-manager/account' },
];

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'suspended', label: 'Suspended' },
];

const SORT_OPTIONS = [
  { value: 'name:asc', label: 'Name (A-Z)' },
  { value: 'active_leads:desc', label: 'Active Leads (High-Low)' },
  { value: 'conversions:desc', label: 'Conversions (High-Low)' },
  { value: 'sla_breaches:asc', label: 'SLA Breaches (Low-High)' },
];

export function CcManagerTeamListPage() {
  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [sortValue, setSortValue] = React.useState('name:asc');
  const [page, setPage] = React.useState(1);
  const [exporting, setExporting] = React.useState(false);

  const [sortBy, sortOrder] = sortValue.split(':') as [string, string];
  const queryParams = React.useMemo(
    () => ({
      search: search.trim() || undefined,
      status,
      sort_by: sortBy,
      sort_order: sortOrder,
      page,
      limit: 20,
    }),
    [page, search, sortBy, sortOrder, status],
  );

  const listQuery = useQuery({
    queryKey: ['ccm-team', 'list', queryParams],
    queryFn: () => fetchCcmTeam(queryParams),
    staleTime: 30 * 1000,
  });
  const summaryQuery = useQuery({
    queryKey: ['ccm-team', 'summary'],
    queryFn: () => fetchCcmTeamSummary(),
    staleTime: 60 * 1000,
  });

  const handleExport = async () => {
    setExporting(true);
    try {
      const fileName = await downloadCcmTeamExcel(queryParams);
      feedbackModal.success({
        title: 'Export Complete',
        description: `Downloaded ${fileName} successfully.`,
        badgeLabel: 'Excel (.xlsx)',
      });
    } catch {
      feedbackModal.error({
        title: 'Export Failed',
        description: 'Could not export team performance report.',
        referenceCode: 'ERR_CCM_TEAM_EXPORT',
      });
    } finally {
      setExporting(false);
    }
  };

  const summary = summaryQuery.data;
  const rows = listQuery.data?.data ?? [];
  const pagination = listQuery.data?.pagination;
  const avgActive =
    summary && summary.active_executives > 0
      ? Math.round(summary.total_active_leads / summary.active_executives)
      : 0;
  const maxCap =
    summary && summary.active_executives > 0
      ? Math.round(summary.total_capacity / summary.active_executives)
      : 50;

  return (
    <CrmShell
      workspaceTag="CC Mgr"
      roleLabel="CC Manager"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="team"
      headerTitle="Team Management"
      headerBadge={
        <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
          {summary?.team_size ?? 0} CC Executives (View-Only)
        </span>
      }
      headerActions={
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void listQuery.refetch();
              void summaryQuery.refetch();
            }}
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
          {/* KPI Cards */}
          <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Card className="border-border bg-card shadow-card">
              <CardContent className="p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Total Team
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                  {summary?.team_size ?? 0}
                </p>
              </CardContent>
            </Card>
            <Card className="border-border bg-card shadow-card">
              <CardContent className="p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Active
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-verified">
                  {summary?.active_executives ?? 0}
                </p>
              </CardContent>
            </Card>
            <Card className="border-border bg-card shadow-card">
              <CardContent className="p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Total Active Leads
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                  {summary?.total_active_leads ?? 0}
                </p>
              </CardContent>
            </Card>
            <Card className="border-border bg-card shadow-card">
              <CardContent className="p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Avg Capacity
                </p>
                <p
                  className={cn(
                    'mt-1 text-2xl font-bold tabular-nums',
                    getCapacityTextClass(summary?.team_capacity_percent ?? 0),
                  )}
                >
                  {avgActive}/{maxCap}{' '}
                  <span className="text-sm font-semibold">
                    ({summary?.team_capacity_percent ?? 0}%)
                  </span>
                </p>
              </CardContent>
            </Card>
          </section>

          {/* Filters */}
          <Card className="border-border bg-card shadow-card">
            <CardContent className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-[220px] flex-1">
                <SearchInput
                  value={search}
                  onChange={(v) => {
                    setSearch(v);
                    setPage(1);
                  }}
                  placeholder="Search name, employee code, email..."
                />
              </div>
              <div className="w-40">
                <StaticDropdown
                  options={STATUS_OPTIONS}
                  value={status}
                  onChange={(v) => {
                    if (typeof v === 'string') {
                      setStatus(v);
                      setPage(1);
                    }
                  }}
                  searchable={false}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
              </div>
              <div className="w-52">
                <StaticDropdown
                  options={SORT_OPTIONS}
                  value={sortValue}
                  onChange={(v) => {
                    if (typeof v === 'string') {
                      setSortValue(v);
                      setPage(1);
                    }
                  }}
                  searchable={false}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
              </div>
            </CardContent>
          </Card>

          {/* Table */}
          <Card className="border-border bg-card shadow-card">
            <CardContent className="p-0">
              {listQuery.isLoading ? (
                <div className="p-6">
                  <LoadingState label="Loading team members..." />
                </div>
              ) : listQuery.isError ? (
                <div className="p-6">
                  <ErrorState onRetry={() => void listQuery.refetch()} />
                </div>
              ) : rows.length === 0 ? (
                <div className="p-8">
                  <EmptyState
                    title="No team members assigned. Contact City Admin."
                    description="City Admin assigns Call Center Executives under your manager account."
                  />
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left tabular-nums">
                      <thead>
                        <tr className="border-b border-border bg-portal-surface-low">
                          <th className="px-4 py-3 text-[11px] font-bold uppercase text-muted-foreground">Code</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Name</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Status</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Active Leads</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Assigned</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Contacted</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Converted</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">SLA Br.</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Last Login</th>
                          <th className="px-4 py-3 text-right text-[11px] font-bold uppercase text-muted-foreground">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border text-sm">
                        {rows.map((ex) => (
                          <tr key={ex.id} className="transition-colors hover:bg-portal-surface-low/60">
                            <td className="px-4 py-3 font-mono text-xs font-bold text-gold-bronze">
                              {ex.employee_code}
                            </td>
                            <td className="px-3 py-3">
                              <Link
                                href={`/crm/cc-manager/team/${ex.id}`}
                                className="font-semibold text-foreground hover:text-gold-bronze"
                              >
                                {ex.name}
                              </Link>
                              <p className="text-[11px] text-muted-foreground">{ex.email}</p>
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={cn(
                                  'inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold capitalize',
                                  ex.status === 'active'
                                    ? 'bg-emerald-tint text-emerald-tint-foreground'
                                    : 'bg-destructive/10 text-destructive',
                                )}
                              >
                                {ex.status}
                              </span>
                            </td>
                            <td className="px-3 py-3">
                              <div className="w-28 space-y-1">
                                <span
                                  className={cn(
                                    'font-mono text-xs font-semibold',
                                    getCapacityTextClass(ex.capacity_percent),
                                  )}
                                >
                                  {ex.active_leads}/{ex.max_capacity} ({ex.capacity_percent}%)
                                </span>
                                <div className="h-1.5 overflow-hidden rounded-full bg-portal-surface-low">
                                  <div
                                    className={cn('h-full rounded-full', getCapacityBarClass(ex.capacity_percent))}
                                    style={{ width: `${Math.max(ex.active_leads > 0 ? 5 : 0, ex.capacity_percent)}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3">{ex.leads_assigned_period}</td>
                            <td className="px-3 py-3">{ex.contacted_period}</td>
                            <td className="px-3 py-3 font-semibold text-emerald-verified">
                              {ex.converted_period}
                            </td>
                            <td
                              className={cn(
                                'px-3 py-3 font-mono text-xs font-bold',
                                ex.sla_breached_period > 0 ? 'text-destructive' : 'text-emerald-verified',
                              )}
                            >
                              {ex.sla_breached_period}
                            </td>
                            <td className="px-3 py-3 font-mono text-[11px] text-muted-foreground">
                              {ex.last_login_at ? formatRelativeTime(ex.last_login_at) : 'Never'}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Button asChild variant="outline" size="sm" className="h-7 gap-1 px-2.5 text-xs hover:border-gold">
                                <Link href={`/crm/cc-manager/team/${ex.id}`}>
                                  <Eye className="h-3.5 w-3.5" /> View
                                </Link>
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {pagination ? (
                    <div className="border-t border-border p-4">
                      <Pagination
                        page={pagination.current_page}
                        totalPages={pagination.total_pages}
                        total={pagination.total}
                        onPageChange={setPage}
                      />
                    </div>
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </CrmShell>
  );
}
