import {
  endOfMonth,
  endOfQuarter,
  endOfWeek,
  endOfYear,
  format,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  startOfYear,
} from 'date-fns';
import {
  DASHBOARD_DATE_RANGE_OPTIONS,
  DASHBOARD_LEAD_SOURCE_OPTIONS,
  filterDashboardProjects,
  type DashboardFilterOptionsResponse,
} from '@real-estate/shared';
import type { DateRangePreset } from '../types';

export const STATIC_DASHBOARD_FILTER_OPTIONS: DashboardFilterOptionsResponse = {
  dateRanges: DASHBOARD_DATE_RANGE_OPTIONS,
  cities: [],
  builders: [],
  projects: [],
  sources: DASHBOARD_LEAD_SOURCE_OPTIONS,
};

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-IN').format(value);
}

export function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatCompactINR(value: number): string {
  if (Math.abs(value) >= 10000000) {
    return `₹${(value / 10000000).toFixed(2)} Cr`;
  }
  if (Math.abs(value) >= 100000) {
    return `₹${(value / 100000).toFixed(1)} L`;
  }
  if (Math.abs(value) >= 1000) {
    return `₹${(value / 1000).toFixed(0)}K`;
  }
  return `₹${value}`;
}

export function formatISTTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatRelativeTime(iso: string, nowMs: number = Date.now()): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr === 1 ? '' : 's'} ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 30) return `${diffDays} days ago`;
  return formatISTTimestamp(iso);
}

export function getDateRangeForPreset(
  preset: Exclude<DateRangePreset, 'custom'>,
  referenceDate: Date = new Date(),
): { from: string; to: string } {
  const fmt = (d: Date) => format(d, 'yyyy-MM-dd');
  switch (preset) {
    case 'today':
      return { from: fmt(referenceDate), to: fmt(referenceDate) };
    case 'week':
      return {
        from: fmt(startOfWeek(referenceDate, { weekStartsOn: 1 })),
        to: fmt(endOfWeek(referenceDate, { weekStartsOn: 1 })),
      };
    case 'month':
      return {
        from: fmt(startOfMonth(referenceDate)),
        to: fmt(endOfMonth(referenceDate)),
      };
    case 'quarter':
      return {
        from: fmt(startOfQuarter(referenceDate)),
        to: fmt(endOfQuarter(referenceDate)),
      };
    case 'year':
      return {
        from: fmt(startOfYear(referenceDate)),
        to: fmt(endOfYear(referenceDate)),
      };
  }
}

export function detectPresetFromDates(from: string, to: string): DateRangePreset {
  const presets: Array<Exclude<DateRangePreset, 'custom'>> = [
    'today',
    'week',
    'month',
    'quarter',
    'year',
  ];
  for (const preset of presets) {
    const range = getDateRangeForPreset(preset);
    if (range.from === from && range.to === to) {
      return preset;
    }
  }
  return 'custom';
}

export { filterDashboardProjects as getCascadedProjects };
