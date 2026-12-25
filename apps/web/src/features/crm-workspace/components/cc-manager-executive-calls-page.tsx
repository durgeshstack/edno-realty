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
import { fetchCcmExecutiveCalls, fetchCcmExecutiveDetail } from '../api/cc-manager-team.api';
import { formatIstTimestamp } from '../utils/cc-manager-dashboard.utils';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = ['call_center_manager'] as const;
const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/call-center-manager' },
  { id: 'leads', label: 'Leads Queue', icon: ListChecks, href: '/crm/cc-manager/leads' },
  { id: 'team', label: 'Team Management', icon: Users, href: '/crm/cc-manager/team' },
];

const OUTCOME_OPTIONS = [
  { value: 'all', label: 'All Outcomes' },
  { value: 'completed', label: 'Completed' },
  { value: 'interested', label: 'Interested' },
  { value: 'no_answer', label: 'No Answer' },
  { value: 'busy', label: 'Busy' },
];

export function CcManagerExecutiveCallsPage({ executiveId }: { executiveId: number }) {
  const [search, setSearch] = React.useState('');
  const [outcome, setOutcome] = React.useState('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [page, setPage] = React.useState(1);

  const detailQuery = useQuery({
    queryKey: ['ccm-team', 'detail', executiveId],
    queryFn: () => fetchCcmExecutiveDetail(executiveId),
  });
  const callsQuery = useQuery({
    queryKey: ['ccm-team', 'calls', executiveId, search, outcome, dateFrom, dateTo, page],
    queryFn: () =>
      fetchCcmExecutiveCalls(executiveId, {
        page,
        limit: 20,
        search: search.trim() || undefined,
        outcome,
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
      headerTitle={`${execName} · Calls`}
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
                  options={OUTCOME_OPTIONS}
                  value={outcome}
                  onChange={(v) => { if (typeof v === 'string') { setOutcome(v); setPage(1); } }}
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
              {callsQuery.isLoading ? (
                <div className="p-6"><LoadingState label="Loading call history..." /></div>
              ) : callsQuery.isError ? (
                <div className="p-6"><ErrorState onRetry={() => void callsQuery.refetch()} /></div>
              ) : (callsQuery.data?.data.length ?? 0) === 0 ? (
                <div className="p-8"><EmptyState title="No calls yet" description="Calls logged by this executive will appear here." /></div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-border bg-portal-surface-low">
                          <th className="px-4 py-3 text-[11px] font-bold uppercase text-muted-foreground">Date / Time</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Lead</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Customer</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Duration</th>
                          <th className="px-3 py-3 text-[11px] font-bold uppercase text-muted-foreground">Outcome / Notes</th>
                          <th className="px-4 py-3 text-[11px] font-bold uppercase text-muted-foreground">Recording</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border text-xs">
                        {callsQuery.data!.data.map((c) => (
                          <tr key={c.id}>
                            <td className="px-4 py-3 font-mono text-muted-foreground">
                              {formatIstTimestamp(c.created_at)}
                            </td>
                            <td className="px-3 py-3">
                              <Link
                                href={`/crm/cc-manager/leads/${c.lead.id}`}
                                className="font-mono font-bold text-gold-bronze hover:underline"
                              >
                                {c.lead.lead_code}
                              </Link>
                            </td>
                            <td className="px-3 py-3 font-medium text-foreground">{c.customer.name}</td>
                            <td className="px-3 py-3 font-mono">{c.duration_formatted}</td>
                            <td className="px-3 py-3">
                              <span className="capitalize font-semibold text-foreground">{c.status ?? 'logged'}</span>
                              {c.content ? <p className="mt-0.5 text-muted-foreground">{c.content}</p> : null}
                            </td>
                            <td className="px-4 py-3">
                              {c.recording_url ? (
                                <audio controls src={c.recording_url} className="h-8 w-44" />
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="border-t border-border p-4">
                    <Pagination
                      page={callsQuery.data!.pagination.current_page}
                      totalPages={callsQuery.data!.pagination.total_pages}
                      total={callsQuery.data!.pagination.total}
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
