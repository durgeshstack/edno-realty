import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('Inventory Verification API (RESPONSIBILITY-CA-08)', () => {
  it('requires authentication on all /inventory endpoints', async () => {
    const app = await buildApp();
    try {
      const endpoints = [
        { method: 'GET' as const, url: '/api/v1/inventory' },
        { method: 'GET' as const, url: '/api/v1/inventory/change-requests' },
        { method: 'GET' as const, url: '/api/v1/inventory/change-requests/stats' },
        { method: 'GET' as const, url: '/api/v1/inventory/change-requests/export' },
        { method: 'GET' as const, url: '/api/v1/inventory/change-requests/501' },
        { method: 'POST' as const, url: '/api/v1/inventory/requests' },
        { method: 'POST' as const, url: '/api/v1/inventory/change-requests/501/verify' },
        { method: 'POST' as const, url: '/api/v1/inventory/change-requests/501/reject' },
        { method: 'POST' as const, url: '/api/v1/inventory/change-requests/bulk-verify' },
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
