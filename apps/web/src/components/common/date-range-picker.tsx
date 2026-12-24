'use client';

import * as React from 'react';
import {
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  isValid,
  parseISO,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  startOfYear,
  subDays,
} from 'date-fns';
import { Calendar as CalendarIcon, X } from 'lucide-react';
import type { DateRange } from 'react-day-picker';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export interface DateRangeValue {
  from: string;
  to: string;
}

export interface DateRangePickerProps {
  from?: string;
  to?: string;
  onChange: (range: DateRangeValue) => void;
  placeholder?: string;
  disabled?: boolean;
  clearable?: boolean;
  showPresets?: boolean;
  className?: string;
  id?: string;
}

function toLocalYmd(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

function parseYmd(value?: string): Date | undefined {
  if (!value) return undefined;
  const parsed = parseISO(value);
  return isValid(parsed) ? parsed : undefined;
}

export function DateRangePicker({
  from,
  to,
  onChange,
  placeholder = 'Select date range',
  disabled = false,
  clearable = true,
  showPresets = true,
  className,
  id,
}: DateRangePickerProps): React.JSX.Element {
  const [open, setOpen] = React.useState(false);

  const selectedRange = React.useMemo<DateRange | undefined>(() => {
    const fromDate = parseYmd(from);
    const toDate = parseYmd(to);
    if (!fromDate && !toDate) return undefined;
    return { from: fromDate, to: toDate };
  }, [from, to]);

  const [draftRange, setDraftRange] = React.useState<DateRange | undefined>(selectedRange);

  React.useEffect(() => {
    setDraftRange(selectedRange);
  }, [selectedRange]);

  const presets = React.useMemo(() => {
    const now = new Date();
    return [
      { label: 'Today', from: now, to: now },
      { label: 'This Week', from: startOfWeek(now, { weekStartsOn: 1 }), to: endOfWeek(now, { weekStartsOn: 1 }) },
      { label: 'This Month', from: startOfMonth(now), to: endOfMonth(now) },
      { label: 'Last 30 Days', from: subDays(now, 29), to: now },
      { label: 'This Quarter', from: startOfQuarter(now), to: now },
      { label: 'This Year', from: startOfYear(now), to: endOfYear(now) },
    ];
  }, []);

  const displayLabel = React.useMemo(() => {
    if (selectedRange?.from && selectedRange?.to) {
      return `${format(selectedRange.from, 'dd MMM yyyy')} – ${format(selectedRange.to, 'dd MMM yyyy')}`;
    }
    if (selectedRange?.from) {
      return `${format(selectedRange.from, 'dd MMM yyyy')} – ...`;
    }
    return placeholder;
  }, [selectedRange, placeholder]);

  const handleSelect = (range: DateRange | undefined) => {
    setDraftRange(range);
    if (range?.from && range?.to) {
      onChange({ from: toLocalYmd(range.from), to: toLocalYmd(range.to) });
      setOpen(false);
    } else if (!range) {
      onChange({ from: '', to: '' });
    }
  };

  const applyPreset = (preset: { from: Date; to: Date }) => {
    const next = { from: toLocalYmd(preset.from), to: toLocalYmd(preset.to) };
    setDraftRange({ from: preset.from, to: preset.to });
    onChange(next);
    setOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDraftRange(undefined);
    onChange({ from: '', to: '' });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn(
            'w-full justify-start text-left font-normal',
            !selectedRange?.from && 'text-muted-foreground',
            className,
          )}
        >
          <CalendarIcon className="mr-2 h-4 w-4 shrink-0 opacity-70" />
          <span className="flex-1 truncate text-xs sm:text-sm">{displayLabel}</span>
          {clearable && (from || to) ? (
            <X
              aria-label="Clear date range"
              className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-60 hover:opacity-100"
              onClick={handleClear}
            />
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <div className="flex flex-col sm:flex-row">
          {showPresets ? (
            <div className="flex flex-row flex-wrap gap-1 border-b p-2 sm:w-36 sm:flex-col sm:border-b-0 sm:border-r">
              {presets.map((preset) => (
                <Button
                  key={preset.label}
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 justify-start px-2 text-xs font-normal"
                  onClick={() => applyPreset(preset)}
                >
                  {preset.label}
                </Button>
              ))}
              {clearable ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 justify-start px-2 text-xs font-normal text-muted-foreground"
                  onClick={() => {
                    setDraftRange(undefined);
                    onChange({ from: '', to: '' });
                    setOpen(false);
                  }}
                >
                  Clear
                </Button>
              ) : null}
            </div>
          ) : null}
          <Calendar
            mode="range"
            numberOfMonths={1}
            selected={draftRange}
            onSelect={handleSelect}
            classNames={{
              range_start: 'bg-primary text-primary-foreground rounded-l-md',
              range_end: 'bg-primary text-primary-foreground rounded-r-md',
              range_middle: 'bg-accent text-accent-foreground rounded-none',
            }}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
