import { create } from 'zustand';
import {
  ENCRYPTED_PLACEHOLDER,
  NOTIFICATION_TEMPLATE_SEEDS,
  canEditSettings,
  getSettingDefinition,
  isPasswordPolicyWeakened,
  renderNotificationTemplate,
  sanitizeSettingsForExport,
  type SettingPrimitive,
} from '@real-estate/shared';
import { ApiClientError } from '@/lib/api-client';
import { settingsApi } from '../api/settings-api';
import {
  INITIAL_SETTINGS_HISTORY,
  SETTINGS_PERSONAS,
  buildInitialSettingValues,
  buildInitialTemplates,
} from '../data/mock-settings-data';
import type {
  IntegrationTestState,
  NotificationTemplateItem,
  SettingsHistoryItem,
  SettingsPersona,
} from '../types';

export interface SettingsMutationResult {
  ok: boolean;
  error?: string;
  needsConfirmation?: boolean;
  criticalKeys?: string[];
  weakenedPassword?: boolean;
}

interface SettingsStoreState {
  activePersona: SettingsPersona;
  values: Record<string, SettingPrimitive>;
  templates: NotificationTemplateItem[];
  history: SettingsHistoryItem[];
  testStatus: IntegrationTestState;
  lastUpdatedAt: string;
  lastUpdatedBy: string;
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;
  isUnauthorized: boolean;

  loadSettings: (force?: boolean) => Promise<void>;
  saveCategoryAsync: (
    category: string,
    updates: Record<string, SettingPrimitive>,
    confirmed: boolean,
  ) => Promise<SettingsMutationResult>;
  resetSettingAsync: (key: string) => Promise<SettingsMutationResult>;
  updateTemplateAsync: (
    id: number,
    patch: { subject: string | null; body: string; is_active: boolean },
  ) => Promise<SettingsMutationResult>;
  resetTemplateAsync: (id: number) => Promise<SettingsMutationResult>;

  setActivePersona: (role: SettingsPersona['role']) => void;
  saveCategory: (
    updates: Record<string, SettingPrimitive>,
    confirmed: boolean,
  ) => SettingsMutationResult;
  resetSetting: (key: string) => SettingsMutationResult;
  updateTemplate: (
    id: number,
    patch: { subject: string | null; body: string; is_active: boolean },
  ) => SettingsMutationResult;
  resetTemplate: (id: number) => SettingsMutationResult;
  testConnection: (provider: 'email' | 'sms', target: string) => SettingsMutationResult;
  exportJson: () => string;
  resetDemoData: () => void;
}

export const useSettingsStore = create<SettingsStoreState>((set, get) => ({
  activePersona: SETTINGS_PERSONAS[0]!,
  values: buildInitialSettingValues(),
  templates: buildInitialTemplates(),
  history: INITIAL_SETTINGS_HISTORY,
  testStatus: { email: null, sms: null },
  lastUpdatedAt: '2026-12-20T10:00:00Z',
  lastUpdatedBy: 'Super Admin',
  isLoading: false,
  hasLoaded: false,
  error: null,
  isUnauthorized: false,

  loadSettings: async (force = false) => {
    const s = get();
    if (!force && (s.isLoading || (s.hasLoaded && !s.error))) return;
    set({ isLoading: true, error: null, isUnauthorized: false });
    try {
      const data = await settingsApi.getState();
      set({
        values: data.values,
        templates: data.templates,
        history: data.history,
        lastUpdatedAt: data.last_updated_at,
        lastUpdatedBy: data.last_updated_by,
        isLoading: false,
        hasLoaded: true,
        error: null,
        isUnauthorized: false,
      });
    } catch (err) {
      const isUnauthorized = err instanceof ApiClientError && err.status === 401;
      set({
        isLoading: false,
        hasLoaded: false,
        isUnauthorized,
        error: isUnauthorized
          ? 'Please sign in as Super Admin to manage settings.'
          : err instanceof Error
            ? err.message
            : 'Failed to load settings.',
      });
    }
  },

  saveCategoryAsync: async (category, updates, confirmed) => {
    try {
      const data = await settingsApi.saveCategory({ category, updates, confirmed });
      set({
        values: data.values,
        templates: data.templates,
        history: data.history,
        lastUpdatedAt: data.last_updated_at,
        lastUpdatedBy: data.last_updated_by,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to save settings.' };
    }
  },

  resetSettingAsync: async (key) => {
    try {
      const data = await settingsApi.resetSetting(key);
      set({
        values: data.values,
        templates: data.templates,
        history: data.history,
        lastUpdatedAt: data.last_updated_at,
        lastUpdatedBy: data.last_updated_by,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to reset setting.' };
    }
  },

  updateTemplateAsync: async (id, patch) => {
    try {
      const data = await settingsApi.updateTemplate(id, patch);
      set({
        values: data.values,
        templates: data.templates,
        history: data.history,
        lastUpdatedAt: data.last_updated_at,
        lastUpdatedBy: data.last_updated_by,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to update template.' };
    }
  },

  resetTemplateAsync: async (id) => {
    try {
      const data = await settingsApi.resetTemplate(id);
      set({
        values: data.values,
        templates: data.templates,
        history: data.history,
        lastUpdatedAt: data.last_updated_at,
        lastUpdatedBy: data.last_updated_by,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to reset template.' };
    }
  },

  setActivePersona: (role) => {
    const found = SETTINGS_PERSONAS.find((p) => p.role === role);
    if (found) set({ activePersona: found });
  },

  saveCategory: (updates, confirmed) => {
    const state = get();
    if (!canEditSettings({ role: state.activePersona.role })) {
      return { ok: false, error: 'Only Super Admin can modify settings.' };
    }

    const keys = Object.keys(updates);
    if (keys.length === 0) return { ok: true };

    const changedKeys = keys.filter((k) => {
      const def = getSettingDefinition(k);
      if (!def) return false;
      const incoming = updates[k];
      if (def.is_encrypted && incoming === ENCRYPTED_PLACEHOLDER) return false;
      return JSON.stringify(state.values[k]) !== JSON.stringify(incoming);
    });
    if (changedKeys.length === 0) return { ok: true };

    for (const k of changedKeys) {
      const def = getSettingDefinition(k)!;
      const v = updates[k];
      if (typeof v === 'number' && def.min !== undefined && v < def.min) {
        return { ok: false, error: `${def.label} must be >= ${def.min}.` };
      }
      if (typeof v === 'number' && def.max !== undefined && v > def.max) {
        return { ok: false, error: `${def.label} must be <= ${def.max}.` };
      }
    }

    const criticalKeys = changedKeys.filter((k) => getSettingDefinition(k)?.is_critical);
    const weakenedPassword = isPasswordPolicyWeakened(state.values, updates);
    if ((criticalKeys.length > 0 || weakenedPassword) && !confirmed) {
      return {
        ok: false,
        needsConfirmation: true,
        criticalKeys,
        weakenedPassword,
        error: 'Confirmation required for critical settings.',
      };
    }

    const nowIso = new Date().toISOString();
    const nextValues = { ...state.values };
    let nextHistId = state.history.reduce((m, h) => Math.max(m, h.id), 0) + 1;
    const newHist: SettingsHistoryItem[] = [];

    for (const k of changedKeys) {
      const def = getSettingDefinition(k)!;
      const oldVal = state.values[k] ?? null;
      const nextVal = updates[k] ?? null;
      nextValues[k] = def.is_encrypted && nextVal ? ENCRYPTED_PLACEHOLDER : nextVal;
      newHist.push({
        id: nextHistId++,
        setting_key: k,
        category: def.category,
        old_value: def.is_encrypted && oldVal ? ENCRYPTED_PLACEHOLDER : oldVal,
        new_value: def.is_encrypted && nextVal ? ENCRYPTED_PLACEHOLDER : nextVal,
        changed_by: state.activePersona.name,
        ip_address: '103.21.44.1',
        created_at: nowIso,
      });
    }

    set({
      values: nextValues,
      history: [...newHist.reverse(), ...state.history],
      lastUpdatedAt: nowIso,
      lastUpdatedBy: state.activePersona.name,
    });
    return { ok: true };
  },

  resetSetting: (key) => {
    const state = get();
    if (!canEditSettings({ role: state.activePersona.role })) {
      return { ok: false, error: 'Only Super Admin can reset settings.' };
    }
    const def = getSettingDefinition(key);
    if (!def) return { ok: false, error: 'Setting not found.' };
    const nowIso = new Date().toISOString();
    const nextHistId = state.history.reduce((m, h) => Math.max(m, h.id), 0) + 1;
    set({
      values: { ...state.values, [key]: def.default_value },
      history: [
        {
          id: nextHistId,
          setting_key: key,
          category: def.category,
          old_value: state.values[key] ?? null,
          new_value: def.default_value,
          changed_by: state.activePersona.name,
          ip_address: '103.21.44.1',
          created_at: nowIso,
        },
        ...state.history,
      ],
      lastUpdatedAt: nowIso,
      lastUpdatedBy: state.activePersona.name,
    });
    return { ok: true };
  },

  updateTemplate: (id, patch) => {
    const state = get();
    if (!canEditSettings({ role: state.activePersona.role })) {
      return { ok: false, error: 'Only Super Admin can edit templates.' };
    }
    const target = state.templates.find((t) => t.id === id);
    if (!target) return { ok: false, error: 'Template not found.' };
    if (target.is_system) {
      return { ok: false, error: 'System OTP templates are locked and read-only.' };
    }
    const check = renderNotificationTemplate({
      subject: patch.subject,
      body: patch.body,
      allowed_variables: target.variables,
      sample_data: {},
    });
    if (check.invalid_variables.length > 0) {
      return {
        ok: false,
        error: `Invalid variable(s): ${check.invalid_variables.join(', ')}`,
      };
    }

    set({
      templates: state.templates.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      lastUpdatedAt: new Date().toISOString(),
    });
    return { ok: true };
  },

  resetTemplate: (id) => {
    const state = get();
    const target = state.templates.find((t) => t.id === id);
    if (!target || target.is_system) {
      return { ok: false, error: 'System templates cannot be reset.' };
    }
    const seed = NOTIFICATION_TEMPLATE_SEEDS.find((s) => s.code === target.code);
    if (!seed) return { ok: false, error: 'Default seed not found.' };
    set({
      templates: state.templates.map((t) =>
        t.id === id ? { ...seed, variables: [...seed.variables] } : t,
      ),
    });
    return { ok: true };
  },

  testConnection: (provider, target) => {
    const trimmed = target.trim();
    const nowIso = new Date().toISOString();
    if (!trimmed) {
      const msg =
        provider === 'email' ? 'Recipient email is required.' : 'Recipient mobile is required.';
      set((s) => ({
        testStatus: {
          ...s.testStatus,
          [provider]: { ok: false, message: msg, tested_at: nowIso },
        },
      }));
      return { ok: false, error: msg };
    }

    const activeProvider =
      provider === 'email'
        ? String(get().values['integrations.email_provider'] ?? 'smtp')
        : String(get().values['integrations.sms_provider'] ?? 'msg91');

    const msg = `Connection check simulated via ${activeProvider.toUpperCase()} to ${trimmed}.`;
    set((s) => ({
      testStatus: {
        ...s.testStatus,
        [provider]: { ok: true, message: msg, tested_at: nowIso },
      },
    }));
    return { ok: true };
  },

  exportJson: () => {
    const state = get();
    return JSON.stringify(
      {
        exported_at: new Date().toISOString(),
        exported_by: state.activePersona.name,
        settings: sanitizeSettingsForExport(state.values),
      },
      null,
      2,
    );
  },

  resetDemoData: () =>
    set({
      activePersona: SETTINGS_PERSONAS[0]!,
      values: buildInitialSettingValues(),
      templates: buildInitialTemplates(),
      history: INITIAL_SETTINGS_HISTORY,
      testStatus: { email: null, sms: null },
      lastUpdatedAt: '2026-12-20T10:00:00Z',
      lastUpdatedBy: 'Super Admin',
    }),
}));
