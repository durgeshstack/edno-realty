export const SE_SV_DEFAULT_LIMIT = 20;
export const SE_SV_MAX_LIMIT = 100;

export const SE_SV_CACHE_TTL = {
  LIST: 60,
  DETAIL: 60,
  CALENDAR: 300,
} as const;

export const SE_SV_STATUS_DISPLAY: Record<string, string> = {
  scheduled: 'Scheduled',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No-show',
  requested: 'Requested',
};

export const SE_SOURCE_DISPLAY: Record<string, string> = {
  partner: 'Partner',
  customer_portal: 'Customer Portal',
  company_customer: 'Company',
  marketing: 'Marketing',
  walk_in: 'Walk-in',
};
