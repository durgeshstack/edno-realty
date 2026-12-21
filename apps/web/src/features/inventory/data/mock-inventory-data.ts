import type {
  InventoryBuilderRef,
  InventoryCityRef,
  InventoryProjectRef,
  UnitChangeRequest,
  VerifiedUnitRecord,
} from '../types';

export const INVENTORY_CITIES_CATALOG: InventoryCityRef[] = [];

export const INVENTORY_BUILDERS_CATALOG: InventoryBuilderRef[] = [];

export const INVENTORY_PROJECTS_CATALOG: Array<
  InventoryProjectRef & { city_id: number; builder_id: number }
> = [];

export const MIN_REJECT_REASON_LEN = 10;
export const MAX_REJECT_REASON_LEN = 500;
export const MAX_BULK_VERIFY_IDS = 100;

export function validateRejectReason(reason: string): string | null {
  const trimmed = reason.trim();
  if (trimmed.length < MIN_REJECT_REASON_LEN) {
    return `Reason must be at least ${MIN_REJECT_REASON_LEN} characters.`;
  }
  if (trimmed.length > MAX_REJECT_REASON_LEN) {
    return `Reason must not exceed ${MAX_REJECT_REASON_LEN} characters.`;
  }
  return null;
}

export function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatCompactINR(value: number): string {
  if (value >= 10000000) {
    return `₹${(value / 10000000).toFixed(2).replace(/\.00$/, '')}Cr`;
  }
  if (value >= 100000) {
    return `₹${(value / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  }
  return formatINR(value);
}

export function formatISTDateTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso))} IST`;
  } catch {
    return iso;
  }
}

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export const INITIAL_VERIFIED_UNITS: VerifiedUnitRecord[] = [];

export const INITIAL_CHANGE_REQUESTS: UnitChangeRequest[] = [];
