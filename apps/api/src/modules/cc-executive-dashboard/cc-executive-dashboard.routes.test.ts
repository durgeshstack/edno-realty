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

describe('CCE-1 Call Center Executive Dashboard API routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated access across all 8 endpoints with 401', async () => {
    for (const url of [
      '/api/v1/crm/cc-executive/dashboard/summary',
      '/api/v1/crm/cc-executive/dashboard/today-followups',
      '/api/v1/crm/cc-executive/dashboard/new-leads',
      '/api/v1/crm/cc-executive/dashboard/status-breakdown',
      '/api/v1/crm/cc-executive/dashboard/sla-monitor',
      '/api/v1/crm/cc-executive/dashboard/performance',
      '/api/v1/crm/cc-executive/dashboard/activity-feed',
    ]) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode, `${url} should return 401`).toBe(401);
    }

    const callRes = await app.inject({
      method: 'POST',
      url: '/api/v1/crm/cc-executive/dashboard/leads/1/quick-call',
      payload: {},
    });
    expect(callRes.statusCode).toBe(401);
  });

  it('blocks non-call_center_executive roles with 403', async () => {
    for (const role of ['call_center_manager', 'sales_manager', 'sales_executive', 'city_admin']) {
      const token = await signToken(role);
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/crm/cc-executive/dashboard/summary',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode, `${role} should return 403`).toBe(403);
    }
  });
});
