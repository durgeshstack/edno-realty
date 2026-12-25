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

describe('CCE-02 Call Center Executive My Leads API routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated access across all 12 endpoints with 401', async () => {
    const getUrls = [
      '/api/v1/crm/cc-executive/leads',
      '/api/v1/crm/cc-executive/leads/filters',
      '/api/v1/crm/cc-executive/leads/export',
      '/api/v1/crm/cc-executive/leads/1',
      '/api/v1/crm/cc-executive/leads/1/calls',
      '/api/v1/crm/cc-executive/leads/1/follow-ups',
      '/api/v1/crm/cc-executive/leads/1/site-visits',
      '/api/v1/crm/cc-executive/leads/1/timeline',
    ];
    for (const url of getUrls) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode, `GET ${url} should return 401`).toBe(401);
    }

    const mutations: Array<{ method: 'POST' | 'PATCH'; url: string }> = [
      { method: 'POST', url: '/api/v1/crm/cc-executive/leads/1/call' },
      { method: 'PATCH', url: '/api/v1/crm/cc-executive/leads/1/status' },
      { method: 'POST', url: '/api/v1/crm/cc-executive/leads/1/schedule-followup' },
      { method: 'POST', url: '/api/v1/crm/cc-executive/leads/1/escalate' },
    ];
    for (const m of mutations) {
      const res = await app.inject({ method: m.method, url: m.url, payload: {} });
      expect(res.statusCode, `${m.method} ${m.url} should return 401`).toBe(401);
    }
  });

  it('blocks non-call_center_executive roles with 403', async () => {
    for (const role of ['call_center_manager', 'sales_manager', 'sales_executive', 'city_admin']) {
      const token = await signToken(role);
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/crm/cc-executive/leads',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode, `${role} should return 403`).toBe(403);
    }
  });
});
