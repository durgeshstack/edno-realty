import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('Unified Web Notifications API', () => {
  it('returns 401 for unauthenticated requests to /api/v1/notifications endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/notifications' }),
        app.inject({ method: 'GET', url: '/api/v1/notifications/unread-count' }),
        app.inject({ method: 'PATCH', url: '/api/v1/notifications/1/read' }),
        app.inject({ method: 'POST', url: '/api/v1/notifications/read-all' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });
});
