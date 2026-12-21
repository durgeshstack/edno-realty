import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../app.js';

describe('roles and admin-users routes auth protection', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated access to roles, city-admins, external-users, and core modules', async () => {
    const urls = [
      { method: 'GET' as const, url: '/api/v1/roles' },
      { method: 'POST' as const, url: '/api/v1/roles' },
      { method: 'GET' as const, url: '/api/v1/city-admins' },
      { method: 'POST' as const, url: '/api/v1/city-admins' },
      { method: 'GET' as const, url: '/api/v1/external-users' },
      { method: 'POST' as const, url: '/api/v1/external-users' },
      { method: 'GET' as const, url: '/api/v1/builders' },
      { method: 'POST' as const, url: '/api/v1/builders' },
      { method: 'GET' as const, url: '/api/v1/partners' },
      { method: 'POST' as const, url: '/api/v1/partners' },
      { method: 'GET' as const, url: '/api/v1/projects' },
      { method: 'POST' as const, url: '/api/v1/projects' },
      { method: 'GET' as const, url: '/api/v1/inventory' },
      { method: 'GET' as const, url: '/api/v1/bookings' },
      { method: 'POST' as const, url: '/api/v1/bookings' },
      { method: 'GET' as const, url: '/api/v1/commission-rules' },
      { method: 'GET' as const, url: '/api/v1/finance/state' },
      { method: 'GET' as const, url: '/api/v1/reports/state' },
      { method: 'GET' as const, url: '/api/v1/audit' },
      { method: 'GET' as const, url: '/api/v1/settings' },
    ];

    for (const req of urls) {
      const res = await app.inject(req);
      expect(res.statusCode, `${req.method} ${req.url}`).toBe(401);
    }
  });
});
