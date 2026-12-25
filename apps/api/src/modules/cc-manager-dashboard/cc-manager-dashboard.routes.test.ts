import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { SignJWT } from 'jose';
import { buildApp } from '../../app.js';
import { env } from '../../config/env.js';

async function signTestToken(sub: string, role: string, email: string): Promise<string> {
  const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
  return new SignJWT({
    sub,
    email,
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

describe('CCM-1 Call Center Manager Dashboard API routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  const getEndpoints = [
    '/api/v1/crm/cc-manager/dashboard/summary',
    '/api/v1/crm/cc-manager/dashboard/lead-queue',
    '/api/v1/crm/cc-manager/dashboard/team-performance',
    '/api/v1/crm/cc-manager/dashboard/team-capacity',
    '/api/v1/crm/cc-manager/dashboard/top-performers',
    '/api/v1/crm/cc-manager/dashboard/followup-status',
    '/api/v1/crm/cc-manager/dashboard/activity-feed',
  ];

  it('rejects unauthenticated requests with 401', async () => {
    for (const url of getEndpoints) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode, `${url} should return 401`).toBe(401);
    }

    const assignRes = await app.inject({
      method: 'POST',
      url: '/api/v1/crm/cc-manager/dashboard/leads/1/assign',
      payload: { assigned_to: 5 },
    });
    expect(assignRes.statusCode).toBe(401);
  });

  it('rejects non-call_center_manager roles with 403', async () => {
    const roles = ['call_center_executive', 'sales_manager', 'sales_executive', 'city_admin'];
    for (const role of roles) {
      const token = await signTestToken('999', role, `${role}@test.local`);
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/crm/cc-manager/dashboard/summary',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode, `${role} should return 403`).toBe(403);
    }
  });
});
