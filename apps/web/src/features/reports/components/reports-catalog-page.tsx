'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  Banknote,
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Filter,
  FolderKanban,
  GitCompare,
  History,
  Landmark,
  List,
  MapPin,
  Package,
  Receipt,
  Scale,
  ScrollText,
  Search,
  TrendingUp,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { getGroupedCatalogForUser, type DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuthStore } from '@/stores/auth-store';
import { DEMO_ROLE_PERSONAS } from '../data/mock-reports-data';
import { useReportsStore } from '../stores/reports-store';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  filter: Filter,
  'trending-up': TrendingUp,
  list: List,
  copy: Copy,
  'alert-triangle': AlertTriangle,
  calendar: Calendar,
  'check-circle': CheckCircle2,
  'x-circle': XCircle,
  award: Award,
  wallet: Wallet,
  banknote: Banknote,
  'building-2': Building2,
  receipt: Receipt,
  'folder-kanban': FolderKanban,
  package: Package,
  users: Users,
  'map-pin': MapPin,
  'git-compare': GitCompare,
  scale: Scale,
  'bar-chart-3': BarChart3,
  landmark: Landmark,
  'book-open': BookOpen,
  'scroll-text': ScrollText,
  history: History,
};

const ROLE_OPTIONS: DropdownOption<string>[] = DEMO_ROLE_PERSONAS.map((p) => ({
  value: p.role,
  label: p.label,
}));

export function ReportsCatalogPage(): React.JSX.Element {
  const authUser = useAuthStore((s) => s.user);
  const activePersona = useReportsStore((s) => s.activePersona);
  const setActivePersona = useReportsStore((s) => s.setActivePersona);

  const isCityAdmin = authUser?.role === 'city_admin';
  const effectiveRole = isCityAdmin ? 'city_admin' : activePersona.role;

  const [search, setSearch] = React.useState('');
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});

  const categories = React.useMemo(
    () =>
      getGroupedCatalogForUser({
        user: { role: effectiveRole },
        search,
      }),
    [effectiveRole, search],
  );

  const totalVisible = categories.reduce((sum, cat) => sum + cat.reports.length, 0);

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Reports Center"
        description="Centralized RBAC-controlled hub for core Phase 1 operational reports, linked financial statements, saved filters, and PDF/Excel exports."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!isCityAdmin ? (
              <div className="w-64">
                <StaticDropdown<string>
                  options={ROLE_OPTIONS}
                  value={activePersona.role}
                  onChange={(v) => setActivePersona((v as string) ?? 'super_admin')}
                />
              </div>
            ) : null}
            <Button variant="outline" size="sm" asChild>
              <Link href="/admin/export-history">
                <History className="mr-1.5 h-4 w-4" /> Export History
              </Link>
            </Button>
          </div>
        }
      />

      {isCityAdmin ? (
        <Card className="border-primary/20 bg-primary/5 px-4 py-2.5 text-xs text-muted-foreground">
          Financial statements, city comparisons, and marketing ROI reports are managed at the Super Admin level.
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reports by name, code, or description..."
            className="pl-9"
            aria-label="Search reports"
          />
        </div>
        <span className="text-xs text-muted-foreground">
          Showing {totalVisible} item{totalVisible === 1 ? '' : 's'} for{' '}
          <span className="font-medium capitalize text-foreground">
            {effectiveRole.replace(/_/g, ' ')}
          </span>
        </span>
      </div>

      {categories.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium text-foreground">
            {search.trim()
              ? 'No reports matched your search.'
              : 'No reports available for your role. Contact admin.'}
          </p>
          {search.trim() ? (
            <Button variant="outline" size="sm" className="mt-3" onClick={() => setSearch('')}>
              Clear Search
            </Button>
          ) : null}
        </Card>
      ) : (
        <div className="space-y-5">
          {categories.map((cat) => {
            const isCollapsed = Boolean(collapsed[cat.key]);
            return (
              <section key={cat.key} className="space-y-3">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsed((prev) => ({ ...prev, [cat.key]: !prev[cat.key] }))
                  }
                  className="flex w-full items-center justify-between rounded-lg border border-border/70 bg-muted/30 px-4 py-2.5 text-left transition-colors hover:bg-muted/60"
                >
                  <div className="flex items-center gap-2">
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span className="text-sm font-semibold text-foreground">{cat.label}</span>
                    <span className="rounded-full bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {cat.reports.length}
                    </span>
                  </div>
                  <span className="hidden text-xs text-muted-foreground sm:inline">
                    {cat.description}
                  </span>
                </button>

                {!isCollapsed ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {cat.reports.map((report) => {
                      const Icon = ICON_MAP[report.icon] ?? BarChart3;
                      return (
                        <Link key={report.code} href={report.url}>
                          <Card className="group flex h-full flex-col justify-between p-4 transition-colors hover:border-primary/40 hover:bg-muted/20">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-3">
                                <div className="rounded-lg bg-primary/10 p-2 text-primary">
                                  <Icon className="h-4 w-4" />
                                </div>
                                <div>
                                  <h3 className="text-sm font-semibold text-foreground group-hover:text-primary">
                                    {report.name}
                                  </h3>
                                  <p className="mt-0.5 text-xs text-muted-foreground">
                                    {report.description}
                                  </p>
                                </div>
                              </div>
                              {report.linked ? (
                                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                              ) : null}
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                              <span className="rounded border border-border px-1.5 py-0.5 font-mono">
                                {report.code}
                              </span>
                              {report.linked ? (
                                <span className="rounded border border-primary/20 bg-primary/5 px-1.5 py-0.5 text-primary">
                                  Linked
                                </span>
                              ) : (
                                <>
                                  {report.supports_chart ? (
                                    <span className="rounded border border-border px-1.5 py-0.5">
                                      Chart + Table
                                    </span>
                                  ) : (
                                    <span className="rounded border border-border px-1.5 py-0.5">
                                      Real-time Table
                                    </span>
                                  )}
                                  <span className="rounded border border-border px-1.5 py-0.5">
                                    {report.cache_source === 'db'
                                      ? 'DB'
                                      : report.cache_source === 'mv'
                                        ? 'MV 15m'
                                        : `Cache ${report.cache_ttl_seconds}s`}
                                  </span>
                                </>
                              )}
                            </div>
                          </Card>
                        </Link>
                      );
                    })}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
