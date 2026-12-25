import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('Customer Enquiry & Site Visit OTP API routes (CP-03)', () => {
  it('exposes all 6 endpoints publicly and validates payloads without returning 401', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'POST', url: '/api/v1/customer/enquiry/send-otp', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/customer/enquiry/verify-otp', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/customer/enquiry/resend-otp', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/customer/site-visit/send-otp', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/customer/site-visit/verify-otp', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/customer/site-visit/resend-otp', payload: {} }),
      ]);

      for (const res of checks) {
        expect([400, 422]).toContain(res.statusCode);
      }
    } finally {
      await app.close();
    }
  });
});
