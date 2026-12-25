'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BarChart3, LayoutDashboard, ListChecks, User, Users } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { Pagination } from '@/components/common/pagination';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { cn } from '@/lib/utils';
import { ccmAccountApi, type CrmAccountApi } from '../api/cc-manager-account.api';
import { formatIstTimestamp } from '../utils/cc-manager-dashboard.utils';
import { CrmShell, type CrmNavItem } from './crm-shell';

export interface CrmLoginHistoryConfig {
  workspaceTag: string;
  roleLabel: string;
  allowedRoles: readonly string[];
  navItems: CrmNavItem[];
  api: CrmAccountApi;
  queryKeyPrefix: string;
  backHref: string;
}

const DEFAULT_CCM_LOGIN_HISTORY_CONFIG: CrmLoginHistoryConfig = {
  workspaceTag: 'CC Mgr',
  roleLabel: 'CC Manager',
  allowedRoles: ['call_center_manager'],
  navItems: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/call-center-manager' },
    { id: 'leads', label: 'Leads Queue', icon: ListChecks, href: '/crm/cc-manager/leads' },
    { id: 'team', label: 'Team Management', icon: Users, href: '/crm/cc-manager/team' },
    { id: 'reports', label: 'Reports Center', icon: BarChart3, href: '/crm/cc-manager/reports' },
    { id: 'account', label: 'My Account', icon: User, href: '/crm/cc-manager/account' },
  ],
  api: ccmAccountApi,
  queryKeyPrefix: 'ccm-account',
  backHref: '/crm/cc-manager/account?tab=security',
};

export function CcManagerLoginHistoryPage({
  config = DEFAULT_CCM_LOGIN_HISTORY_CONFIG,
}: {
  config?: CrmLoginHistoryConfig;
}) {
  const [status, setStatus] = React.useState('all');
  const [ip, setIp] = React.useState('');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [page, setPage] = React.useState(1);

  const query = useQuery({
    queryKey: [config.queryKeyPrefix, 'login-history', status, ip, dateFrom, dateTo, page],
    queryFn: () =>
      config.api.fetchLoginHistory({
        status,
        ip_address: ip.trim() || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        limit: 20,
      }),
  });

  return (
    <CrmShell
      workspaceTag={config.workspaceTag}
      roleLabel={config.roleLabel}
      allowedRoles={config.allowedRoles}
      navItems={config.navItems}
      activeNavId="account"
      headerTitle="Login History"
      headerBadge={
        <Link
          href={config.backHref}
          className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Security
        </Link>
      }
    >
      {() => (
        <div className="space-y-5">
          <Card className="border-border bg-card shadow-card">
            <CardContent className="flex flex-wrap items-center gap-3 p-4">
              <div className="w-36">
                <StaticDropdown
                  options={[
                    { value: 'all', label: 'All Status' },
                    { value: 'success', label: 'Success' },
                    { value: 'failed', label: 'Failed' },
                  ]}
                  value={status}
                  onChange={(v) => { if (typeof v === 'string') { setStatus(v); setPage(1); } }}
                  searchable={false}
                  clearable={false}
                  className="h-9 bg-background text-xs"
                />
              </div>
              <Input
                value={ip}
                onChange={(e) => { setIp(e.target.value); setPage(1); }}
                placeholder="Filter by IP..."
                className="h-9 w-44 bg-background text-xs"
              />
              <Input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className="h-9 w-36 bg-background text-xs" />
              <Input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className="h-9 w-36 bg-background text-xs" />
            </CardContent>
          </Card>

          <Card className="border-border bg-card shadow-card">
            <CardContent className="p-0">
              {query.isLoading ? (
                <div className="p-6"><LoadingState label="Loading login history..." /></div>
              ) : query.isError ? (
                <div className="p-6"><ErrorState onRetry={() => void query.refetch()} /></div>
              ) : (query.data?.data.length ?? 0) === 0 ? (
                <div className="p-8"><EmptyState title="No login attempts recorded yet" /></div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-border bg-portal-surface-low">
                          <th className="px-4 py-3 font-bold uppercase text-muted-foreground">Date / Time</th>
                          <th className="px-3 py-3 font-bold uppercase text-muted-foreground">Status</th>
                          <th className="px-3 py-3 font-bold uppercase text-muted-foreground">IP Address</th>
                          <th className="px-4 py-3 font-bold uppercase text-muted-foreground">Failure Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {query.data!.data.map((row) => (
                          <tr key={row.id}>
                            <td className="px-4 py-3 font-mono text-muted-foreground">{formatIstTimestamp(row.created_at)}</td>
                            <td className="px-3 py-3">
                              <span
                                className={cn(
                                  'rounded-full px-2 py-0.5 text-[10px] font-bold capitalize',
                                  row.status === 'success'
                                    ? 'bg-emerald-tint text-emerald-tint-foreground'
                                    : 'bg-destructive/10 text-destructive',
                                )}
                              >
                                {row.status}
                              </span>
                            </td>
                            <td className="px-3 py-3 font-mono text-foreground">{row.ip_address ?? '—'}</td>
                            <td className="px-4 py-3 text-muted-foreground">{row.failure_reason ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="border-t border-border p-4">
                    <Pagination
                      page={query.data!.pagination.current_page}
                      totalPages={query.data!.pagination.total_pages}
                      total={query.data!.pagination.total}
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
