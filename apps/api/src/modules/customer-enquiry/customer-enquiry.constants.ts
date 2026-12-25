export const OTP_EXPIRY_MINUTES = 10;
export const OTP_EXPIRY_SECONDS = OTP_EXPIRY_MINUTES * 60;
export const OTP_MAX_ATTEMPTS = 3;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

export const OTP_MAX_PER_EMAIL_PER_HOUR = 5;
export const OTP_MAX_PER_IP_PER_HOUR = 10;
export const ENQUIRY_MAX_PER_EMAIL_PER_DAY = 10;

export const ATTRIBUTION_LOCK_DAYS = 90;
export const CUSTOMER_SESSION_TTL_DAYS = 30;
export const CUSTOMER_COOKIE_NAME = 'customer_token';

export const OTP_PURPOSE_ENQUIRY = 'customer_enquiry';
export const OTP_PURPOSE_SITE_VISIT = 'customer_site_visit';

export const SITE_VISIT_MIN_DAYS_AHEAD = 1;
export const SITE_VISIT_MAX_DAYS_AHEAD = 30;
export const SITE_VISIT_MIN_HOUR = 9; // 09:00
export const SITE_VISIT_MAX_HOUR = 18; // 18:00

export const CUSTOMER_ENQUIRY_ROUTE_RATE_LIMIT = {
  max: 60,
  timeWindow: '1 minute',
} as const;
