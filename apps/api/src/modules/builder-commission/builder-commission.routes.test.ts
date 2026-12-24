import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { signAccessToken } from '../../core/security/index.js';

describe('Builder Commission Payable API (BB-05)', () => {
  it('returns 401 for unauthenticated requests to all 6 builder commission endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/builder/commission/summary' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/commission' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/commission/filters' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/commission/export' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/commission/booking/1' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/commission/1' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('blocks non-builder roles with 403 and does not expose any write endpoints (POST/PATCH/DELETE)', async () => {
    const app = await buildApp();
    const partnerToken = await signAccessToken({
      sub: '999',
      email: 'partner@test.local',
      role: 'partner',
      permissions: [],
    });
    const builderToken = await signAccessToken({
      sub: '1',
      email: 'builder@test.local',
      role: 'builder',
      permissions: [],
    });
    try {
      const partnerRes = await app.inject({
        method: 'GET',
        url: '/api/v1/builder/commission/summary',
        headers: { authorization: `Bearer ${partnerToken}` },
      });
      expect(partnerRes.statusCode).toBe(403);

      const writes = await Promise.all([
        app.inject({
          method: 'POST',
          url: '/api/v1/builder/commission',
          headers: { authorization: `Bearer ${builderToken}` },
          payload: {},
        }),
        app.inject({
          method: 'PATCH',
          url: '/api/v1/builder/commission/1',
          headers: { authorization: `Bearer ${builderToken}` },
          payload: {},
        }),
        app.inject({
          method: 'DELETE',
          url: '/api/v1/builder/commission/1',
          headers: { authorization: `Bearer ${builderToken}` },
        }),
      ]);
      for (const w of writes) {
        expect(w.statusCode).toBe(404);
      }
    } finally {
      await app.close();
    }
  });
});
