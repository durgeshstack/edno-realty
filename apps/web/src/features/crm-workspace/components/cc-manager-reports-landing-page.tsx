'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BarChart3,
  ChevronDown,
  ChevronUp,
  LayoutDashboard,
  ListChecks,
  User,
  Users,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { SearchInput } from '@/components/common/search-input';
import { fetchCcmReportCatalog } from '../api/cc-manager-reports.api';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = ['call_center_manager'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/call-center-manager' },
  { id: 'leads', label: 'Leads Queue', icon: ListChecks, href: '/crm/cc-manager/leads' },
  { id: 'team', label: 'Team Management', icon: Users, href: '/crm/cc-manager/team' },
  { id: 'reports', label: 'Reports Center', icon: BarChart3, href: '/crm/cc-manager/reports' },
  { id: 'account', label: 'My Account', icon: User, href: '/crm/cc-manager/account' },
];

export function CcManagerReportsLandingPage() {
  const [search, setSearch] = React.useState('');
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});

  const catalogQuery = useQuery({
    queryKey: ['ccm-reports', 'catalog'],
    queryFn: fetchCcmReportCatalog,
    staleTime: 5 * 60 * 1000,
  });

  const filteredCategories = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return (catalogQuery.data?.categories ?? [])
      .map((cat) => ({
        ...cat,
        reports: cat.reports.filter(
          (r) =>
            !q ||
            r.name.toLowerCase().includes(q) ||
            r.description.toLowerCase().includes(q) ||
            r.code.toLowerCase().includes(q),
        ),
      }))
      .filter((cat) => cat.reports.length > 0);
  }, [catalogQuery.data, search]);

  return (
    <CrmShell
      workspaceTag="CC Mgr"
      roleLabel="CC Manager"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="reports"
      headerTitle="Reports Center · Call Center"
      headerBadge={
        <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
          10 Operational Reports · Excel Only
        </span>
      }
    >
      {() => (
        <div className="space-y-6">
          <Card className="border-border bg-card shadow-card">
            <CardContent className="p-4">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search reports by name, code, or description..."
              />
            </CardContent>
          </Card>

          {catalogQuery.isLoading ? (
            <LoadingState label="Loading reports catalog..." />
          ) : catalogQuery.isError ? (
            <ErrorState onRetry={() => void catalogQuery.refetch()} />
          ) : filteredCategories.length === 0 ? (
            <EmptyState
              title="No reports found"
              description={
                search.trim()
                  ? 'Try a different search keyword.'
                  : 'No reports available. Contact Super Admin.'
              }
            />
          ) : (
            <div className="space-y-5">
              {filteredCategories.map((cat) => {
                const isClosed = Boolean(collapsed[cat.category]);
                return (
                  <section key={cat.category} className="space-y-3">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsed((prev) => ({ ...prev, [cat.category]: !prev[cat.category] }))
                      }
                      className="flex w-full items-center justify-between rounded-lg border border-border bg-card px-4 py-2.5 text-left transition-colors hover:border-gold"
                    >
                      <span className="text-sm font-bold uppercase tracking-wider text-gold-bronze">
                        {cat.label} ({cat.reports.length})
                      </span>
                      {isClosed ? (
                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <ChevronUp className="h-4 w-4 text-muted-foreground" />
                      )}
                    </button>

                    {!isClosed ? (
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {cat.reports.map((report) => (
                          <Link
                            key={report.code}
                            href={report.url}
                            className="group flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-card transition-colors hover:border-gold"
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="rounded bg-portal-surface-low px-2 py-0.5 font-mono text-[10px] font-bold text-muted-foreground">
                                  {report.code}
                                </span>
                                {report.supports_chart ? (
                                  <span className="rounded-full bg-emerald-tint px-2 py-0.5 text-[10px] font-bold capitalize text-emerald-tint-foreground">
                                    {report.chart_type} Chart
                                  </span>
                                ) : null}
                              </div>
                              <h2 className="text-base font-bold text-foreground group-hover:text-gold-bronze">
                                {report.name}
                              </h2>
                              <p className="text-xs text-muted-foreground">{report.description}</p>
                            </div>
                            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze">
                              Open Report <ArrowRight className="h-3.5 w-3.5" />
                            </span>
                          </Link>
                        ))}
                      </div>
                    ) : null}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      )}
    </CrmShell>
  );
}
