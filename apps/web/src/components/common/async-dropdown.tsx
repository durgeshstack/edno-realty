'use client';

import * as React from 'react';
import { Check, ChevronDown, Loader2, Search, X } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { BaseDropdownProps } from './static-dropdown';

export interface AsyncDropdownResult<TValue extends string | number = string> {
  options: DropdownOption<TValue>[];
  hasMore?: boolean;
}

export interface AsyncDropdownProps<
  TValue extends string | number = string,
> extends BaseDropdownProps<TValue> {
  /** API loader supporting search term, page number, and optional dependency key. */
  loadOptions: (params: {
    search: string;
    page: number;
    dependency?: string | number | null;
  }) => Promise<AsyncDropdownResult<TValue>>;
  /** Triggers option reload when a parent dropdown value changes. */
  dependency?: string | number | null;
  debounceMs?: number;
  selectedLabels?: Record<string, string>;
}

export function AsyncDropdown<TValue extends string | number = string>({
  loadOptions,
  dependency,
  debounceMs = 250,
  selectedLabels = {},
  placeholder = 'Select an option',
  searchPlaceholder = 'Search...',
  emptyMessage = 'No results found',
  disabled = false,
  searchable = true,
  clearable = true,
  multiple = false,
  value,
  onChange,
  renderOption,
  className,
}: AsyncDropdownProps<TValue>) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [options, setOptions] = React.useState<DropdownOption<TValue>[]>([]);
  const [page, setPage] = React.useState(1);
  const [hasMore, setHasMore] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  const selectedValues = React.useMemo<TValue[]>(() => {
    if (value === null || value === undefined) return [];
    return Array.isArray(value) ? value : [value];
  }, [value]);

  const fetchPage = React.useCallback(
    async (term: string, pageNum: number, append: boolean) => {
      setLoading(true);
      try {
        const result = await loadOptions({ search: term, page: pageNum, dependency });
        setOptions((prev) => (append ? [...prev, ...result.options] : result.options));
        setHasMore(Boolean(result.hasMore));
        setPage(pageNum);
      } finally {
        setLoading(false);
      }
    },
    [loadOptions, dependency],
  );

  React.useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      void fetchPage(search, 1, false);
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [open, search, dependency, debounceMs, fetchPage]);

  const displayLabel = React.useMemo(() => {
    if (selectedValues.length === 0) return placeholder;
    if (multiple && selectedValues.length > 1) return `${selectedValues.length} selected`;
    const first = selectedValues[0]!;
    return (
      options.find((o) => o.value === first)?.label ??
      selectedLabels[String(first)] ??
      String(first)
    );
  }, [options, placeholder, multiple, selectedLabels, selectedValues]);

  const handleSelect = (opt: DropdownOption<TValue>) => {
    if (opt.disabled) return;
    if (multiple) {
      const exists = selectedValues.includes(opt.value);
      const next = exists
        ? selectedValues.filter((v) => v !== opt.value)
        : [...selectedValues, opt.value];
      onChange?.(next.length > 0 ? next : null);
    } else {
      onChange?.(opt.value);
      setOpen(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={cn(
            'flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
            selectedValues.length === 0 && 'text-muted-foreground',
            className,
          )}
        >
          <span className="truncate">{displayLabel}</span>
          <span className="flex shrink-0 items-center gap-1">
            {clearable && selectedValues.length > 0 ? (
              <X
                className="h-3.5 w-3.5 opacity-60 hover:opacity-100"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange?.(null);
                }}
              />
            ) : null}
            <ChevronDown className="h-4 w-4 opacity-60" />
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[var(--radix-popover-trigger-width)] min-w-[220px] p-0"
        align="start"
      >
        {searchable ? (
          <div className="flex items-center border-b px-2.5 py-2">
            <Search className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
        ) : null}
        <div className="max-h-60 overflow-y-auto p-1">
          {loading && options.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading options...
            </div>
          ) : options.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">{emptyMessage}</p>
          ) : (
            <>
              {options.map((opt) => {
                const selected = selectedValues.includes(opt.value);
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    disabled={opt.disabled}
                    onClick={() => handleSelect(opt)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50',
                      selected && 'bg-accent/60 font-medium',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      {renderOption ? (
                        renderOption(opt, selected)
                      ) : (
                        <span className="truncate">{opt.label}</span>
                      )}
                    </div>
                    {selected ? <Check className="h-4 w-4 shrink-0" /> : null}
                  </button>
                );
              })}
              {hasMore ? (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void fetchPage(search, page + 1, true)}
                  className="mt-1 flex w-full items-center justify-center rounded-sm py-1.5 text-xs font-medium text-primary hover:bg-accent"
                >
                  {loading ? 'Loading more...' : 'Load more'}
                </button>
              ) : null}
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
