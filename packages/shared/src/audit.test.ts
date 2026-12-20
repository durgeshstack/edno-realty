import { describe, expect, it } from 'vitest';
import {
  buildAuditExcelFileName,
  buildAuditSummary,
  computeAuditDiff,
  maskSensitiveData,
  resolveAuditReadScope,
} from './audit.js';

describe('Audit Logs masking, diff, summary, and RBAC helpers', () => {
  it('masks sensitive fields recursively while keeping mobile and email readable', () => {
    const masked = maskSensitiveData({
      email: 'rahul@example.com',
      mobile: '9876543210',
      password_hash: '$2b$10$secret',
      twofa_secret: 'JBSWY3DPEHPK3PXP',
      token_hash: 'abc',
      otp_hash: 'xyz',
      api_key: 'sk-live-123',
      bank_account_number: '501000481234',
      aadhaar_number: '123456789012',
      pan: 'ABCDE1234F',
      gstin: '08ABCDE1234F1Z5',
      nested: {
        bank_account_number: '99998888',
        short_pan: 'AB',
        password_hash: 'nested-secret',
      },
      items: [{ pan: 'ABCDE' }],
    }) as Record<string, unknown>;

    expect(masked.email).toBe('rahul@example.com');
    expect(masked.mobile).toBe('9876543210');
    expect(masked.password_hash).toBe('***REDACTED***');
    expect(masked.twofa_secret).toBe('***REDACTED***');
    expect(masked.token_hash).toBe('***REDACTED***');
    expect(masked.otp_hash).toBe('***REDACTED***');
    expect(masked.api_key).toBe('***REDACTED***');
    expect(masked.bank_account_number).toBe('XXXXXXXX1234');
    expect(masked.aadhaar_number).toBe('XXXXXXXX9012');
    expect(masked.pan).toBe('ABCXXXX34F');
    expect(masked.gstin).toBe('08AXXXXXXXXX1Z5');
    expect((masked.nested as Record<string, unknown>).bank_account_number).toBe('XXXX8888');
    expect((masked.nested as Record<string, unknown>).password_hash).toBe('***REDACTED***');
    expect(((masked.items as Array<Record<string, unknown>>)[0])?.pan).toBe('XXXDE');
  });

  it('computes field-by-field diffs, summaries, filenames, and role scopes', () => {
    const diff = computeAuditDiff(
      { status: 'builder_confirmed', crm_verified_at: null, same: 'x' },
      { status: 'confirmed', crm_verified_at: '2026-12-20T16:00:00Z', same: 'x' },
    );
    expect(diff).toEqual([
      { field: 'status', old: 'builder_confirmed', new: 'confirmed' },
      { field: 'crm_verified_at', old: null, new: '2026-12-20T16:00:00Z' },
    ]);

    expect(
      buildAuditSummary({
        action: 'crm_verify',
        entity_type: 'booking',
        old_value: { crm_status: 'pending' },
        new_value: { crm_status: 'verified' },
        impersonator_id: 1,
      }),
    ).toBe('crm_status: pending → verified (impersonated)');

    expect(resolveAuditReadScope({ role: 'super_admin' })).toBe('all');
    expect(resolveAuditReadScope({ role: 'city_admin' })).toBe('city');
    expect(resolveAuditReadScope({ role: 'accountant' })).toBe('finance');
    expect(resolveAuditReadScope({ role: 'marketing' })).toBe('none');
    expect(buildAuditExcelFileName('AuditLogs', '2026-12-21')).toBe('AuditLogs_2026-12-21.xlsx');
  });
});
