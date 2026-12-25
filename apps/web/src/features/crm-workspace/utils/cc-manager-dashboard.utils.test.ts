import { describe, expect, it } from 'vitest';
import {
  formatCcmDelta,
  formatRelativeTime,
  getCapacityBarClass,
  getCapacityTextClass,
  getCcmDeltaTone,
  getCcmPresetRange,
  validateCcmClientRange,
} from './cc-manager-dashboard.utils';

describe('cc-manager-dashboard utils', () => {
  it('computes preset date ranges accurately', () => {
    const now = new Date('2026-12-25T10:00:00Z');
    expect(getCcmPresetRange('this_month', now)).toEqual({
      from: '2026-12-01',
      to: '2026-12-25',
    });
    expect(getCcmPresetRange('last_month', now)).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    });
    expect(getCcmPresetRange('this_year', now)).toEqual({
      from: '2026-01-01',
      to: '2026-12-25',
    });
  });

  it('validates custom date range and enforces 2-year cap', () => {
    expect(validateCcmClientRange('2026-12-01', '2026-12-31')).toBeNull();
    expect(validateCcmClientRange('2026-12-31', '2026-12-01')).not.toBeNull();
    expect(validateCcmClientRange('2023-01-01', '2026-01-01')).not.toBeNull();
    expect(validateCcmClientRange('bad', '2026-12-01')).not.toBeNull();
  });

  it('formats delta values and inverts tone for SLA/overdue metrics', () => {
    expect(formatCcmDelta(null)).toBe('New');
    expect(formatCcmDelta(0)).toBe('0%');
    expect(formatCcmDelta(12.5)).toBe('+12.5%');
    expect(formatCcmDelta(-27.27)).toBe('-27.3%');
    expect(getCcmDeltaTone(15, false)).toContain('emerald');
    expect(getCcmDeltaTone(15, true)).toContain('destructive');
    expect(getCcmDeltaTone(-10, true)).toContain('emerald');
  });

  it('applies exact capacity color coding (<60 / 60-80 / >80)', () => {
    expect(getCapacityBarClass(50)).toBe('bg-emerald-verified');
    expect(getCapacityBarClass(65)).toBe('bg-gold');
    expect(getCapacityBarClass(85)).toBe('bg-destructive');
    expect(getCapacityTextClass(45)).toBe('text-emerald-verified');
    expect(getCapacityTextClass(75)).toBe('text-gold-bronze');
    expect(getCapacityTextClass(90)).toBe('text-destructive');
  });

  it('formats relative time concisely', () => {
    const now = Date.parse('2026-12-25T10:00:00Z');
    expect(formatRelativeTime('2026-12-25T09:59:30Z', now)).toBe('Just now');
    expect(formatRelativeTime('2026-12-25T09:55:00Z', now)).toBe('5m ago');
    expect(formatRelativeTime('2026-12-25T08:00:00Z', now)).toBe('2h ago');
    expect(formatRelativeTime('2026-12-23T10:00:00Z', now)).toBe('2d ago');
  });
});
