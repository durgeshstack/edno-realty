import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('Customer Discovery API routes (CP-01)', () => {
  it('validates query params publicly without requiring auth', async () => {
    const app = await buildApp();
    try {
      const [invalidRadius, invalidLat, shortQuery, invalidProjectId] = await Promise.all([
        app.inject({
          method: 'GET',
          url: '/api/v1/customer/discovery/projects?radius_km=7',
        }),
        app.inject({
          method: 'GET',
          url: '/api/v1/customer/maps/reverse-geocode?lat=999&lng=75.78',
        }),
        app.inject({
          method: 'GET',
          url: '/api/v1/customer/maps/autocomplete?q=a',
        }),
        app.inject({
          method: 'GET',
          url: '/api/v1/customer/discovery/projects/not-a-number',
        }),
      ]);

      // All endpoints are public — validation errors return 400/422, NEVER 401
      expect([400, 422]).toContain(invalidRadius.statusCode);
      expect([400, 422]).toContain(invalidLat.statusCode);
      expect([400, 422]).toContain(shortQuery.statusCode);
      expect([400, 422]).toContain(invalidProjectId.statusCode);
    } finally {
      await app.close();
    }
  });
});
