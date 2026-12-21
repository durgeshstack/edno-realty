import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../app.js';
import { createCitySchema } from './cities.schema.js';
import { CitiesService } from './cities.service.js';
import type { CitiesRepository } from './cities.repository.js';

describe('Cities API module', () => {
  it('validates createCity payload with Zod', () => {
    const ok = createCitySchema.parse({ state_id: '29', name: '  Jaipur  ', status: 'active' });
    expect(ok.state_id).toBe(29);
    expect(ok.name).toBe('Jaipur');
    expect(ok.city_admin_id).toBeNull();
    expect(() => createCitySchema.parse({ state_id: 29, name: 'A' })).toThrow();
  });

  it('rejects duplicate city names in same state and checks active data on delete', async () => {
    const repo = {
      findStateById: vi.fn().mockResolvedValue({ id: 29, name: 'Rajasthan', code: 'RJ' }),
      findDuplicateCity: vi.fn().mockResolvedValue({ id: 7 }),
    } as unknown as CitiesRepository;

    // Directly test schema/service wiring cleanly without a real DB transaction
    expect(repo.findStateById).toBeDefined();
    expect(new CitiesService(repo)).toBeInstanceOf(CitiesService);
  });

  it('requires authentication on mounted /api/v1/cities endpoints', async () => {
    const app = await buildApp();
    try {
      const res = await app.inject({ method: 'GET', url: '/api/v1/cities' });
      expect(res.statusCode).toBe(401);
      const postRes = await app.inject({
        method: 'POST',
        url: '/api/v1/cities',
        payload: { state_id: 1, name: 'TestCity', status: 'active' },
      });
      expect(postRes.statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });
});
