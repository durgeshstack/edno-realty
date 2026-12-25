import { describe, expect, it } from 'vitest';
import {
  enquirySendOtpSchema,
  isValidSiteVisitDate,
  isValidSiteVisitTime,
  normalizeIndianMobile,
  siteVisitSendOtpSchema,
  verifyOtpSchema,
} from './customer-enquiry.schema.js';

function getUtcDateOffset(daysFromToday: number): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() + daysFromToday);
  return dt.toISOString().slice(0, 10);
}

describe('customer-enquiry schemas & helpers (CP-03)', () => {
  it('normalizes Indian mobile numbers cleanly', () => {
    expect(normalizeIndianMobile('+91 98765 43210')).toBe('9876543210');
    expect(normalizeIndianMobile('09876543210')).toBe('9876543210');
    expect(normalizeIndianMobile('9876543210')).toBe('9876543210');
  });

  it('validates site visit preferred date range (tomorrow to +30 days)', () => {
    expect(isValidSiteVisitDate(getUtcDateOffset(0))).toBe(false);
    expect(isValidSiteVisitDate(getUtcDateOffset(-2))).toBe(false);
    expect(isValidSiteVisitDate(getUtcDateOffset(1))).toBe(true);
    expect(isValidSiteVisitDate(getUtcDateOffset(15))).toBe(true);
    expect(isValidSiteVisitDate(getUtcDateOffset(30))).toBe(true);
    expect(isValidSiteVisitDate(getUtcDateOffset(31))).toBe(false);
  });

  it('validates site visit preferred time (09:00 to 18:00)', () => {
    expect(isValidSiteVisitTime('08:59')).toBe(false);
    expect(isValidSiteVisitTime('09:00')).toBe(true);
    expect(isValidSiteVisitTime('14:30')).toBe(true);
    expect(isValidSiteVisitTime('18:00')).toBe(true);
    expect(isValidSiteVisitTime('18:01')).toBe(false);
    expect(isValidSiteVisitTime('20:00')).toBe(false);
  });

  it('validates enquiry send-otp form and mandatory consent', () => {
    const valid = enquirySendOtpSchema.safeParse({
      name: 'Rahul Sharma',
      mobile: '+91 98765 43210',
      email: 'RAHUL@Example.com',
      notes: 'Interested in 2 BHK',
      project_id: 25,
      consent_given: true,
      referral_code: 'rajesh10',
      honeypot: '',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.email).toBe('rahul@example.com');
      expect(valid.data.mobile).toBe('9876543210');
      expect(valid.data.referral_code).toBe('RAJESH10');
    }

    const noConsent = enquirySendOtpSchema.safeParse({
      name: 'Rahul Sharma',
      mobile: '9876543210',
      email: 'rahul@example.com',
      project_id: 25,
      consent_given: false,
    });
    expect(noConsent.success).toBe(false);
  });

  it('validates site visit send-otp payload', () => {
    const valid = siteVisitSendOtpSchema.safeParse({
      name: 'Rahul Sharma',
      mobile: '9876543210',
      email: 'rahul@example.com',
      project_id: 25,
      preferred_date: getUtcDateOffset(3),
      preferred_time: '10:30',
      visit_mode: 'in_person',
      consent_given: true,
    });
    expect(valid.success).toBe(true);

    const badTime = siteVisitSendOtpSchema.safeParse({
      name: 'Rahul Sharma',
      mobile: '9876543210',
      email: 'rahul@example.com',
      project_id: 25,
      preferred_date: getUtcDateOffset(3),
      preferred_time: '21:00',
      consent_given: true,
    });
    expect(badTime.success).toBe(false);
  });

  it('validates 6-digit OTP verification payload', () => {
    expect(
      verifyOtpSchema.safeParse({ otp_token: 'a'.repeat(32), otp: '123456' }).success,
    ).toBe(true);
    expect(
      verifyOtpSchema.safeParse({ otp_token: 'a'.repeat(32), otp: '12345' }).success,
    ).toBe(false);
    expect(
      verifyOtpSchema.safeParse({ otp_token: 'short', otp: '123456' }).success,
    ).toBe(false);
  });
});
