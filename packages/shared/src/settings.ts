/**
 * Shared Settings, Templates, RBAC & Numbering Helpers (Responsibility #16)
 */

export type SettingCategory =
  | 'company'
  | 'tax'
  | 'business'
  | 'numbering'
  | 'notifications'
  | 'system'
  | 'integrations'
  | 'features';

export type SettingSubGroup = 'lead' | 'booking' | 'commission' | 'security' | 'cache' | 'email' | 'sms' | 'whatsapp' | 'calling';

export type SettingValueType =
  | 'string'
  | 'text'
  | 'number'
  | 'boolean'
  | 'enum'
  | 'array'
  | 'date'
  | 'encrypted';

export type SettingPrimitive = string | number | boolean | string[] | null;

export interface SettingDefinition {
  key: string;
  category: Exclude<SettingCategory, 'notifications'>;
  sub_group?: SettingSubGroup;
  label: string;
  description: string;
  value_type: SettingValueType;
  default_value: SettingPrimitive;
  is_encrypted: boolean;
  is_critical: boolean;
  options?: Array<{ value: string; label: string }>;
  min?: number;
  max?: number;
  phase2?: boolean;
}

export interface SettingCategoryMeta {
  key: SettingCategory;
  label: string;
  description: string;
  warning?: string;
}

export const SETTINGS_CATEGORIES: SettingCategoryMeta[] = [
  { key: 'company', label: 'Company', description: 'Legal profile, logo, bank details, and invoice prefix' },
  {
    key: 'tax',
    label: 'Tax',
    description: 'GST and TDS deduction rates and thresholds',
    warning: 'Tax configuration changes affect future transactions only. Ensure CA review before saving.',
  },
  { key: 'business', label: 'Business', description: 'Lead SLAs, booking windows, and commission defaults' },
  { key: 'numbering', label: 'Numbering', description: 'Entity prefixes and yearly sequence formats' },
  { key: 'notifications', label: 'Notifications', description: 'Editable email templates (OTP templates are locked)' },
  {
    key: 'system',
    label: 'System',
    description: 'Security, password policy, 2FA, and cache TTL settings',
    warning: 'Weakening security or session settings affects all future logins.',
  },
  { key: 'integrations', label: 'Integrations', description: 'Email (SMTP/SES), SMS, WhatsApp, and Cloud Calling' },
  { key: 'features', label: 'Features', description: 'Platform-wide Phase 1 & Phase 2 feature flags' },
];

export const SETTINGS_DEFINITIONS: SettingDefinition[] = [
  // Category 1: Company Profile
  { key: 'company.name', category: 'company', label: 'Company Name', description: 'Legal entity name shown on receipts and invoices', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'company.trade_name', category: 'company', label: 'Trade Name', description: 'Brand name shown in portals and emails', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'company.logo_url', category: 'company', label: 'Logo URL', description: 'Company logo (S3 PNG/JPG, max 2 MB)', value_type: 'string', default_value: null, is_encrypted: false, is_critical: false },
  { key: 'company.gstin', category: 'company', label: 'GSTIN', description: '15-character GST registration number', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'company.pan', category: 'company', label: 'PAN', description: 'Permanent Account Number', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'company.cin', category: 'company', label: 'CIN', description: 'Corporate Identity Number', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'company.registered_address', category: 'company', label: 'Registered Address', description: 'Single primary registered address', value_type: 'text', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'company.contact_email', category: 'company', label: 'Contact Email', description: 'Primary support/billing email', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'company.contact_mobile', category: 'company', label: 'Contact Mobile', description: 'Primary contact number', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'company.website', category: 'company', label: 'Website', description: 'Official company website URL', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'company.bank_account_name', category: 'company', label: 'Bank Account Name', description: 'Beneficiary account name', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'company.bank_account_number', category: 'company', label: 'Bank Account Number', description: 'Company bank account number (encrypted)', value_type: 'encrypted', default_value: '', is_encrypted: true, is_critical: false },
  { key: 'company.bank_ifsc', category: 'company', label: 'Bank IFSC', description: 'IFSC code for payouts & invoices', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'company.bank_name', category: 'company', label: 'Bank Name', description: 'Bank & branch name', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'company.invoice_prefix', category: 'company', label: 'Invoice Prefix', description: 'Prefix for generated company invoices', value_type: 'string', default_value: 'INV', is_encrypted: false, is_critical: false },

  // Category 2: Tax Configuration (All Critical)
  { key: 'tax.gst_enabled', category: 'tax', label: 'GST Enabled', description: 'Apply GST on builder commission income (no GST on partner payout)', value_type: 'boolean', default_value: true, is_encrypted: false, is_critical: true },
  { key: 'tax.gst_rate_percent', category: 'tax', label: 'GST Rate (%)', description: 'Single configurable GST rate on commission income', value_type: 'number', default_value: 18, is_encrypted: false, is_critical: true, min: 0, max: 50 },
  { key: 'tax.gst_applicable_from', category: 'tax', label: 'GST Applicable From', description: 'Effective date for future GST calculations', value_type: 'date', default_value: null, is_encrypted: false, is_critical: true },
  { key: 'tax.builder_tds_enabled', category: 'tax', label: 'Builder TDS Enabled', description: 'Track TDS deducted by builders', value_type: 'boolean', default_value: true, is_encrypted: false, is_critical: true },
  { key: 'tax.builder_tds_rate_percent', category: 'tax', label: 'Builder TDS Rate (%)', description: 'Default TDS % deducted by builder', value_type: 'number', default_value: 2, is_encrypted: false, is_critical: true, min: 0, max: 50 },
  { key: 'tax.partner_tds_enabled', category: 'tax', label: 'Partner TDS Enabled', description: 'Deduct TDS automatically on partner payouts', value_type: 'boolean', default_value: true, is_encrypted: false, is_critical: true },
  { key: 'tax.partner_tds_rate_percent', category: 'tax', label: 'Partner TDS Rate (%)', description: 'Default TDS % deducted from partner payout', value_type: 'number', default_value: 2, is_encrypted: false, is_critical: true, min: 0, max: 50 },
  { key: 'tax.tds_threshold_amount', category: 'tax', label: 'TDS Threshold (₹)', description: 'TDS is not deducted below this annual/payout threshold', value_type: 'number', default_value: 15000, is_encrypted: false, is_critical: true, min: 0, max: 1000000 },
  { key: 'tax.tds_applicable_from', category: 'tax', label: 'TDS Applicable From', description: 'Effective date for future TDS calculations', value_type: 'date', default_value: null, is_encrypted: false, is_critical: true },

  // Category 3: Business Rules (Lead, Booking, Commission)
  {
    key: 'lead.duplicate_check_rule',
    category: 'business',
    sub_group: 'lead',
    label: 'Duplicate Check Rule',
    description: 'Matching criteria for duplicate lead detection',
    value_type: 'enum',
    default_value: 'mobile+project',
    is_encrypted: false,
    is_critical: false,
    options: [
      { value: 'mobile+project', label: 'Mobile + Project' },
      { value: 'mobile+city', label: 'Mobile + City' },
      { value: 'mobile', label: 'Mobile Only' },
    ],
  },
  { key: 'lead.attribution_lock_days', category: 'business', sub_group: 'lead', label: 'Attribution Lock (Days)', description: 'Partner attribution window for leads', value_type: 'number', default_value: 90, is_encrypted: false, is_critical: false, min: 1, max: 365 },
  { key: 'lead.sla_first_call_minutes', category: 'business', sub_group: 'lead', label: 'First Call SLA (Minutes)', description: 'Target time to complete first call', value_type: 'number', default_value: 15, is_encrypted: false, is_critical: false, min: 1, max: 1440 },
  { key: 'lead.sla_followup_hours', category: 'business', sub_group: 'lead', label: 'Follow-up SLA (Hours)', description: 'Max hours between scheduled follow-ups', value_type: 'number', default_value: 24, is_encrypted: false, is_critical: false, min: 1, max: 168 },
  { key: 'lead.sla_manager_action_minutes', category: 'business', sub_group: 'lead', label: 'Manager Action SLA (Minutes)', description: 'Escalation deadline for call center/sales manager', value_type: 'number', default_value: 60, is_encrypted: false, is_critical: false, min: 5, max: 1440 },
  { key: 'lead.max_per_executive', category: 'business', sub_group: 'lead', label: 'Max Leads per Executive', description: 'Active lead cap per executive queue', value_type: 'number', default_value: 50, is_encrypted: false, is_critical: false, min: 1, max: 500 },
  { key: 'lead.sla_escalation_email_enabled', category: 'business', sub_group: 'lead', label: 'SLA Escalation Emails', description: 'Email managers when an SLA breaches', value_type: 'boolean', default_value: true, is_encrypted: false, is_critical: false },

  { key: 'booking.builder_action_days', category: 'business', sub_group: 'booking', label: 'Builder Action Window (Days)', description: 'Days builder has to verify a booking before auto-cancel', value_type: 'number', default_value: 7, is_encrypted: false, is_critical: true, min: 1, max: 60 },
  { key: 'booking.reminder_frequency_hours', category: 'business', sub_group: 'booking', label: 'Reminder Frequency (Hours)', description: 'Interval between pending verification reminders', value_type: 'number', default_value: 24, is_encrypted: false, is_critical: false, min: 1, max: 168 },
  { key: 'booking.clawback_window_days', category: 'business', sub_group: 'booking', label: 'Clawback Window (Days)', description: 'Auto-clawback window after confirmation', value_type: 'number', default_value: 30, is_encrypted: false, is_critical: true, min: 0, max: 365 },
  { key: 'booking.min_payout_amount', category: 'business', sub_group: 'booking', label: 'Minimum Payout Amount (₹)', description: 'Minimum payable balance required for payout request', value_type: 'number', default_value: 1000, is_encrypted: false, is_critical: false, min: 0, max: 500000 },
  { key: 'booking.auto_cancel_enabled', category: 'business', sub_group: 'booking', label: 'Auto-Cancel Expired Bookings', description: 'Automatically cancel unverified bookings after action window', value_type: 'boolean', default_value: true, is_encrypted: false, is_critical: true },

  {
    key: 'commission.default_evaluation_period',
    category: 'business',
    sub_group: 'commission',
    label: 'Default Evaluation Period',
    description: 'Default period for new commission rules',
    value_type: 'enum',
    default_value: 'monthly',
    is_encrypted: false,
    is_critical: false,
    options: [
      { value: 'monthly', label: 'Monthly' },
      { value: 'quarterly', label: 'Quarterly' },
    ],
  },
  {
    key: 'commission.default_base_type',
    category: 'business',
    sub_group: 'commission',
    label: 'Default Commission Base',
    description: 'Default calculation base for new rules',
    value_type: 'enum',
    default_value: 'agreement_value',
    is_encrypted: false,
    is_critical: false,
    options: [
      { value: 'agreement_value', label: 'Agreement Value' },
      { value: 'basic_cost', label: 'Basic Cost' },
      { value: 'custom_flat_amount', label: 'Custom Flat Amount' },
    ],
  },
  {
    key: 'commission.default_slab_calc_type',
    category: 'business',
    sub_group: 'commission',
    label: 'Default Slab Calculation',
    description: 'All-units vs incremental slab calculation',
    value_type: 'enum',
    default_value: 'all_units',
    is_encrypted: false,
    is_critical: false,
    options: [
      { value: 'all_units', label: 'All Units' },
      { value: 'incremental', label: 'Incremental' },
    ],
  },
  { key: 'commission.auto_calculate_on_confirm', category: 'business', sub_group: 'commission', label: 'Auto-Calculate on Confirm', description: 'Queue commission calculation immediately upon booking confirm', value_type: 'boolean', default_value: true, is_encrypted: false, is_critical: false },
  { key: 'commission.true_up_window_days', category: 'business', sub_group: 'commission', label: 'True-Up Grace Window (Days)', description: 'Grace days after quarter end before finalized true-up runs', value_type: 'number', default_value: 5, is_encrypted: false, is_critical: false, min: 0, max: 30 },
  {
    key: 'commission.quarter_definition',
    category: 'business',
    sub_group: 'commission',
    label: 'Quarter Definition',
    description: 'Applies to future quarters only (calendar vs Indian FY)',
    value_type: 'enum',
    default_value: 'calendar',
    is_encrypted: false,
    is_critical: false,
    options: [
      { value: 'calendar', label: 'Calendar (Jan–Mar Q1)' },
      { value: 'financial_year', label: 'Indian Financial Year (Apr–Jun Q1)' },
    ],
  },

  // Category 4: Numbering & Sequences
  { key: 'numbering.employee_prefix', category: 'numbering', label: 'Employee Prefix', description: 'Format: EMP#### (global sequence)', value_type: 'string', default_value: 'EMP', is_encrypted: false, is_critical: false },
  { key: 'numbering.partner_prefix', category: 'numbering', label: 'Partner Prefix', description: 'Format: PART#### (global sequence)', value_type: 'string', default_value: 'PART', is_encrypted: false, is_critical: false },
  { key: 'numbering.builder_prefix', category: 'numbering', label: 'Builder Prefix', description: 'Format: BLD#### (global sequence)', value_type: 'string', default_value: 'BLD', is_encrypted: false, is_critical: false },
  { key: 'numbering.booking_prefix', category: 'numbering', label: 'Booking Prefix', description: 'Format: BOOK-YYYY-XXXX (yearly reset)', value_type: 'string', default_value: 'BOOK', is_encrypted: false, is_critical: false },
  { key: 'numbering.transaction_prefix', category: 'numbering', label: 'Transaction Prefix', description: 'Format: TXN-YYYY-XXXXX (yearly reset)', value_type: 'string', default_value: 'TXN', is_encrypted: false, is_critical: false },
  { key: 'numbering.payout_prefix', category: 'numbering', label: 'Payout Prefix', description: 'Format: PAYOUT-YYYY-XXX (yearly reset)', value_type: 'string', default_value: 'PAYOUT', is_encrypted: false, is_critical: false },
  { key: 'numbering.commission_rule_prefix', category: 'numbering', label: 'Commission Rule Prefix', description: 'Format: CR-YYYY-XXX (yearly reset)', value_type: 'string', default_value: 'CR', is_encrypted: false, is_critical: false },
  { key: 'numbering.campaign_bonus_prefix', category: 'numbering', label: 'Campaign Bonus Prefix', description: 'Format: CMP-YYYY-XXX (yearly reset)', value_type: 'string', default_value: 'CMP', is_encrypted: false, is_critical: false },
  { key: 'numbering.lead_prefix', category: 'numbering', label: 'Lead Prefix', description: 'Format: LEAD#### (global sequence)', value_type: 'string', default_value: 'LEAD', is_encrypted: false, is_critical: false },
  { key: 'numbering.customer_prefix', category: 'numbering', label: 'Customer Prefix', description: 'Format: CUST#### (global sequence)', value_type: 'string', default_value: 'CUST', is_encrypted: false, is_critical: false },
  { key: 'numbering.project_prefix', category: 'numbering', label: 'Project Prefix', description: 'Format: PRJ#### (global sequence)', value_type: 'string', default_value: 'PRJ', is_encrypted: false, is_critical: false },
  { key: 'numbering.invoice_prefix', category: 'numbering', label: 'Invoice Prefix', description: 'Format: INV-YYYY-XXXX (yearly reset)', value_type: 'string', default_value: 'INV', is_encrypted: false, is_critical: false },

  // Category 6: System Configuration
  { key: 'system.session_timeout_minutes', category: 'system', sub_group: 'security', label: 'Session Timeout (Minutes)', description: 'Idle timeout before access session expires', value_type: 'number', default_value: 60, is_encrypted: false, is_critical: true, min: 5, max: 1440 },
  { key: 'system.refresh_token_days', category: 'system', sub_group: 'security', label: 'Refresh Token TTL (Days)', description: 'Refresh token validity period', value_type: 'number', default_value: 7, is_encrypted: false, is_critical: true, min: 1, max: 90 },
  { key: 'system.remember_me_days', category: 'system', sub_group: 'security', label: 'Remember Me (Days)', description: 'Extended session duration when opted in', value_type: 'number', default_value: 30, is_encrypted: false, is_critical: false, min: 1, max: 90 },
  { key: 'system.password_min_length', category: 'system', sub_group: 'security', label: 'Minimum Password Length', description: 'Cannot weaken below current length without confirmation', value_type: 'number', default_value: 8, is_encrypted: false, is_critical: true, min: 8, max: 64 },
  { key: 'system.password_require_upper', category: 'system', sub_group: 'security', label: 'Require Uppercase Letter', description: 'Mandate at least one A–Z character', value_type: 'boolean', default_value: true, is_encrypted: false, is_critical: true },
  { key: 'system.password_require_lower', category: 'system', sub_group: 'security', label: 'Require Lowercase Letter', description: 'Mandate at least one a–z character', value_type: 'boolean', default_value: true, is_encrypted: false, is_critical: true },
  { key: 'system.password_require_number', category: 'system', sub_group: 'security', label: 'Require Number', description: 'Mandate at least one digit 0–9', value_type: 'boolean', default_value: true, is_encrypted: false, is_critical: true },
  { key: 'system.password_require_special', category: 'system', sub_group: 'security', label: 'Require Special Character', description: 'Mandate at least one symbol', value_type: 'boolean', default_value: true, is_encrypted: false, is_critical: true },
  { key: 'system.login_attempts_limit', category: 'system', sub_group: 'security', label: 'Max Failed Login Attempts', description: 'Attempts allowed before temporary lockout', value_type: 'number', default_value: 5, is_encrypted: false, is_critical: true, min: 3, max: 20 },
  { key: 'system.lockout_duration_minutes', category: 'system', sub_group: 'security', label: 'Lockout Duration (Minutes)', description: 'Temporary account lockout duration', value_type: 'number', default_value: 15, is_encrypted: false, is_critical: true, min: 1, max: 1440 },
  { key: 'system.twofa_enforced_roles', category: 'system', sub_group: 'security', label: '2FA Enforced Roles', description: 'Comma-separated roles required to enable 2FA on next login', value_type: 'array', default_value: ['super_admin', 'city_admin', 'accountant'], is_encrypted: false, is_critical: true },
  { key: 'system.otp_expiry_minutes', category: 'system', sub_group: 'security', label: 'OTP Expiry (Minutes)', description: 'OTP validity window', value_type: 'number', default_value: 10, is_encrypted: false, is_critical: false, min: 2, max: 30 },
  { key: 'system.invite_expiry_hours', category: 'system', sub_group: 'security', label: 'Invite Link Expiry (Hours)', description: 'Hours before invitation links expire', value_type: 'number', default_value: 48, is_encrypted: false, is_critical: false, min: 1, max: 168 },
  { key: 'system.dashboard_cache_ttl_seconds', category: 'system', sub_group: 'cache', label: 'Dashboard Cache TTL (s)', description: 'Redis TTL for Super Admin dashboard widgets', value_type: 'number', default_value: 60, is_encrypted: false, is_critical: false, min: 10, max: 3600 },
  { key: 'system.report_cache_ttl_seconds', category: 'system', sub_group: 'cache', label: 'Report Cache TTL (s)', description: 'Redis TTL for heavy reports', value_type: 'number', default_value: 300, is_encrypted: false, is_critical: false, min: 30, max: 3600 },
  { key: 'system.materialized_view_refresh_minutes', category: 'system', sub_group: 'cache', label: 'MV Refresh Interval (min)', description: 'Cron interval to refresh materialized views', value_type: 'number', default_value: 15, is_encrypted: false, is_critical: false, min: 5, max: 1440 },

  // Category 7: Integrations
  {
    key: 'integrations.email_provider',
    category: 'integrations',
    sub_group: 'email',
    label: 'Email Provider',
    description: 'Active outbound email provider (.env overrides DB)',
    value_type: 'enum',
    default_value: 'smtp',
    is_encrypted: false,
    is_critical: false,
    options: [
      { value: 'smtp', label: 'SMTP' },
      { value: 'ses', label: 'AWS SES' },
    ],
  },
  { key: 'integrations.smtp_host', category: 'integrations', sub_group: 'email', label: 'SMTP Host', description: 'SMTP server hostname', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'integrations.smtp_port', category: 'integrations', sub_group: 'email', label: 'SMTP Port', description: 'e.g. 587 (TLS) or 465 (SSL)', value_type: 'number', default_value: 587, is_encrypted: false, is_critical: false, min: 1, max: 65535 },
  { key: 'integrations.smtp_username', category: 'integrations', sub_group: 'email', label: 'SMTP Username', description: 'SMTP auth username', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'integrations.smtp_password', category: 'integrations', sub_group: 'email', label: 'SMTP Password', description: 'AES-256 encrypted SMTP secret', value_type: 'encrypted', default_value: '', is_encrypted: true, is_critical: false },
  { key: 'integrations.smtp_from_email', category: 'integrations', sub_group: 'email', label: 'From Email', description: 'Verified sender address', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'integrations.smtp_from_name', category: 'integrations', sub_group: 'email', label: 'From Name', description: 'Display name on outgoing email', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'integrations.smtp_secure', category: 'integrations', sub_group: 'email', label: 'Use TLS / SSL', description: 'Enable encrypted SMTP transport', value_type: 'boolean', default_value: true, is_encrypted: false, is_critical: false },
  { key: 'integrations.ses_region', category: 'integrations', sub_group: 'email', label: 'SES Region', description: 'AWS region (e.g. ap-south-1)', value_type: 'string', default_value: 'ap-south-1', is_encrypted: false, is_critical: false },
  { key: 'integrations.ses_access_key', category: 'integrations', sub_group: 'email', label: 'SES Access Key', description: 'AES-256 encrypted AWS key', value_type: 'encrypted', default_value: '', is_encrypted: true, is_critical: false },
  { key: 'integrations.ses_secret_key', category: 'integrations', sub_group: 'email', label: 'SES Secret Key', description: 'AES-256 encrypted AWS secret', value_type: 'encrypted', default_value: '', is_encrypted: true, is_critical: false },
  { key: 'integrations.ses_from_email', category: 'integrations', sub_group: 'email', label: 'SES From Email', description: 'Verified SES sender email', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  {
    key: 'integrations.sms_provider',
    category: 'integrations',
    sub_group: 'sms',
    label: 'SMS Provider',
    description: 'Outbound SMS gateway',
    value_type: 'enum',
    default_value: 'msg91',
    is_encrypted: false,
    is_critical: false,
    options: [
      { value: 'msg91', label: 'MSG91' },
      { value: 'twilio', label: 'Twilio' },
    ],
  },
  { key: 'integrations.sms_api_key', category: 'integrations', sub_group: 'sms', label: 'SMS API Key', description: 'AES-256 encrypted API key', value_type: 'encrypted', default_value: '', is_encrypted: true, is_critical: false },
  { key: 'integrations.sms_sender_id', category: 'integrations', sub_group: 'sms', label: 'SMS Sender ID', description: 'DLT-approved sender header', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'integrations.sms_template_id', category: 'integrations', sub_group: 'sms', label: 'SMS Template ID', description: 'DLT template identifier', value_type: 'string', default_value: '', is_encrypted: false, is_critical: false },
  { key: 'integrations.sms_enabled', category: 'integrations', sub_group: 'sms', label: 'SMS Enabled', description: 'Enable SMS delivery after testing connection', value_type: 'boolean', default_value: false, is_encrypted: false, is_critical: false },
  { key: 'integrations.whatsapp_enabled', category: 'integrations', sub_group: 'whatsapp', label: 'WhatsApp Enabled', description: 'Phase 2 — coming soon', value_type: 'boolean', default_value: false, is_encrypted: false, is_critical: false, phase2: true },
  { key: 'integrations.whatsapp_provider', category: 'integrations', sub_group: 'whatsapp', label: 'WhatsApp Provider', description: 'Phase 2 provider slug', value_type: 'string', default_value: null, is_encrypted: false, is_critical: false, phase2: true },
  { key: 'integrations.whatsapp_api_token', category: 'integrations', sub_group: 'whatsapp', label: 'WhatsApp API Token', description: 'Encrypted token (Phase 2)', value_type: 'encrypted', default_value: null, is_encrypted: true, is_critical: false, phase2: true },
  { key: 'integrations.whatsapp_phone_number_id', category: 'integrations', sub_group: 'whatsapp', label: 'WhatsApp Phone ID', description: 'Business phone number ID (Phase 2)', value_type: 'string', default_value: null, is_encrypted: false, is_critical: false, phase2: true },
  { key: 'integrations.calling_enabled', category: 'integrations', sub_group: 'calling', label: 'Cloud Calling Enabled', description: 'Phase 2 — coming soon', value_type: 'boolean', default_value: false, is_encrypted: false, is_critical: false, phase2: true },
  { key: 'integrations.calling_provider', category: 'integrations', sub_group: 'calling', label: 'Calling Provider', description: 'Phase 2 provider slug', value_type: 'string', default_value: null, is_encrypted: false, is_critical: false, phase2: true },
  { key: 'integrations.calling_api_key', category: 'integrations', sub_group: 'calling', label: 'Calling API Key', description: 'Encrypted API key (Phase 2)', value_type: 'encrypted', default_value: null, is_encrypted: true, is_critical: false, phase2: true },
  { key: 'integrations.calling_caller_id', category: 'integrations', sub_group: 'calling', label: 'Caller ID', description: 'Outbound caller ID (Phase 2)', value_type: 'string', default_value: null, is_encrypted: false, is_critical: false, phase2: true },

  // Category 8: Feature Flags
  { key: 'features.whatsapp_enabled', category: 'features', label: 'WhatsApp Messaging', description: 'Enable WhatsApp notifications across portals', value_type: 'boolean', default_value: false, is_encrypted: false, is_critical: false },
  { key: 'features.ai_chatbot_enabled', category: 'features', label: 'AI Chatbot Assistant', description: 'Enable AI lead assistant on portal', value_type: 'boolean', default_value: false, is_encrypted: false, is_critical: false },
  { key: 'features.scheduled_reports_enabled', category: 'features', label: 'Scheduled Email Reports', description: 'Phase 2 scheduled exports', value_type: 'boolean', default_value: false, is_encrypted: false, is_critical: false },
  { key: 'features.multi_city_comparison_enabled', category: 'features', label: 'Multi-City Comparison', description: 'Enable CITY_COMPARISON in Reports Center', value_type: 'boolean', default_value: true, is_encrypted: false, is_critical: false },
  { key: 'features.builder_api_sync_enabled', category: 'features', label: 'Builder API Sync', description: 'Allow external builder inventory API sync', value_type: 'boolean', default_value: false, is_encrypted: false, is_critical: false },
  { key: 'features.referrals_enabled', category: 'features', label: 'Customer Referrals', description: 'Enable referral rewards module', value_type: 'boolean', default_value: false, is_encrypted: false, is_critical: false },
];

export interface NotificationTemplateSeed {
  id: number;
  code: string;
  name: string;
  category: string;
  channel: 'email' | 'sms';
  subject: string | null;
  body: string;
  variables: string[];
  is_system: boolean;
  is_active: boolean;
}

export const NOTIFICATION_TEMPLATE_SEEDS: NotificationTemplateSeed[] = [
  { id: 1, code: 'user_invite', name: 'User Invite', category: 'Auth', channel: 'email', subject: 'Welcome to {{company_name}} — Set up your account', body: 'Hi {{user_name}},\n\nYour account ({{employee_code}}) has been created.\nSet your password: {{login_url}}', variables: ['company_name', 'user_name', 'employee_code', 'login_url'], is_system: false, is_active: true },
  { id: 2, code: 'user_password_reset', name: 'Password Reset', category: 'Auth', channel: 'email', subject: 'Reset your {{company_name}} password', body: 'Hi {{user_name}},\n\nUse this link to reset your password: {{reset_url}}', variables: ['company_name', 'user_name', 'reset_url'], is_system: false, is_active: true },
  { id: 3, code: 'builder_invite', name: 'Builder Invite', category: 'Builder', channel: 'email', subject: 'Welcome to {{company_name}} Builder Portal', body: 'Hi {{builder_name}},\n\nAccess your portal: {{login_url}}', variables: ['company_name', 'builder_name', 'login_url'], is_system: false, is_active: true },
  { id: 4, code: 'partner_registration_submitted', name: 'Partner Registration Submitted', category: 'Partner', channel: 'email', subject: 'Registration received — {{company_name}}', body: 'Hi {{partner_name}},\n\nYour application is under review.', variables: ['company_name', 'partner_name'], is_system: false, is_active: true },
  { id: 5, code: 'partner_approved', name: 'Partner Approved', category: 'Partner', channel: 'email', subject: 'Partner account approved — Set up password', body: 'Hi {{partner_name}},\n\nPartner Code: {{partner_code}}\nReferral Code: {{referral_code}}\nLogin: {{login_url}}', variables: ['company_name', 'partner_name', 'partner_code', 'referral_code', 'login_url'], is_system: false, is_active: true },
  { id: 6, code: 'partner_rejected', name: 'Partner Rejected', category: 'Partner', channel: 'email', subject: 'Update on your partner application', body: 'Hi {{partner_name}},\n\nReason: {{rejection_reason}}', variables: ['partner_name', 'rejection_reason'], is_system: false, is_active: true },
  { id: 7, code: 'project_approved', name: 'Project Approved', category: 'Project', channel: 'email', subject: 'Project approved: {{project_name}}', body: 'Hi {{builder_name}},\n\n{{project_name}} is now published.', variables: ['builder_name', 'project_name'], is_system: false, is_active: true },
  { id: 8, code: 'project_rejected', name: 'Project Rejected', category: 'Project', channel: 'email', subject: 'Project changes requested: {{project_name}}', body: 'Hi {{builder_name}},\n\nReason: {{rejection_reason}}', variables: ['builder_name', 'project_name', 'rejection_reason'], is_system: false, is_active: true },
  { id: 9, code: 'project_unpublished', name: 'Project Unpublished', category: 'Project', channel: 'email', subject: 'Project unpublished: {{project_name}}', body: 'Hi {{builder_name}},\n\nReason: {{reason}}', variables: ['builder_name', 'project_name', 'reason'], is_system: false, is_active: true },
  { id: 10, code: 'booking_created_builder', name: 'Booking Created (Builder)', category: 'Booking', channel: 'email', subject: 'Verify booking {{booking_code}}', body: 'Hi {{builder_name}},\n\nPlease verify booking {{booking_code}} for {{project_name}}.', variables: ['builder_name', 'booking_code', 'project_name'], is_system: false, is_active: true },
  { id: 11, code: 'booking_confirmed', name: 'Booking Confirmed', category: 'Booking', channel: 'email', subject: 'Booking confirmed: {{booking_code}}', body: 'Booking {{booking_code}} for {{project_name}} is confirmed.', variables: ['booking_code', 'project_name', 'partner_name'], is_system: false, is_active: true },
  { id: 12, code: 'booking_cancelled', name: 'Booking Cancelled', category: 'Booking', channel: 'email', subject: 'Booking cancelled: {{booking_code}}', body: 'Booking {{booking_code}} has been cancelled. Reason: {{reason}}', variables: ['booking_code', 'reason'], is_system: false, is_active: true },
  { id: 13, code: 'booking_auto_cancelled', name: 'Booking Auto-Cancelled', category: 'Booking', channel: 'email', subject: 'Booking auto-cancelled: {{booking_code}}', body: 'Booking {{booking_code}} expired after {{action_days}} days without builder action.', variables: ['booking_code', 'action_days'], is_system: false, is_active: true },
  { id: 14, code: 'partner_payout_requested', name: 'Partner Payout Requested', category: 'Finance', channel: 'email', subject: 'Payout requested: {{payout_code}}', body: 'Partner {{partner_name}} requested payout of {{payout_amount}}.', variables: ['partner_name', 'payout_code', 'payout_amount'], is_system: false, is_active: true },
  { id: 15, code: 'partner_payout_approved', name: 'Partner Payout Approved', category: 'Finance', channel: 'email', subject: 'Payout approved: {{payout_code}}', body: 'Your payout {{payout_code}} ({{payout_amount}}) is approved.', variables: ['partner_name', 'payout_code', 'payout_amount'], is_system: false, is_active: true },
  { id: 16, code: 'partner_payout_paid', name: 'Partner Payout Paid', category: 'Finance', channel: 'email', subject: 'Payout disbursed: {{payout_code}}', body: 'Paid {{payout_amount}} via ref {{payment_reference}}.', variables: ['partner_name', 'payout_code', 'payout_amount', 'payment_reference'], is_system: false, is_active: true },
  { id: 17, code: 'clawback_created', name: 'Clawback Created', category: 'Finance', channel: 'email', subject: 'Clawback notice: {{booking_code}}', body: 'A clawback of {{clawback_amount}} has been logged for {{booking_code}}.', variables: ['partner_name', 'booking_code', 'clawback_amount'], is_system: false, is_active: true },
  { id: 18, code: 'report_export_ready', name: 'Report Export Ready', category: 'Reports', channel: 'email', subject: 'Report ready: {{report_name}}', body: 'Hi {{user_name}},\n\nYour export {{file_name}} is ready.', variables: ['user_name', 'report_name', 'file_name'], is_system: false, is_active: true },
  // System templates (locked per BR-15)
  { id: 19, code: 'otp_email', name: 'OTP (Email)', category: 'Auth', channel: 'email', subject: 'Your verification code', body: 'Your verification code is {{otp}}. Valid for {{expiry_minutes}} minutes.', variables: ['otp', 'expiry_minutes'], is_system: true, is_active: true },
  { id: 20, code: 'otp_sms', name: 'OTP (SMS)', category: 'Auth', channel: 'sms', subject: null, body: 'Your OTP is {{otp}}. Valid for {{expiry_minutes}} minutes.', variables: ['otp', 'expiry_minutes'], is_system: true, is_active: true },
  { id: 21, code: 'partner_registration_otp', name: 'Partner Registration OTP', category: 'Auth', channel: 'email', subject: 'Verify your email for Partner Registration', body: 'Your registration OTP is {{otp}}. Valid for {{expiry_minutes}} minutes.', variables: ['otp', 'expiry_minutes'], is_system: true, is_active: true },
];

export const ENCRYPTED_PLACEHOLDER = '***ENCRYPTED***';

export function getSettingDefinition(key: string): SettingDefinition | undefined {
  return SETTINGS_DEFINITIONS.find((s) => s.key === key);
}

export function canViewSettingsCategory(
  category: SettingCategory,
  user: { role: string; permissions?: readonly string[] },
): boolean {
  if (user.role === 'super_admin') return true;
  if (user.permissions && !user.permissions.includes('settings.view')) return false;
  if (user.role === 'accountant') {
    return category === 'tax' || category === 'business';
  }
  if (user.role === 'city_admin') {
    return category !== 'system';
  }
  return false;
}

export function canEditSettings(user: {
  role: string;
  permissions?: readonly string[];
}): boolean {
  if (user.role === 'super_admin') return true;
  return Boolean(user.permissions?.includes('settings.update'));
}

/**
 * BR-10: Detects if proposed security settings weaken the current password policy.
 */
export function isPasswordPolicyWeakened(
  current: Record<string, SettingPrimitive>,
  next: Record<string, SettingPrimitive>,
): boolean {
  const curLen = Number(current['system.password_min_length'] ?? 8);
  const nextLen =
    next['system.password_min_length'] !== undefined
      ? Number(next['system.password_min_length'])
      : curLen;
  if (nextLen < curLen) return true;

  for (const key of [
    'system.password_require_upper',
    'system.password_require_lower',
    'system.password_require_number',
    'system.password_require_special',
  ]) {
    if (current[key] === true && next[key] === false) return true;
  }
  return false;
}

/**
 * BR-9 / BR-19: Replaces every encrypted setting with '***ENCRYPTED***' for API/export output.
 */
export function sanitizeSettingsForExport(
  values: Record<string, SettingPrimitive>,
): Record<string, Record<string, SettingPrimitive>> {
  const grouped: Record<string, Record<string, SettingPrimitive>> = {};
  for (const def of SETTINGS_DEFINITIONS) {
    const val = values[def.key] !== undefined ? values[def.key]! : def.default_value;
    const bucket = (grouped[def.category] ??= {});
    bucket[def.key] = def.is_encrypted && val ? ENCRYPTED_PLACEHOLDER : val;
  }
  return grouped;
}

/**
 * Renders a notification template with sample variables and detects invalid placeholders (BR-14).
 */
export function renderNotificationTemplate(params: {
  subject: string | null;
  body: string;
  allowed_variables: readonly string[];
  sample_data: Record<string, string>;
}): {
  subject: string | null;
  body: string;
  variables_used: string[];
  invalid_variables: string[];
} {
  const used = new Set<string>();
  const invalid = new Set<string>();
  const allowedSet = new Set(params.allowed_variables);

  const replace = (text: string) =>
    text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, name: string) => {
      used.add(name);
      if (!allowedSet.has(name)) {
        invalid.add(name);
      }
      return params.sample_data[name] ?? `{{${name}}}`;
    });

  return {
    subject: params.subject !== null ? replace(params.subject) : null,
    body: replace(params.body),
    variables_used: [...used],
    invalid_variables: [...invalid],
  };
}

/**
 * Formats entity document numbers per Responsibility #16 §5 Category 4 & BR-12/BR-13.
 */
export function formatSequenceCode(params: {
  prefix: string;
  sequence: number;
  year?: number;
  yearly_reset: boolean;
  pad_length: number;
}): string {
  const cleanPrefix = params.prefix.trim().toUpperCase();
  const padded = String(params.sequence).padStart(params.pad_length, '0');
  if (params.yearly_reset) {
    const yr = params.year ?? new Date().getUTCFullYear();
    return `${cleanPrefix}-${yr}-${padded}`;
  }
  return `${cleanPrefix}${padded}`;
}
