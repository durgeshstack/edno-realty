'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Clock, ListChecks, Package, Plus, Search } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  builderInventoryApi,
  type BuilderInventoryFiltersResponse,
  type BuilderInventoryStatsResponse,
  type BuilderInventoryUnitItem,
  type ProposableUnitStatus,
  type UnitStatus,
} from '../api/builder-inventory-api';

const UNIT_STATUS_BADGE: Record<UnitStatus, string> = {
  available: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-400',
  on_hold: 'bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-400',
  booked: 'bg-blue-500/15 text-blue-700 border-blue-500/30 dark:text-blue-400',
  sold: 'bg-slate-500/15 text-slate-700 border-slate-500/30 dark:text-slate-300',
  blocked: 'bg-destructive/15 text-destructive border-destructive/30',
};

const UNIT_TYPE_OPTIONS: DropdownOption<string>[] = [
  { value: '1 BHK', label: '1 BHK' },
  { value: '2 BHK', label: '2 BHK' },
  { value: '3 BHK', label: '3 BHK' },
  { value: '4 BHK', label: '4 BHK' },
  { value: 'Villa', label: 'Villa' },
  { value: 'Plot', label: 'Plot' },
  { value: 'Commercial', label: 'Commercial' },
];

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function BuilderInventoryPage(): React.JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [projectId, setProjectId] = React.useState(searchParams.get('project_id') || 'all');
  const [unitStatus, setUnitStatus] = React.useState(searchParams.get('status') || 'all');
  const [pendingOnly, setPendingOnly] = React.useState(searchParams.get('pending') === 'true');
  const [search, setSearch] = React.useState(searchParams.get('search') || '');
  const [page, setPage] = React.useState(1);

  const [units, setUnits] = React.useState<BuilderInventoryUnitItem[]>([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [stats, setStats] = React.useState<BuilderInventoryStatsResponse | null>(null);
  const [filtersData, setFiltersData] = React.useState<BuilderInventoryFiltersResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  // Bulk selection
  const [selectedIds, setSelectedIds] = React.useState<number[]>([]);
  const [bulkOpen, setBulkOpen] = React.useState(false);
  const [bulkMode, setBulkMode] = React.useState<'same' | 'per_unit'>('same');
  const [samePrice, setSamePrice] = React.useState('');
  const [perUnitPrices, setPerUnitPrices] = React.useState<Record<number, string>>({});
  const [bulkNotes, setBulkNotes] = React.useState('');
  const [submittingBulk, setSubmittingBulk] = React.useState(false);

  // Add New Unit modal
  const [addOpen, setAddOpen] = React.useState(false);
  const [newProjId, setNewProjId] = React.useState('');
  const [newUnitNum, setNewUnitNum] = React.useState('');
  const [newFloor, setNewFloor] = React.useState('');
  const [newType, setNewType] = React.useState('2 BHK');
  const [newArea, setNewArea] = React.useState('1000');
  const [newPrice, setNewPrice] = React.useState('4500000');
  const [newStatus, setNewStatus] = React.useState<ProposableUnitStatus>('available');
  const [newNotes, setNewNotes] = React.useState('');
  const [submittingNew, setSubmittingNew] = React.useState(false);
  const [modalError, setModalError] = React.useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    showFeedbackFromNotice(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [listRes, statsRes, filtersRes] = await Promise.all([
        builderInventoryApi.list({
          project_id: projectId,
          status: unitStatus,
          pending_only: pendingOnly,
          search,
          page,
          limit: 20,
        }),
        builderInventoryApi.getStats(),
        builderInventoryApi.getFilters(),
      ]);
      setUnits(listRes.units);
      setTotal(listRes.pagination.total);
      setTotalPages(listRes.pagination.total_pages);
      setStats(statsRes);
      setFiltersData(filtersRes);
      if (!newProjId && filtersRes.projects.length > 0) {
        setNewProjId(String(filtersRes.projects[0]!.id));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load inventory.');
    } finally {
      setLoading(false);
    }
  }, [newProjId, page, pendingOnly, projectId, search, unitStatus]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const projectOptions = React.useMemo<DropdownOption<string>[]>(() => {
    return [
      { value: 'all', label: 'All Published Projects' },
      ...(filtersData?.projects.map((p) => ({ value: String(p.id), label: p.name })) ?? []),
    ];
  }, [filtersData]);

  const statusOptions = React.useMemo<DropdownOption<string>[]>(() => {
    return [
      { value: 'all', label: 'All Unit Statuses' },
      ...(filtersData?.unit_statuses ?? []),
    ];
  }, [filtersData]);

  const selectableUnits = React.useMemo(
    () => units.filter((u) => u.status !== 'booked' && u.status !== 'sold'),
    [units],
  );

  const selectedUnits = React.useMemo(
    () => units.filter((u) => selectedIds.includes(u.id)),
    [selectedIds, units],
  );

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const openBulkModal = () => {
    setModalError(null);
    setBulkMode('same');
    setSamePrice('');
    const initPrices: Record<number, string> = {};
    for (const u of selectedUnits) {
      initPrices[u.id] = String(u.price);
    }
    setPerUnitPrices(initPrices);
    setBulkNotes('');
    setBulkOpen(true);
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    const items = selectedUnits.map((u) => ({
      unit_id: u.id,
      new_price: Number(bulkMode === 'same' ? samePrice : perUnitPrices[u.id]),
    }));

    if (items.some((i) => !Number.isFinite(i.new_price) || i.new_price <= 0)) {
      setModalError('All selected units must have a valid positive price.');
      return;
    }

    setSubmittingBulk(true);
    try {
      const res = await builderInventoryApi.proposeBulkPriceChange({
        items,
        notes: bulkNotes.trim() || undefined,
      });
      setBulkOpen(false);
      setSelectedIds([]);
      showToast(res.message);
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to propose bulk price change.');
    } finally {
      setSubmittingBulk(false);
    }
  };

  const handleNewUnitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (!newProjId) {
      setModalError('Please select a published project.');
      return;
    }
    setSubmittingNew(true);
    try {
      const res = await builderInventoryApi.proposeNewUnit({
        project_id: Number(newProjId),
        unit_number: newUnitNum.trim(),
        floor: newFloor.trim(),
        unit_type: newType,
        area_sqft: Number(newArea),
        price: Number(newPrice),
        status: newStatus,
        notes: newNotes.trim() || undefined,
      });
      setAddOpen(false);
      setNewUnitNum('');
      setNewFloor('');
      setNewNotes('');
      showToast(res.message);
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to propose new unit.');
    } finally {
      setSubmittingNew(false);
    }
  };

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title="Inventory"
          description="Propose price changes, status updates, new units, or unit removals on your published projects (admin verification required)."
        />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/builder/inventory/change-requests">
              <ListChecks className="mr-1.5 h-4 w-4" />
              Change Requests ({stats?.pending_changes.total ?? 0})
            </Link>
          </Button>
          <Button
            onClick={() => {
              setModalError(null);
              setAddOpen(true);
            }}
            disabled={!filtersData || filtersData.projects.length === 0}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add New Unit
          </Button>
        </div>
      </div>

      {toastMsg ? (
        <Card className="border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400">
          {toastMsg}
        </Card>
      ) : null}

      {errorMsg ? (
        <Card className="flex items-center justify-between border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <span>{errorMsg}</span>
          <Button variant="outline" size="sm" onClick={() => void loadAll()}>
            Retry
          </Button>
        </Card>
      ) : null}

      {/* KPI Mini Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Total Units', value: stats?.total_units ?? 0 },
          { label: 'Available', value: stats?.by_status.available ?? 0 },
          { label: 'Booked', value: stats?.by_status.booked ?? 0 },
          { label: 'Sold', value: stats?.by_status.sold ?? 0 },
          { label: 'Blocked', value: stats?.by_status.blocked ?? 0 },
          { label: 'Pending Changes', value: stats?.pending_changes.total ?? 0 },
        ].map((k) => (
          <Card key={k.label} className="p-3">
            <p className="text-xs text-muted-foreground">{k.label}</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{k.value}</p>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search unit # or project..."
              className="pl-9"
            />
          </div>
          <StaticDropdown<string>
            options={projectOptions}
            value={projectId}
            onChange={(val) => {
              setProjectId(typeof val === 'string' ? val : 'all');
              setPage(1);
            }}
          />
          <StaticDropdown<string>
            options={statusOptions}
            value={unitStatus}
            onChange={(val) => {
              setUnitStatus(typeof val === 'string' ? val : 'all');
              setPage(1);
            }}
          />
          <label className="flex cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 text-xs">
            <input
              type="checkbox"
              checked={pendingOnly}
              onChange={(e) => {
                setPendingOnly(e.target.checked);
                setPage(1);
              }}
            />
            <span>Pending changes only</span>
          </label>
        </div>
      </Card>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 ? (
        <Card className="flex items-center justify-between border-primary/40 bg-primary/5 p-3 text-xs">
          <span className="font-medium">{selectedIds.length} unit(s) selected</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setSelectedIds([])}>
              Clear
            </Button>
            <Button size="sm" onClick={openBulkModal}>
              Bulk Price Change
            </Button>
          </div>
        </Card>
      ) : null}

      {/* Table */}
      {filtersData && filtersData.projects.length === 0 ? (
        <Card className="space-y-3 p-10 text-center">
          <Package className="mx-auto h-10 w-10 text-muted-foreground/60" />
          <p className="text-sm font-medium">No published projects yet</p>
          <p className="text-xs text-muted-foreground">
            Publish a project first under Projects before managing post-publish inventory proposals.
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link href="/builder/projects">Create a Project First</Link>
          </Button>
        </Card>
      ) : loading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">Loading inventory...</Card>
      ) : units.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          No units found matching your filters.
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="p-3">
                  <input
                    type="checkbox"
                    aria-label="Select all available units"
                    checked={
                      selectableUnits.length > 0 &&
                      selectableUnits.every((u) => selectedIds.includes(u.id))
                    }
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIds(selectableUnits.map((u) => u.id));
                      } else {
                        setSelectedIds([]);
                      }
                    }}
                  />
                </th>
                <th className="p-3">Unit</th>
                <th className="p-3">Project</th>
                <th className="p-3">Type</th>
                <th className="p-3">Area</th>
                <th className="p-3">Verified Price</th>
                <th className="p-3">Status</th>
                <th className="p-3">Pending</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {units.map((u) => {
                const locked = u.status === 'booked' || u.status === 'sold';
                return (
                  <tr
                    key={u.id}
                    className="cursor-pointer hover:bg-muted/30"
                    onClick={() => router.push(`/builder/inventory/units/${u.id}`)}
                  >
                    <td className="p-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        disabled={locked}
                        checked={selectedIds.includes(u.id)}
                        onChange={() => toggleSelect(u.id)}
                        aria-label={`Select ${u.unit_number}`}
                      />
                    </td>
                    <td className="p-3 font-mono font-semibold text-foreground">{u.unit_number}</td>
                    <td className="p-3">{u.project.name}</td>
                    <td className="p-3">{u.unit_type}</td>
                    <td className="p-3 tabular-nums">{u.area_sqft} sqft</td>
                    <td className="p-3 font-medium tabular-nums">{formatInr(u.price)}</td>
                    <td className="p-3">
                      <span
                        className={cn(
                          'inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize',
                          UNIT_STATUS_BADGE[u.status],
                        )}
                      >
                        {u.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="p-3">
                      {u.pending_changes.length > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                          <Clock className="h-3 w-3" />
                          {u.pending_changes[0]!.change_type.replace('_', ' ')}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/builder/inventory/units/${u.id}`}>View</Link>
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {/* Pagination */}
      {totalPages > 1 ? (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Page {page} of {totalPages} ({total} units)
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}

      {/* Bulk Price Change Modal */}
      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Bulk Price Change ({selectedUnits.length} units)</DialogTitle>
            <DialogDescription>
              All proposed price changes will be queued for admin verification.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleBulkSubmit(e)} className="space-y-4">
            {modalError ? (
              <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                {modalError}
              </div>
            ) : null}

            <div className="flex gap-4 text-xs">
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  checked={bulkMode === 'same'}
                  onChange={() => setBulkMode('same')}
                />
                Same price for all
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  checked={bulkMode === 'per_unit'}
                  onChange={() => setBulkMode('per_unit')}
                />
                Per-unit prices
              </label>
            </div>

            {bulkMode === 'same' ? (
              <div className="space-y-1.5">
                <Label htmlFor="bulk-same-price">New Price (₹) *</Label>
                <Input
                  id="bulk-same-price"
                  type="number"
                  min={1}
                  value={samePrice}
                  onChange={(e) => setSamePrice(e.target.value)}
                  required
                />
              </div>
            ) : (
              <div className="max-h-60 space-y-2 overflow-y-auto">
                {selectedUnits.map((u) => (
                  <div key={u.id} className="grid grid-cols-3 items-center gap-2 text-xs">
                    <span className="font-mono font-medium">{u.unit_number}</span>
                    <span className="text-muted-foreground">{formatInr(u.price)}</span>
                    <Input
                      type="number"
                      min={1}
                      value={perUnitPrices[u.id] ?? ''}
                      onChange={(e) =>
                        setPerUnitPrices((prev) => ({ ...prev, [u.id]: e.target.value }))
                      }
                      required
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="bulk-notes">Notes (optional)</Label>
              <Input
                id="bulk-notes"
                value={bulkNotes}
                onChange={(e) => setBulkNotes(e.target.value)}
                placeholder="Reason for price revision..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBulkOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingBulk}>
                {submittingBulk ? 'Proposing...' : `Propose ${selectedUnits.length} Changes`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add New Unit Modal */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Propose New Unit</DialogTitle>
            <DialogDescription>
              The new unit will be pending admin verification before appearing on the customer portal.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleNewUnitSubmit(e)} className="space-y-4">
            {modalError ? (
              <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                {modalError}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label>Published Project *</Label>
              <StaticDropdown<string>
                options={filtersData?.projects.map((p) => ({ value: String(p.id), label: p.name })) ?? []}
                value={newProjId}
                onChange={(val) => setNewProjId(typeof val === 'string' ? val : '')}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="new-unit-num">Unit Number *</Label>
                <Input
                  id="new-unit-num"
                  value={newUnitNum}
                  onChange={(e) => setNewUnitNum(e.target.value)}
                  placeholder="A-201"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-unit-floor">Floor *</Label>
                <Input
                  id="new-unit-floor"
                  value={newFloor}
                  onChange={(e) => setNewFloor(e.target.value)}
                  placeholder="2"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Unit Type *</Label>
                <StaticDropdown<string>
                  options={UNIT_TYPE_OPTIONS}
                  value={newType}
                  onChange={(val) => setNewType(typeof val === 'string' ? val : '2 BHK')}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Status *</Label>
                <StaticDropdown<string>
                  options={[
                    { value: 'available', label: 'Available' },
                    { value: 'on_hold', label: 'On Hold' },
                    { value: 'blocked', label: 'Blocked' },
                  ]}
                  value={newStatus}
                  onChange={(val) =>
                    setNewStatus((typeof val === 'string' ? val : 'available') as ProposableUnitStatus)
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-unit-area">Area (sqft) *</Label>
                <Input
                  id="new-unit-area"
                  type="number"
                  min={100}
                  max={10000}
                  value={newArea}
                  onChange={(e) => setNewArea(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-unit-price">Price (₹) *</Label>
                <Input
                  id="new-unit-price"
                  type="number"
                  min={1}
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-unit-notes">Notes (optional)</Label>
              <Input
                id="new-unit-notes"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Additional tower wing release..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingNew}>
                {submittingNew ? 'Proposing...' : 'Propose New Unit'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
