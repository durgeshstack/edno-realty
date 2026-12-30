'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Archive,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileSpreadsheet,
  MoreVertical,
} from 'lucide-react';
import type { DropdownOption, SortDirection } from '@real-estate/shared';
import { SearchInput } from '@/components/common/search-input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { encodeRouteId } from '@/lib/url-id';
import { formatProjectName } from '@/lib/utils';
import { useBuildersStore } from '@/features/builders/stores/builders-store';
import { useCitiesStore } from '@/features/cities/stores/cities-store';
import { formatRelativeTime } from '../data/mock-projects-data';
import { useProjectsStore } from '../stores/projects-store';
import type { ArchiveBlockedDetails, ProjectRecord } from '../types';
import {
  ArchiveBlockedModal,
  ArchiveProjectModal,
  ProjectStatusBadge,
  ProjectTypeBadge,
  UnpublishProjectModal,
} from './project-modals';

const TYPE_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Types' },
  { value: 'residential', label: 'Residential' },
  { value: 'commercial', label: 'Commercial' },
];

const STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'published', label: 'Published' },
  { value: 'pending_approval', label: 'Pending Approval' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'draft', label: 'Draft' },
  { value: 'archived', label: 'Archived' },
];

interface ProjectsListPageProps {
  roleScope: 'super_admin' | 'city_admin';
  scopedCityId?: number;
}

export function ProjectsListPage({
  roleScope,
  scopedCityId,
}: ProjectsListPageProps): React.JSX.Element {
  const projects = useProjectsStore((s) => s.projects);
  const isLoading = useProjectsStore((s) => s.isLoading);
  const loadProjects = useProjectsStore((s) => s.loadProjects);
  const unpublishProjectAsync = useProjectsStore((s) => s.unpublishProjectAsync);
  const archiveProjectAsync = useProjectsStore((s) => s.archiveProjectAsync);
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
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [showArchived, setShowArchived] = React.useState(false);
  const [sortBy, setSortBy] = React.useState('updated_at');
  const [sortOrder, setSortOrder] = React.useState<SortDirection>('desc');

  const [unpublishTarget, setUnpublishTarget] = React.useState<ProjectRecord | null>(null);
  const [archiveTarget, setArchiveTarget] = React.useState<ProjectRecord | null>(null);
  const [archiveBlocked, setArchiveBlocked] = React.useState<{
    name: string;
    details: ArchiveBlockedDetails;
  } | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const _actor =
    roleScope === 'super_admin'
      ? { type: 'super_admin' as const, name: 'Super Admin' }
      : { type: 'city_admin' as const, name: 'Rahul Sharma (City Admin)' };
  void _actor;

  const basePath =
    roleScope === 'super_admin' ? '/super-admin/projects' : '/city-admin/projects';
  const reviewBasePath =
    roleScope === 'super_admin'
      ? '/super-admin/projects/pending-approval'
      : '/city-admin/projects/approvals';

  const pendingCount = React.useMemo(
    () =>
      projects.filter(
        (p) =>
          p.status === 'pending_approval' &&
          (roleScope === 'super_admin' || scopedCityId === undefined || p.city.id === scopedCityId),
      ).length,
    [projects, roleScope, scopedCityId],
  );

  const showNotice = (msg: string): void => {
    setNotice(msg);
    showFeedbackFromNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (roleScope === 'city_admin' && scopedCityId !== undefined && p.city.id !== scopedCityId) return false;
        if (!showArchived && statusFilter !== 'archived' && p.status === 'archived') return false;
        if (roleScope === 'super_admin' && cityFilter !== 'all' && String(p.city.id) !== cityFilter) {
          return false;
        }
        if (builderFilter !== 'all' && String(p.builder.id) !== builderFilter) return false;
        if (typeFilter !== 'all' && p.project_type !== typeFilter) return false;
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (q) {
          const hay = `${p.name} ${p.project_code} ${p.builder.name} ${p.city.name}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortOrder === 'asc' ? 1 : -1;
        if (sortBy === 'name') return a.name.localeCompare(b.name) * dir;
        if (sortBy === 'status') return a.status.localeCompare(b.status) * dir;
        return (new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime()) * dir;
      });
  }, [
    projects,
    roleScope,
    scopedCityId,
    showArchived,
    cityFilter,
    builderFilter,
    typeFilter,
    statusFilter,
    search,
    sortBy,
    sortOrder,
  ]);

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
            href={
              row.status === 'pending_approval'
                ? `${reviewBasePath}/${encodeRouteId(row.id)}`
                : `${basePath}/${encodeRouteId(row.id)}`
            }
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
      cell: (row) => <span className="text-sm">{row.builder.name}</span>,
    },
    {
      key: 'city',
      header: 'City',
      cell: (row) => (
        <span className="text-sm">
          {row.city.name} ({row.city.state_code})
        </span>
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
      key: 'rera',
      header: 'RERA',
      cell: (row) => (
        <span className="font-mono text-xs text-muted-foreground">{row.rera_number || '—'}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      cell: (row) => <ProjectStatusBadge status={row.status} />,
    },
    {
      key: 'reviewed',
      header: 'Reviewed',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.reviewed_by ? `${row.reviewed_by} · ${formatRelativeTime(row.reviewed_at)}` : '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cell: (row) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${formatProjectName(row.name)}`}>
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem asChild>
              <Link
                href={
                  row.status === 'pending_approval'
                    ? `${reviewBasePath}/${encodeRouteId(row.id)}`
                    : `${basePath}/${encodeRouteId(row.id)}`
                }
              >
                <Eye className="mr-2 h-4 w-4" />
                {row.status === 'pending_approval' ? 'Review Submission' : 'View Details'}
              </Link>
            </DropdownMenuItem>
            {row.status === 'published' ? (
              <DropdownMenuItem onClick={() => setUnpublishTarget(row)}>
                <EyeOff className="mr-2 h-4 w-4" /> Unpublish
              </DropdownMenuItem>
            ) : null}
            {row.status !== 'archived' ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={() => {
                    if (row.active_bookings_count > 0) {
                      setArchiveBlocked({
                        name: row.name,
                        details: { active_bookings_count: row.active_bookings_count },
                      });
                    } else {
                      setArchiveTarget(row);
                    }
                  }}
                >
                  <Archive className="mr-2 h-4 w-4" /> Archive Project
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Projects"
        description="Read-only project oversight: review submissions, unpublish for fixes, or permanently archive. Projects are created exclusively by builders."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={reviewBasePath}>
                <ClipboardCheck className="mr-1.5 h-4 w-4" />
                Approval Queue
                {pendingCount > 0 ? (
                  <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-white">
                    {pendingCount}
                  </span>
                ) : null}
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => showNotice('Projects Excel export queued (Projects_2026-12-20.xlsx preview).')}
            >
              <FileSpreadsheet className="mr-1.5 h-4 w-4" />
              Export Excel
            </Button>
          </div>
        }
      />

      {notice ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">
          {notice}
        </div>
      ) : null}

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-60">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search name, code..."
            />
          </div>
          {roleScope === 'super_admin' ? (
            <div className="w-40">
              <StaticDropdown<string>
                options={cityOptions}
                value={cityFilter}
                onChange={(val) => setCityFilter((val as string) ?? 'all')}
                placeholder="City"
              />
            </div>
          ) : null}
          <div className="w-40">
            <StaticDropdown<string>
              options={builderOptions}
              value={builderFilter}
              onChange={(val) => setBuilderFilter((val as string) ?? 'all')}
              placeholder="Builder"
            />
          </div>
          <div className="w-36">
            <StaticDropdown<string>
              options={TYPE_OPTIONS}
              value={typeFilter}
              onChange={(val) => setTypeFilter((val as string) ?? 'all')}
              placeholder="Type"
            />
          </div>
          <div className="w-40">
            <StaticDropdown<string>
              options={STATUS_OPTIONS}
              value={statusFilter}
              onChange={(val) => setStatusFilter((val as string) ?? 'all')}
              placeholder="Status"
            />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Switch
              id="show-archived-projects"
              checked={showArchived}
              onCheckedChange={setShowArchived}
            />
            <Label htmlFor="show-archived-projects" className="text-xs text-muted-foreground">
              Show Archived
            </Label>
          </div>
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={filtered}
        rowKey={(row) => String(row.id)}
        isLoading={isLoading && projects.length === 0}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortChange={handleSort}
        emptyTitle="No projects found"
        emptyDescription="No projects match the selected filters."
      />

      <UnpublishProjectModal
        project={unpublishTarget}
        open={Boolean(unpublishTarget)}
        onOpenChange={(open) => {
          if (!open) setUnpublishTarget(null);
        }}
        onConfirm={(reason) => {
          if (!unpublishTarget) return;
          void unpublishProjectAsync(unpublishTarget.id, reason).then((res) => {
            if (res.ok) showNotice('Project unpublished. Builder notified.');
            else showNotice(res.error ?? 'Failed to unpublish project.');
          });
        }}
      />

      <ArchiveProjectModal
        project={archiveTarget}
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) setArchiveTarget(null);
        }}
        onConfirm={(reason) => {
          if (!archiveTarget) return;
          void archiveProjectAsync(archiveTarget.id, reason).then((res) => {
            if (res.ok) {
              showNotice('Project archived permanently.');
            } else if (res.archiveBlocked) {
              setArchiveBlocked({ name: archiveTarget.name, details: res.archiveBlocked });
            } else {
              showNotice(res.error ?? 'Failed to archive project.');
            }
          });
        }}
      />

      <ArchiveBlockedModal
        open={Boolean(archiveBlocked)}
        onOpenChange={(open) => {
          if (!open) setArchiveBlocked(null);
        }}
        projectName={formatProjectName(archiveBlocked?.name ?? '')}
        details={archiveBlocked?.details ?? null}
      />
    </PageContainer>
  );
}
