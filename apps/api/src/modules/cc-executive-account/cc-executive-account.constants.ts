export const CCE_NOTIFICATION_TYPES = [
  { value: 'lead_assigned', label: 'Lead Assigned', category: 'leads' },
  { value: 'lead_reassigned_in', label: 'Lead Reassigned to You', category: 'leads' },
  { value: 'lead_sla_warning', label: 'SLA Warning', category: 'leads' },
  { value: 'lead_sla_breach', label: 'SLA Breach', category: 'leads' },
  { value: 'lead_escalation_response', label: 'Escalation Response', category: 'leads' },
  { value: 'followup_reminder', label: 'Follow-up Reminder', category: 'followups' },
  { value: 'account_email_changed', label: 'Email Changed', category: 'account' },
  { value: 'welcome', label: 'Welcome', category: 'account' },
] as const;

export const CCE_NOTIFICATION_CATEGORIES = [
  { value: 'leads', label: 'Leads' },
  { value: 'followups', label: 'Follow-ups' },
  { value: 'account', label: 'Account' },
] as const;

export const CCE_NOTIFICATION_TYPE_DISPLAY: Record<string, string> = Object.fromEntries(
  CCE_NOTIFICATION_TYPES.map((t) => [t.value, t.label]),
);
