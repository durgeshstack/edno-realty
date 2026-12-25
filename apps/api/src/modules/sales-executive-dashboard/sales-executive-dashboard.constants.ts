export const SE_CACHE_TTL = {
  SUMMARY: 60,
  TODAY_SITE_VISITS: 30,
  UPCOMING_SITE_VISITS: 300,
  NEW_LEADS: 60,
  BOOKINGS_IN_PROGRESS: 300,
  STATUS_BREAKDOWN: 300,
  PERFORMANCE: 300,
  ACTIVITY_FEED: 30,
} as const;

export const SE_BOOKING_STATUS_DISPLAY: Record<string, string> = {
  pending: 'Pending Builder Confirmation',
  builder_confirmed: 'Pending CRM Verification',
  crm_verified: 'CRM Verified',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
};

export const SE_SOURCE_DISPLAY: Record<string, string> = {
  partner: 'Partner',
  customer_portal: 'Customer Portal',
  company_customer: 'Company',
  marketing: 'Marketing',
  walk_in: 'Walk-in',
};
