'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiClient, resolveMediaUrl } from '@/lib/api-client';

export interface ProjectConfigurationItem {
  id: number;
  project_id: number;
  variant_name: string;
  unit_type: string | null;
  total_units: number;
  available_units: number;
  area_min_sqft: number | null;
  area_max_sqft: number | null;
  price_min: number | null;
  price_max: number | null;
  reference_doc_url: string | null;
  reference_doc_name: string | null;
  video_link: string | null;
}

function fmtPrice(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '';
  if (v >= 10000000) return `₹${(v / 10000000).toFixed(2).replace(/\.00$/, '')} Cr`;
  if (v >= 100000) return `₹${(v / 100000).toFixed(2).replace(/\.00$/, '')} L`;
  return `₹${v.toLocaleString('en-IN')}`;
}

export function ProjectConfigurationsTab({
  projectId,
  canEdit,
  unitTypeSuggestions = [],
}: {
  projectId: number;
  canEdit: boolean;
  unitTypeSuggestions?: string[];
}) {
  const qc = useQueryClient();
  const [editingId, setEditingId] = React.useState<number | null>(null);
  const [variantName, setVariantName] = React.useState('');
  const [unitType, setUnitType] = React.useState('');
  const [totalUnits, setTotalUnits] = React.useState('10');
  const [areaMin, setAreaMin] = React.useState('');
  const [areaMax, setAreaMax] = React.useState('');
  const [priceMin, setPriceMin] = React.useState('');
  const [priceMax, setPriceMax] = React.useState('');
  const [videoLink, setVideoLink] = React.useState('');
  const [docFile, setDocFile] = React.useState<File | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [msg, setMsg] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const configsQuery = useQuery({
    queryKey: ['project-configurations', projectId],
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccessResponse<ProjectConfigurationItem[]>>(
          `/project-configurations/projects/${projectId}`,
        )
      ).data,
  });

  const resetForm = () => {
    setEditingId(null);
    setVariantName('');
    setUnitType('');
    setTotalUnits('10');
    setAreaMin('');
    setAreaMax('');
    setPriceMin('');
    setPriceMax('');
    setVideoLink('');
    setDocFile(null);
  };

  const startEdit = (c: ProjectConfigurationItem) => {
    setEditingId(c.id);
    setVariantName(c.variant_name);
    setUnitType(c.unit_type ?? '');
    setTotalUnits(String(c.total_units));
    setAreaMin(c.area_min_sqft !== null ? String(c.area_min_sqft) : '');
    setAreaMax(c.area_max_sqft !== null ? String(c.area_max_sqft) : '');
    setPriceMin(c.price_min !== null ? String(c.price_min) : '');
    setPriceMax(c.price_max !== null ? String(c.price_max) : '');
    setVideoLink(c.video_link ?? '');
    setDocFile(null);
    setMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!variantName.trim()) {
      setMsg({ type: 'err', text: 'Variant name is required.' });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const payload = {
        variant_name: variantName.trim(),
        unit_type: unitType.trim() || null,
        total_units: Number(totalUnits) || 0,
        area_min_sqft: areaMin.trim() ? Number(areaMin) : null,
        area_max_sqft: areaMax.trim() ? Number(areaMax) : null,
        price_min: priceMin.trim() ? Number(priceMin) : null,
        price_max: priceMax.trim() ? Number(priceMax) : null,
        video_link: videoLink.trim() || null,
      };

      const saved = editingId
        ? (
            await apiClient.put<ApiSuccessResponse<ProjectConfigurationItem>>(
              `/project-configurations/projects/${projectId}/${editingId}`,
              payload,
            )
          ).data
        : (
            await apiClient.post<ApiSuccessResponse<ProjectConfigurationItem>>(
              `/project-configurations/projects/${projectId}`,
              payload,
            )
          ).data;

      if (docFile) {
        const fd = new FormData();
        fd.append('file', docFile);
        await apiClient.post(
          `/project-configurations/projects/${projectId}/${saved.id}/doc`,
          fd,
        );
      }

      await qc.invalidateQueries({ queryKey: ['project-configurations', projectId] });
      setMsg({ type: 'ok', text: editingId ? 'Variant updated.' : 'Variant added.' });
      resetForm();
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save variant.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setMsg(null);
    try {
      await apiClient.delete(`/project-configurations/projects/${projectId}/${id}`);
      await qc.invalidateQueries({ queryKey: ['project-configurations', projectId] });
      setMsg({ type: 'ok', text: 'Variant deleted.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const items = configsQuery.data ?? [];

  return (
    <div className="space-y-4">
      {msg ? (
        <div
          className={
            msg.type === 'ok'
              ? 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-700 dark:text-emerald-400'
              : 'rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive'
          }
        >
          {msg.text}
        </div>
      ) : null}

      {canEdit ? (
        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">
              {editingId ? 'Edit Configuration / Variant' : 'Add Configuration / Variant'}
            </h2>
            {editingId ? (
              <Button type="button" variant="ghost" size="sm" onClick={resetForm}>
                Cancel Edit
              </Button>
            ) : null}
          </div>
          <form onSubmit={(e) => void handleSave(e)} className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="space-y-1 md:col-span-2">
              <Label className="text-xs">Variant Name *</Label>
              <Input
                value={variantName}
                onChange={(e) => setVariantName(e.target.value)}
                placeholder="e.g. 3 BHK - V2 (Luxury)"
                required
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Unit Type</Label>
              <Input
                value={unitType}
                onChange={(e) => setUnitType(e.target.value)}
                list="unit-type-suggestions"
                placeholder="e.g. 3 BHK, 1 RK"
                className="h-9 text-xs"
              />
              {unitTypeSuggestions.length > 0 ? (
                <datalist id="unit-type-suggestions">
                  {unitTypeSuggestions.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              ) : null}
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Quantity (Total Units) *</Label>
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
              <Label className="text-xs">Area Min (sqft)</Label>
              <Input
                type="number"
                min="0"
                value={areaMin}
                onChange={(e) => setAreaMin(e.target.value)}
                placeholder="e.g. 1200"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Area Max (sqft)</Label>
              <Input
                type="number"
                min="0"
                value={areaMax}
                onChange={(e) => setAreaMax(e.target.value)}
                placeholder="e.g. 1450"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Price Min (₹)</Label>
              <Input
                type="number"
                min="0"
                value={priceMin}
                onChange={(e) => setPriceMin(e.target.value)}
                placeholder="e.g. 6500000"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Price Max (₹)</Label>
              <Input
                type="number"
                min="0"
                value={priceMax}
                onChange={(e) => setPriceMax(e.target.value)}
                placeholder="e.g. 7500000"
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1 md:col-span-2">
              <Label className="text-xs">Video Link (YouTube / Vimeo / URL)</Label>
              <Input
                type="url"
                value={videoLink}
                onChange={(e) => setVideoLink(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1 md:col-span-2">
              <Label className="text-xs">Reference Doc (Floor Plan PDF / Image)</Label>
              <Input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                className="h-9 text-xs"
              />
            </div>

            <div className="md:col-span-4 flex justify-end">
              <Button type="submit" size="sm" disabled={saving} className="gap-1.5">
                {editingId ? <Upload className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                {saving ? 'Saving...' : editingId ? 'Save Variant' : 'Add Variant'}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {items.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          No configurations added yet. Add variants like &ldquo;3 BHK - 10 Units&rdquo; or &ldquo;1 RK - 30 Units&rdquo;.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((c) => {
            const priceLabel =
              c.price_min !== null && c.price_max !== null
                ? `${fmtPrice(c.price_min)} – ${fmtPrice(c.price_max)}`
                : c.price_min !== null
                  ? `From ${fmtPrice(c.price_min)}`
                  : c.price_max !== null
                    ? `Up to ${fmtPrice(c.price_max)}`
                    : 'Price on request';
            const areaLabel =
              c.area_min_sqft !== null && c.area_max_sqft !== null
                ? `${c.area_min_sqft} – ${c.area_max_sqft} sqft`
                : c.area_min_sqft !== null
                  ? `${c.area_min_sqft} sqft`
                  : null;
            return (
              <Card key={c.id} className="flex flex-col justify-between gap-3 p-4">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-foreground">{c.variant_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.unit_type ? `${c.unit_type} · ` : ''}
                        {c.available_units} / {c.total_units} Units
                      </p>
                    </div>
                    {canEdit ? (
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => startEdit(c)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive"
                          onClick={() => void handleDelete(c.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : null}
                  </div>
                  <p className="text-sm font-semibold text-primary">{priceLabel}</p>
                  {areaLabel ? <p className="text-xs text-muted-foreground">{areaLabel}</p> : null}
                </div>
                <div className="flex flex-wrap gap-2 border-t border-border pt-2.5">
                  {c.reference_doc_url ? (
                    <a
                      href={resolveMediaUrl(c.reference_doc_url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-[11px] font-medium hover:bg-muted"
                    >
                      <FileText className="h-3 w-3" />
                      {c.reference_doc_name || 'Reference Doc'}
                    </a>
                  ) : null}
                  {c.video_link ? (
                    <a
                      href={c.video_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-[11px] font-medium hover:bg-muted"
                    >
                      <Video className="h-3 w-3" />
                      Watch Video
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
