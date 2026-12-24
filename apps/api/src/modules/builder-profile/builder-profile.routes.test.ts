import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { signAccessToken } from '../../core/security/index.js';

describe('Builder Profile API (BB-06)', () => {
  it('returns 401 for unauthenticated requests to all 8 builder profile endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/builder/profile' }),
        app.inject({ method: 'PATCH', url: '/api/v1/builder/profile/company', payload: {} }),
        app.inject({ method: 'PATCH', url: '/api/v1/builder/profile/contacts', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/builder/profile/login-email/send-otp', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/builder/profile/login-email/verify-otp', payload: {} }),
        app.inject({ method: 'GET', url: '/api/v1/builder/profile/agreement/download' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/profile/mapped-cities' }),
        app.inject({ method: 'POST', url: '/api/v1/builder/profile/resend-verification', payload: {} }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('blocks non-builder roles with 403 and does not expose DELETE account or agreement upload endpoints', async () => {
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
        url: '/api/v1/builder/profile',
        headers: { authorization: `Bearer ${partnerToken}` },
      });
      expect(partnerRes.statusCode).toBe(403);

      const disallowed = await Promise.all([
        app.inject({
          method: 'DELETE',
          url: '/api/v1/builder/profile',
          headers: { authorization: `Bearer ${builderToken}` },
        }),
        app.inject({
          method: 'POST',
          url: '/api/v1/builder/profile/agreement/upload',
          headers: { authorization: `Bearer ${builderToken}` },
          payload: {},
        }),
      ]);
      for (const d of disallowed) {
        expect(d.statusCode).toBe(404);
      }
    } finally {
      await app.close();
    }
  });
});
