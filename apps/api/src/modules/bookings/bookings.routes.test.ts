import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('Bookings Verification API (RESPONSIBILITY-CA-05)', () => {
  it('requires authentication on all /bookings endpoints', async () => {
    const app = await buildApp();
    try {
      const endpoints = [
        { method: 'GET' as const, url: '/api/v1/bookings' },
        { method: 'GET' as const, url: '/api/v1/bookings/stats' },
        { method: 'GET' as const, url: '/api/v1/bookings/export' },
        { method: 'GET' as const, url: '/api/v1/bookings/100' },
        { method: 'GET' as const, url: '/api/v1/bookings/100/timeline' },
        { method: 'GET' as const, url: '/api/v1/bookings/100/documents' },
        { method: 'POST' as const, url: '/api/v1/bookings' },
        { method: 'PATCH' as const, url: '/api/v1/bookings/100' },
        { method: 'POST' as const, url: '/api/v1/bookings/100/verify' },
        { method: 'POST' as const, url: '/api/v1/bookings/100/crm-verify' },
        { method: 'POST' as const, url: '/api/v1/bookings/100/reject' },
        { method: 'POST' as const, url: '/api/v1/bookings/100/cancel' },
        { method: 'POST' as const, url: '/api/v1/bookings/100/documents' },
      ];

      for (const req of endpoints) {
        const res = await app.inject(req);
        expect(res.statusCode, `${req.method} ${req.url}`).toBe(401);
      }
    } finally {
      await app.close();
    }
  });
});
