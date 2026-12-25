import { describe, expect, it } from 'vitest';
import {
  formatPortalTime,
  getInitials,
  getShortDisplayName,
  isActiveEnquiryStatus,
  isUpcomingVisitStatus,
  matchesEnquiryFilter,
} from './portal-helpers';

describe('customer-account portal-helpers', () => {
  it('computes initials and short display name cleanly', () => {
    expect(getInitials('Ananya Malhotra')).toBe('AM');
    expect(getInitials('Durgesh')).toBe('DU');
    expect(getInitials('')).toBe('CU');

    expect(getShortDisplayName('Ananya Malhotra')).toBe('Ananya M.');
    expect(getShortDisplayName('Durgesh')).toBe('Durgesh');
    expect(getShortDisplayName(null)).toBe('Customer');
  });

  it('formats 24-hour times into 12-hour AM/PM display', () => {
    expect(formatPortalTime('10:30')).toBe('10:30 AM');
    expect(formatPortalTime('00:15')).toBe('12:15 AM');
    expect(formatPortalTime('12:00')).toBe('12:00 PM');
    expect(formatPortalTime('16:45:00')).toBe('04:45 PM');
    expect(formatPortalTime(null)).toBe('');
  });

  it('classifies upcoming site visits and active enquiries', () => {
    expect(isUpcomingVisitStatus('requested')).toBe(true);
    expect(isUpcomingVisitStatus('scheduled')).toBe(true);
    expect(isUpcomingVisitStatus('completed')).toBe(false);
    expect(isUpcomingVisitStatus('cancelled')).toBe(false);

    expect(isActiveEnquiryStatus('new')).toBe(true);
    expect(isActiveEnquiryStatus('assigned')).toBe(true);
    expect(isActiveEnquiryStatus('booking_verified')).toBe(false);
    expect(isActiveEnquiryStatus('lost')).toBe(false);
  });

  it('filters enquiries across dashboard status pills', () => {
    expect(matchesEnquiryFilter('site_visit_scheduled', 'site_visit_scheduled')).toBe(true);
    expect(matchesEnquiryFilter('site_visit_completed', 'site_visit_scheduled')).toBe(true);
    expect(matchesEnquiryFilter('assigned', 'under_review')).toBe(true);
    expect(matchesEnquiryFilter('first_call_completed', 'under_review')).toBe(true);
    expect(matchesEnquiryFilter('new', 'new')).toBe(true);
    expect(matchesEnquiryFilter('lost', 'closed')).toBe(true);
    expect(matchesEnquiryFilter('new', 'booking_verified')).toBe(false);
    expect(matchesEnquiryFilter('lost', 'all')).toBe(true);
  });
});
