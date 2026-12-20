import { create } from 'zustand';
import { maskSensitiveData } from '@real-estate/shared';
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

  setActivePersona: (role: AuditRolePersona['role']) => void;
  recordExportAudit: (entityType: 'audit_log' | 'login_history', fileName: string, rowCount: number) => void;
  resetDemoData: () => void;
}

export const useAuditStore = create<AuditStoreState>((set, get) => ({
  activePersona: AUDIT_ROLE_PERSONAS[0]!,
  auditLogs: INITIAL_AUDIT_LOGS,
  loginHistory: INITIAL_LOGIN_HISTORY,

  setActivePersona: (role) => {
    const found = AUDIT_ROLE_PERSONAS.find((p) => p.role === role);
    if (found) set({ activePersona: found });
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
