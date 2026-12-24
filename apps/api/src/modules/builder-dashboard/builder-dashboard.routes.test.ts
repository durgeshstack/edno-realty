import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('Builder Dashboard API (BB-01)', () => {
  it('returns 401 for unauthenticated requests to all 6 builder dashboard endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/builder/dashboard/summary' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/dashboard/pending-bookings' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/dashboard/project-status' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/dashboard/inventory-status' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/dashboard/mapped-cities' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/dashboard/activity-feed' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('does not expose write or export endpoints on builder dashboard', async () => {
    const app = await buildApp();
    try {
      const writes = await Promise.all([
        app.inject({ method: 'POST', url: '/api/v1/builder/dashboard/summary', payload: {} }),
        app.inject({ method: 'GET', url: '/api/v1/builder/dashboard/export' }),
      ]);
      for (const res of writes) {
        expect(res.statusCode).toBe(404);
      }
    } finally {
      await app.close();
    }
  });
});
