import { describe, expect, it } from 'vitest';
import {
  bankAccountNumberSchema,
  indianGstinSchema,
  indianIfscSchema,
  indianMobileSchema,
  indianPanSchema,
  indianPincodeSchema,
  normalizeIndianMobile,
  optionalIndianGstinSchema,
} from './common.js';
import { createEmployeeSchema } from './employees.js';
import { testSmsIntegrationSchema } from './settings.js';

describe('Indian mobile normalization & validation', () => {
  it('normalizes valid Indian mobile formats consistently', () => {
    expect(normalizeIndianMobile('9876543210')).toBe('9876543210');
    expect(normalizeIndianMobile('+91 98765-43210')).toBe('9876543210');
    expect(normalizeIndianMobile('(+91) 98765.43210')).toBe('9876543210');
    expect(normalizeIndianMobile('0091 9876543210')).toBe('9876543210');
    expect(normalizeIndianMobile('919876543210')).toBe('9876543210');
    expect(normalizeIndianMobile('09876543210')).toBe('9876543210');
    expect(indianMobileSchema.parse('+91 98765-43210')).toBe('9876543210');
  });

  it('rejects letters, symbols, wrong lengths, SQL edge cases, and invalid leading digits', () => {
    const invalidInputs = [
      '',
      '   ',
      'abcdefghij',
      '98765abcde',
      '987654321a',
      '987654321', // 9 digits
      '98765432101', // 11 digits
      '5876543210', // starts with 5
      '0000000000',
      '1234567890',
      "9876543210' OR '1'='1",
      '98765#43210',
      '98765@4321',
    ];
    for (const val of invalidInputs) {
      expect(indianMobileSchema.safeParse(val).success, `Expected failure for: ${val}`).toBe(false);
    }
  });

  it('rejects non-numeric SMS test mobile and employee mobile', () => {
    expect(testSmsIntegrationSchema.safeParse({ to_mobile: 'abcdefghij' }).success).toBe(false);
    expect(testSmsIntegrationSchema.safeParse({ to_mobile: '+91 98765-43210' }).success).toBe(true);
    expect(
      createEmployeeSchema.safeParse({
        first_name: 'Amit',
        email: 'amit@example.com',
        mobile: '98765abcde',
        role: 'sales_executive',
      }).success,
    ).toBe(false);
  });
});

describe('Tax, bank, and pincode validation', () => {
  it('validates GSTIN strictly and allows empty for optional GSTIN', () => {
    expect(indianGstinSchema.parse(' 08aaaca1234a1z5 ')).toBe('08AAACA1234A1Z5');
    expect(indianGstinSchema.safeParse('INVALID12345678').success).toBe(false);
    expect(indianGstinSchema.safeParse('123456789012345').success).toBe(false);
    expect(optionalIndianGstinSchema.parse('')).toBe('');
    expect(optionalIndianGstinSchema.safeParse('BADGSTIN').success).toBe(false);
  });

  it('validates PAN strictly', () => {
    expect(indianPanSchema.parse(' aaaca1234a ')).toBe('AAACA1234A');
    expect(indianPanSchema.safeParse('1234567890').success).toBe(false);
    expect(indianPanSchema.safeParse('AAAAAAAAAA').success).toBe(false);
  });

  it('validates IFSC, bank account number, and pincode strictly', () => {
    expect(indianIfscSchema.parse(' hdfc0001234 ')).toBe('HDFC0001234');
    expect(indianIfscSchema.safeParse('HDFC1001234').success).toBe(false);
    expect(indianIfscSchema.safeParse('12345678901').success).toBe(false);

    expect(bankAccountNumberSchema.parse('1234-5678-9012')).toBe('123456789012');
    expect(bankAccountNumberSchema.safeParse('12345ABCDE').success).toBe(false);
    expect(bankAccountNumberSchema.safeParse('1234567').success).toBe(false);

    expect(indianPincodeSchema.parse('302001')).toBe('302001');
    expect(indianPincodeSchema.safeParse('002001').success).toBe(false);
    expect(indianPincodeSchema.safeParse('30200A').success).toBe(false);
  });
});
