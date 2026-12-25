'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, LayoutDashboard, ListChecks, Users } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { Pagination } from '@/components/common/pagination';
import { SearchInput } from '@/components/common/search-input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { cn } from '@/lib/utils';
import {
  fetchCcmExecutiveDetail,
  fetchCcmExecutiveFollowups,
} from '../api/cc-manager-team.api';
import { formatIstTimestamp } from '../utils/cc-manager-dashboard.utils';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = ['call_center_manager'] as const;
const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/call-center-manager' },
  { id: 'leads', label: 'Leads Queue', icon: ListChecks, href: '/crm/cc-manager/leads' },
  { id: 'team', label: 'Team Management', icon: Users, href: '/crm/cc-manager/team' },
];

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Follow-ups' },
  { value: 'completed', label: 'Completed' },
  { value: 'pending', label: 'Pending' },
  { value: 'overdue', label: 'Overdue' },
];

export function CcManagerExecutiveFollowupsPage({ executiveId }: { executiveId: number }) {
  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [page, setPage] = React.useState(1);

  const detailQuery = useQuery({
    queryKey: ['ccm-team', 'detail', executiveId],
    queryFn: () => fetchCcmExecutiveDetail(executiveId),
  });
  const followupsQuery = useQuery({
    queryKey: ['ccm-team', 'followups', executiveId, search, status, dateFrom, dateTo, page],
    queryFn: () =>
      fetchCcmExecutiveFollowups(executiveId, {
        page,
        limit: 20,
        search: search.trim() || undefined,
        status,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      }),
  });

  const execName = detailQuery.data
    ? `${detailQuery.data.first_name} ${detailQuery.data.last_name}`.trim()
    : 'Executive';

  return (
    <CrmShell
      workspaceTag="CC Mgr"
      roleLabel="CC Manager"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="team"
      headerTitle={`${execName} · Follow-ups`}
      headerBadge={
        <Link
          href={`/crm/cc-manager/team/${executiveId}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Executive Detail
        </Link>
      }
    >
      {() => (
        <div className="space-y-5">
          <Card className="border-border bg-card shadow-card">
            <CardContent className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-[200px] flex-1">
                <SearchInput
                  value={search}
                  onChange={(v) => { setSearch(v); setPage(1); }}
                  placeholder="Search lead code or customer..."
                />
              </div>
              <div className="w-40">
                <StaticDropdown
                  options={STATUS_OPTIONS}
                  value={status}
                  onChange={(v) => { if (typeof v === 'string') { setStatus(v); setPage(1); } }}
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
              />
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
                className="h-9 w-36 bg-background text-xs"
              />
            </CardContent>
          </Card>

          <Card className="border-border bg-card shadow-card">
            <CardContent className="p-0">
              {followupsQuery.isLoading ? (
                <div className="p-6"><LoadingState label="Loading follow-up history..." /></div>
              ) : followupsQuery.isError ? (
                <div className="p-6"><ErrorState onRetry={() => void followupsQuery.refetch()} /></div>
              ) : (followupsQuery.data?.data.length ?? 0) === 0 ? (
                <div className="p-8"><EmptyState title="No follow-ups yet" description="Follow-ups recorded by this executive will appear here." /></div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-border bg-portal-surface-low">
                          <th className="px-4 py-3 text-[11px] font-bold uppercase text-muted-foreground">Created</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Lead</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Type</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Outcome / Notes</th>
                          <th className="px-4 py-3 text-[11px] font-bold uppercase text-muted-foreground">Next Follow-up</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border text-xs">
                        {followupsQuery.data!.data.map((f) => (
                          <tr key={f.id} className={cn(f.is_overdue && 'bg-destructive/5')}>
                            <td className="px-4 py-3 font-mono text-muted-foreground">
                              {formatIstTimestamp(f.created_at)}
                            </td>
                            <td className="px-3 py-3">
                              <Link
                                href={`/crm/cc-manager/leads/${f.lead.id}`}
                                className="font-mono font-bold text-gold-bronze hover:underline"
                              >
                                {f.lead.lead_code}
                              </Link>
                              <p className="text-muted-foreground">{f.customer.name}</p>
                            </td>
                            <td className="px-3 py-3 capitalize font-medium text-foreground">{f.type}</td>
                            <td className="px-3 py-3">
                              {f.outcome ? (
                                <span className="capitalize font-semibold text-emerald-verified">
                                  {f.outcome.replace(/_/g, ' ')}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">Pending</span>
                              )}
                              {f.notes ? <p className="mt-0.5 text-muted-foreground">{f.notes}</p> : null}
                            </td>
                            <td className="px-4 py-3 font-mono">
                              {f.next_followup_at ? (
                                <span className={cn(f.is_overdue ? 'font-bold text-destructive' : 'text-foreground')}>
                                  {formatIstTimestamp(f.next_followup_at)}
                                  {f.is_overdue ? ' (Overdue)' : ''}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="border-t border-border p-4">
                    <Pagination
                      page={followupsQuery.data!.pagination.current_page}
                      totalPages={followupsQuery.data!.pagination.total_pages}
                      total={followupsQuery.data!.pagination.total}
                      onPageChange={setPage}
                    />
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </CrmShell>
  );
}
