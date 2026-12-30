'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Eye, ShieldAlert } from 'lucide-react';
import type { DropdownOption, SortDirection } from '@real-estate/shared';
import { SearchInput } from '@/components/common/search-input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { encodeRouteId } from '@/lib/url-id';
import { formatProjectName } from '@/lib/utils';
import { useBuildersStore } from '@/features/builders/stores/builders-store';
import { useCitiesStore } from '@/features/cities/stores/cities-store';
import {
  formatISTDateTime,
  formatRelativeTime,
} from '../data/mock-projects-data';
import { useProjectsStore } from '../stores/projects-store';
import type { ProjectRecord } from '../types';
import { ProjectTypeBadge } from './project-modals';

const TYPE_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Types' },
  { value: 'residential', label: 'Residential' },
  { value: 'commercial', label: 'Commercial' },
];

interface ProjectsPendingQueuePageProps {
  roleScope: 'super_admin' | 'city_admin';
  scopedCityId?: number;
}

export function ProjectsPendingQueuePage({
  roleScope,
  scopedCityId,
}: ProjectsPendingQueuePageProps): React.JSX.Element {
  const projects = useProjectsStore((s) => s.projects);
  const isLoading = useProjectsStore((s) => s.isLoading);
  const loadProjects = useProjectsStore((s) => s.loadProjects);
  const cities = useCitiesStore((s) => s.cities);
  const loadCities = useCitiesStore((s) => s.loadCities);
  const builders = useBuildersStore((s) => s.builders);
  const loadBuilders = useBuildersStore((s) => s.loadBuilders);

  React.useEffect(() => {
    void loadProjects(true);
    void loadCities(true);
    void loadBuilders(true);
  }, [loadProjects, loadCities, loadBuilders]);

  const cityOptions = React.useMemo<DropdownOption<string>[]>(() => {
    const map = new Map<number, string>();
    for (const c of cities) map.set(c.id, `${c.name} (${c.state.code})`);
    for (const p of projects) map.set(p.city.id, `${p.city.name} (${p.city.state_code})`);
    return [
      { value: 'all', label: 'All Cities' },
      ...Array.from(map.entries()).map(([id, label]) => ({ value: String(id), label })),
    ];
  }, [cities, projects]);

  const builderOptions = React.useMemo<DropdownOption<string>[]>(() => {
    const map = new Map<number, string>();
    for (const b of builders) map.set(b.id, b.name);
    for (const p of projects) map.set(p.builder.id, p.builder.name);
    return [
      { value: 'all', label: 'All Builders' },
      ...Array.from(map.entries()).map(([id, label]) => ({ value: String(id), label: label.toUpperCase() })),
    ];
  }, [builders, projects]);

  const [search, setSearch] = React.useState('');
  const [cityFilter, setCityFilter] = React.useState('all');
  const [builderFilter, setBuilderFilter] = React.useState('all');
  const [typeFilter, setTypeFilter] = React.useState('all');
  const [sortBy, setSortBy] = React.useState('submitted_at');
  const [sortOrder, setSortOrder] = React.useState<SortDirection>('asc');

  const basePath =
    roleScope === 'super_admin' ? '/super-admin/projects' : '/city-admin/projects';
  const reviewBasePath =
    roleScope === 'super_admin'
      ? '/super-admin/projects/pending-approval'
      : '/city-admin/projects/approvals';

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (p.status !== 'pending_approval') return false;
        if (roleScope === 'city_admin' && scopedCityId !== undefined && p.city.id !== scopedCityId) return false;
        if (roleScope === 'super_admin' && cityFilter !== 'all' && String(p.city.id) !== cityFilter) {
          return false;
        }
        if (builderFilter !== 'all' && String(p.builder.id) !== builderFilter) return false;
        if (typeFilter !== 'all' && p.project_type !== typeFilter) return false;
        if (q) {
          const hay = `${p.name} ${p.project_code} ${p.builder.name} ${p.city.name}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortOrder === 'asc' ? 1 : -1;
        if (sortBy === 'name') return a.name.localeCompare(b.name) * dir;
        if (sortBy === 'city') return a.city.name.localeCompare(b.city.name) * dir;
        if (sortBy === 'builder') return a.builder.name.localeCompare(b.builder.name) * dir;
        const ta = a.submitted_at ? new Date(a.submitted_at).getTime() : 0;
        const tb = b.submitted_at ? new Date(b.submitted_at).getTime() : 0;
        return (ta - tb) * dir;
      });
  }, [projects, roleScope, scopedCityId, cityFilter, builderFilter, typeFilter, search, sortBy, sortOrder]);

  function handleSort(column: string): void {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortOrder('asc');
    }
  }

  const columns: DataTableColumn<ProjectRecord>[] = [
    {
      key: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs text-muted-foreground">{row.project_code}</span>,
    },
    {
      key: 'name',
      header: 'Project',
      sortable: true,
      cell: (row) => (
        <div className="min-w-[180px]">
          <Link
            href={`${reviewBasePath}/${encodeRouteId(row.id)}`}
            className="font-medium text-foreground hover:text-primary hover:underline"
          >
            {formatProjectName(row.name)}
          </Link>
          <p className="text-[11px] text-muted-foreground">{row.location}</p>
        </div>
      ),
    },
    {
      key: 'builder',
      header: 'Builder',
      sortable: true,
      cell: (row) => <span className="text-sm">{row.builder.name}</span>,
    },
    {
      key: 'city',
      header: 'City',
      sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-1.5">
          <span className="text-sm">
            {row.city.name} ({row.city.state_code})
          </span>
          {!row.city.has_city_admin ? (
            <span
              title="No City Admin assigned — Super Admin approval required"
              className="inline-flex items-center gap-0.5 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400"
            >
              <ShieldAlert className="h-3 w-3" /> SA Only
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      cell: (row) => <ProjectTypeBadge type={row.project_type} />,
    },
    {
      key: 'units',
      header: 'Units',
      cell: (row) => <span className="tabular-nums text-sm">{row.units.total}</span>,
    },
    {
      key: 'submitted_at',
      header: 'Submitted',
      sortable: true,
      cell: (row) => (
        <div className="text-xs">
          <p className="font-medium text-foreground">{formatRelativeTime(row.submitted_at)}</p>
          <p className="text-[11px] text-muted-foreground">{formatISTDateTime(row.submitted_at)}</p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      className: 'text-right',
      cell: (row) => (
        <Button size="sm" asChild>
          <Link href={`${reviewBasePath}/${encodeRouteId(row.id)}`}>
            <Eye className="mr-1.5 h-3.5 w-3.5" />
            Review
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href={basePath}>
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            All Projects
          </Link>
        </Button>
      </div>

      <PageHeader
        title={`Projects Pending Approval (${filtered.length})`}
        description={
          roleScope === 'city_admin'
            ? 'Review submitted projects for your assigned city. Oldest submissions appear first.'
            : 'Parallel oversight queue across all cities. Cities without an assigned City Admin require Super Admin approval.'
        }
      />

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-64">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search name, code, builder..."
            />
          </div>
          {roleScope === 'super_admin' ? (
            <div className="w-44">
              <StaticDropdown<string>
                options={cityOptions}
                value={cityFilter}
                onChange={(val) => setCityFilter((val as string) ?? 'all')}
                placeholder="City"
              />
            </div>
          ) : null}
          <div className="w-44">
            <StaticDropdown<string>
              options={builderOptions}
              value={builderFilter}
              onChange={(val) => setBuilderFilter((val as string) ?? 'all')}
              placeholder="Builder"
            />
          </div>
          <div className="w-40">
            <StaticDropdown<string>
              options={TYPE_OPTIONS}
              value={typeFilter}
              onChange={(val) => setTypeFilter((val as string) ?? 'all')}
              placeholder="Type"
            />
          </div>
        </div>
      </Card>

      {isLoading && projects.length === 0 ? (
        <DataTable
          columns={columns}
          data={[]}
          rowKey={(row) => String(row.id)}
          isLoading
        />
      ) : filtered.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-3 p-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h3 className="text-lg font-semibold text-foreground">All caught up! No pending projects.</h3>
          <p className="max-w-sm text-sm text-muted-foreground">
            There are no project submissions waiting for approval with the current filters.
          </p>
        </Card>
      ) : (
        <DataTable
          columns={columns}
          data={filtered}
          rowKey={(row) => String(row.id)}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={handleSort}
          emptyTitle="No pending projects"
          emptyDescription="No projects match the selected filters."
        />
      )}
    </PageContainer>
  );
}
