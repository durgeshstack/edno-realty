'use client';

import * as React from 'react';
import { Check, ChevronDown, Loader2, Search, X } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export interface BaseDropdownProps<TValue extends string | number = string> {
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  searchable?: boolean;
  clearable?: boolean;
  multiple?: boolean;
  value?: TValue | TValue[] | null;
  onChange?: (value: TValue | TValue[] | null) => void;
  renderOption?: (option: DropdownOption<TValue>, selected: boolean) => React.ReactNode;
  className?: string;
  id?: string;
  invalid?: boolean;
}

export interface StaticDropdownProps<
  TValue extends string | number = string,
> extends BaseDropdownProps<TValue> {
  options: DropdownOption<TValue>[];
  isLoading?: boolean;
}

export function StaticDropdown<TValue extends string | number = string>({
  options,
  isLoading = false,
  placeholder = 'Select an option',
  searchPlaceholder = 'Search...',
  emptyMessage = 'No options found',
  disabled = false,
  searchable = true,
  clearable = true,
  multiple = false,
  value,
  onChange,
  renderOption,
  className,
  id,
  invalid = false,
}: StaticDropdownProps<TValue>) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');

  const selectedValues = React.useMemo<TValue[]>(() => {
    if (value === null || value === undefined) return [];
    return Array.isArray(value) ? value : [value];
  }, [value]);

  const filteredOptions = React.useMemo(() => {
    if (!search.trim()) return options;
    const term = search.toLowerCase();
    return options.filter((opt) => opt.label.toLowerCase().includes(term));
  }, [options, search]);

  const displayLabel = React.useMemo(() => {
    if (selectedValues.length === 0) return placeholder;
    if (multiple) {
      if (selectedValues.length === 1) {
        return (
          options.find((o) => o.value === selectedValues[0])?.label ?? String(selectedValues[0])
        );
      }
      return `${selectedValues.length} selected`;
    }
    return options.find((o) => o.value === selectedValues[0])?.label ?? String(selectedValues[0]);
  }, [options, placeholder, multiple, selectedValues]);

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
          id={id}
          type="button"
          disabled={disabled}
          aria-invalid={invalid || undefined}
          className={cn(
            'flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
            selectedValues.length === 0 && 'text-muted-foreground',
            invalid && 'border-red-500 focus:ring-red-500/30 dark:border-rose-400',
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
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin opacity-60" />
            ) : (
              <ChevronDown className="h-4 w-4 opacity-60" />
            )}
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
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading...
            </div>
          ) : filteredOptions.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">{emptyMessage}</p>
          ) : (
            filteredOptions.map((opt) => {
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
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
