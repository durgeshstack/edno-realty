'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  LayoutGrid,
  List,
  MapPin,
  Package,
  Search,
} from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { encodeRouteId } from '@/lib/url-id';
import { cn, formatProjectName } from '@/lib/utils';
import {
  partnerProjectsApi,
  type PartnerProjectFiltersResponse,
  type PartnerProjectListItem,
  type PartnerProjectStatsResponse,
} from '../api/partner-projects-api';

const SORT_OPTIONS: DropdownOption<string>[] = [
  { value: 'published_at:desc', label: 'Newest Published' },
  { value: 'name:asc', label: 'Name (A–Z)' },
  { value: 'min_price:asc', label: 'Price (Low to High)' },
  { value: 'max_price:desc', label: 'Price (High to Low)' },
];

function formatInr(amount: number): string {
  if (!amount) return '—';
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function formatRelative(iso: string | null): string {
  if (!iso) return '—';
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function PartnerProjectsPage(): React.JSX.Element {
  const [projects, setProjects] = React.useState<PartnerProjectListItem[]>([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [stats, setStats] = React.useState<PartnerProjectStatsResponse | null>(null);
  const [filtersData, setFiltersData] = React.useState<PartnerProjectFiltersResponse | null>(null);

  const [search, setSearch] = React.useState('');
  const [cityId, setCityId] = React.useState<string>('all');
  const [projectType, setProjectType] = React.useState<string>('all');
  const [builderId, setBuilderId] = React.useState<string>('all');
  const [sortVal, setSortVal] = React.useState<string>('published_at:desc');
  const [viewMode, setViewMode] = React.useState<'card' | 'list'>('card');
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);

  const loadProjects = React.useCallback(async () => {
    setLoading(true);
    const [sortBy, sortOrder] = sortVal.split(':');
    try {
      const [listRes, statsRes] = await Promise.all([
        partnerProjectsApi.list({
          search: search.trim() || undefined,
          city_id: cityId !== 'all' ? Number(cityId) : undefined,
          project_type: projectType !== 'all' ? projectType : undefined,
          builder_id: builderId !== 'all' ? Number(builderId) : undefined,
          sort_by: sortBy,
          sort_order: sortOrder,
          page,
          limit: 20,
        }),
        partnerProjectsApi.getStats(),
      ]);
      setProjects(listRes.data);
      setTotal(listRes.pagination.total);
      setTotalPages(listRes.pagination.total_pages);
      setStats(statsRes);
    } catch {
      // keep state
    } finally {
      setLoading(false);
    }
  }, [search, cityId, projectType, builderId, sortVal, page]);

  React.useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  React.useEffect(() => {
    void partnerProjectsApi
      .getFilters()
      .then(setFiltersData)
      .catch(() => undefined);
  }, []);

  const cityOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: 'all', label: 'All Mapped Cities' },
      ...(filtersData?.mapped_cities ?? []).map((c) => ({
        value: String(c.id),
        label: c.state_code ? `${c.name} (${c.state_code})` : c.name,
      })),
    ],
    [filtersData],
  );

  const typeOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: 'all', label: 'All Types' },
      ...(filtersData?.project_types ?? []),
    ],
    [filtersData],
  );

  const builderOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: 'all', label: 'All Builders' },
      ...(filtersData?.builders ?? []).map((b) => ({
        value: String(b.id),
        label: b.name.toUpperCase(),
      })),
    ],
    [filtersData],
  );

  const columns: DataTableColumn<PartnerProjectListItem>[] = [
    {
      key: 'name',
      header: 'Project',
      cell: (row) => (
        <Link
          href={`/partner/projects/${encodeRouteId(row.id)}`}
          className="font-medium text-primary hover:underline"
        >
          {formatProjectName(row.name)}
        </Link>
      ),
    },
    {
      key: 'builder',
      header: 'Builder',
      cell: (row) => <span className="text-xs text-foreground">{row.builder.name}</span>,
    },
    {
      key: 'city',
      header: 'City',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.city.name} {row.city.state_code ? `(${row.city.state_code})` : ''}
        </span>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      cell: (row) => <span className="text-xs capitalize text-foreground">{row.project_type}</span>,
    },
    {
      key: 'price',
      header: 'Price Range',
      cell: (row) => (
        <span className="text-xs text-foreground tabular-nums">
          {formatInr(row.price_range.min)} – {formatInr(row.price_range.max)}
        </span>
      ),
    },
    {
      key: 'units',
      header: 'Available',
      className: 'text-right tabular-nums',
      cell: (row) => row.available_units_count,
    },
    {
      key: 'verified',
      header: 'Last Verified',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">{formatRelative(row.last_verified_at)}</span>
      ),
    },
  ];

  const mappedCityLabel =
    (filtersData?.mapped_cities ?? []).map((c) => c.name).join(', ') || 'Mapped Cities';

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={`Available Projects · ${mappedCityLabel}`}
        description="Published projects in your mapped cities with verified unit availability and pricing."
        actions={
          <div className="flex rounded-lg border border-border bg-muted/30 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('card')}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                viewMode === 'card'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                viewMode === 'list'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
          </div>
        }
      />

      {/* 3 Mini KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Published Projects</p>
          <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
            {stats?.total_projects ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Available Units</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {stats?.total_available_units ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Price Range</p>
          <p className="mt-1 text-lg font-bold text-foreground tabular-nums">
            {stats && stats.min_price_across_all > 0
              ? `${formatInr(stats.min_price_across_all)} – ${formatInr(stats.max_price_across_all)}`
              : '—'}
          </p>
        </Card>
      </div>

      {/* Filter Bar */}
      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="space-y-1">
          <Label className="text-xs">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Project, builder, location..."
              className="pl-8"
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">City</Label>
          <StaticDropdown<string>
            options={cityOptions}
            value={cityId}
            onChange={(v) => {
              setCityId(typeof v === 'string' ? v : 'all');
              setPage(1);
            }}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Type</Label>
          <StaticDropdown<string>
            options={typeOptions}
            value={projectType}
            onChange={(v) => {
              setProjectType(typeof v === 'string' ? v : 'all');
              setPage(1);
            }}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Builder</Label>
          <StaticDropdown<string>
            options={builderOptions}
            value={builderId}
            onChange={(v) => {
              setBuilderId(typeof v === 'string' ? v : 'all');
              setPage(1);
            }}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Sort By</Label>
          <StaticDropdown<string>
            options={SORT_OPTIONS}
            value={sortVal}
            onChange={(v) => {
              setSortVal(typeof v === 'string' ? v : 'published_at:desc');
              setPage(1);
            }}
          />
        </div>
      </Card>

      {loading && projects.length === 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Card key={idx} className="h-64 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          No published projects in your cities yet.
        </Card>
      ) : viewMode === 'list' ? (
        <DataTable
          columns={columns}
          data={projects}
          rowKey={(r) => String(r.id)}
          pagination={{ page, totalPages, total, onPageChange: setPage }}
          emptyTitle="No published projects in your cities yet"
        />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <Card key={p.id} className="flex flex-col justify-between overflow-hidden p-5">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold text-foreground">{formatProjectName(p.name)}</h2>
                      <p className="text-xs text-muted-foreground">
                        {p.builder.name} · {p.city.name}
                      </p>
                    </div>
                    <span className="rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-medium capitalize text-foreground">
                      {p.project_type}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-muted-foreground">
                    {p.location ? (
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{p.location}</span>
                      </p>
                    ) : null}
                    {p.rera_number ? (
                      <p className="flex items-center gap-1.5 font-mono text-[11px]">
                        <Building2 className="h-3.5 w-3.5 shrink-0" />
                        <span>RERA: {p.rera_number}</span>
                      </p>
                    ) : null}
                  </div>

                  <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs space-y-1">
                    <p className="font-semibold text-foreground tabular-nums">
                      {formatInr(p.price_range.min)} – {formatInr(p.price_range.max)}
                    </p>
                    <p className="flex items-center gap-1.5 text-muted-foreground">
                      <Package className="h-3.5 w-3.5" />
                      <span>{p.available_units_count} units available</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Last verified: {formatRelative(p.last_verified_at)}</span>
                    </p>
                  </div>
                </div>

                <Button variant="outline" size="sm" className="mt-4 w-full" asChild>
                  <Link href={`/partner/projects/${encodeRouteId(p.id)}`}>
                    View Details <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </Card>
            ))}
          </div>

          {totalPages > 1 ? (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Page {page} of {totalPages} ({total} projects)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </PageContainer>
  );
}
