import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { mapLedgerEntryType } from './partner-commission.service.js';

describe('Partner My Commission API (PP-05)', () => {
  it('returns 401 for unauthenticated requests to all 8 partner commission endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/partner/commission/summary' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/commission/by-booking' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/commission/by-booking/1' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/commission/ledger' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/commission/true-ups' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/commission/campaigns' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/commission/filters' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/commission/booking/1' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('does not expose POST, PATCH, or DELETE endpoints (read-only)', async () => {
    const app = await buildApp();
    try {
      const writes = await Promise.all([
        app.inject({ method: 'POST', url: '/api/v1/partner/commission/by-booking', payload: {} }),
        app.inject({ method: 'PATCH', url: '/api/v1/partner/commission/by-booking/1', payload: {} }),
        app.inject({ method: 'DELETE', url: '/api/v1/partner/commission/by-booking/1' }),
        app.inject({ method: 'POST', url: '/api/v1/partner/commission/payout', payload: {} }),
      ]);
      for (const res of writes) {
        expect(res.statusCode).toBe(404);
      }
    } finally {
      await app.close();
    }
  });

  it('maps ledger entry types to partner-friendly labels', () => {
    expect(mapLedgerEntryType('monthly_advance')).toBe('Monthly Advance');
    expect(mapLedgerEntryType('quarterly_true_up')).toBe('Quarterly True-Up');
    expect(mapLedgerEntryType('slab_flat_bonus')).toBe('Slab Bonus');
    expect(mapLedgerEntryType('campaign_flat_bonus')).toBe('Campaign Bonus');
    expect(mapLedgerEntryType('clawback')).toBe('Clawback');
  });
});
