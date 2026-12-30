'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Pencil,
  RefreshCw,
  Search,
  Video,
} from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { formatProjectName } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { apiClient, ApiClientError, resolveMediaUrl } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface VariantInventoryRow {
  id: number;
  project_id: number;
  project_name: string;
  project_code: string;
  project_status: string;
  city_name: string | null;
  variant_name: string;
  unit_type: string | null;
  total_units: number;
  available_units: number;
  area_min_sqft: number | null;
  area_max_sqft: number | null;
  price_min: number | null;
  price_max: number | null;
  super_builtup_area_sqft: number | null;
  carpet_area_sqft: number | null;
  total_price: number | null;
  reference_doc_url: string | null;
  reference_doc_name: string | null;
  video_link: string | null;
}

interface BuilderInventoryVariantsResponse {
  data: VariantInventoryRow[];
  stats: {
    total_variants: number;
    total_units: number;
    available_units: number;
  };
  projects: Array<{ id: number; name: string; project_code: string }>;
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

function fmtPrice(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '';
  if (v >= 10000000) return `₹${(v / 10000000).toFixed(2).replace(/\.00$/, '')} Cr`;
  if (v >= 100000) return `₹${(v / 100000).toFixed(2).replace(/\.00$/, '')} L`;
  return `₹${v.toLocaleString('en-IN')}`;
}

export function BuilderInventoryPage() {
  const qc = useQueryClient();
  const [searchInput, setSearchInput] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [projectId, setProjectId] = React.useState('all');
  const [page, setPage] = React.useState(1);

  const [editing, setEditing] = React.useState<VariantInventoryRow | null>(null);
  const [variantName, setVariantName] = React.useState('');
  const [unitType, setUnitType] = React.useState('');
  const [totalUnits, setTotalUnits] = React.useState('0');
  const [availableUnits, setAvailableUnits] = React.useState('0');
  const [superBuiltupArea, setSuperBuiltupArea] = React.useState('');
  const [carpetArea, setCarpetArea] = React.useState('');
  const [totalPrice, setTotalPrice] = React.useState('');
  const [videoLink, setVideoLink] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const inventoryQuery = useQuery({
    queryKey: ['builder-inventory-variants', search, projectId, page],
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccessResponse<BuilderInventoryVariantsResponse>>(
          '/project-configurations/builder',
          {
            params: {
              search: search || undefined,
              project_id: projectId !== 'all' ? Number(projectId) : undefined,
              page,
              limit: 25,
            },
          },
        )
      ).data,
  });

  const openEdit = (row: VariantInventoryRow) => {
    setEditing(row);
    setVariantName(row.variant_name);
    setUnitType(row.unit_type ?? '');
    setTotalUnits(String(row.total_units));
    setAvailableUnits(String(row.available_units));
    setSuperBuiltupArea(
      row.super_builtup_area_sqft !== null
        ? String(row.super_builtup_area_sqft)
        : row.area_max_sqft !== null
          ? String(row.area_max_sqft)
          : '',
    );
    setCarpetArea(
      row.carpet_area_sqft !== null
        ? String(row.carpet_area_sqft)
        : row.area_min_sqft !== null
          ? String(row.area_min_sqft)
          : '',
    );
    setTotalPrice(
      row.total_price !== null
        ? String(row.total_price)
        : row.price_min !== null
          ? String(row.price_min)
          : '',
    );
    setVideoLink(row.video_link ?? '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await apiClient.put(
        `/project-configurations/projects/${editing.project_id}/${editing.id}`,
        {
          variant_name: variantName.trim(),
          unit_type: unitType.trim() || null,
          total_units: Number(totalUnits) || 0,
          available_units: Number(availableUnits) || 0,
          super_builtup_area_sqft: superBuiltupArea.trim() ? Number(superBuiltupArea) : null,
          carpet_area_sqft: carpetArea.trim() ? Number(carpetArea) : null,
          total_price: totalPrice.trim() ? Number(totalPrice) : null,
          video_link: videoLink.trim() || null,
        },
      );
      setEditing(null);
      await qc.invalidateQueries({ queryKey: ['builder-inventory-variants'] });
      await qc.invalidateQueries({ queryKey: ['project-configurations'] });
      feedbackModal.success({
        title: 'Variant Updated',
        description: `"${variantName.trim()}" inventory has been updated.`,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Update Failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to update variant.',
      });
    } finally {
      setSaving(false);
    }
  };

  const rows = inventoryQuery.data?.data ?? [];
  const stats = inventoryQuery.data?.stats;
  const projects = inventoryQuery.data?.projects ?? [];
  const pg = inventoryQuery.data?.pagination;
  const bookedCount = Math.max(0, (stats?.total_units ?? 0) - (stats?.available_units ?? 0));

  return (
    <PageContainer className="w-full min-w-0 max-w-full space-y-5">
      <PageHeader
        title="Inventory (Variants)"
        description="Manage project configurations / variants, available quantities, and price ranges across all your projects."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void inventoryQuery.refetch()}
            className="h-9 gap-1.5 text-xs"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', inventoryQuery.isFetching && 'animate-spin')} />
            Refresh
          </Button>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Total Variants</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{stats?.total_variants ?? 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Total Units</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{stats?.total_units ?? 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Available</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {stats?.available_units ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Booked / Held</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {bookedCount}
          </p>
        </Card>
      </div>

      {/* Filters */}
      <Card className="border-border bg-card shadow-card">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search variant, unit type, or project..."
              className="h-9 bg-background pl-9 text-xs"
            />
          </div>
          <div className="w-56">
            <StaticDropdown
              options={[
                { value: 'all', label: 'All Projects' },
                ...projects.map((p) => ({
                  value: String(p.id),
                  label: `${p.name} (${p.project_code})`,
                })),
              ]}
              value={projectId}
              onChange={(v) => {
                if (typeof v === 'string') {
                  setProjectId(v);
                  setPage(1);
                }
              }}
              placeholder="All Projects"
              searchable
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>
        </CardContent>
      </Card>

      {/* Variants Table */}
      <Card className="overflow-hidden border-border bg-card shadow-card">
        <CardContent className="p-0">
          {inventoryQuery.isLoading ? (
            <div className="p-6"><LoadingState label="Loading variants..." /></div>
          ) : inventoryQuery.isError ? (
            <div className="p-6"><ErrorState onRetry={() => void inventoryQuery.refetch()} /></div>
          ) : rows.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title="No variants found"
                description="Open a project and add configurations / variants to manage inventory here."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/40 text-[11px] font-bold uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Project</th>
                    <th className="px-4 py-3">Variant</th>
                    <th className="px-4 py-3">Units (Avail / Total)</th>
                    <th className="px-4 py-3">Area (SBU / Carpet)</th>
                    <th className="px-4 py-3">Total Price</th>
                    <th className="px-4 py-3">Media</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => {
                    const displayPrice = r.total_price ?? r.price_min ?? r.price_max;
                    const priceLabel =
                      displayPrice !== null ? fmtPrice(displayPrice) : 'On request';
                    const superBuiltup = r.super_builtup_area_sqft ?? r.area_max_sqft;
                    const carpet = r.carpet_area_sqft ?? r.area_min_sqft;
                    const areaLabel =
                      superBuiltup !== null && carpet !== null
                        ? `${superBuiltup} / ${carpet} sqft`
                        : superBuiltup !== null
                          ? `SBU ${superBuiltup} sqft`
                          : carpet !== null
                            ? `Carpet ${carpet} sqft`
                            : '—';
                    return (
                      <tr key={r.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3">
                          <Link
                            href={`/builder/projects/${r.project_id}`}
                            className="font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            {formatProjectName(r.project_name)}
                          </Link>
                          <p className="text-[11px] text-muted-foreground">
                            {r.project_code}
                            {r.city_name ? ` · ${r.city_name}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-foreground">{r.variant_name}</p>
                          <p className="text-[11px] text-muted-foreground">{r.unit_type || '—'}</p>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold">
                          <span className="text-emerald-600 dark:text-emerald-400">
                            {r.available_units}
                          </span>{' '}
                          / {r.total_units}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{areaLabel}</td>
                        <td className="px-4 py-3 font-semibold text-foreground">{priceLabel}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            {r.reference_doc_url ? (
                              <a
                                href={resolveMediaUrl(r.reference_doc_url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-primary hover:underline"
                                title={r.reference_doc_name || 'Reference Doc'}
                              >
                                <FileText className="h-3.5 w-3.5" /> Doc
                              </a>
                            ) : null}
                            {r.video_link ? (
                              <a
                                href={r.video_link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-primary hover:underline"
                              >
                                <Video className="h-3.5 w-3.5" /> Video
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            ) : null}
                            {!r.reference_doc_url && !r.video_link ? (
                              <span className="text-muted-foreground">—</span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 gap-1 px-2.5 text-[11px]"
                              onClick={() => openEdit(r)}
                            >
                              <Pencil className="h-3 w-3" /> Update
                            </Button>
                            <Button asChild type="button" size="sm" variant="ghost" className="h-7 px-2 text-[11px]">
                              <Link href={`/builder/projects/${r.project_id}`}>Project</Link>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {pg && pg.total > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span>
                Page <strong className="text-foreground">{pg.current_page}</strong> of{' '}
                <strong className="text-foreground">{pg.total_pages}</strong> ({pg.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 gap-1 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= pg.total_pages}
                  onClick={() => setPage((p) => Math.min(pg.total_pages, p + 1))}
                  className="h-8 gap-1 text-xs"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Update Variant Modal */}
      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Update Variant Inventory</DialogTitle>
            <DialogDescription>
              {editing ? `${formatProjectName(editing.project_name)} · ${editing.variant_name}` : ''}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSave(e)} className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-1">
              <Label className="text-xs">Variant Name *</Label>
              <Input
                value={variantName}
                onChange={(e) => setVariantName(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>
            <div className="col-span-2 space-y-1">
              <Label className="text-xs">Unit Type</Label>
              <Input
                value={unitType}
                onChange={(e) => setUnitType(e.target.value)}
                placeholder="e.g. 3 BHK, 1 RK"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Total Units *</Label>
              <Input
                type="number"
                min="0"
                value={totalUnits}
                onChange={(e) => setTotalUnits(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Available Units *</Label>
              <Input
                type="number"
                min="0"
                value={availableUnits}
                onChange={(e) => setAvailableUnits(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Super Built-up Area (sqft)</Label>
              <Input
                type="number"
                min="0"
                value={superBuiltupArea}
                onChange={(e) => setSuperBuiltupArea(e.target.value)}
                placeholder="e.g. 1450"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Carpet Area (sqft)</Label>
              <Input
                type="number"
                min="0"
                value={carpetArea}
                onChange={(e) => setCarpetArea(e.target.value)}
                placeholder="e.g. 1200"
                className="h-9 text-xs"
              />
            </div>
            <div className="col-span-2 space-y-1">
              <Label className="text-xs">Total Price (₹)</Label>
              <Input
                type="number"
                min="0"
                value={totalPrice}
                onChange={(e) => setTotalPrice(e.target.value)}
                placeholder="e.g. 6500000"
                className="h-9 text-xs"
              />
            </div>
            <div className="col-span-2 space-y-1">
              <Label className="text-xs">Video Link</Label>
              <Input
                type="url"
                value={videoLink}
                onChange={(e) => setVideoLink(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="h-9 text-xs"
              />
            </div>
            <DialogFooter className="col-span-2 mt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
