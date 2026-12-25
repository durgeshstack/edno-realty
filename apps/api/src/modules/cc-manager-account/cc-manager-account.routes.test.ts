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

describe('CCM-5 Call Center Manager Account API routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated access across all 24 endpoints with 401', async () => {
    const checks: Array<{ method: 'GET' | 'POST' | 'PATCH'; url: string }> = [
      { method: 'GET', url: '/api/v1/crm/cc-manager/account/profile' },
      { method: 'PATCH', url: '/api/v1/crm/cc-manager/account/profile/basic' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/account/profile/email/send-otp' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/account/profile/email/verify-otp' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/account/profile/mobile/send-otp' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/account/profile/mobile/verify-otp' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/account/security/overview' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/account/security/change-password' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/account/security/2fa/setup' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/account/security/2fa/confirm' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/account/security/2fa/disable' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/account/security/2fa/regenerate-backup-codes' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/account/security/sessions' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/account/security/sessions/1/logout' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/account/security/sessions/logout-all' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/account/security/login-history' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/account/notifications' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/account/notifications/recent' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/account/notifications/unread-count' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/account/notifications/filters' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/account/notifications/mark-all-read' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/account/notifications/1' },
      { method: 'PATCH', url: '/api/v1/crm/cc-manager/account/notifications/1/read' },
      { method: 'PATCH', url: '/api/v1/crm/cc-manager/account/notifications/1/unread' },
    ];

    for (const c of checks) {
      const res = await app.inject({
        method: c.method,
        url: c.url,
        payload: c.method === 'GET' ? undefined : {},
      });
      expect(res.statusCode, `${c.method} ${c.url} should return 401`).toBe(401);
    }
  });

  it('blocks non-call_center_manager roles with 403', async () => {
    for (const role of ['call_center_executive', 'sales_manager', 'sales_executive', 'city_admin']) {
      const token = await signToken(role);
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/crm/cc-manager/account/profile',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode, `${role} should return 403`).toBe(403);
    }
  });
});
