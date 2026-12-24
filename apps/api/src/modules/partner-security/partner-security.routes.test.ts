import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { validatePasswordAgainstPolicy } from './partner-security.service.js';

describe('Partner Security API (PP-08)', () => {
  it('returns 401 for unauthenticated requests to all 11 partner security endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/partner/security/overview' }),
        app.inject({ method: 'POST', url: '/api/v1/partner/security/change-password', payload: {} }),
        app.inject({ method: 'POST', url: '/api/v1/partner/security/2fa/setup' }),
        app.inject({ method: 'POST', url: '/api/v1/partner/security/2fa/confirm', payload: { code: '123456' } }),
        app.inject({ method: 'POST', url: '/api/v1/partner/security/2fa/disable', payload: { password: 'x', code: '123456' } }),
        app.inject({ method: 'POST', url: '/api/v1/partner/security/2fa/regenerate-backup-codes', payload: { password: 'x' } }),
        app.inject({ method: 'GET', url: '/api/v1/partner/security/backup-codes/count' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/security/sessions' }),
        app.inject({ method: 'POST', url: '/api/v1/partner/security/sessions/1/logout' }),
        app.inject({ method: 'POST', url: '/api/v1/partner/security/sessions/logout-all' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/security/login-history' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('validates passwords against configured policy requirements', () => {
    const policy = {
      min_length: 8,
      require_upper: true,
      require_lower: true,
      require_number: true,
      require_special: true,
    };

    expect(validatePasswordAgainstPolicy('weak', policy)).toEqual([
      'minimum_8_characters',
      'must_contain_uppercase',
      'must_contain_number',
      'must_contain_special_character',
    ]);
    expect(validatePasswordAgainstPolicy('Strong@123', policy)).toEqual([]);
  });
});
