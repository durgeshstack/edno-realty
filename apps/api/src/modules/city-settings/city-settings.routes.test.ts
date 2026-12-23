import { describe, expect, it } from 'vitest';
import { canEditSettings, canViewSettingsCategory } from '@real-estate/shared';
import { buildApp } from '../../app.js';

describe('City Admin Settings View & Profile (CA-14)', () => {
  it('returns 401 for unauthenticated requests to city settings and profile endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/city/settings' }),
        app.inject({ method: 'GET', url: '/api/v1/city/settings/company' }),
        app.inject({ method: 'GET', url: '/api/v1/city/settings/tax' }),
        app.inject({ method: 'GET', url: '/api/v1/city/settings/business-rules' }),
        app.inject({ method: 'GET', url: '/api/v1/city/settings/numbering' }),
        app.inject({ method: 'GET', url: '/api/v1/city/settings/integrations-status' }),
        app.inject({ method: 'GET', url: '/api/v1/city/settings/features' }),
        app.inject({ method: 'GET', url: '/api/v1/city/notification-templates' }),
        app.inject({ method: 'GET', url: '/api/v1/city/info' }),
        app.inject({ method: 'GET', url: '/api/v1/city/profile' }),
        app.inject({ method: 'PATCH', url: '/api/v1/city/profile', payload: { first_name: 'Rahul' } }),
        app.inject({ method: 'GET', url: '/api/v1/city/profile/sessions' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('exposes no write endpoints for platform settings (read-only)', async () => {
    const app = await buildApp();
    try {
      const writes = await Promise.all([
        app.inject({ method: 'POST', url: '/api/v1/city/settings', payload: {} }),
        app.inject({ method: 'PATCH', url: '/api/v1/city/settings', payload: {} }),
        app.inject({ method: 'DELETE', url: '/api/v1/city/settings' }),
        app.inject({ method: 'PATCH', url: '/api/v1/city/notification-templates/1', payload: {} }),
      ]);
      for (const res of writes) {
        expect(res.statusCode).toBe(404);
      }
    } finally {
      await app.close();
    }
  });

  it('enforces read-only settings permissions for city_admin in shared helpers', () => {
    expect(canEditSettings({ role: 'city_admin' })).toBe(false);
    expect(canViewSettingsCategory('company', { role: 'city_admin' })).toBe(true);
    expect(canViewSettingsCategory('tax', { role: 'city_admin' })).toBe(true);
    expect(canViewSettingsCategory('business', { role: 'city_admin' })).toBe(true);
    expect(canViewSettingsCategory('system', { role: 'city_admin' })).toBe(false);
  });
});
