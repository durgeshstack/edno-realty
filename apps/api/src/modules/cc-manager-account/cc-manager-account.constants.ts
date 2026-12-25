export const CCM_OTP_EXPIRY_SECONDS = 600; // 10 min (BR-29)
export const CCM_OTP_RESEND_COOLDOWN_SECONDS = 60; // 60s (BR-31)
export const CCM_OTP_MAX_ATTEMPTS = 3; // BR-30
export const CCM_OTP_RATE_LIMIT_PER_HOUR = 5; // BR-28
export const CCM_MAX_ACTIVE_SESSIONS = 5; // BR-18
export const CCM_NOTIFICATIONS_DEFAULT_LIMIT = 20;
export const CCM_NOTIFICATIONS_MAX_LIMIT = 100;

export const CCM_NOTIFICATION_TYPES = [
  { value: 'lead_assigned', label: 'Lead Assigned', category: 'leads' },
  { value: 'lead_sla_breach', label: 'SLA Breach', category: 'leads' },
  { value: 'lead_escalated', label: 'Lead Escalated', category: 'leads' },
  { value: 'lead_unassigned', label: 'Unassigned Lead', category: 'leads' },
  { value: 'followup_overdue', label: 'Follow-up Overdue', category: 'followups' },
  { value: 'account_email_changed', label: 'Email Changed', category: 'account' },
  { value: 'welcome', label: 'Welcome', category: 'account' },
] as const;

export const CCM_NOTIFICATION_CATEGORIES = [
  { value: 'leads', label: 'Leads' },
  { value: 'followups', label: 'Follow-ups' },
  { value: 'account', label: 'Account' },
] as const;

export const CCM_NOTIFICATION_TYPE_DISPLAY: Record<string, string> = Object.fromEntries(
  CCM_NOTIFICATION_TYPES.map((t) => [t.value, t.label]),
);

export const CCM_NOTIFICATION_TYPE_CATEGORY: Record<string, string> = Object.fromEntries(
  CCM_NOTIFICATION_TYPES.map((t) => [t.value, t.category]),
);
