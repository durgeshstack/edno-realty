import { describe, expect, it } from 'vitest';
import {
  formatLeadStatusLabel,
  formatSlaDuration,
  getCrmInitials,
  getLeadStatusBadgeClass,
  MANUAL_LEAD_STATUS_OPTIONS,
} from './crm-constants';

describe('crm-workspace constants and helpers', () => {
  it('excludes booking_completed and booking_verified from manual status updates', () => {
    const values = MANUAL_LEAD_STATUS_OPTIONS.map((o) => o.value);
    expect(values).not.toContain('booking_completed');
    expect(values).not.toContain('booking_verified');
    expect(values).toContain('interested');
    expect(values).toContain('site_visit_scheduled');
  });

  it('formats labels, SLA durations, and initials cleanly', () => {
    expect(formatLeadStatusLabel('site_visit_scheduled')).toBe('Site Visit Scheduled');
    expect(formatSlaDuration(7)).toBe('07m');
    expect(formatSlaDuration(75)).toBe('1h 15m');
    expect(getCrmInitials('Neha Verma')).toBe('NV');
    expect(getCrmInitials('Vikramaditya')).toBe('VI');
  });

  it('assigns semantic status badge classes', () => {
    expect(getLeadStatusBadgeClass('site_visit_scheduled')).toContain('emerald');
    expect(getLeadStatusBadgeClass('follow_up')).toContain('gold');
    expect(getLeadStatusBadgeClass('lost')).toContain('destructive');
  });
});
