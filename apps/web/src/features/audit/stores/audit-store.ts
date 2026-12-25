import { create } from 'zustand';
import { maskSensitiveData } from '@real-estate/shared';
import { ApiClientError } from '@/lib/api-client';
import { auditApi } from '../api/audit-api';
import {
  AUDIT_ROLE_PERSONAS,
  INITIAL_AUDIT_LOGS,
  INITIAL_LOGIN_HISTORY,
} from '../data/mock-audit-data';
import type { AuditLogItem, AuditRolePersona, LoginHistoryItem } from '../types';

interface AuditStoreState {
  activePersona: AuditRolePersona;
  auditLogs: AuditLogItem[];
  loginHistory: LoginHistoryItem[];
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;
  isUnauthorized: boolean;

  loadAudit: (force?: boolean) => Promise<void>;
  recordExportAuditAsync: (
    entityType: 'audit_log' | 'login_history',
    fileName: string,
    rowCount: number,
  ) => Promise<{ ok: boolean; error?: string }>;
  setActivePersona: (role: AuditRolePersona['role']) => void;
  recordExportAudit: (entityType: 'audit_log' | 'login_history', fileName: string, rowCount: number) => void;
  resetDemoData: () => void;
}

export const useAuditStore = create<AuditStoreState>((set, get) => ({
  activePersona: AUDIT_ROLE_PERSONAS[0]!,
  auditLogs: INITIAL_AUDIT_LOGS,
  loginHistory: INITIAL_LOGIN_HISTORY,
  isLoading: false,
  hasLoaded: false,
  error: null,
  isUnauthorized: false,

  loadAudit: async (force = false) => {
    const s = get();
    if (!force && (s.isLoading || (s.hasLoaded && !s.error))) return;
    set({ isLoading: true, error: null, isUnauthorized: false });
    try {
      const data = await auditApi.list();
      set({
        auditLogs: data.audit_logs,
        loginHistory: data.login_history,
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
          ? 'Please sign in as Super Admin to view audit logs.'
          : err instanceof Error
            ? err.message
            : 'Failed to load audit logs.',
      });
    }
  },

  setActivePersona: (role) => {
    const found = AUDIT_ROLE_PERSONAS.find((p) => p.role === role);
    if (found) set({ activePersona: found });
  },

  recordExportAuditAsync: async (entityType, fileName, rowCount) => {
    try {
      await auditApi.recordExport({ entity_type: entityType, file_name: fileName, row_count: rowCount });
      await get().loadAudit(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to log export.' };
    }
  },

  recordExportAudit: (entityType, fileName, rowCount) => {
    const { auditLogs, activePersona } = get();
    const nextId = auditLogs.reduce((m, r) => Math.max(m, r.id), 5000) + 1;
    set({
      auditLogs: [
        {
          id: nextId,
          user_type: 'user',
          user_id: activePersona.id,
          user_name: activePersona.name,
          user_role: activePersona.role.replace(/_/g, ' '),
          user_email: null,
          entity_type: entityType,
          entity_id: 0,
          entity_label: fileName,
          city_id: activePersona.city_id,
          action: 'export',
          old_value: null,
          new_value: maskSensitiveData({ file_name: fileName, row_count: rowCount, format: 'excel' }) as Record<string, unknown>,
          ip_address: '103.21.44.1',
          user_agent: 'Browser',
          impersonator_id: null,
          impersonator_name: null,
          created_at: new Date().toISOString(),
        },
        ...auditLogs,
      ],
    });
  },

  resetDemoData: () =>
    set({
      activePersona: AUDIT_ROLE_PERSONAS[0]!,
      auditLogs: INITIAL_AUDIT_LOGS,
      loginHistory: INITIAL_LOGIN_HISTORY,
    }),
}));
