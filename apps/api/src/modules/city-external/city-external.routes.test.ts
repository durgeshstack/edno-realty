import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('City External Views API — Builders & Partners (RESPONSIBILITY-CA-09)', () => {
  it('requires authentication on all GET /city/builders and /city/partners routes and exposes no write endpoints', async () => {
    const app = await buildApp();
    try {
      const getEndpoints = [
        '/api/v1/city/builders',
        '/api/v1/city/builders/stats',
        '/api/v1/city/builders/export',
        '/api/v1/city/builders/1',
        '/api/v1/city/partners',
        '/api/v1/city/partners/stats',
        '/api/v1/city/partners/export',
        '/api/v1/city/partners/10',
      ];
      for (const url of getEndpoints) {
        const res = await app.inject({ method: 'GET', url });
        expect(res.statusCode, `GET ${url}`).toBe(401);
      }

      const forbiddenWrites = [
        { method: 'POST' as const, url: '/api/v1/city/builders' },
        { method: 'PATCH' as const, url: '/api/v1/city/builders/1' },
        { method: 'DELETE' as const, url: '/api/v1/city/builders/1' },
        { method: 'POST' as const, url: '/api/v1/city/partners' },
        { method: 'PATCH' as const, url: '/api/v1/city/partners/10' },
        { method: 'DELETE' as const, url: '/api/v1/city/partners/10' },
      ];
      for (const req of forbiddenWrites) {
        const res = await app.inject(req);
        expect(res.statusCode, `${req.method} ${req.url}`).toBe(404);
      }
    } finally {
      await app.close();
    }
  });
});
