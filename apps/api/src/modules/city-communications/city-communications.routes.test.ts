import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('City Admin Communication Log API (RESPONSIBILITY-CA-11)', () => {
  it('requires authentication on all /city/communications GET routes and exposes no write endpoints', async () => {
    const app = await buildApp();
    try {
      const getEndpoints = [
        '/api/v1/city/communications',
        '/api/v1/city/communications/stats',
        '/api/v1/city/communications/export',
        '/api/v1/city/communications/1000',
        '/api/v1/city/communications/1000/recording',
        '/api/v1/city/communications/entity/lead/500',
        '/api/v1/city/communications/employee/15',
      ];
      for (const url of getEndpoints) {
        const res = await app.inject({ method: 'GET', url });
        expect(res.statusCode, `GET ${url}`).toBe(401);
      }

      const forbiddenWrites = [
        { method: 'POST' as const, url: '/api/v1/city/communications' },
        { method: 'PATCH' as const, url: '/api/v1/city/communications/1000' },
        { method: 'DELETE' as const, url: '/api/v1/city/communications/1000' },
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
