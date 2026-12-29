'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import {
  computeEffectiveFieldConfig,
  type FieldConfigMap,
  type FieldKey,
} from '@real-estate/validation';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiClient } from '@/lib/api-client';
import { FIELD_ERROR_CLASS, FIELD_INVALID_BORDER_CLASS } from '@/lib/form-errors';
import { cn } from '@/lib/utils';

export interface ProjectCategoryTree {
  categories: Array<{
    id: number;
    code: string;
    name: string;
    sort_order: number;
    sub_categories: Array<{ id: number; code: string; name: string; sort_order: number }>;
  }>;
  field_config: FieldConfigMap;
}

const FIELD_META: Record<FieldKey, { label: string; type: 'number' | 'text' | 'yes_no'; placeholder: string }> = {
  total_floors: { label: 'Total Floors', type: 'number', placeholder: 'e.g. 12' },
  parking: { label: 'Parking Available', type: 'yes_no', placeholder: '' },
  amenities: { label: 'Amenities (comma-separated)', type: 'text', placeholder: 'pool, gym, clubhouse' },
  dimensions: { label: 'Dimensions (L × W)', type: 'text', placeholder: 'e.g. 30x50 ft' },
  road_width_ft: { label: 'Road Width (ft)', type: 'number', placeholder: 'e.g. 40' },
  power_kva: { label: 'Power Load (kVA)', type: 'number', placeholder: 'e.g. 250' },
};

interface ProjectCategoryPickerProps {
  selectedSubCategoryIds: number[];
  onSubCategoryChange: (ids: number[], codes: string[], fieldConfig: FieldConfigMap) => void;
  attributes: Record<string, unknown>;
  onAttributesChange: (next: Record<string, unknown>) => void;
  maxSelection?: number;
  error?: string | null;
  attributeErrors?: Record<string, string>;
  onAttributeErrorClear?: (key: string) => void;
}

export function ProjectCategoryPicker({
  selectedSubCategoryIds,
  onSubCategoryChange,
  attributes,
  onAttributesChange,
  maxSelection = 5,
  error,
  attributeErrors = {},
  onAttributeErrorClear,
}: ProjectCategoryPickerProps): React.JSX.Element {
  const [expanded, setExpanded] = React.useState<Record<number, boolean>>({});
  const [amenitiesDraft, setAmenitiesDraft] = React.useState<string>(() => {
    const raw = attributes.amenities;
    return Array.isArray(raw) ? raw.join(', ') : String(raw ?? '');
  });

  React.useEffect(() => {
    if (attributes.amenities === undefined) {
      setAmenitiesDraft('');
    }
  }, [attributes.amenities]);

  const treeQuery = useQuery({
    queryKey: ['project-categories', 'tree'],
    staleTime: 5 * 60_000,
    queryFn: async () =>
      (await apiClient.get<ApiSuccessResponse<ProjectCategoryTree>>('/project-categories/tree'))
        .data,
  });

  const tree = treeQuery.data;

  const selectedCodes = React.useMemo(() => {
    if (!tree) return [];
    const set = new Set(selectedSubCategoryIds);
    const codes: string[] = [];
    for (const c of tree.categories) {
      for (const sc of c.sub_categories) {
        if (set.has(sc.id)) codes.push(sc.code);
      }
    }
    return codes;
  }, [tree, selectedSubCategoryIds]);

  const effective = React.useMemo(
    () =>
      tree ? computeEffectiveFieldConfig(selectedCodes, tree.field_config) : { visible: [], required: [] },
    [tree, selectedCodes],
  );

  const toggleSub = (subId: number) => {
    if (!tree) return;
    const exists = selectedSubCategoryIds.includes(subId);
    const nextIds = exists
      ? selectedSubCategoryIds.filter((id) => id !== subId)
      : selectedSubCategoryIds.length >= maxSelection
        ? selectedSubCategoryIds
        : [...selectedSubCategoryIds, subId];

    const set = new Set(nextIds);
    const nextCodes: string[] = [];
    for (const c of tree.categories) {
      for (const sc of c.sub_categories) {
        if (set.has(sc.id)) nextCodes.push(sc.code);
      }
    }

    const nextEffective = computeEffectiveFieldConfig(nextCodes, tree.field_config);
    const allowed = new Set<string>(nextEffective.visible);
    const nextAttrs: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(attributes)) {
      if (allowed.has(k)) nextAttrs[k] = v;
    }

    onSubCategoryChange(nextIds, nextCodes, tree.field_config);
    onAttributesChange(nextAttrs);
  };

  if (treeQuery.isLoading) {
    return <p className="text-xs text-muted-foreground">Loading categories &amp; dynamic fields…</p>;
  }
  if (!tree || tree.categories.length === 0) {
    return <p className="text-xs text-destructive">Unable to load project categories.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2" data-field="sub_category_ids">
        <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Categories &amp; Sub-Categories * (max {maxSelection})
        </Label>
        <div
          className={cn(
            'divide-y divide-border rounded-lg border border-border bg-background',
            error && 'border-red-500 dark:border-rose-400',
          )}
        >
          {tree.categories.map((cat) => {
            const isOpen = expanded[cat.id] ?? cat.code === 'RESIDENTIAL';
            return (
              <div key={cat.id}>
                <button
                  type="button"
                  onClick={() => setExpanded((p) => ({ ...p, [cat.id]: !isOpen }))}
                  className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-foreground hover:bg-muted/40"
                >
                  <span>{cat.name}</span>
                  {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                </button>
                {isOpen ? (
                  <div className="grid grid-cols-1 gap-2 px-3.5 pb-3 sm:grid-cols-2">
                    {cat.sub_categories.map((sc) => {
                      const checked = selectedSubCategoryIds.includes(sc.id);
                      return (
                        <label
                          key={sc.id}
                          className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs hover:border-gold"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSub(sc.id)}
                            className="h-3.5 w-3.5 accent-gold"
                          />
                          <span>{sc.name}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        {error ? <p className={FIELD_ERROR_CLASS}>{error}</p> : null}
      </div>

      {effective.visible.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {effective.visible.map((key) => {
            const meta = FIELD_META[key];
            const isReq = effective.required.includes(key);
            const isAmenities = key === 'amenities';
            const rawVal = attributes[key];
            const val = isAmenities
              ? amenitiesDraft
              : Array.isArray(rawVal)
                ? rawVal.join(', ')
                : String(rawVal ?? '');
            const attrError = attributeErrors[key] || attributeErrors[`attributes.${key}`];
            if (meta.type === 'yes_no') {
              const normalized =
                rawVal === true || String(rawVal ?? '').toLowerCase() === 'yes'
                  ? 'Yes'
                  : rawVal === false || String(rawVal ?? '').toLowerCase() === 'no'
                    ? 'No'
                    : '';
              return (
                <div key={key} className="space-y-1.5" data-field={`attributes.${key}`}>
                  <Label className="text-xs">
                    {meta.label} {isReq ? <span className="text-destructive">*</span> : null}
                  </Label>
                  <div className="flex gap-2">
                    {(['Yes', 'No'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          onAttributesChange({ ...attributes, [key]: opt });
                          onAttributeErrorClear?.(key);
                        }}
                        className={cn(
                          'h-9 flex-1 rounded-md border text-xs font-medium transition-colors',
                          normalized === opt
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-input bg-background text-foreground hover:bg-muted',
                          attrError && normalized !== opt && 'border-red-500 dark:border-rose-400',
                        )}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  {attrError ? <p className={FIELD_ERROR_CLASS}>{attrError}</p> : null}
                </div>
              );
            }
            return (
              <div key={key} className="space-y-1.5" data-field={`attributes.${key}`}>
                <Label htmlFor={`attr-${key}`} className="text-xs">
                  {meta.label} {isReq ? <span className="text-destructive">*</span> : null}
                </Label>
                <Input
                  id={`attr-${key}`}
                  type={meta.type}
                  value={val}
                  aria-invalid={Boolean(attrError)}
                  placeholder={meta.placeholder}
                  onChange={(e) => {
                    onAttributeErrorClear?.(key);
                    if (isAmenities) {
                      const raw = e.target.value;
                      setAmenitiesDraft(raw);
                      onAttributesChange({
                        ...attributes,
                        amenities: raw
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      });
                      return;
                    }
                    const v =
                      meta.type === 'number'
                        ? e.target.value === ''
                          ? ''
                          : Number(e.target.value)
                        : e.target.value;
                    onAttributesChange({ ...attributes, [key]: v });
                  }}
                  className={cn(
                    'h-9 bg-background text-xs',
                    attrError && FIELD_INVALID_BORDER_CLASS,
                  )}
                />
                {attrError ? <p className={FIELD_ERROR_CLASS}>{attrError}</p> : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
