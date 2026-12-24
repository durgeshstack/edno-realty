import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import {
  mapPartnerBookingStatus,
  mapPartnerCommissionStatus,
} from './partner-bookings.service.js';

describe('Partner My Bookings API (PP-04)', () => {
  it('returns 401 for unauthenticated requests to all 5 partner booking endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/partner/bookings' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/bookings/filters' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/bookings/stats' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/bookings/1' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/bookings/1/timeline' }),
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
        app.inject({ method: 'POST', url: '/api/v1/partner/bookings', payload: {} }),
        app.inject({ method: 'PATCH', url: '/api/v1/partner/bookings/1', payload: {} }),
        app.inject({ method: 'DELETE', url: '/api/v1/partner/bookings/1' }),
      ]);
      for (const res of writes) {
        expect(res.statusCode).toBe(404);
      }
    } finally {
      await app.close();
    }
  });

  it('maps booking and commission statuses to partner-friendly labels', () => {
    expect(mapPartnerBookingStatus('builder_confirmed')).toBe('Under Verification');
    expect(mapPartnerBookingStatus('crm_verified')).toBe('Under Verification');
    expect(mapPartnerBookingStatus('confirmed')).toBe('Confirmed');
    expect(mapPartnerCommissionStatus('calculated')).toBe('Pending');
    expect(mapPartnerCommissionStatus('payable')).toBe('Payable');
  });
});
