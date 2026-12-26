export const SE_LEADS_DEFAULT_LIMIT = 20;
export const SE_LEADS_MAX_LIMIT = 100;
export const SE_LEADS_AT_RISK_MINUTES = 15;
export const SE_MAX_RESCHEDULE_COUNT = 5;

export const SE_ALLOWED_STATUSES = [
  'interested',
  'follow_up',
  'site_visit_scheduled',
  'site_visit_completed',
  'ready_for_booking',
  'booking_completed',
  'not_interested',
  'lost',
  'invalid',
] as const;

export const SE_ALLOWED_STATUS_SET = new Set<string>(SE_ALLOWED_STATUSES);

export const SE_TERMINAL_REASON_STATUSES = new Set<string>([
  'not_interested',
  'lost',
  'invalid',
]);

export const SE_CALL_BLOCKED_TERMINAL_STATUSES = new Set<string>([
  'lost',
  'not_interested',
  'cancelled',
  'invalid',
  'booking_verified',
  'partner_paid',
]);

export const SE_ACTIVE_BOOKING_STATUSES = [
  'pending',
  'builder_confirmed',
  'crm_verified',
  'confirmed',
] as const;

export const SE_SOURCE_DISPLAY: Record<string, string> = {
  partner: 'Partner',
  customer_portal: 'Customer Portal',
  company_customer: 'Company',
  marketing: 'Marketing',
  walk_in: 'Walk-in',
};

export const SE_STATUS_DISPLAY: Record<string, string> = {
  new: 'New',
  assigned: 'Assigned',
  first_call_completed: 'First Call Completed',
  interested: 'Interested',
  not_interested: 'Not Interested',
  follow_up: 'Follow-up',
  site_visit_scheduled: 'Site Visit Scheduled',
  site_visit_completed: 'Site Visit Completed',
  ready_for_booking: 'Ready for Booking',
  booking_completed: 'Booking Completed',
  booking_verified: 'Booking Verified',
  commission_received: 'Commission Received',
  partner_paid: 'Partner Paid',
  lost: 'Lost',
  cancelled: 'Cancelled',
  duplicate: 'Duplicate',
  invalid: 'Invalid',
};

export const SE_BOOKING_STATUS_DISPLAY: Record<string, string> = {
  pending: 'Pending Builder Confirmation',
  builder_confirmed: 'Pending CRM Verification',
  crm_verified: 'Under Verification',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  auto_cancelled: 'Auto-Cancelled',
  rejected: 'Rejected',
};
