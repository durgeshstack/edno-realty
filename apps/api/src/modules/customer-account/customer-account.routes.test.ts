import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('Customer Account API routes (CP-04)', () => {
  it('returns 401 for protected customer account endpoints without session cookie/token', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/customer/auth/me' }),
        app.inject({ method: 'GET', url: '/api/v1/customer/auth/sessions' }),
        app.inject({ method: 'POST', url: '/api/v1/customer/auth/logout' }),
        app.inject({ method: 'POST', url: '/api/v1/customer/auth/logout-all' }),
        app.inject({ method: 'DELETE', url: '/api/v1/customer/auth/sessions/1' }),
        app.inject({ method: 'GET', url: '/api/v1/customer/enquiries' }),
        app.inject({ method: 'GET', url: '/api/v1/customer/enquiries/1' }),
        app.inject({ method: 'GET', url: '/api/v1/customer/site-visits' }),
        app.inject({ method: 'GET', url: '/api/v1/customer/site-visits/1' }),
        app.inject({ method: 'GET', url: '/api/v1/customer/profile' }),
        app.inject({ method: 'PATCH', url: '/api/v1/customer/profile', payload: { name: 'Test' } }),
      ]);

      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('validates public login OTP endpoint without returning 401', async () => {
    const app = await buildApp();
    try {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/customer/auth/send-otp',
        payload: { email: 'invalid-email' },
      });
      expect([400, 422]).toContain(res.statusCode);
    } finally {
      await app.close();
    }
  });
});
