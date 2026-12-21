import {
  ENCRYPTED_PLACEHOLDER,
  NOTIFICATION_TEMPLATE_SEEDS,
  SETTINGS_DEFINITIONS,
  type SettingPrimitive,
} from '@real-estate/shared';
import type { NotificationTemplateItem, SettingsHistoryItem, SettingsPersona } from '../../types';

export const SETTINGS_PERSONAS: SettingsPersona[] = [
  { id: 1, role: 'super_admin', label: 'Super Admin (Full Edit)', name: 'Super Admin' },
  { id: 20, role: 'accountant', label: 'Accountant (Finance View Only)', name: 'Rajesh Kumar' },
];

export function buildInitialSettingValues(): Record<string, SettingPrimitive> {
  const values: Record<string, SettingPrimitive> = {};
  for (const def of SETTINGS_DEFINITIONS) {
    values[def.key] = def.default_value;
  }
  values['company.name'] = 'Edno Realty Pvt. Ltd.';
  values['company.trade_name'] = 'Edno Realty';
  values['company.gstin'] = '08AAACA1234A1Z5';
  values['company.pan'] = 'AAACA1234A';
  values['company.registered_address'] = '123, MG Road, Jaipur, Rajasthan';
  values['company.contact_email'] = 'info@ednorealty.com';
  values['company.contact_mobile'] = '9876543210';
  values['company.bank_account_name'] = 'Edno Realty Pvt. Ltd.';
  values['company.bank_account_number'] = ENCRYPTED_PLACEHOLDER;
  values['company.bank_ifsc'] = 'HDFC0001234';
  values['company.bank_name'] = 'HDFC Bank';
  values['integrations.smtp_host'] = 'smtp.example.com';
  values['integrations.smtp_username'] = 'noreply@ednorealty.com';
  values['integrations.smtp_password'] = ENCRYPTED_PLACEHOLDER;
  values['integrations.smtp_from_email'] = 'noreply@ednorealty.com';
  values['integrations.smtp_from_name'] = 'Edno Realty';
  values['integrations.sms_api_key'] = ENCRYPTED_PLACEHOLDER;
  values['integrations.sms_sender_id'] = 'EDNORT';
  return values;
}

export function buildInitialTemplates(): NotificationTemplateItem[] {
  return NOTIFICATION_TEMPLATE_SEEDS.map((t) => ({ ...t, variables: [...t.variables] }));
}

export const INITIAL_SETTINGS_HISTORY: SettingsHistoryItem[] = [
  {
    id: 2,
    setting_key: 'tax.gst_rate_percent',
    category: 'tax',
    old_value: 18,
    new_value: 18,
    changed_by: 'Super Admin',
    ip_address: '103.21.44.1',
    created_at: '2026-12-20T10:00:00Z',
  },
  {
    id: 1,
    setting_key: 'company.name',
    category: 'company',
    old_value: 'Edno',
    new_value: 'Edno Realty Pvt. Ltd.',
    changed_by: 'Super Admin',
    ip_address: '103.21.44.1',
    created_at: '2026-12-19T15:00:00Z',
  },
];

export function formatSettingsIST(iso: string): string {
  try {
    return `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso))} IST`;
  } catch {
    return iso;
  }
}
