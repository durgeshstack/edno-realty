import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { SignJWT } from 'jose';
import { buildApp } from '../../app.js';
import { env } from '../../config/env.js';

async function signToken(role: string): Promise<string> {
  const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
  return new SignJWT({ sub: '999', email: `${role}@test.local`, role, role_category: 'internal', city_id: 1, type: 'access' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(secret);
}

describe('SM-01..07 Sales Manager API routes RBAC', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated access across SM-01..07 endpoints with 401', async () => {
    const urls = [
      '/api/v1/crm/sales-manager/dashboard/summary',
      '/api/v1/crm/sales-manager/dashboard/funnel',
      '/api/v1/crm/sales-manager/leads',
      '/api/v1/crm/sales-manager/leads/filters',
      '/api/v1/crm/sales-manager/leads/export',
      '/api/v1/crm/sales-manager/team',
      '/api/v1/crm/sales-manager/site-visits',
      '/api/v1/crm/sales-manager/bookings',
      '/api/v1/crm/sales-manager/reports/catalog',
      '/api/v1/crm/sales-manager/account/profile',
      '/api/v1/crm/sales-manager/account/notifications/filters',
    ];
    for (const url of urls) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode, `GET ${url} should return 401`).toBe(401);
    }
  });

  it('blocks non-sales_manager roles with 403', async () => {
    for (const role of ['sales_executive', 'call_center_manager', 'call_center_executive', 'city_admin']) {
      const token = await signToken(role);
      for (const url of [
        '/api/v1/crm/sales-manager/dashboard/summary',
        '/api/v1/crm/sales-manager/leads',
        '/api/v1/crm/sales-manager/team',
        '/api/v1/crm/sales-manager/site-visits',
        '/api/v1/crm/sales-manager/bookings',
        '/api/v1/crm/sales-manager/reports/catalog',
        '/api/v1/crm/sales-manager/account/profile',
      ]) {
        const res = await app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${token}` } });
        expect(res.statusCode, `${role} ${url} should return 403`).toBe(403);
      }
    }
  });
});
