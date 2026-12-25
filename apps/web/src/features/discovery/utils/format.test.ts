import { describe, expect, it } from 'vitest';
import { formatCompactInr, formatPriceRangeInr } from './format';

describe('discovery formatting helpers (CP-01)', () => {
  it('formats compact INR values in lakhs and crores', () => {
    expect(formatCompactInr(4_500_000)).toBe('₹45 L');
    expect(formatCompactInr(12_800_000)).toBe('₹1.28 Cr');
    expect(formatCompactInr(28_500_000)).toBe('₹2.85 Cr');
    expect(formatCompactInr(0)).toBe('Price on request');
    expect(formatCompactInr(null)).toBe('Price on request');
  });

  it('formats INR price ranges cleanly', () => {
    expect(formatPriceRangeInr(4_500_000, 6_500_000)).toBe('₹45 L – ₹65 L');
    expect(formatPriceRangeInr(4_500_000, 4_500_000)).toBe('₹45 L');
    expect(formatPriceRangeInr(4_500_000, null)).toBe('From ₹45 L');
    expect(formatPriceRangeInr(null, 6_500_000)).toBe('Up to ₹65 L');
    expect(formatPriceRangeInr(null, null)).toBe('Price on request');
  });
});
