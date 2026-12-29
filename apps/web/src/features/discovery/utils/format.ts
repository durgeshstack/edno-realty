export function formatCompactInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount) || amount <= 0) {
    return 'Price on request';
  }
  if (amount >= 10_000_000) {
    const cr = amount / 10_000_000;
    return `₹${cr >= 10 ? cr.toFixed(1) : cr.toFixed(2).replace(/\.?0+$/, '')} Cr`;
  }
  if (amount >= 100_000) {
    const lakh = amount / 100_000;
    return `₹${lakh >= 10 ? lakh.toFixed(0) : lakh.toFixed(1).replace(/\.0$/, '')} L`;
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatPriceRangeInr(
  min: number | null | undefined,
  max: number | null | undefined,
): string {
  const hasMin = typeof min === 'number' && Number.isFinite(min) && min > 0;
  const hasMax = typeof max === 'number' && Number.isFinite(max) && max > 0;
  if (!hasMin && !hasMax) return 'Price on request';
  if (hasMin && hasMax && Math.abs(min - max) < 1000) {
    return formatCompactInr(min);
  }
  if (hasMin && hasMax) {
    return `${formatCompactInr(min)} – ${formatCompactInr(max)}`;
  }
  if (hasMin) return `From ${formatCompactInr(min)}`;
  return `Up to ${formatCompactInr(max)}`;
}

export function formatRelativeTime(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Recently verified';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Recently verified';
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 60) return `Updated ${Math.max(1, diffMins)}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Updated ${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `Updated ${diffDays}d ago`;
  return `Verified ${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

export const RADIUS_DROPDOWN_OPTIONS = [
  { value: '1', label: 'Within 1 km' },
  { value: '5', label: 'Within 5 km' },
  { value: '10', label: 'Within 10 km' },
  { value: '20', label: 'Within 20 km' },
  { value: '50', label: 'Within 50 km' },
  { value: 'any', label: 'Any distance' },
];

export const SORT_DROPDOWN_OPTIONS = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'price_low', label: 'Price: Low to High' },
  { value: 'price_high', label: 'Price: High to Low' },
  { value: 'newest', label: 'Newest Published' },
  { value: 'name', label: 'Name (A–Z)' },
];

export const BUDGET_MAX_SLIDER = 50_000_000; // ₹5 Cr
export const BUDGET_STEP = 500_000; // ₹5 L

/**
 * Customer-facing availability status that never exposes exact unit counts.
 */
export function formatAvailabilityLabel(availableUnits: number): string {
  if (!Number.isFinite(availableUnits) || availableUnits <= 0) return 'Sold Out';
  if (availableUnits < 30) return 'Few Units Available';
  return 'Available';
}

export function formatAreaRangeSqft(
  min: number | null | undefined,
  max: number | null | undefined,
): string {
  const hasMin = typeof min === 'number' && Number.isFinite(min) && min > 0;
  const hasMax = typeof max === 'number' && Number.isFinite(max) && max > 0;
  if (!hasMin && !hasMax) return 'On Request';
  if (hasMin && hasMax && Math.abs(min - max) < 1) {
    return `${Math.round(min).toLocaleString('en-IN')} sqft`;
  }
  if (hasMin && hasMax) {
    return `${Math.round(min).toLocaleString('en-IN')} – ${Math.round(max).toLocaleString('en-IN')} sqft`;
  }
  return `${Math.round((hasMin ? min : max) as number).toLocaleString('en-IN')} sqft`;
}

/**
 * Dynamic possession status:
 * - possession_date <= today -> "Ready to Move"
 * - possession_date > today  -> "Possession by <Month Year>" (e.g., "Possession by March 2031")
 * - null/invalid             -> null
 */
export function formatPossessionStatus(
  possessionDate: string | null | undefined,
): string | null {
  if (!possessionDate) return null;
  const datePart = possessionDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;

  const [yStr, mStr, dStr] = datePart.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;

  const today = new Date();
  const todayLocal = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const target = new Date(year, month - 1, day);

  if (target.getTime() <= todayLocal.getTime()) {
    return 'Ready to Move';
  }
  const monthYear = target.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
  return `Possession by ${monthYear}`;
}

export function formatDisplayDate(isoDate: string | null | undefined): string | null {
  if (!isoDate) return null;
  const datePart = isoDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;
  const [yStr, mStr, dStr] = datePart.split('-');
  const dt = new Date(Number(yStr), Number(mStr) - 1, Number(dStr));
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
