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

describe('CCM-3 Call Center Manager Team API routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated access across all 11 endpoints with 401', async () => {
    const checks: Array<{ method: 'GET' | 'POST'; url: string }> = [
      { method: 'GET', url: '/api/v1/crm/cc-manager/team' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/team/summary' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/team/filters' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/team/executives-dropdown' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/team/export' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/team/5' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/team/5/performance' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/team/5/activity' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/team/5/calls' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/team/5/follow-ups' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/team/5/reassign-all-leads' },
    ];

    for (const c of checks) {
      const res = await app.inject({
        method: c.method,
        url: c.url,
        payload: c.method === 'POST' ? {} : undefined,
      });
      expect(res.statusCode, `${c.method} ${c.url} should return 401`).toBe(401);
    }
  });

  it('blocks non-call_center_manager roles with 403', async () => {
    for (const role of ['call_center_executive', 'sales_manager', 'sales_executive', 'city_admin']) {
      const token = await signToken(role);
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/crm/cc-manager/team',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode, `${role} should return 403`).toBe(403);
    }
  });
});
