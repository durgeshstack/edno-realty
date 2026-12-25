export const CUSTOMER_COOKIE_NAME = 'customer_token';

export const OTP_PURPOSE_LOGIN = 'customer_login';
export const OTP_PURPOSE_EMAIL_CHANGE = 'customer_email_change';

export const OTP_EXPIRY_MINUTES = 10;
export const OTP_EXPIRY_SECONDS = OTP_EXPIRY_MINUTES * 60;
export const OTP_MAX_ATTEMPTS = 3;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

export const OTP_MAX_PER_EMAIL_PER_HOUR = 5;
export const OTP_MAX_PER_IP_PER_HOUR = 10;

export const CUSTOMER_MAX_ACTIVE_SESSIONS = 5;
export const CUSTOMER_SESSION_TTL_DAYS = 30;
export const CUSTOMER_ACCESS_EXPIRES_IN = 3600;

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 100;

export const CUSTOMER_ACCOUNT_RATE_LIMIT = {
  max: 120,
  timeWindow: '1 minute',
} as const;

export const CUSTOMER_LEAD_STATUS_DISPLAY: Record<string, { label: string; tone: string }> = {
  new: { label: 'Submitted', tone: 'yellow' },
  assigned: { label: 'Under Review', tone: 'yellow' },
  contacted: { label: 'Team Contacted You', tone: 'blue' },
  first_call_completed: { label: 'Team Contacted You', tone: 'blue' },
  interested: { label: 'Interested', tone: 'blue' },
  follow_up: { label: 'In Progress', tone: 'blue' },
  followup: { label: 'In Progress', tone: 'blue' },
  site_visit_scheduled: { label: 'Site Visit Scheduled', tone: 'purple' },
  site_visit_completed: { label: 'Site Visit Done', tone: 'purple' },
  booking_completed: { label: 'Booking in Progress', tone: 'green' },
  booking_verified: { label: 'Booking Confirmed', tone: 'green' },
  commission_received: { label: 'Booking Confirmed', tone: 'green' },
  partner_paid: { label: 'Booking Confirmed', tone: 'green' },
  not_interested: { label: 'Closed', tone: 'red' },
  lost: { label: 'Closed', tone: 'red' },
  cancelled: { label: 'Cancelled', tone: 'red' },
  duplicate: { label: 'Under Review', tone: 'yellow' },
  invalid: { label: 'Closed', tone: 'red' },
};

export const CUSTOMER_SITE_VISIT_STATUS_DISPLAY: Record<string, { label: string; tone: string }> = {
  requested: { label: 'Requested — Awaiting Confirmation', tone: 'yellow' },
  scheduled: { label: 'Confirmed', tone: 'blue' },
  completed: { label: 'Completed', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'red' },
  no_show: { label: 'Missed Visit', tone: 'red' },
};

export function mapLeadStatusForCustomer(internalStatus: string): { label: string; tone: string } {
  const key = internalStatus.trim().toLowerCase();
  return CUSTOMER_LEAD_STATUS_DISPLAY[key] ?? { label: 'In Progress', tone: 'blue' };
}

export function mapSiteVisitStatusForCustomer(internalStatus: string): {
  label: string;
  tone: string;
} {
  const key = internalStatus.trim().toLowerCase();
  return CUSTOMER_SITE_VISIT_STATUS_DISPLAY[key] ?? { label: 'Under Review', tone: 'yellow' };
}

export function detectDeviceType(userAgent: string | null): 'mobile' | 'tablet' | 'web' {
  if (!userAgent) return 'web';
  const ua = userAgent.toLowerCase();
  if (/ipad|tablet/.test(ua)) return 'tablet';
  if (/iphone|android|mobile/.test(ua)) return 'mobile';
  return 'web';
}
