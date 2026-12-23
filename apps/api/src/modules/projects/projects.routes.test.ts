import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('Projects Approval API (RESPONSIBILITY-CA-07)', () => {
  it('requires authentication on all /projects endpoints', async () => {
    const app = await buildApp();
    try {
      const endpoints = [
        { method: 'GET' as const, url: '/api/v1/projects' },
        { method: 'GET' as const, url: '/api/v1/projects/stats' },
        { method: 'GET' as const, url: '/api/v1/projects/export' },
        { method: 'GET' as const, url: '/api/v1/projects/1' },
        { method: 'GET' as const, url: '/api/v1/projects/1/history' },
        { method: 'POST' as const, url: '/api/v1/projects' },
        { method: 'POST' as const, url: '/api/v1/projects/1/approve' },
        { method: 'POST' as const, url: '/api/v1/projects/1/reject' },
        { method: 'POST' as const, url: '/api/v1/projects/1/unpublish' },
        { method: 'POST' as const, url: '/api/v1/projects/1/archive' },
        { method: 'PATCH' as const, url: '/api/v1/projects/1/notes' },
      ];

      for (const req of endpoints) {
        const res = await app.inject(req);
        expect(res.statusCode, `${req.method} ${req.url}`).toBe(401);
      }
    } finally {
      await app.close();
    }
  });
});
