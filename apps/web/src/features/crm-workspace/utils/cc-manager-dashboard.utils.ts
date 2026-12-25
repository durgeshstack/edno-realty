import type { DropdownOption } from '@real-estate/shared';

export type CcmDatePreset = 'this_month' | 'last_month' | 'last_30_days' | 'last_90_days' | 'this_year' | 'custom';

export const CCM_DATE_PRESET_OPTIONS: DropdownOption<CcmDatePreset>[] = [
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'last_30_days', label: 'Last 30 Days' },
  { value: 'last_90_days', label: 'Last 90 Days' },
  { value: 'this_year', label: 'This Year' },
  { value: 'custom', label: 'Custom Range' },
];

export const CCM_MAX_RANGE_DAYS = 730;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatIsoDate(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function getCcmPresetRange(preset: Exclude<CcmDatePreset, 'custom'>, now = new Date()): {
  from: string;
  to: string;
} {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const today = formatIsoDate(now);

  switch (preset) {
    case 'this_month':
      return { from: `${y}-${pad(m + 1)}-01`, to: today };
    case 'last_month': {
      const start = new Date(Date.UTC(y, m - 1, 1));
      const end = new Date(Date.UTC(y, m, 0));
      return { from: formatIsoDate(start), to: formatIsoDate(end) };
    }
    case 'last_30_days': {
      const start = new Date(now.getTime() - 29 * 86_400_000);
      return { from: formatIsoDate(start), to: today };
    }
    case 'last_90_days': {
      const start = new Date(now.getTime() - 89 * 86_400_000);
      return { from: formatIsoDate(start), to: today };
    }
    case 'this_year':
      return { from: `${y}-01-01`, to: today };
  }
}

export function validateCcmClientRange(from: string, to: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return 'Please select valid dates in YYYY-MM-DD format.';
  }
  const fromMs = Date.parse(`${from}T00:00:00Z`);
  const toMs = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) {
    return 'Please select valid calendar dates.';
  }
  if (fromMs > toMs) {
    return 'Start date cannot be after end date.';
  }
  const days = Math.floor((toMs - fromMs) / 86_400_000) + 1;
  if (days > CCM_MAX_RANGE_DAYS) {
    return 'Date range cannot exceed 2 years (730 days).';
  }
  return null;
}

export function formatCcmDelta(delta: number | null): string {
  if (delta === null) return 'New';
  const sign = delta > 0 ? '+' : '';
  const rounded = Number.isInteger(delta) ? String(delta) : delta.toFixed(1);
  return `${sign}${rounded}%`;
}

export function getCcmDeltaTone(delta: number | null, invertGood = false): string {
  if (delta === null) return 'text-muted-foreground';
  if (delta === 0) return 'text-muted-foreground';
  const isPositive = delta > 0;
  const isGood = invertGood ? !isPositive : isPositive;
  return isGood ? 'text-emerald-verified' : 'text-destructive';
}

export function getCapacityBarClass(percent: number): string {
  if (percent > 80) return 'bg-destructive';
  if (percent >= 60) return 'bg-gold';
  return 'bg-emerald-verified';
}

export function getCapacityTextClass(percent: number): string {
  if (percent > 80) return 'text-destructive';
  if (percent >= 60) return 'text-gold-bronze';
  return 'text-emerald-verified';
}

export function formatRelativeTime(iso: string, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatIstTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}
