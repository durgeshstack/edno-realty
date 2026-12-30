'use client';

import * as React from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { StaticDropdown } from '@/components/common/static-dropdown';
import type {
  DiscoveryCategoryOption,
  DiscoveryFiltersData,
  DiscoveryRadiusKm,
  DiscoverySortBy,
} from '../types/discovery.types';
import {
  BUDGET_MAX_SLIDER,
  BUDGET_STEP,
  formatCompactInr,
  RADIUS_DROPDOWN_OPTIONS,
  SORT_DROPDOWN_OPTIONS,
} from '../utils/format';

export const DEFAULT_DISCOVERY_CATEGORIES: DiscoveryCategoryOption[] = [
  {
    name: 'Residential',
    slug: 'residential',
    subCategories: [
      { name: 'Apartment', slug: 'apartment' },
      { name: 'Villa & Independent House', slug: 'villa-and-independent-house' },
      { name: 'Plot', slug: 'plot' },
      { name: 'Penthouse', slug: 'penthouse' },
    ],
  },
  {
    name: 'Commercial',
    slug: 'commercial',
    subCategories: [
      { name: 'Office', slug: 'office' },
      { name: 'Shop', slug: 'shop' },
      { name: 'Showroom', slug: 'showroom' },
      { name: 'Mall', slug: 'mall' },
      { name: 'Warehouse', slug: 'warehouse' },
      { name: 'Hospitality', slug: 'hospitality' },
      { name: 'Institutional', slug: 'institutional' },
      { name: 'Commercial Plot', slug: 'commercial-plot' },
    ],
  },
  {
    name: 'Industrial',
    slug: 'industrial',
    subCategories: [
      { name: 'Factory', slug: 'factory' },
      { name: 'Industrial Shed', slug: 'industrial-shed' },
      { name: 'Industrial Plot', slug: 'industrial-plot' },
      { name: 'Logistics Park', slug: 'logistics-park' },
    ],
  },
];

export interface ActiveDiscoveryFilters {
  category: string | null;
  subCategory: string | null;
  projectType: string | null;
  propertyType: string | null;
  bhk: string | null;
  builderId: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  radiusKm: DiscoveryRadiusKm | null;
  sortBy: DiscoverySortBy;
}

interface DiscoveryFilterBarProps {
  filtersData: DiscoveryFiltersData | null;
  filters: ActiveDiscoveryFilters;
  hasOrigin: boolean;
  onChange: (updates: Partial<ActiveDiscoveryFilters>) => void;
  onClearAll: () => void;
}

function BudgetRangeControls({
  minPrice,
  maxPrice,
  maxBound,
  onChange,
}: {
  minPrice: number | null;
  maxPrice: number | null;
  maxBound: number;
  onChange: (nextMin: number | null, nextMax: number | null) => void;
}) {
  const effectiveMax = Math.max(maxBound, BUDGET_MAX_SLIDER);
  const currentMin = minPrice ?? 0;
  const currentMax = maxPrice ?? effectiveMax;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs font-medium">
        <span className="tabular-nums text-foreground">
          {currentMin === 0 ? '₹0' : formatCompactInr(currentMin)}
        </span>
        <span className="text-muted-foreground">to</span>
        <span className="tabular-nums text-foreground">
          {currentMax >= effectiveMax
            ? `${formatCompactInr(effectiveMax)}+`
            : formatCompactInr(currentMax)}
        </span>
      </div>

      <div className="space-y-2.5">
        <div className="space-y-1">
          <label
            htmlFor="budget-min-range"
            className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
          >
            Min Budget
          </label>
          <input
            id="budget-min-range"
            type="range"
            min={0}
            max={effectiveMax}
            step={BUDGET_STEP}
            value={Math.min(currentMin, currentMax)}
            onChange={(e) => {
              const val = Number(e.target.value);
              const clamped = Math.min(val, currentMax);
              onChange(clamped > 0 ? clamped : null, maxPrice);
            }}
            className="h-2 w-full cursor-pointer accent-brand"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="budget-max-range"
            className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
          >
            Max Budget
          </label>
          <input
            id="budget-max-range"
            type="range"
            min={0}
            max={effectiveMax}
            step={BUDGET_STEP}
            value={Math.max(currentMax, currentMin)}
            onChange={(e) => {
              const val = Number(e.target.value);
              const clamped = Math.max(val, currentMin);
              onChange(minPrice, clamped < effectiveMax ? clamped : null);
            }}
            className="h-2 w-full cursor-pointer accent-brand"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {[
          { label: 'Under ₹50 L', min: null, max: 5_000_000 },
          { label: '₹50 L – ₹1 Cr', min: 5_000_000, max: 10_000_000 },
          { label: '₹1 Cr – ₹2.5 Cr', min: 10_000_000, max: 25_000_000 },
          { label: '₹2.5 Cr+', min: 25_000_000, max: null },
        ].map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => onChange(preset.min, preset.max)}
            className="rounded-full border border-border bg-surface-low px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-ring"
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function DiscoveryFilterBar({
  filtersData,
  filters,
  hasOrigin,
  onChange,
  onClearAll,
}: DiscoveryFilterBarProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const categories = React.useMemo(
    () =>
      filtersData?.categories && filtersData.categories.length > 0
        ? filtersData.categories
        : DEFAULT_DISCOVERY_CATEGORIES,
    [filtersData],
  );

  const categoryOptions = React.useMemo(
    () => [
      { value: 'all', label: 'All Categories' },
      ...categories.map((cat) => ({
        value: cat.slug,
        label: cat.name,
      })),
    ],
    [categories],
  );

  const subCategoryOptions = React.useMemo(() => {
    const selectedCategory = filters.category
      ? categories.find((cat) => cat.slug === filters.category)
      : null;

    const list = selectedCategory
      ? selectedCategory.subCategories
      : categories.flatMap((cat) => cat.subCategories);

    return [
      { value: 'all', label: 'All Sub Categories' },
      ...list.map((sub) => ({
        value: sub.slug,
        label: sub.name,
      })),
    ];
  }, [categories, filters.category]);

  const builderOptions = React.useMemo(
    () => [
      { value: 'all', label: 'All Builders' },
      ...(filtersData?.builders ?? []).map((b) => ({
        value: String(b.id),
        label: b.name.toUpperCase(),
      })),
    ],
    [filtersData],
  );

  const handleCategoryChange = (val: string | string[] | null) => {
    const nextCategory = !val || Array.isArray(val) || val === 'all' ? null : String(val);
    if (!nextCategory) {
      onChange({ category: null, subCategory: null, projectType: null });
      return;
    }
    const targetCat = categories.find((cat) => cat.slug === nextCategory);
    const keepSubCategory =
      filters.subCategory &&
      targetCat?.subCategories.some((sub) => sub.slug === filters.subCategory)
        ? filters.subCategory
        : null;
    onChange({
      category: nextCategory,
      subCategory: keepSubCategory,
      projectType: null,
    });
  };

  const maxBound = filtersData?.budget_range?.max ?? BUDGET_MAX_SLIDER;
  const hasBudgetFilter = filters.minPrice !== null || filters.maxPrice !== null;

  const activeChips: Array<{ key: string; label: string; onRemove: () => void }> = [];
  if (filters.category) {
    const catLabel =
      categories.find((c) => c.slug === filters.category)?.name ?? filters.category;
    activeChips.push({
      key: 'category',
      label: `Category: ${catLabel}`,
      onRemove: () => onChange({ category: null, subCategory: null }),
    });
  }
  if (filters.subCategory) {
    const allSubs = categories.flatMap((c) => c.subCategories);
    const subLabel =
      allSubs.find((s) => s.slug === filters.subCategory)?.name ?? filters.subCategory;
    activeChips.push({
      key: 'subCategory',
      label: `Sub Category: ${subLabel}`,
      onRemove: () => onChange({ subCategory: null }),
    });
  }
  if (filters.builderId) {
    const bName =
      filtersData?.builders.find((b) => b.id === filters.builderId)?.name ??
      `Builder #${filters.builderId}`;
    activeChips.push({
      key: 'builderId',
      label: bName,
      onRemove: () => onChange({ builderId: null }),
    });
  }
  if (hasBudgetFilter) {
    const minText = filters.minPrice ? formatCompactInr(filters.minPrice) : '₹0';
    const maxText = filters.maxPrice ? formatCompactInr(filters.maxPrice) : 'Max';
    activeChips.push({
      key: 'budget',
      label: `Budget: ${minText} – ${maxText}`,
      onRemove: () => onChange({ minPrice: null, maxPrice: null }),
    });
  }
  if (hasOrigin && filters.radiusKm) {
    activeChips.push({
      key: 'radiusKm',
      label: `Within ${filters.radiusKm} km`,
      onRemove: () => onChange({ radiusKm: null }),
    });
  }

  const budgetButtonLabel = hasBudgetFilter
    ? `${filters.minPrice ? formatCompactInr(filters.minPrice) : '₹0'} – ${filters.maxPrice ? formatCompactInr(filters.maxPrice) : 'Any'}`
    : 'Budget';

  return (
    <div className="space-y-3">
      {/* Desktop horizontal filter strip */}
      <div className="hidden flex-wrap items-center justify-between gap-2.5 lg:flex">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-44">
            <StaticDropdown
              options={categoryOptions}
              value={filters.category ?? 'all'}
              onChange={handleCategoryChange}
              searchable={false}
              clearable={false}
              placeholder="Category"
              className="h-9 rounded bg-card text-xs font-medium"
            />
          </div>

          <div className="w-52">
            <StaticDropdown
              options={subCategoryOptions}
              value={filters.subCategory ?? 'all'}
              onChange={(val) =>
                onChange({
                  subCategory: !val || Array.isArray(val) || val === 'all' ? null : String(val),
                })
              }
              searchable={subCategoryOptions.length > 6}
              clearable={false}
              placeholder="Sub Category"
              className="h-9 rounded bg-card text-xs font-medium"
            />
          </div>

          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex h-9 items-center justify-between gap-2 rounded border border-input bg-card px-3 text-xs font-medium text-foreground transition-colors duration-150 ease-out hover:border-ring"
              >
                <span className="truncate">{budgetButtonLabel}</span>
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-80 rounded-md border border-border bg-card p-4" align="start">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Budget Range (INR)
                </p>
                {hasBudgetFilter ? (
                  <button
                    type="button"
                    onClick={() => onChange({ minPrice: null, maxPrice: null })}
                    className="text-xs font-medium text-brand hover:underline"
                  >
                    Reset
                  </button>
                ) : null}
              </div>
              <BudgetRangeControls
                minPrice={filters.minPrice}
                maxPrice={filters.maxPrice}
                maxBound={maxBound}
                onChange={(minPrice, maxPrice) => onChange({ minPrice, maxPrice })}
              />
            </PopoverContent>
          </Popover>

          <div className="w-44">
            <StaticDropdown
              options={builderOptions}
              value={filters.builderId ? String(filters.builderId) : 'all'}
              onChange={(val) => {
                if (!val || Array.isArray(val) || val === 'all') {
                  onChange({ builderId: null });
                  return;
                }
                const parsed = Number(val);
                onChange({ builderId: Number.isFinite(parsed) && parsed > 0 ? parsed : null });
              }}
              searchable={builderOptions.length > 6}
              clearable={false}
              placeholder="Builder"
              className="h-9 rounded bg-card text-xs font-medium"
            />
          </div>

          {hasOrigin ? (
            <div className="w-36">
              <StaticDropdown
                options={RADIUS_DROPDOWN_OPTIONS}
                value={filters.radiusKm ? String(filters.radiusKm) : 'any'}
                onChange={(val) => {
                  if (!val || Array.isArray(val) || val === 'any') {
                    onChange({ radiusKm: null });
                    return;
                  }
                  onChange({ radiusKm: Number(val) as DiscoveryRadiusKm });
                }}
                searchable={false}
                clearable={false}
                placeholder="Distance"
                className="h-9 rounded border-ring/50 bg-active-tint text-xs font-semibold"
              />
            </div>
          ) : null}

          {activeChips.length > 0 ? (
            <button
              type="button"
              onClick={onClearAll}
              className="px-2 text-xs font-semibold text-brand hover:underline"
            >
              Clear Filters
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Sort:</span>
          <div className="w-44">
            <StaticDropdown
              options={SORT_DROPDOWN_OPTIONS}
              value={filters.sortBy}
              onChange={(val) => {
                if (!val || Array.isArray(val)) return;
                onChange({ sortBy: val as DiscoverySortBy });
              }}
              searchable={false}
              clearable={false}
              placeholder="Sort by"
              className="h-9 rounded bg-card text-xs font-medium"
            />
          </div>
        </div>
      </div>

      {/* Mobile / Tablet compact bar + Filter Drawer */}
      <div className="flex items-center justify-between gap-2 lg:hidden">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setMobileOpen(true)}
          className="h-9 rounded bg-card text-xs font-semibold"
        >
          <SlidersHorizontal className="h-4 w-4" />
          Filters
          {activeChips.length > 0 ? (
            <span className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
              {activeChips.length}
            </span>
          ) : null}
        </Button>

        <div className="w-44">
          <StaticDropdown
            options={SORT_DROPDOWN_OPTIONS}
            value={filters.sortBy}
            onChange={(val) => {
              if (!val || Array.isArray(val)) return;
              onChange({ sortBy: val as DiscoverySortBy });
            }}
            searchable={false}
            clearable={false}
            placeholder="Sort by"
            className="h-9 rounded bg-card text-xs font-medium"
          />
        </div>
      </div>

      {/* Active filter chips */}
      {activeChips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onRemove}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-low px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-ring"
            >
              <span>{chip.label}</span>
              <X className="h-3 w-3 text-muted-foreground" />
            </button>
          ))}
        </div>
      ) : null}

      <Drawer open={mobileOpen} onOpenChange={setMobileOpen}>
        <DrawerContent side="bottom" className="overflow-y-auto rounded-t-md p-5">
          <DrawerHeader className="mb-4">
            <DrawerTitle>Filters</DrawerTitle>
          </DrawerHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Category
              </label>
              <StaticDropdown
                options={categoryOptions}
                value={filters.category ?? 'all'}
                onChange={handleCategoryChange}
                searchable={false}
                clearable={false}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Sub Category
              </label>
              <StaticDropdown
                options={subCategoryOptions}
                value={filters.subCategory ?? 'all'}
                onChange={(val) =>
                  onChange({
                    subCategory:
                      !val || Array.isArray(val) || val === 'all' ? null : String(val),
                  })
                }
                searchable={subCategoryOptions.length > 6}
                clearable={false}
              />
            </div>

            <div className="space-y-2 rounded-md border border-border p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Budget Range
              </p>
              <BudgetRangeControls
                minPrice={filters.minPrice}
                maxPrice={filters.maxPrice}
                maxBound={maxBound}
                onChange={(minPrice, maxPrice) => onChange({ minPrice, maxPrice })}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Builder
              </label>
              <StaticDropdown
                options={builderOptions}
                value={filters.builderId ? String(filters.builderId) : 'all'}
                onChange={(val) => {
                  if (!val || Array.isArray(val) || val === 'all') {
                    onChange({ builderId: null });
                    return;
                  }
                  const parsed = Number(val);
                  onChange({ builderId: Number.isFinite(parsed) && parsed > 0 ? parsed : null });
                }}
                searchable={builderOptions.length > 5}
                clearable={false}
              />
            </div>

            {hasOrigin ? (
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Distance Radius
                </label>
                <StaticDropdown
                  options={RADIUS_DROPDOWN_OPTIONS}
                  value={filters.radiusKm ? String(filters.radiusKm) : 'any'}
                  onChange={(val) => {
                    if (!val || Array.isArray(val) || val === 'any') {
                      onChange({ radiusKm: null });
                      return;
                    }
                    onChange({ radiusKm: Number(val) as DiscoveryRadiusKm });
                  }}
                  searchable={false}
                  clearable={false}
                />
              </div>
            ) : null}

            <div className="flex gap-2 border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => {
                  onClearAll();
                  setMobileOpen(false);
                }}
              >
                Clear All
              </Button>
              <Button type="button" className="flex-1" onClick={() => setMobileOpen(false)}>
                Apply Filters
              </Button>
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
