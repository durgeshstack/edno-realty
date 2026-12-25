'use client';

import * as React from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { StaticDropdown } from '@/components/common/static-dropdown';
import type {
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

export interface ActiveDiscoveryFilters {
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
          {currentMax >= effectiveMax ? `${formatCompactInr(effectiveMax)}+` : formatCompactInr(currentMax)}
        </span>
      </div>

      <div className="space-y-2.5">
        <div className="space-y-1">
          <label htmlFor="budget-min-range" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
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
            className="h-2 w-full cursor-pointer accent-primary"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="budget-max-range" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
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
            className="h-2 w-full cursor-pointer accent-primary"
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
            className="rounded-full border border-border bg-portal-surface-low px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-gold"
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

  const projectTypeOptions = React.useMemo(
    () => [
      { value: 'all', label: 'All Project Types' },
      ...(filtersData?.project_types ?? [
        { value: 'residential', label: 'Residential' },
        { value: 'commercial', label: 'Commercial' },
      ]),
    ],
    [filtersData],
  );

  const propertyTypeOptions = React.useMemo(
    () => [
      { value: 'all', label: 'All Property Types' },
      ...(filtersData?.property_types ?? [
        { value: '2 BHK', label: '2 BHK' },
        { value: '3 BHK', label: '3 BHK' },
        { value: 'Villa', label: 'Villa' },
        { value: 'Plot', label: 'Plot' },
        { value: 'Commercial', label: 'Commercial' },
      ]),
    ],
    [filtersData],
  );

  const bhkOptions = React.useMemo(
    () => [
      { value: 'all', label: 'Any BHK' },
      ...(filtersData?.bhk_options ?? [
        { value: '1', label: '1 BHK' },
        { value: '2', label: '2 BHK' },
        { value: '3', label: '3 BHK' },
        { value: '4+', label: '4+ BHK' },
      ]),
    ],
    [filtersData],
  );

  const builderOptions = React.useMemo(
    () => [
      { value: 'all', label: 'All Builders' },
      ...(filtersData?.builders ?? []).map((b) => ({
        value: String(b.id),
        label: b.name,
      })),
    ],
    [filtersData],
  );

  const maxBound = filtersData?.budget_range?.max ?? BUDGET_MAX_SLIDER;
  const hasBudgetFilter = filters.minPrice !== null || filters.maxPrice !== null;

  const activeChips: Array<{ key: string; label: string; onRemove: () => void }> = [];
  if (filters.propertyType) {
    activeChips.push({
      key: 'propertyType',
      label: `Type: ${filters.propertyType}`,
      onRemove: () => onChange({ propertyType: null }),
    });
  }
  if (filters.bhk) {
    activeChips.push({
      key: 'bhk',
      label: `${filters.bhk} BHK`,
      onRemove: () => onChange({ bhk: null }),
    });
  }
  if (filters.projectType) {
    activeChips.push({
      key: 'projectType',
      label: filters.projectType === 'residential' ? 'Residential' : 'Commercial',
      onRemove: () => onChange({ projectType: null }),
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
          <div className="w-40">
            <StaticDropdown
              options={propertyTypeOptions}
              value={filters.propertyType ?? 'all'}
              onChange={(val) =>
                onChange({
                  propertyType: !val || Array.isArray(val) || val === 'all' ? null : String(val),
                })
              }
              searchable={false}
              clearable={false}
              placeholder="Property Type"
              className="h-9 rounded-lg bg-card text-xs font-medium"
            />
          </div>

          <div className="w-28">
            <StaticDropdown
              options={bhkOptions}
              value={filters.bhk ?? 'all'}
              onChange={(val) =>
                onChange({
                  bhk: !val || Array.isArray(val) || val === 'all' ? null : String(val),
                })
              }
              searchable={false}
              clearable={false}
              placeholder="BHK"
              className="h-9 rounded-lg bg-card text-xs font-medium"
            />
          </div>

          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex h-9 items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-gold"
              >
                <span className="truncate">{budgetButtonLabel}</span>
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-80 rounded-xl p-4" align="start">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Budget Range (INR)
                </p>
                {hasBudgetFilter ? (
                  <button
                    type="button"
                    onClick={() => onChange({ minPrice: null, maxPrice: null })}
                    className="text-xs font-medium text-gold-bronze hover:underline"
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

          <div className="w-40">
            <StaticDropdown
              options={projectTypeOptions}
              value={filters.projectType ?? 'all'}
              onChange={(val) =>
                onChange({
                  projectType: !val || Array.isArray(val) || val === 'all' ? null : String(val),
                })
              }
              searchable={false}
              clearable={false}
              placeholder="Project Type"
              className="h-9 rounded-lg bg-card text-xs font-medium"
            />
          </div>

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
              className="h-9 rounded-lg bg-card text-xs font-medium"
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
                className="h-9 rounded-lg border-gold/60 bg-gold-tint/40 text-xs font-semibold"
              />
            </div>
          ) : null}

          {activeChips.length > 0 ? (
            <button
              type="button"
              onClick={onClearAll}
              className="px-2 text-xs font-semibold text-gold-bronze hover:underline"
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
              className="h-9 rounded-lg bg-card text-xs font-medium"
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
          className="h-9 rounded-lg bg-card text-xs font-semibold"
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
            className="h-9 rounded-lg bg-card text-xs font-medium"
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
              className="inline-flex items-center gap-1 rounded-full border border-border bg-portal-surface-low px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-gold"
            >
              <span>{chip.label}</span>
              <X className="h-3 w-3 text-muted-foreground" />
            </button>
          ))}
        </div>
      ) : null}

      <Drawer open={mobileOpen} onOpenChange={setMobileOpen}>
        <DrawerContent side="bottom" className="overflow-y-auto rounded-t-2xl p-5">
          <DrawerHeader className="mb-4">
            <DrawerTitle>Filters</DrawerTitle>
          </DrawerHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Property Type
              </label>
              <StaticDropdown
                options={propertyTypeOptions}
                value={filters.propertyType ?? 'all'}
                onChange={(val) =>
                  onChange({
                    propertyType:
                      !val || Array.isArray(val) || val === 'all' ? null : String(val),
                  })
                }
                searchable={false}
                clearable={false}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                BHK Configuration
              </label>
              <StaticDropdown
                options={bhkOptions}
                value={filters.bhk ?? 'all'}
                onChange={(val) =>
                  onChange({
                    bhk: !val || Array.isArray(val) || val === 'all' ? null : String(val),
                  })
                }
                searchable={false}
                clearable={false}
              />
            </div>

            <div className="space-y-2 rounded-xl border border-border p-3.5">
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
                Project Type
              </label>
              <StaticDropdown
                options={projectTypeOptions}
                value={filters.projectType ?? 'all'}
                onChange={(val) =>
                  onChange({
                    projectType:
                      !val || Array.isArray(val) || val === 'all' ? null : String(val),
                  })
                }
                searchable={false}
                clearable={false}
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
              <Button
                type="button"
                className="flex-1"
                onClick={() => setMobileOpen(false)}
              >
                Apply Filters
              </Button>
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
