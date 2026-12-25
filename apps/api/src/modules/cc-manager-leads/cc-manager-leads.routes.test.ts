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

describe('CCM-2 Call Center Manager Leads API routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated access across all 14 endpoints with 401', async () => {
    const checks: Array<{ method: 'GET' | 'POST' | 'PATCH'; url: string }> = [
      { method: 'GET', url: '/api/v1/crm/cc-manager/leads' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/leads/filters' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/leads/team-executives' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/leads/export' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/leads/bulk-assign' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/leads/1' },
      { method: 'PATCH', url: '/api/v1/crm/cc-manager/leads/1/assign' },
      { method: 'PATCH', url: '/api/v1/crm/cc-manager/leads/1/reassign' },
      { method: 'PATCH', url: '/api/v1/crm/cc-manager/leads/1/status' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/leads/1/transfer-to-sales' },
      { method: 'POST', url: '/api/v1/crm/cc-manager/leads/1/escalate' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/leads/1/calls' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/leads/1/follow-ups' },
      { method: 'GET', url: '/api/v1/crm/cc-manager/leads/1/timeline' },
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
        url: '/api/v1/crm/cc-manager/leads',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode, `${role} should return 403`).toBe(403);
    }
  });
});
