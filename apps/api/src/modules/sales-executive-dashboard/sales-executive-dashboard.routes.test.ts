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

describe('SE-01 Sales Executive Dashboard API routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated access across all 9 endpoints with 401', async () => {
    const base = '/api/v1/crm/sales-executive/dashboard';
    for (const url of [
      `${base}/summary`,
      `${base}/today-site-visits`,
      `${base}/upcoming-site-visits`,
      `${base}/new-leads`,
      `${base}/bookings-in-progress`,
      `${base}/status-breakdown`,
      `${base}/performance`,
      `${base}/activity-feed`,
    ]) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode, `GET ${url} should return 401`).toBe(401);
    }

    const completeRes = await app.inject({
      method: 'POST',
      url: `${base}/site-visits/1/complete`,
      payload: {},
    });
    expect(completeRes.statusCode).toBe(401);
  });

  it('blocks non-sales_executive roles with 403', async () => {
    for (const role of ['sales_manager', 'call_center_manager', 'call_center_executive', 'city_admin']) {
      const token = await signToken(role);
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/crm/sales-executive/dashboard/summary',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode, `${role} should return 403`).toBe(403);
    }
  });
});
