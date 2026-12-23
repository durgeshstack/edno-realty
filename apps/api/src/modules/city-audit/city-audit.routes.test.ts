import { describe, expect, it } from 'vitest';
import { maskSensitiveData, resolveAuditReadScope } from '@real-estate/shared';
import { buildApp } from '../../app.js';

describe('City Admin Audit Logs (CA-13)', () => {
  it('returns 401 for unauthenticated requests to city audit endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/city/audit-logs' }),
        app.inject({ method: 'GET', url: '/api/v1/city/audit-logs/1' }),
        app.inject({ method: 'GET', url: '/api/v1/city/audit-logs/export' }),
        app.inject({ method: 'GET', url: '/api/v1/city/audit-logs/entity/booking/1' }),
        app.inject({ method: 'GET', url: '/api/v1/city/audit-logs/user/user/1' }),
        app.inject({ method: 'GET', url: '/api/v1/city/login-history' }),
        app.inject({ method: 'GET', url: '/api/v1/city/login-history/export' }),
        app.inject({ method: 'GET', url: '/api/v1/city/report-export-history/export' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('exposes no POST/PATCH/DELETE write endpoints for audit logs', async () => {
    const app = await buildApp();
    try {
      const writes = await Promise.all([
        app.inject({ method: 'POST', url: '/api/v1/city/audit-logs', payload: {} }),
        app.inject({ method: 'PATCH', url: '/api/v1/city/audit-logs/1', payload: {} }),
        app.inject({ method: 'DELETE', url: '/api/v1/city/audit-logs/1' }),
      ]);
      for (const res of writes) {
        expect(res.statusCode).toBe(404);
      }
    } finally {
      await app.close();
    }
  });

  it('resolves city_admin scope to city and masks sensitive fields', () => {
    expect(resolveAuditReadScope({ role: 'city_admin' })).toBe('city');
    const masked = maskSensitiveData({
      password_hash: 'secret',
      token: 'tok_12345',
      status: 'confirmed',
    }) as Record<string, unknown>;
    expect(masked.password_hash).not.toBe('secret');
    expect(masked.token).not.toBe('tok_12345');
    expect(masked.status).toBe('confirmed');
  });
});
