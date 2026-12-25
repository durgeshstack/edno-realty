import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../app.js';

describe('CRM Workspace API routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated access across all 4 CRM dashboards with 401', async () => {
    const endpoints = [
      '/api/v1/crm/me',
      '/api/v1/crm/team',
      '/api/v1/crm/call-center/workspace',
      '/api/v1/crm/call-center/manager-dashboard',
      '/api/v1/crm/sales/workspace',
      '/api/v1/crm/sales/manager-dashboard',
    ];

    for (const url of endpoints) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode, `${url} should return 401`).toBe(401);
    }
  });

  it('rejects unauthenticated mutations with 401', async () => {
    const mutations: Array<{ method: 'POST' | 'PATCH'; url: string }> = [
      { method: 'PATCH', url: '/api/v1/crm/leads/1/status' },
      { method: 'POST', url: '/api/v1/crm/leads/1/communications' },
      { method: 'POST', url: '/api/v1/crm/leads/1/handoff' },
      { method: 'POST', url: '/api/v1/crm/leads/1/assign' },
      { method: 'POST', url: '/api/v1/crm/site-visits/1/status' },
      { method: 'POST', url: '/api/v1/crm/bookings' },
      { method: 'POST', url: '/api/v1/crm/bookings/1/crm-verify' },
    ];

    for (const m of mutations) {
      const res = await app.inject({ method: m.method, url: m.url, payload: {} });
      expect(res.statusCode, `${m.method} ${m.url} should return 401`).toBe(401);
    }
  });
});
