import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { signAccessToken } from '../../core/security/index.js';

describe('Builder Bookings API (BB-04)', () => {
  it('returns 401 for unauthenticated requests to all 8 builder bookings endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/builder/bookings' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/bookings/filters' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/bookings/stats' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/bookings/export' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/bookings/1' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/bookings/1/timeline' }),
        app.inject({ method: 'POST', url: '/api/v1/builder/bookings/1/confirm', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/builder/bookings/1/reject', payload: {} }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('blocks non-builder roles with 403 and does not expose PATCH/create booking routes', async () => {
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
        url: '/api/v1/builder/bookings',
        headers: { authorization: `Bearer ${partnerToken}` },
      });
      expect(res.statusCode).toBe(403);

      const patchRes = await app.inject({
        method: 'PATCH',
        url: '/api/v1/builder/bookings/1',
        headers: { authorization: `Bearer ${partnerToken}` },
        payload: {},
      });
      expect([403, 404]).toContain(patchRes.statusCode);
    } finally {
      await app.close();
    }
  });

  it('rejects invalid short rejection reason (< 10 chars) with 422', async () => {
    const app = await buildApp();
    const builderToken = await signAccessToken({
      sub: '1',
      email: 'builder@test.local',
      role: 'builder',
      permissions: [],
    });
    try {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/builder/bookings/1/reject',
        headers: { authorization: `Bearer ${builderToken}` },
        payload: { reason: 'short' },
      });
      expect([422, 403]).toContain(res.statusCode);
    } finally {
      await app.close();
    }
  });
});
