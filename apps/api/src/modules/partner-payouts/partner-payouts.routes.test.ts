import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import {
  mapPartnerPayoutStatus,
  maskBankAccountNumber,
} from './partner-payouts.service.js';

describe('Partner My Payouts API (PP-06)', () => {
  it('returns 401 for unauthenticated requests to all 8 partner payout endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/partner/payouts/summary' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/payouts/filters' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/payouts' }),
        app.inject({ method: 'POST', url: '/api/v1/partner/payouts', payload: {} }),
        app.inject({ method: 'GET', url: '/api/v1/partner/payouts/1' }),
        app.inject({ method: 'POST', url: '/api/v1/partner/payouts/1/cancel', payload: {} }),
        app.inject({ method: 'GET', url: '/api/v1/partner/payouts/1/receipt' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/payouts/1/statement' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('does not expose PATCH, PUT, or DELETE endpoints (no edit after request/approval)', async () => {
    const app = await buildApp();
    try {
      const writes = await Promise.all([
        app.inject({ method: 'PATCH', url: '/api/v1/partner/payouts/1', payload: {} }),
        app.inject({ method: 'PUT', url: '/api/v1/partner/payouts/1', payload: {} }),
        app.inject({ method: 'DELETE', url: '/api/v1/partner/payouts/1' }),
      ]);
      for (const res of writes) {
        expect(res.statusCode).toBe(404);
      }
    } finally {
      await app.close();
    }
  });

  it('maps payout statuses and masks bank account numbers properly', () => {
    expect(mapPartnerPayoutStatus('pending')).toBe('Pending Approval');
    expect(mapPartnerPayoutStatus('approved')).toBe('Approved — Processing');
    expect(mapPartnerPayoutStatus('paid')).toBe('Paid');
    expect(maskBankAccountNumber('1234567890')).toBe('XXXX7890');
    expect(maskBankAccountNumber('')).toBe('—');
  });
});
