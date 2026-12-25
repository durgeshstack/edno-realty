import { LEAD_STATUSES } from '@real-estate/shared';

export const CCM_LEADS_DEFAULT_LIMIT = 20;
export const CCM_LEADS_MAX_LIMIT = 100;
export const CCM_LEADS_BULK_MAX = 50;
export const CCM_LEADS_EXPORT_MAX_ROWS = 5000;
export const CCM_LEADS_AT_RISK_MINUTES = 15;

export const CCM_LEADS_CLOSED_CAPACITY_STATUSES = [
  'lost',
  'not_interested',
  'cancelled',
  'invalid',
  'booking_verified',
] as const;

export const CCM_LEADS_FORBIDDEN_OVERRIDE_STATUSES = new Set<string>([
  'booking_completed',
  'booking_verified',
  'commission_received',
  'partner_paid',
  'cancelled',
]);

export const CCM_LEADS_ALLOWED_OVERRIDE_STATUSES = LEAD_STATUSES.filter(
  (s) => !CCM_LEADS_FORBIDDEN_OVERRIDE_STATUSES.has(s),
);

export const CCM_LEADS_TRANSFERABLE_STATUSES = new Set<string>([
  'first_call_completed',
  'interested',
  'follow_up',
]);

export const CCM_LEAD_STATUS_DISPLAY: Record<string, string> = {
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

export const CCM_LEAD_SOURCE_OPTIONS = [
  { value: 'partner', label: 'Partner' },
  { value: 'customer_portal', label: 'Customer Portal' },
  { value: 'company_customer', label: 'Company' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'walk_in', label: 'Walk-in' },
] as const;

export const CCM_LEAD_SLA_OPTIONS = [
  { value: 'breached', label: 'SLA Breached' },
  { value: 'at_risk', label: 'At Risk' },
  { value: 'on_track', label: 'On Track' },
] as const;

export const CCM_LEAD_FOLLOWUP_OPTIONS = [
  { value: 'overdue', label: 'Overdue' },
  { value: 'today', label: 'Today' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'none', label: 'No follow-up' },
] as const;
