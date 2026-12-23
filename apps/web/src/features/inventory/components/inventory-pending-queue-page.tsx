'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  MoreVertical,
  XCircle,
} from 'lucide-react';
import type { DropdownOption, SortDirection } from '@real-estate/shared';
import { SearchInput } from '@/components/common/search-input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { encodeRouteId } from '@/lib/url-id';
import { useBuildersStore } from '@/features/builders/stores/builders-store';
import { useCitiesStore } from '@/features/cities/stores/cities-store';
import { useProjectsStore } from '@/features/projects/stores/projects-store';
import {
  MAX_BULK_VERIFY_IDS,
  formatRelativeTime,
} from '../data/mock-inventory-data';
import { useInventoryStore } from '../stores/inventory-store';
import type { BulkVerifyResult, UnitChangeRequest } from '../types';
import {
  BulkVerifyModal,
  ChangeTypeBadge,
  RejectChangeModal,
  VerifyChangeModal,
  formatChangeDiffSummary,
} from './inventory-modals';

const CHANGE_TYPE_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Changes' },
  { value: 'price', label: 'Price' },
  { value: 'status', label: 'Status' },
  { value: 'new_unit', label: 'New Unit' },
  { value: 'removal', label: 'Removal' },
];

export interface InventoryPendingQueuePageProps {
  roleScope: 'super_admin' | 'city_admin';
  scopedCityId?: number;
}

export function InventoryPendingQueuePage({
  roleScope,
  scopedCityId,
}: InventoryPendingQueuePageProps): React.JSX.Element {
  const requests = useInventoryStore((s) => s.requests);
  const isLoading = useInventoryStore((s) => s.isLoading);
  const loadInventory = useInventoryStore((s) => s.loadInventory);
  const verifySingleAsync = useInventoryStore((s) => s.verifySingleAsync);
  const rejectSingleAsync = useInventoryStore((s) => s.rejectSingleAsync);
  const bulkVerifyAsync = useInventoryStore((s) => s.bulkVerifyAsync);
  const cities = useCitiesStore((s) => s.cities);
  const loadCities = useCitiesStore((s) => s.loadCities);
  const builders = useBuildersStore((s) => s.builders);
  const loadBuilders = useBuildersStore((s) => s.loadBuilders);
  const projects = useProjectsStore((s) => s.projects);
  const loadProjects = useProjectsStore((s) => s.loadProjects);

  React.useEffect(() => {
    void loadInventory(true);
    void loadCities(true);
    void loadBuilders(true);
    void loadProjects(true);
  }, [loadInventory, loadCities, loadBuilders, loadProjects]);

  const [search, setSearch] = React.useState('');
  const [cityFilter, setCityFilter] = React.useState('all');
  const [builderFilter, setBuilderFilter] = React.useState('all');
  const [projectFilter, setProjectFilter] = React.useState('all');
  const [typeFilter, setTypeFilter] = React.useState('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [sortBy, setSortBy] = React.useState('submitted_at');
  const [sortOrder, setSortOrder] = React.useState<SortDirection>('asc');

  const [selectedIds, setSelectedIds] = React.useState<number[]>([]);
  const [verifyTarget, setVerifyTarget] = React.useState<UnitChangeRequest | null>(null);
  const [rejectTarget, setRejectTarget] = React.useState<UnitChangeRequest | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = React.useState(false);
  const [bulkResult, setBulkResult] = React.useState<BulkVerifyResult | null>(null);
  const [notice, setNotice] = React.useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const detailBasePath =
    roleScope === 'city_admin'
      ? '/city-admin/inventory/verification'
      : '/super-admin/inventory/pending';

  const showNotice = React.useCallback((type: 'ok' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4000);
  }, []);

  const cityOptions = React.useMemo<DropdownOption<string>[]>(() => {
    const map = new Map<number, string>();
    for (const c of cities) map.set(c.id, `${c.name} (${c.state.code})`);
    for (const r of requests) map.set(r.city.id, r.city.name);
    return [
      { value: 'all', label: 'All Cities' },
      ...Array.from(map.entries()).map(([id, label]) => ({ value: String(id), label })),
    ];
  }, [cities, requests]);

  const builderOptions = React.useMemo<DropdownOption<string>[]>(() => {
    const map = new Map<number, string>();
    for (const b of builders) map.set(b.id, b.name);
    for (const r of requests) map.set(r.builder.id, r.builder.name);
    return [
      { value: 'all', label: 'All Builders' },
      ...Array.from(map.entries()).map(([id, label]) => ({ value: String(id), label })),
    ];
  }, [builders, requests]);

  const projectOptions = React.useMemo<DropdownOption<string>[]>(() => {
    const map = new Map<number, { name: string; city_id: number; builder_id: number }>();
    for (const p of projects) {
      map.set(p.id, { name: p.name, city_id: p.city.id, builder_id: p.builder.id });
    }
    for (const r of requests) {
      map.set(r.project.id, { name: r.project.name, city_id: r.city.id, builder_id: r.builder.id });
    }
    const filteredProjects = Array.from(map.entries()).filter(([, p]) => {
      if (roleScope === 'city_admin' && scopedCityId !== undefined && p.city_id !== scopedCityId) return false;
      if (roleScope === 'super_admin' && cityFilter !== 'all' && String(p.city_id) !== cityFilter) {
        return false;
      }
      if (builderFilter !== 'all' && String(p.builder_id) !== builderFilter) return false;
      return true;
    });
    return [
      { value: 'all', label: 'All Projects' },
      ...filteredProjects.map(([id, p]) => ({ value: String(id), label: p.name })),
    ];
  }, [projects, requests, roleScope, scopedCityId, cityFilter, builderFilter]);

  const allPendingInScope = React.useMemo(
    () =>
      requests.filter((r) => {
        if (r.status !== 'pending') return false;
        if (roleScope === 'city_admin' && scopedCityId !== undefined && r.city.id !== scopedCityId) return false;
        return true;
      }),
    [requests, roleScope, scopedCityId],
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPendingInScope
      .filter((r) => {
        if (roleScope === 'super_admin' && cityFilter !== 'all' && String(r.city.id) !== cityFilter) {
          return false;
        }
        if (builderFilter !== 'all' && String(r.builder.id) !== builderFilter) return false;
        if (projectFilter !== 'all' && String(r.project.id) !== projectFilter) return false;
        if (typeFilter !== 'all' && r.change_type !== typeFilter) return false;
        if (dateFrom && r.submitted_at.slice(0, 10) < dateFrom) return false;
        if (dateTo && r.submitted_at.slice(0, 10) > dateTo) return false;
        if (q) {
          const hay = `${r.unit_number} ${r.project.name} ${r.project.project_code} ${r.builder.name}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortOrder === 'asc' ? 1 : -1;
        if (sortBy === 'project') return a.project.name.localeCompare(b.project.name) * dir;
        if (sortBy === 'unit_number') return a.unit_number.localeCompare(b.unit_number) * dir;
        return (new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime()) * dir;
      });
  }, [
    allPendingInScope,
    roleScope,
    cityFilter,
    builderFilter,
    projectFilter,
    typeFilter,
    dateFrom,
    dateTo,
    search,
    sortBy,
    sortOrder,
  ]);

  const visibleIds = React.useMemo(() => filtered.map((r) => r.id), [filtered]);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const selectedRequests = React.useMemo(
    () => allPendingInScope.filter((r) => selectedIds.includes(r.id)),
    [allPendingInScope, selectedIds],
  );

  function toggleRow(id: number): void {
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length >= MAX_BULK_VERIFY_IDS
          ? prev
          : [...prev, id],
    );
  }

  function toggleAllVisible(): void {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => {
        const merged = Array.from(new Set([...prev, ...visibleIds]));
        return merged.slice(0, MAX_BULK_VERIFY_IDS);
      });
    }
  }

  function clearFilters(): void {
    setSearch('');
    setCityFilter('all');
    setBuilderFilter('all');
    setProjectFilter('all');
    setTypeFilter('all');
    setDateFrom('');
    setDateTo('');
  }

  function handleSort(col: string): void {
    if (sortBy === col) {
      setSortOrder((p) => (p === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortOrder('asc');
    }
  }

  const columns: DataTableColumn<UnitChangeRequest>[] = [
    {
      key: 'select',
      header: '',
      className: 'w-10',
      cell: (row) => (
        <input
          type="checkbox"
          aria-label={`Select unit ${row.unit_number}`}
          checked={selectedIds.includes(row.id)}
          onChange={() => toggleRow(row.id)}
          className="h-4 w-4 accent-primary"
        />
      ),
    },
    {
      key: 'project',
      header: 'Project',
      sortable: true,
      cell: (row) => (
        <div className="min-w-[160px]">
          <Link
            href={`${detailBasePath}/${encodeRouteId(row.id)}`}
            className="font-medium text-foreground hover:text-primary hover:underline"
          >
            {row.project.name}
          </Link>
          <p className="text-[11px] text-muted-foreground">
            {row.project.project_code} · {row.builder.name}
          </p>
        </div>
      ),
    },
    {
      key: 'city',
      header: 'City',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.city.name} ({row.city.state_code})
        </span>
      ),
    },
    {
      key: 'unit_number',
      header: 'Unit',
      sortable: true,
      cell: (row) => (
        <span className="font-mono text-sm font-medium text-foreground">{row.unit_number}</span>
      ),
    },
    {
      key: 'change_type',
      header: 'Change',
      cell: (row) => <ChangeTypeBadge type={row.change_type} />,
    },
    {
      key: 'diff',
      header: 'Old → New',
      cell: (row) => (
        <span className="text-xs font-medium text-foreground">{formatChangeDiffSummary(row)}</span>
      ),
    },
    {
      key: 'submitted_at',
      header: 'Submitted',
      sortable: true,
      cell: (row) => (
        <span className="text-xs text-muted-foreground">{formatRelativeTime(row.submitted_at)}</span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
            <Link
              href={`${detailBasePath}/${encodeRouteId(row.id)}`}
              aria-label={`Review ${row.unit_number}`}
            >
              <Eye className="h-4 w-4" />
            </Link>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${row.unit_number}`}>
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem asChild>
                <Link href={`${detailBasePath}/${encodeRouteId(row.id)}`}>
                  <Eye className="mr-2 h-4 w-4" /> View / Review
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setVerifyTarget(row)}>
                <CheckCircle2 className="mr-2 h-4 w-4" /> Verify
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => setRejectTarget(row)}
              >
                <XCircle className="mr-2 h-4 w-4" /> Reject
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  const hasActiveFilters =
    Boolean(search.trim()) ||
    cityFilter !== 'all' ||
    builderFilter !== 'all' ||
    projectFilter !== 'all' ||
    typeFilter !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={`Inventory Verification (${allPendingInScope.length} pending)`}
        description="Verify builder-proposed unit price, status, new unit, and removal requests before updating customer-visible inventory."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              showNotice('ok', 'InventoryChanges_2026-12-20.xlsx export queued (preview mode).')
            }
          >
            <FileSpreadsheet className="mr-1.5 h-4 w-4" />
            Export Excel
          </Button>
        }
      />

      {notice ? (
        <div
          className={
            notice.type === 'ok'
              ? 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400'
              : 'rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'
          }
        >
          {notice.text}
        </div>
      ) : null}

      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-60">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search unit, project, builder..."
            />
          </div>
          {roleScope === 'super_admin' ? (
            <div className="w-40">
              <StaticDropdown<string>
                options={cityOptions}
                value={cityFilter}
                onChange={(val) => {
                  setCityFilter((val as string) ?? 'all');
                  setProjectFilter('all');
                }}
                placeholder="City"
              />
            </div>
          ) : null}
          <div className="w-44">
            <StaticDropdown<string>
              options={builderOptions}
              value={builderFilter}
              onChange={(val) => {
                setBuilderFilter((val as string) ?? 'all');
                setProjectFilter('all');
              }}
              placeholder="Builder"
            />
          </div>
          <div className="w-48">
            <StaticDropdown<string>
              options={projectOptions}
              value={projectFilter}
              onChange={(val) => setProjectFilter((val as string) ?? 'all')}
              placeholder="Project"
            />
          </div>
          <div className="w-36">
            <StaticDropdown<string>
              options={CHANGE_TYPE_OPTIONS}
              value={typeFilter}
              onChange={(val) => setTypeFilter((val as string) ?? 'all')}
              placeholder="Change Type"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">Submitted:</span>
            <Input
              type="date"
              aria-label="Date From"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-8 w-36 text-xs"
            />
            <span className="text-muted-foreground">to</span>
            <Input
              type="date"
              aria-label="Date To"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-8 w-36 text-xs"
            />
            {hasActiveFilters ? (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                Clear Filters
              </Button>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={visibleIds.length === 0}
              onClick={toggleAllVisible}
            >
              {allVisibleSelected ? 'Deselect Visible' : 'Select Visible'}
            </Button>
          </div>
        </div>
      </Card>

      {selectedRequests.length > 0 ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-primary/30 bg-primary/5 px-4 py-3">
          <span className="text-sm font-medium text-foreground">
            {selectedRequests.length} item(s) selected
          </span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setSelectedIds([])}>
              Clear Selection
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setBulkResult(null);
                setBulkModalOpen(true);
              }}
            >
              <CheckCircle2 className="mr-1.5 h-4 w-4" />
              Bulk Verify ({selectedRequests.length})
            </Button>
          </div>
        </Card>
      ) : null}

      {isLoading && requests.length === 0 ? (
        <DataTable
          columns={columns}
          data={[]}
          rowKey={(row) => String(row.id)}
          isLoading
        />
      ) : allPendingInScope.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-3 p-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h3 className="text-lg font-semibold text-foreground">
            All caught up! No pending inventory changes. 🎉
          </h3>
          <p className="max-w-sm text-sm text-muted-foreground">
            All builder-proposed unit price, status, addition, and removal requests have been verified.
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
          emptyTitle="No changes found matching filters"
          emptyDescription="Try adjusting or clearing your filters."
        />
      )}

      <VerifyChangeModal
        request={verifyTarget}
        open={Boolean(verifyTarget)}
        onOpenChange={(open) => {
          if (!open) setVerifyTarget(null);
        }}
        onConfirm={() => {
          if (!verifyTarget) return;
          void verifySingleAsync(verifyTarget.id).then((res) => {
            if (res.ok) {
              setSelectedIds((prev) => prev.filter((id) => id !== verifyTarget.id));
              showNotice('ok', 'Change verified and customer-visible inventory updated.');
            } else {
              showNotice('error', res.error ?? 'Failed to verify change.');
            }
          });
        }}
      />

      <RejectChangeModal
        request={rejectTarget}
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null);
        }}
        onConfirm={(reason) => {
          if (!rejectTarget) return;
          void rejectSingleAsync(rejectTarget.id, reason).then((res) => {
            if (res.ok) {
              setSelectedIds((prev) => prev.filter((id) => id !== rejectTarget.id));
              showNotice('ok', 'Change rejected. Builder notified.');
            } else {
              showNotice('error', res.error ?? 'Failed to reject change.');
            }
          });
        }}
      />

      <BulkVerifyModal
        selectedRequests={selectedRequests}
        open={bulkModalOpen}
        onOpenChange={(open) => {
          setBulkModalOpen(open);
          if (!open) setBulkResult(null);
        }}
        result={bulkResult}
        onConfirm={() => {
          void bulkVerifyAsync(selectedRequests.map((r) => r.id)).then((res) => {
            if (res.ok && res.result) {
              setBulkResult(res.result);
              const verifiedIds = new Set(res.result.verified.map((v) => v.id));
              setSelectedIds((prev) => prev.filter((id) => !verifiedIds.has(id)));
              showNotice(
                res.result.summary.failed > 0 ? 'error' : 'ok',
                `${res.result.summary.verified} verified, ${res.result.summary.failed} failed.`,
              );
            } else {
              showNotice('error', res.error ?? 'Bulk verify failed.');
            }
          });
        }}
      />
    </PageContainer>
  );
}
