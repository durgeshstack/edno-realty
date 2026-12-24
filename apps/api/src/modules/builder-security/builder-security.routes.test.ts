import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { signAccessToken } from '../../core/security/index.js';

describe('Builder Security API', () => {
  it('returns 401 for unauthenticated requests to all 11 builder security endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/builder/security/overview' }),
        app.inject({ method: 'POST', url: '/api/v1/builder/security/change-password', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/builder/security/2fa/setup' }),
        app.inject({ method: 'POST', url: '/api/v1/builder/security/2fa/confirm', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/builder/security/2fa/disable', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/builder/security/2fa/regenerate-backup-codes', payload: {} }),
        app.inject({ method: 'GET', url: '/api/v1/builder/security/backup-codes/count' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/security/sessions' }),
        app.inject({ method: 'POST', url: '/api/v1/builder/security/sessions/1/logout' }),
        app.inject({ method: 'POST', url: '/api/v1/builder/security/sessions/logout-all' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/security/login-history' }),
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
        url: '/api/v1/builder/security/overview',
        headers: { authorization: `Bearer ${partnerToken}` },
      });
      expect(res.statusCode).toBe(403);
    } finally {
      await app.close();
    }
  });
});
