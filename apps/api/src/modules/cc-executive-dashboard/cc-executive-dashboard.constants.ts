export const CCE_CACHE_TTL = {
  SUMMARY: 60,
  TODAY_FOLLOWUPS: 30,
  NEW_LEADS: 30,
  STATUS_BREAKDOWN: 300,
  SLA_MONITOR: 60,
  PERFORMANCE: 300,
  ACTIVITY_FEED: 30,
} as const;

export const CCE_AT_RISK_MINUTES = 15;

export const CCE_CONTACTED_STATUSES = [
  'first_call_completed',
  'interested',
  'follow_up',
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'booking_verified',
] as const;

export const CCE_INTERESTED_STATUSES = [
  'interested',
  'follow_up',
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'booking_verified',
] as const;

export const CCE_CONVERTED_STATUSES = [
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'booking_verified',
] as const;

export const CCE_TERMINAL_STATUSES = [
  'lost',
  'not_interested',
  'cancelled',
  'invalid',
  'booking_verified',
  'partner_paid',
] as const;

export const CCE_QUICK_CALL_ALLOWED_STATUSES = new Set([
  'first_call_completed',
  'interested',
  'not_interested',
  'follow_up',
  'site_visit_scheduled',
]);
