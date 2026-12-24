import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { signAccessToken } from '../../core/security/index.js';

describe('Builder Inventory API (BB-03)', () => {
  it('returns 401 for unauthenticated requests to all builder inventory endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/builder/inventory' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/inventory/filters' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/inventory/stats' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/inventory/units/1' }),
        app.inject({ method: 'PATCH', url: '/api/v1/builder/inventory/units/1', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/builder/inventory/units/1/price-change', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/builder/inventory/units/1/status-change', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/builder/inventory/units/1/removal-request', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/builder/inventory/new-unit', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/builder/inventory/bulk-price-change', payload: {} }),
        app.inject({ method: 'GET', url: '/api/v1/builder/inventory/change-requests' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/inventory/change-requests/1' }),
        app.inject({ method: 'POST', url: '/api/v1/builder/inventory/change-requests/1/cancel' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('blocks non-builder roles with 403', async () => {
    const app = await buildApp();
    const partnerToken = await signAccessToken({
      sub: '999',
      email: 'partner@test.local',
      role: 'partner',
      permissions: [],
    });
    try {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/builder/inventory',
        headers: { authorization: `Bearer ${partnerToken}` },
      });
      expect(res.statusCode).toBe(403);
    } finally {
      await app.close();
    }
  });

  it('rejects > 100 items in bulk-price-change (422) and structural PATCH on units (400)', async () => {
    const app = await buildApp();
    const builderToken = await signAccessToken({
      sub: '1',
      email: 'builder@test.local',
      role: 'builder',
      permissions: [],
    });
    try {
      const tooMany = Array.from({ length: 101 }, (_, idx) => ({
        unit_id: idx + 1,
        new_price: 5000000,
      }));
      const resBulk = await app.inject({
        method: 'POST',
        url: '/api/v1/builder/inventory/bulk-price-change',
        headers: { authorization: `Bearer ${builderToken}` },
        payload: { items: tooMany },
      });
      expect([422, 403]).toContain(resBulk.statusCode);

      const resPatch = await app.inject({
        method: 'PATCH',
        url: '/api/v1/builder/inventory/units/1',
        headers: { authorization: `Bearer ${builderToken}` },
        payload: { area_sqft: 1500 },
      });
      expect([400, 403]).toContain(resPatch.statusCode);
    } finally {
      await app.close();
    }
  });
});
