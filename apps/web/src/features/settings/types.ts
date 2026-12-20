import type { NotificationTemplateSeed, SettingPrimitive } from '@real-estate/shared';

export interface SettingsHistoryItem {
  id: number;
  setting_key: string;
  category: string;
  old_value: SettingPrimitive;
  new_value: SettingPrimitive;
  changed_by: string;
  ip_address: string;
  created_at: string;
}

export interface SettingsPersona {
  id: number;
  role: 'super_admin' | 'accountant';
  label: string;
  name: string;
}

export interface IntegrationTestState {
  email: { ok: boolean; message: string; tested_at: string } | null;
  sms: { ok: boolean; message: string; tested_at: string } | null;
}

export type NotificationTemplateItem = NotificationTemplateSeed;
