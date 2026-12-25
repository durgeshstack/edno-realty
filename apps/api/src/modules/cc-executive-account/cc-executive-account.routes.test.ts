import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { SignJWT } from 'jose';
import { buildApp } from '../../app.js';
import { env } from '../../config/env.js';

async function signToken(role: string): Promise<string> {
  const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
  return new SignJWT({
    sub: '999',
    email: `${role}@test.local`,
    role,
    role_category: 'internal',
    city_id: 1,
    type: 'access',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(secret);
}

describe('CCE-03 Call Center Executive Account API routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated access across all 24 endpoints with 401', async () => {
    const base = '/api/v1/crm/cc-executive/account';
    const routes: Array<{ method: 'GET' | 'POST' | 'PATCH'; url: string }> = [
      // Profile (6)
      { method: 'GET', url: `${base}/profile` },
      { method: 'PATCH', url: `${base}/profile/basic` },
      { method: 'POST', url: `${base}/profile/email/send-otp` },
      { method: 'POST', url: `${base}/profile/email/verify-otp` },
      { method: 'POST', url: `${base}/profile/mobile/send-otp` },
      { method: 'POST', url: `${base}/profile/mobile/verify-otp` },
      // Security (10)
      { method: 'GET', url: `${base}/security/overview` },
      { method: 'POST', url: `${base}/security/change-password` },
      { method: 'POST', url: `${base}/security/2fa/setup` },
      { method: 'POST', url: `${base}/security/2fa/confirm` },
      { method: 'POST', url: `${base}/security/2fa/disable` },
      { method: 'POST', url: `${base}/security/2fa/regenerate-backup-codes` },
      { method: 'GET', url: `${base}/security/sessions` },
      { method: 'POST', url: `${base}/security/sessions/logout-all` },
      { method: 'POST', url: `${base}/security/sessions/1/logout` },
      { method: 'GET', url: `${base}/security/login-history` },
      // Notifications (8)
      { method: 'GET', url: `${base}/notifications` },
      { method: 'GET', url: `${base}/notifications/recent` },
      { method: 'GET', url: `${base}/notifications/unread-count` },
      { method: 'GET', url: `${base}/notifications/filters` },
      { method: 'POST', url: `${base}/notifications/mark-all-read` },
      { method: 'GET', url: `${base}/notifications/1` },
      { method: 'PATCH', url: `${base}/notifications/1/read` },
      { method: 'PATCH', url: `${base}/notifications/1/unread` },
    ];

    for (const r of routes) {
      const res = await app.inject({
        method: r.method,
        url: r.url,
        payload: r.method === 'GET' ? undefined : {},
      });
      expect(res.statusCode, `${r.method} ${r.url} should return 401`).toBe(401);
    }
  });

  it('blocks non-call_center_executive roles with 403', async () => {
    for (const role of ['call_center_manager', 'sales_manager', 'sales_executive', 'city_admin']) {
      const token = await signToken(role);
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/crm/cc-executive/account/profile',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode, `${role} should return 403`).toBe(403);
    }
  });
});
