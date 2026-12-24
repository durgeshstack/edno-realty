import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('Builder Projects & Maps Proxy API (BB-02)', () => {
  it('returns 401 for unauthenticated requests to builder projects and maps endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/builder/projects' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/projects/filters' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/projects/stats' }),
        app.inject({ method: 'POST', url: '/api/v1/builder/projects', payload: {} }),
        app.inject({ method: 'GET', url: '/api/v1/builder/projects/1' }),
        app.inject({ method: 'PATCH', url: '/api/v1/builder/projects/1', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/builder/projects/1/submit' }),
        app.inject({ method: 'DELETE', url: '/api/v1/builder/projects/1' }),
        app.inject({ method: 'POST', url: '/api/v1/builder/projects/1/media' }),
        app.inject({ method: 'DELETE', url: '/api/v1/builder/projects/1/media/1' }),
        app.inject({ method: 'POST', url: '/api/v1/builder/projects/1/units', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/builder/projects/1/units/bulk', payload: {} }),
        app.inject({ method: 'PATCH', url: '/api/v1/builder/projects/1/units/1', payload: {} }),
        app.inject({ method: 'DELETE', url: '/api/v1/builder/projects/1/units/1' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/projects/1/history' }),
        app.inject({ method: 'GET', url: '/api/v1/maps/autocomplete?q=Jaipur' }),
        app.inject({ method: 'GET', url: '/api/v1/maps/reverse-geocode?lat=26.9124&lng=75.7873' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });
});
