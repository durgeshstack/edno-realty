import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('Partner Available Projects API (PP-03)', () => {
  it('returns 401 for unauthenticated requests to all 7 partner project endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/partner/projects' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/projects/filters' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/projects/stats' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/projects/1' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/projects/1/units' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/projects/1/media' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/projects/1/media/1/download' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('does not expose POST, PATCH, or DELETE write endpoints (read-only)', async () => {
    const app = await buildApp();
    try {
      const writes = await Promise.all([
        app.inject({ method: 'POST', url: '/api/v1/partner/projects', payload: {} }),
        app.inject({ method: 'PATCH', url: '/api/v1/partner/projects/1', payload: {} }),
        app.inject({ method: 'DELETE', url: '/api/v1/partner/projects/1' }),
      ]);
      for (const res of writes) {
        expect(res.statusCode).toBe(404);
      }
    } finally {
      await app.close();
    }
  });
});
