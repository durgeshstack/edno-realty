export const CCE_LEADS_DEFAULT_LIMIT = 20;
export const CCE_LEADS_MAX_LIMIT = 100;
export const CCE_LEADS_AT_RISK_MINUTES = 15;

export const CCE_ALLOWED_STATUSES = [
  'first_call_completed',
  'interested',
  'follow_up',
  'not_interested',
  'lost',
  'invalid',
] as const;

export const CCE_ALLOWED_STATUS_SET = new Set<string>(CCE_ALLOWED_STATUSES);

export const CCE_TERMINAL_REASON_STATUSES = new Set<string>([
  'not_interested',
  'lost',
  'invalid',
]);

export const CCE_CALL_BLOCKED_TERMINAL_STATUSES = new Set<string>([
  'lost',
  'not_interested',
  'cancelled',
  'invalid',
  'booking_verified',
  'partner_paid',
]);

export const CCE_SOURCE_DISPLAY: Record<string, string> = {
  partner: 'Partner',
  customer_portal: 'Customer Portal',
  company_customer: 'Company',
  marketing: 'Marketing',
  walk_in: 'Walk-in',
};

export const CCE_STATUS_DISPLAY: Record<string, string> = {
  new: 'New',
  assigned: 'Assigned',
  first_call_completed: 'First Call Completed',
  interested: 'Interested',
  not_interested: 'Not Interested',
  follow_up: 'Follow-up',
  site_visit_scheduled: 'Site Visit Scheduled',
  site_visit_completed: 'Site Visit Completed',
  booking_completed: 'Booking Completed',
  booking_verified: 'Booking Verified',
  commission_received: 'Commission Received',
  partner_paid: 'Partner Paid',
  lost: 'Lost',
  cancelled: 'Cancelled',
  duplicate: 'Duplicate',
  invalid: 'Invalid',
};
