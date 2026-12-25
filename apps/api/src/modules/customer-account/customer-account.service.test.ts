import { describe, expect, it } from 'vitest';
import {
  detectDeviceType,
  mapLeadStatusForCustomer,
  mapSiteVisitStatusForCustomer,
} from './customer-account.constants.js';
import {
  changeEmailSendOtpSchema,
  customerLoginSendOtpSchema,
  updateCustomerProfileSchema,
} from './customer-account.schema.js';

describe('customer-account constants & schemas (CP-04)', () => {
  it('maps internal lead statuses to customer-friendly labels without exposing commission steps', () => {
    expect(mapLeadStatusForCustomer('new').label).toBe('Submitted');
    expect(mapLeadStatusForCustomer('assigned').label).toBe('Under Review');
    expect(mapLeadStatusForCustomer('first_call_completed').label).toBe('Team Contacted You');
    expect(mapLeadStatusForCustomer('booking_verified').label).toBe('Booking Confirmed');
    expect(mapLeadStatusForCustomer('commission_received').label).toBe('Booking Confirmed');
    expect(mapLeadStatusForCustomer('partner_paid').label).toBe('Booking Confirmed');
    expect(mapLeadStatusForCustomer('duplicate').label).toBe('Under Review');
  });

  it('maps site visit statuses cleanly', () => {
    expect(mapSiteVisitStatusForCustomer('requested').label).toBe(
      'Requested — Awaiting Confirmation',
    );
    expect(mapSiteVisitStatusForCustomer('scheduled').label).toBe('Confirmed');
    expect(mapSiteVisitStatusForCustomer('completed').label).toBe('Completed');
    expect(mapSiteVisitStatusForCustomer('no_show').label).toBe('Missed Visit');
  });

  it('detects device types from user-agent', () => {
    expect(detectDeviceType('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)')).toBe('mobile');
    expect(detectDeviceType('Mozilla/5.0 (iPad; CPU OS 17_0)')).toBe('tablet');
    expect(detectDeviceType('Mozilla/5.0 (Macintosh; Intel Mac OS X)')).toBe('web');
    expect(detectDeviceType(null)).toBe('web');
  });

  it('validates login, profile update, and email change schemas', () => {
    expect(customerLoginSendOtpSchema.parse({ email: '  Rahul@Example.COM ' }).email).toBe(
      'rahul@example.com',
    );
    expect(updateCustomerProfileSchema.safeParse({}).success).toBe(false);
    expect(
      updateCustomerProfileSchema.parse({ name: 'Rahul Kumar', mobile: '+91 98765 43210' }).mobile,
    ).toBe('9876543210');
    expect(changeEmailSendOtpSchema.safeParse({ new_email: 'not-an-email' }).success).toBe(false);
  });
});
