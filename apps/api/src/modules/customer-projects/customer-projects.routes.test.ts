import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('Customer Projects Detail API routes (CP-02)', () => {
  it('validates params publicly without requiring auth', async () => {
    const app = await buildApp();
    try {
      const [invalidUnitsId, invalidMediaId, invalidSimilarLimit, invalidMapId] =
        await Promise.all([
          app.inject({ method: 'GET', url: '/api/v1/customer/projects/bad/units' }),
          app.inject({ method: 'GET', url: '/api/v1/customer/projects/0/media' }),
          app.inject({ method: 'GET', url: '/api/v1/customer/projects/1/similar?limit=99' }),
          app.inject({ method: 'GET', url: '/api/v1/customer/projects/bad/map' }),
        ]);

      // All endpoints are public — validation errors return 400/422, NEVER 401
      expect([400, 422]).toContain(invalidUnitsId.statusCode);
      expect([400, 422]).toContain(invalidMediaId.statusCode);
      expect([400, 422]).toContain(invalidSimilarLimit.statusCode);
      expect([400, 422]).toContain(invalidMapId.statusCode);
    } finally {
      await app.close();
    }
  });
});
