import {
  NOTIFICATION_TEMPLATE_SEEDS,
  SETTINGS_DEFINITIONS,
  type SettingPrimitive,
} from '@real-estate/shared';
import type { NotificationTemplateItem, SettingsHistoryItem, SettingsPersona } from '../types';

export const SETTINGS_PERSONAS: SettingsPersona[] = [
  { id: 1, role: 'super_admin', label: 'Super Admin (Full Edit)', name: 'Super Admin' },
  { id: 20, role: 'accountant', label: 'Accountant (Finance View Only)', name: 'Accountant' },
];

export function buildInitialSettingValues(): Record<string, SettingPrimitive> {
  const values: Record<string, SettingPrimitive> = {};
  for (const def of SETTINGS_DEFINITIONS) {
    values[def.key] = def.default_value;
  }
  return values;
}

export function buildInitialTemplates(): NotificationTemplateItem[] {
  return NOTIFICATION_TEMPLATE_SEEDS.map((t) => ({ ...t, variables: [...t.variables] }));
}

export const INITIAL_SETTINGS_HISTORY: SettingsHistoryItem[] = [];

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
