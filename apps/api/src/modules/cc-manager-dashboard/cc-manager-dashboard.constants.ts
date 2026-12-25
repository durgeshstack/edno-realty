export const CCM_CACHE_TTL = {
  SUMMARY: 60,
  LEAD_QUEUE: 60,
  TEAM_PERFORMANCE: 300,
  TEAM_CAPACITY: 300,
  TOP_PERFORMERS: 300,
  FOLLOWUP_STATUS: 60,
  ACTIVITY_FEED: 30,
} as const;

export const CCM_MAX_DATE_RANGE_DAYS = 730; // 2 years (BR-5)
export const CCM_DEFAULT_MAX_PER_EXECUTIVE = 50;
export const CCM_DEFAULT_SLA_FIRST_CALL_MINUTES = 15;
export const CCM_DEFAULT_SLA_FOLLOWUP_HOURS = 24;
export const CCM_AT_RISK_WINDOW_MINUTES = 15;

export const CCM_CONTACTED_STATUSES = [
  'first_call_completed',
  'interested',
  'follow_up',
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'booking_verified',
] as const;

export const CCM_INTERESTED_STATUSES = [
  'interested',
  'follow_up',
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'booking_verified',
] as const;

export const CCM_CONVERTED_STATUSES = [
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'booking_verified',
] as const;

export const CCM_TERMINAL_STATUSES = [
  'lost',
  'not_interested',
  'cancelled',
  'invalid',
] as const;

export const CCM_CLOSED_CAPACITY_STATUSES = [
  'lost',
  'not_interested',
  'cancelled',
  'invalid',
  'booking_verified',
] as const;

export const CCM_IN_PROGRESS_STATUSES = ['assigned', 'first_call_completed'] as const;
export const CCM_SITE_VISIT_STATUSES = ['site_visit_scheduled', 'site_visit_completed'] as const;
