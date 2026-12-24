import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('Partner My Profile API (PP-07)', () => {
  it('returns 401 for unauthenticated requests to all 13 partner profile endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/partner/profile' }),
        app.inject({ method: 'PATCH', url: '/api/v1/partner/profile/basic', payload: { name: 'Test' } }),
        app.inject({ method: 'POST', url: '/api/v1/partner/profile/email/send-otp', payload: { new_email: 'a@b.com' } }),
        app.inject({ method: 'POST', url: '/api/v1/partner/profile/email/verify-otp', payload: { new_email: 'a@b.com', otp: '123456' } }),
        app.inject({ method: 'POST', url: '/api/v1/partner/profile/mobile/send-otp', payload: { new_mobile: '9876543210' } }),
        app.inject({ method: 'POST', url: '/api/v1/partner/profile/mobile/verify-otp', payload: { new_mobile: '9876543210', otp: '123456' } }),
        app.inject({ method: 'PATCH', url: '/api/v1/partner/profile/business', payload: {} }),
        app.inject({ method: 'PATCH', url: '/api/v1/partner/profile/bank', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/partner/profile/kyc/pan_card/reupload' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/profile/kyc/pan_card/download' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/profile/referral-code/check?code=NEWCODE' }),
        app.inject({ method: 'PATCH', url: '/api/v1/partner/profile/referral-code', payload: { new_referral_code: 'NEWCODE' } }),
        app.inject({ method: 'POST', url: '/api/v1/partner/profile/resend-verification', payload: { type: 'email' } }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('does not expose DELETE account or PAN/category edit endpoints', async () => {
    const app = await buildApp();
    try {
      const blocked = await Promise.all([
        app.inject({ method: 'DELETE', url: '/api/v1/partner/profile' }),
        app.inject({ method: 'PATCH', url: '/api/v1/partner/profile/pan', payload: {} }),
        app.inject({ method: 'PATCH', url: '/api/v1/partner/profile/category', payload: {} }),
        app.inject({ method: 'PATCH', url: '/api/v1/partner/profile/cities', payload: {} }),
      ]);
      for (const res of blocked) {
        expect(res.statusCode).toBe(404);
      }
    } finally {
      await app.close();
    }
  });
});
