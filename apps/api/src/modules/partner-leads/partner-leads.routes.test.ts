import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { mapPartnerLeadStatus, maskPartnerLeadMobile } from './partner-leads.service.js';

describe('Partner Leads API (PP-02)', () => {
  it('returns 401 for unauthenticated requests to partner leads endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/partner/leads' }),
        app.inject({ method: 'POST', url: '/api/v1/partner/leads', payload: {} }),
        app.inject({ method: 'GET', url: '/api/v1/partner/leads/filters' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/leads/stats' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/leads/1' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/leads/1/timeline' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('does not expose PATCH or DELETE endpoints (leads are immutable)', async () => {
    const app = await buildApp();
    try {
      const writes = await Promise.all([
        app.inject({ method: 'PATCH', url: '/api/v1/partner/leads/1', payload: {} }),
        app.inject({ method: 'DELETE', url: '/api/v1/partner/leads/1' }),
      ]);
      for (const res of writes) {
        expect(res.statusCode).toBe(404);
      }
    } finally {
      await app.close();
    }
  });

  it('maps internal statuses to partner-friendly labels and masks mobile numbers', () => {
    expect(mapPartnerLeadStatus('assigned')).toBe('Under Review');
    expect(mapPartnerLeadStatus('booking_verified')).toBe('Booking Confirmed');
    expect(mapPartnerLeadStatus('commission_received')).toBe('Booking Confirmed');
    expect(mapPartnerLeadStatus('partner_paid')).toBe('Commission Paid');
    expect(maskPartnerLeadMobile('9876543210')).toBe('98765****0');
  });
});
