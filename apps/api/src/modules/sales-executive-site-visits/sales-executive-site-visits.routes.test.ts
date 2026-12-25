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

describe('SE-03 Sales Executive My Site Visits API routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated access across all 10 endpoints with 401', async () => {
    const base = '/api/v1/crm/sales-executive';
    const routes: Array<{ method: 'GET' | 'POST'; url: string }> = [
      { method: 'GET', url: `${base}/site-visits` },
      { method: 'POST', url: `${base}/site-visits` },
      { method: 'GET', url: `${base}/site-visits/filters` },
      { method: 'GET', url: `${base}/site-visits/export` },
      { method: 'GET', url: `${base}/site-visits/calendar` },
      { method: 'GET', url: `${base}/leads/search` },
      { method: 'GET', url: `${base}/site-visits/1` },
      { method: 'POST', url: `${base}/site-visits/1/complete` },
      { method: 'POST', url: `${base}/site-visits/1/reschedule` },
      { method: 'POST', url: `${base}/site-visits/1/cancel` },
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

  it('blocks non-sales_executive roles with 403', async () => {
    for (const role of ['sales_manager', 'call_center_manager', 'call_center_executive', 'city_admin']) {
      const token = await signToken(role);
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/crm/sales-executive/site-visits',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode, `${role} should return 403`).toBe(403);
    }
  });
});
