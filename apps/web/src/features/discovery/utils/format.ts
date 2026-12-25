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
