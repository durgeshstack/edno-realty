export const SE_NOTIFICATION_TYPES = [
  { value: 'lead_assigned', label: 'Lead Assigned', category: 'leads' },
  { value: 'lead_reassigned_in', label: 'Lead Reassigned to You', category: 'leads' },
  { value: 'lead_escalation_response', label: 'Escalation Response', category: 'leads' },
  { value: 'site_visit_scheduled', label: 'Site Visit Scheduled', category: 'site_visits' },
  { value: 'site_visit_reminder', label: 'Site Visit Reminder', category: 'site_visits' },
  { value: 'booking_builder_confirmed', label: 'Builder Confirmed Booking', category: 'bookings' },
  { value: 'booking_crm_verified', label: 'Booking Verified', category: 'bookings' },
  { value: 'booking_rejected', label: 'Booking Rejected', category: 'bookings' },
  { value: 'account_email_changed', label: 'Email Changed', category: 'account' },
  { value: 'welcome', label: 'Welcome', category: 'account' },
] as const;

export const SE_NOTIFICATION_CATEGORIES = [
  { value: 'leads', label: 'Leads' },
  { value: 'site_visits', label: 'Site Visits' },
  { value: 'bookings', label: 'Bookings' },
  { value: 'account', label: 'Account' },
] as const;

export const SE_NOTIFICATION_TYPE_DISPLAY: Record<string, string> = Object.fromEntries(
  SE_NOTIFICATION_TYPES.map((t) => [t.value, t.label]),
);
