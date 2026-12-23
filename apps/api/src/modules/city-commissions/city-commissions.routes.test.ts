import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('City Admin Commission View API (RESPONSIBILITY-CA-10)', () => {
  it('requires authentication on all /city commission GET routes and exposes no write endpoints', async () => {
    const app = await buildApp();
    try {
      const getEndpoints = [
        '/api/v1/city/commission-rules',
        '/api/v1/city/commission-rules/export',
        '/api/v1/city/commission-rules/1',
        '/api/v1/city/builder-commissions',
        '/api/v1/city/builder-commissions/stats',
        '/api/v1/city/builder-commissions/export',
        '/api/v1/city/builder-commissions/50',
        '/api/v1/city/partner-commissions',
        '/api/v1/city/partner-commissions/stats',
        '/api/v1/city/partner-commissions/export',
        '/api/v1/city/partner-commissions/75',
        '/api/v1/city/quarterly-true-ups',
        '/api/v1/city/quarterly-true-ups/20',
        '/api/v1/city/campaign-bonuses',
        '/api/v1/city/campaign-bonuses/5',
      ];
      for (const url of getEndpoints) {
        const res = await app.inject({ method: 'GET', url });
        expect(res.statusCode, `GET ${url}`).toBe(401);
      }

      const forbiddenWrites = [
        { method: 'POST' as const, url: '/api/v1/city/commission-rules' },
        { method: 'PATCH' as const, url: '/api/v1/city/builder-commissions/50' },
        { method: 'POST' as const, url: '/api/v1/city/partner-commissions/75/approve' },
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
