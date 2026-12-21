'use client';

import * as React from 'react';
import { format, parseISO } from 'date-fns';
import {
  CalendarDays,
  Check,
  ChevronDown,
  Link2,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { getCascadedProjects } from '../utils/dashboard-utils';
import type { DashboardFilterOptions, DashboardFiltersState, DateRangePreset } from '../types';
import { ExportMenu, type ExportFormat, type ExportScope } from './export-menu';

interface DashboardFiltersProps {
  filters: DashboardFiltersState;
  options: DashboardFilterOptions;
  isRefreshing?: boolean;
  lastUpdatedAt: number;
  onChange: (patch: Partial<DashboardFiltersState>) => void;
  onSelectPreset: (preset: Exclude<DateRangePreset, 'custom'>) => void;
  onCustomDateRange: (from: string, to: string) => string | null;
  onRefresh: () => void;
  onExport: (scope: ExportScope, format: ExportFormat) => void;
  onReset: () => void;
}

const PRESET_OPTIONS: Array<{ value: Exclude<DateRangePreset, 'custom'>; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
  { value: 'quarter', label: 'This Quarter' },
  { value: 'year', label: 'This Year' },
];

function safeParseDate(isoDate: string): Date | undefined {
  try {
    const parsed = parseISO(isoDate);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  } catch {
    return undefined;
  }
}

function formatShortRange(from: string, to: string): string {
  const fromDate = safeParseDate(from);
  const toDate = safeParseDate(to);
  if (!fromDate || !toDate) return `${from} – ${to}`;
  if (from === to) return format(fromDate, 'dd MMM yyyy');
  return `${format(fromDate, 'dd MMM')} – ${format(toDate, 'dd MMM yyyy')}`;
}

function formatLastUpdated(lastUpdatedAt: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((now - lastUpdatedAt) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr} hr ago`;
}

export function DashboardFilters({
  filters,
  options,
  isRefreshing = false,
  lastUpdatedAt,
  onChange,
  onSelectPreset,
  onCustomDateRange,
  onRefresh,
  onExport,
  onReset,
}: DashboardFiltersProps) {
  const [dateOpen, setDateOpen] = React.useState(false);
  const [customMode, setCustomMode] = React.useState(filters.preset === 'custom');
  const [draftFrom, setDraftFrom] = React.useState<Date | undefined>(() =>
    safeParseDate(filters.from),
  );
  const [draftTo, setDraftTo] = React.useState<Date | undefined>(() => safeParseDate(filters.to));
  const [dateError, setDateError] = React.useState<string | null>(null);
  const [copiedLink, setCopiedLink] = React.useState(false);
  const [now, setNow] = React.useState<number>(() => Date.now());

  // Client-side timer updates "Last updated: X min ago" every 30s with zero API calls (spec §9).
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  React.useEffect(() => {
    setDraftFrom(safeParseDate(filters.from));
    setDraftTo(safeParseDate(filters.to));
    setCustomMode(filters.preset === 'custom');
    setDateError(null);
  }, [filters.from, filters.to, filters.preset]);

  const cascadedProjects = React.useMemo(
    () => getCascadedProjects(options.projects, filters.city, filters.builder),
    [options.projects, filters.city, filters.builder],
  );

  const activeFilterCount =
    filters.city.length +
    filters.builder.length +
    filters.project.length +
    filters.source.length +
    (filters.preset !== 'month' ? 1 : 0);

  const currentPresetLabel =
    filters.preset === 'custom'
      ? formatShortRange(filters.from, filters.to)
      : (PRESET_OPTIONS.find((item) => item.value === filters.preset)?.label ?? 'This Month');

  const handleApplyCustom = () => {
    if (!draftFrom || !draftTo) return;
    const error = onCustomDateRange(
      format(draftFrom, 'yyyy-MM-dd'),
      format(draftTo, 'yyyy-MM-dd'),
    );
    if (error) {
      setDateError(error);
      return;
    }
    setDateError(null);
    setDateOpen(false);
  };

  const handleCopyShareLink = async () => {
    if (typeof window === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard permission errors.
    }
  };

  const cityLabelMap = React.useMemo(
    () => new Map(options.cities.map((c) => [c.value, c.label])),
    [options.cities],
  );
  const builderLabelMap = React.useMemo(
    () => new Map(options.builders.map((b) => [b.value, b.label])),
    [options.builders],
  );
  const projectLabelMap = React.useMemo(
    () => new Map(options.projects.map((p) => [p.value, p.label])),
    [options.projects],
  );
  const sourceLabelMap = React.useMemo(
    () => new Map<string, string>(options.sources.map((s) => [s.value, s.label])),
    [options.sources],
  );

  const hasChips =
    filters.city.length > 0 ||
    filters.builder.length > 0 ||
    filters.project.length > 0 ||
    filters.source.length > 0;

  return (
    <Card className="p-3.5 md:p-4">
      <div className="flex flex-col gap-3">
        {/* Filter controls row */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="flex shrink-0 items-center gap-2 text-sm font-medium text-foreground lg:pr-1">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <span>Filters</span>
            {activeFilterCount > 0 ? (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold tabular-nums text-primary-foreground">
                {activeFilterCount}
              </span>
            ) : null}
          </div>

          <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {/* Date Range: Preset + Custom (max 730 days) */}
            <Popover open={dateOpen} onOpenChange={setDateOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Date Range"
                  className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors hover:bg-accent/40 focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="truncate font-medium">{currentPresetLabel}</span>
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-80 p-3">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Date Range (max 2 years)
                    </p>
                    <span className="text-[11px] tabular-nums text-muted-foreground">
                      {formatShortRange(filters.from, filters.to)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {PRESET_OPTIONS.map((preset) => {
                      const active = !customMode && filters.preset === preset.value;
                      return (
                        <Button
                          key={preset.value}
                          type="button"
                          size="sm"
                          variant={active ? 'default' : 'outline'}
                          onClick={() => {
                            setCustomMode(false);
                            setDateError(null);
                            onSelectPreset(preset.value);
                            setDateOpen(false);
                          }}
                          className="justify-start text-xs"
                        >
                          {preset.label}
                        </Button>
                      );
                    })}
                    <Button
                      type="button"
                      size="sm"
                      variant={customMode ? 'default' : 'outline'}
                      onClick={() => setCustomMode(true)}
                      className="justify-start text-xs"
                    >
                      Custom
                    </Button>
                  </div>

                  {customMode ? (
                    <div className="space-y-2.5 border-t border-border pt-3">
                      <div className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">From</span>
                        <DatePicker
                          value={draftFrom}
                          onChange={(date) => {
                            setDraftFrom(date);
                            setDateError(null);
                          }}
                          placeholder="Start date"
                          clearable={false}
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">To</span>
                        <DatePicker
                          value={draftTo}
                          onChange={(date) => {
                            setDraftTo(date);
                            setDateError(null);
                          }}
                          placeholder="End date"
                          clearable={false}
                        />
                      </div>
                      {dateError ? (
                        <p className="text-xs font-medium text-destructive">{dateError}</p>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        className="w-full"
                        disabled={!draftFrom || !draftTo}
                        onClick={handleApplyCustom}
                      >
                        Apply Custom Range
                      </Button>
                    </div>
                  ) : null}
                </div>
              </PopoverContent>
            </Popover>

            {/* City: Multi-select */}
            <StaticDropdown
              options={options.cities}
              value={filters.city.length > 0 ? filters.city : null}
              multiple
              onChange={(value) => {
                const nextCity = Array.isArray(value)
                  ? value.map(String)
                  : typeof value === 'string'
                    ? [value]
                    : [];
                onChange({ city: nextCity });
              }}
              placeholder="All cities"
              searchPlaceholder="Search cities..."
            />

            {/* Builder: Multi-select */}
            <StaticDropdown
              options={options.builders}
              value={filters.builder.length > 0 ? filters.builder : null}
              multiple
              onChange={(value) => {
                const nextBuilder = Array.isArray(value)
                  ? value.map(String)
                  : typeof value === 'string'
                    ? [value]
                    : [];
                onChange({ builder: nextBuilder });
              }}
              placeholder="All builders"
              searchPlaceholder="Search builders..."
            />

            {/* Project: Multi-select, cascaded from City + Builder */}
            <StaticDropdown
              options={cascadedProjects}
              value={filters.project.length > 0 ? filters.project : null}
              multiple
              onChange={(value) => {
                const nextProject = Array.isArray(value)
                  ? value.map(String)
                  : typeof value === 'string'
                    ? [value]
                    : [];
                onChange({ project: nextProject });
              }}
              placeholder={
                filters.city.length > 0 || filters.builder.length > 0
                  ? `Projects (${cascadedProjects.length})`
                  : 'All projects'
              }
              searchPlaceholder="Search projects..."
              emptyMessage="No projects match selected city/builder"
            />

            {/* Lead Source: Multi-select */}
            <StaticDropdown
              options={options.sources}
              value={filters.source.length > 0 ? filters.source : null}
              multiple
              onChange={(value) => {
                const nextSource = Array.isArray(value)
                  ? value.map(String)
                  : typeof value === 'string'
                    ? [value]
                    : [];
                onChange({ source: nextSource });
              }}
              placeholder="All sources"
              searchPlaceholder="Search sources..."
            />
          </div>
        </div>

        {/* Action row: Refresh, Last updated, Share, Export, Reset */}
        <div className="flex flex-col gap-2 border-t border-border pt-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {hasChips ? (
              <>
                {filters.city.map((id) => (
                  <button
                    key={`city-${id}`}
                    type="button"
                    onClick={() => onChange({ city: filters.city.filter((c) => c !== id) })}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    <span className="text-muted-foreground">City:</span>
                    {cityLabelMap.get(id) ?? id}
                    <X className="h-3 w-3 text-muted-foreground" />
                  </button>
                ))}
                {filters.builder.map((id) => (
                  <button
                    key={`builder-${id}`}
                    type="button"
                    onClick={() => onChange({ builder: filters.builder.filter((b) => b !== id) })}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    <span className="text-muted-foreground">Builder:</span>
                    {builderLabelMap.get(id) ?? id}
                    <X className="h-3 w-3 text-muted-foreground" />
                  </button>
                ))}
                {filters.project.map((id) => (
                  <button
                    key={`project-${id}`}
                    type="button"
                    onClick={() => onChange({ project: filters.project.filter((p) => p !== id) })}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    <span className="text-muted-foreground">Project:</span>
                    {projectLabelMap.get(id) ?? id}
                    <X className="h-3 w-3 text-muted-foreground" />
                  </button>
                ))}
                {filters.source.map((src) => (
                  <button
                    key={`source-${src}`}
                    type="button"
                    onClick={() => onChange({ source: filters.source.filter((s) => s !== src) })}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    <span className="text-muted-foreground">Source:</span>
                    {sourceLabelMap.get(src) ?? src}
                    <X className="h-3 w-3 text-muted-foreground" />
                  </button>
                ))}
              </>
            ) : (
              <span className="text-xs text-muted-foreground">
                Showing all cities, builders, projects, and sources
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="text-xs text-muted-foreground tabular-nums">
              {isRefreshing
                ? 'Refreshing...'
                : `Last updated: ${formatLastUpdated(lastUpdatedAt, now)}`}
            </span>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="gap-1.5"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin')} />
              <span>Refresh</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyShareLink}
              className="gap-1.5"
              title="Copy shareable filter URL"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-success" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Share</span>
                </>
              )}
            </Button>

            <ExportMenu onExport={onExport} />

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onReset}
              disabled={activeFilterCount === 0}
              className="gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
