import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../core/errors/index.js';
import { resolveDateRange } from './accountant-dashboard.routes.js';

describe('AC-01 accountantDashboardRoutes helpers', () => {
  it('resolves valid date range and computes matching previous period', () => {
    const r = resolveDateRange('2026-12-01', '2026-12-31');
    expect(r.from).toBe('2026-12-01');
    expect(r.to).toBe('2026-12-31');
    expect(r.prevTo).toBe('2026-11-30');
    expect(r.prevFrom).toBe('2026-10-31');
  });

  it('rejects reversed date range', () => {
    expect(() => resolveDateRange('2026-12-31', '2026-12-01')).toThrow(ValidationError);
  });

  it('rejects ranges exceeding 2 years (730 days)', () => {
    expect(() => resolveDateRange('2024-01-01', '2026-12-31')).toThrow(ValidationError);
  });
});
