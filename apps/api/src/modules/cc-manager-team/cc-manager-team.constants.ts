export const CCM_TEAM_DEFAULT_LIMIT = 20;
export const CCM_TEAM_MAX_LIMIT = 100;
export const CCM_TEAM_AT_RISK_MINUTES = 15;
export const CCM_TEAM_ACTIVITY_DAYS = 30;

export const CCM_TEAM_TERMINAL_STATUSES = [
  'lost',
  'not_interested',
  'cancelled',
  'invalid',
  'booking_verified',
  'partner_paid',
] as const;

export const CCM_TEAM_CONTACTED_STATUSES = [
  'first_call_completed',
  'interested',
  'follow_up',
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'booking_verified',
] as const;

export const CCM_TEAM_CONVERTED_STATUSES = [
  'site_visit_scheduled',
  'site_visit_completed',
  'booking_completed',
  'booking_verified',
] as const;

export const CCM_TEAM_STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'suspended', label: 'Suspended' },
] as const;

export const CCM_TEAM_SORT_OPTIONS = [
  { value: 'name', label: 'Name (A-Z)' },
  { value: 'active_leads', label: 'Active Leads' },
  { value: 'conversions', label: 'Conversions' },
  { value: 'sla_breaches', label: 'SLA Breaches' },
] as const;
