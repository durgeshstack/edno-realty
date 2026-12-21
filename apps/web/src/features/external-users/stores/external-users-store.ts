import { create } from 'zustand';
import { ApiClientError } from '@/lib/api-client';
import { externalUsersApi } from '../api/external-users-api';
import {
  INITIAL_EXTERNAL_AUDIT_LOGS,
  INITIAL_EXTERNAL_USERS,
} from '../data/mock-external-users-data';
import type {
  ExternalUserAuditLog,
  ExternalUserRecord,
  ExternalUserRole,
  ExternalUserStatus,
} from '../types';

export interface ExternalUserMutationResult {
  ok: boolean;
  error?: string;
  createdId?: number;
  sessionsRevoked?: number;
}

interface ExternalUsersStoreState {
  records: ExternalUserRecord[];
  auditLogs: ExternalUserAuditLog[];
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;
  isUnauthorized: boolean;

  // Live API-backed methods (persist in PostgreSQL)
  loadExternalUsers: (force?: boolean) => Promise<void>;
  createExternalUserAsync: (input: {
    first_name: string;
    last_name: string;
    email: string;
    mobile: string;
    role: ExternalUserRole;
    invite_expiry_hours: number;
  }) => Promise<ExternalUserMutationResult>;
  updateExternalUserAsync: (
    userId: number,
    input: { first_name: string; last_name: string; email: string; mobile: string },
  ) => Promise<ExternalUserMutationResult>;
  changeStatusAsync: (
    userId: number,
    nextStatus: Extract<ExternalUserStatus, 'active' | 'inactive' | 'suspended'>,
  ) => Promise<ExternalUserMutationResult>;
  softDeleteAsync: (userId: number) => Promise<ExternalUserMutationResult>;
  restoreAsync: (userId: number) => Promise<ExternalUserMutationResult>;
  resendInviteAsync: (userId: number) => Promise<ExternalUserMutationResult>;
  forceLogoutAsync: (userId: number) => Promise<ExternalUserMutationResult>;

  createExternalUser: (input: {
    first_name: string;
    last_name: string;
    email: string;
    mobile: string;
    role: ExternalUserRole;
    invite_expiry_hours: number;
  }) => ExternalUserMutationResult;
  updateExternalUser: (
    userId: number,
    input: { first_name: string; last_name: string; email: string; mobile: string },
  ) => ExternalUserMutationResult;
  changeStatus: (
    userId: number,
    nextStatus: Extract<ExternalUserStatus, 'active' | 'inactive' | 'suspended'>,
  ) => ExternalUserMutationResult;
  softDelete: (userId: number) => ExternalUserMutationResult;
  restore: (userId: number) => ExternalUserMutationResult;
  resendInvite: (userId: number) => ExternalUserMutationResult;
  forceLogout: (userId: number) => ExternalUserMutationResult;
  resetDemoData: () => void;
}

function nowIso(): string {
  return new Date().toISOString();
}

function getApiError(err: unknown): { message: string; isUnauthorized: boolean } {
  if (err instanceof ApiClientError) {
    return {
      message:
        err.status === 401
          ? 'Please sign in as Super Admin to manage external users.'
          : err.message,
      isUnauthorized: err.status === 401,
    };
  }
  return {
    message: err instanceof Error ? err.message : 'Request failed. Please try again.',
    isUnauthorized: false,
  };
}

export const useExternalUsersStore = create<ExternalUsersStoreState>((set, get) => ({
  records: INITIAL_EXTERNAL_USERS,
  auditLogs: INITIAL_EXTERNAL_AUDIT_LOGS,
  isLoading: false,
  hasLoaded: false,
  error: null,
  isUnauthorized: false,

  loadExternalUsers: async (force = false) => {
    const state = get();
    if (state.isLoading) return;
    if (!force && state.hasLoaded && !state.error) return;
    set({ isLoading: true, error: null, isUnauthorized: false });
    try {
      const data = await externalUsersApi.list();
      set({
        records: data.records,
        auditLogs: data.audit_logs,
        isLoading: false,
        hasLoaded: true,
        error: null,
        isUnauthorized: false,
      });
    } catch (err) {
      const parsed = getApiError(err);
      set({
        isLoading: false,
        hasLoaded: false,
        error: parsed.message,
        isUnauthorized: parsed.isUnauthorized,
      });
    }
  },

  createExternalUserAsync: async (input) => {
    try {
      const created = await externalUsersApi.create(input);
      await get().loadExternalUsers(true);
      return { ok: true, createdId: created.id };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  updateExternalUserAsync: async (userId, input) => {
    try {
      await externalUsersApi.update(userId, input);
      await get().loadExternalUsers(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  changeStatusAsync: async (userId, nextStatus) => {
    try {
      await externalUsersApi.changeStatus(userId, nextStatus);
      await get().loadExternalUsers(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  softDeleteAsync: async (userId) => {
    try {
      await externalUsersApi.softDelete(userId);
      await get().loadExternalUsers(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  restoreAsync: async (userId) => {
    try {
      await externalUsersApi.restore(userId);
      await get().loadExternalUsers(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  resendInviteAsync: async (userId) => {
    try {
      await externalUsersApi.resendInvite(userId);
      await get().loadExternalUsers(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  forceLogoutAsync: async (userId) => {
    try {
      const res = await externalUsersApi.forceLogout(userId);
      await get().loadExternalUsers(true);
      return { ok: true, sessionsRevoked: res.sessions_revoked };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  createExternalUser: ({ first_name, last_name, email, mobile, role, invite_expiry_hours }) => {
    const fName = first_name.trim();
    const lName = last_name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanMobile = mobile.trim();

    if (fName.length < 2) return { ok: false, error: 'First name must be at least 2 characters.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }
    if (!/^\d{10}$/.test(cleanMobile)) {
      return { ok: false, error: 'Mobile number must be exactly 10 digits.' };
    }
    if (role !== 'accountant' && role !== 'marketing') {
      return { ok: false, error: 'Only Accountant and Marketing roles can be created here.' };
    }
    if (invite_expiry_hours < 24 || invite_expiry_hours > 168) {
      return { ok: false, error: 'Invite expiry must be between 24 and 168 hours.' };
    }

    const { records, auditLogs } = get();
    if (records.some((r) => r.status !== 'deleted' && r.email.toLowerCase() === cleanEmail)) {
      return { ok: false, error: 'An active user with this email already exists.' };
    }
    if (records.some((r) => r.status !== 'deleted' && r.mobile === cleanMobile)) {
      return { ok: false, error: 'An active user with this mobile number already exists.' };
    }

    const nextId = records.reduce((max, r) => Math.max(max, r.id), 0) + 1;
    const timestamp = nowIso();
    const expiresAt = new Date(Date.now() + invite_expiry_hours * 3600 * 1000).toISOString();

    const newRecord: ExternalUserRecord = {
      id: nextId,
      employee_code: `EMP${String(nextId).padStart(4, '0')}`,
      first_name: fName,
      last_name: lName,
      email: cleanEmail,
      mobile: cleanMobile,
      role,
      status: 'pending_setup',
      twofa_enabled: false,
      email_verified_at: null,
      last_login_at: null,
      last_login_ip: null,
      created_by: 'Super Admin',
      created_at: timestamp,
      updated_at: timestamp,
      deleted_at: null,
      invite_status: {
        sent_at: timestamp,
        expires_at: expiresAt,
        completed_at: null,
        resends: 0,
        invite_token: `inv-${role}-${nextId}-${Date.now()}`,
      },
      active_sessions: [],
    };

    const twofaNote = role === 'accountant' ? '2FA mandatory' : '2FA optional';
    const newLogs: ExternalUserAuditLog[] = [
      {
        id: `ext-log-${Date.now()}-2`,
        user_id: nextId,
        action: 'invite_sent',
        summary: `Invite sent to ${cleanEmail} (${twofaNote}, expires in ${invite_expiry_hours}h)`,
        actor: 'Super Admin',
        timestamp,
      },
      {
        id: `ext-log-${Date.now()}-1`,
        user_id: nextId,
        action: 'create',
        summary: `External user created: ${fName} ${lName} (${role})`.trim(),
        actor: 'Super Admin',
        timestamp,
      },
    ];

    set({
      records: [newRecord, ...records],
      auditLogs: [...newLogs, ...auditLogs],
    });

    return { ok: true, createdId: nextId };
  },

  updateExternalUser: (userId, { first_name, last_name, email, mobile }) => {
    const fName = first_name.trim();
    const lName = last_name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanMobile = mobile.trim();

    if (fName.length < 2) return { ok: false, error: 'First name must be at least 2 characters.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }
    if (!/^\d{10}$/.test(cleanMobile)) {
      return { ok: false, error: 'Mobile number must be exactly 10 digits.' };
    }

    const { records, auditLogs } = get();
    const target = records.find((r) => r.id === userId);
    if (!target) return { ok: false, error: 'User not found.' };

    if (
      records.some(
        (r) => r.id !== userId && r.status !== 'deleted' && r.email.toLowerCase() === cleanEmail,
      )
    ) {
      return { ok: false, error: 'Another user already uses this email.' };
    }
    if (records.some((r) => r.id !== userId && r.status !== 'deleted' && r.mobile === cleanMobile)) {
      return { ok: false, error: 'Another user already uses this mobile number.' };
    }

    const timestamp = nowIso();
    const newLog: ExternalUserAuditLog = {
      id: `ext-log-${Date.now()}`,
      user_id: userId,
      action: 'update',
      summary: `Profile updated (${fName} ${lName})`.trim(),
      actor: 'Super Admin',
      timestamp,
    };

    set({
      records: records.map((r) =>
        r.id === userId
          ? {
              ...r,
              first_name: fName,
              last_name: lName,
              email: cleanEmail,
              mobile: cleanMobile,
              updated_at: timestamp,
            }
          : r,
      ),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  changeStatus: (userId, nextStatus) => {
    const { records, auditLogs } = get();
    const target = records.find((r) => r.id === userId);
    if (!target) return { ok: false, error: 'User not found.' };

    const shouldRevoke = nextStatus === 'inactive' || nextStatus === 'suspended';
    const sessionsRevoked = shouldRevoke ? target.active_sessions.length : 0;
    const timestamp = nowIso();

    const newLog: ExternalUserAuditLog = {
      id: `ext-log-${Date.now()}`,
      user_id: userId,
      action: 'status_change',
      summary: `Status changed: ${target.status} → ${nextStatus}${shouldRevoke && sessionsRevoked > 0 ? ` (${sessionsRevoked} session(s) revoked)` : ''}`,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      records: records.map((r) =>
        r.id === userId
          ? {
              ...r,
              status: nextStatus,
              active_sessions: shouldRevoke ? [] : r.active_sessions,
              updated_at: timestamp,
            }
          : r,
      ),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true, sessionsRevoked };
  },

  softDelete: (userId) => {
    const { records, auditLogs } = get();
    const target = records.find((r) => r.id === userId);
    if (!target) return { ok: false, error: 'User not found.' };

    const sessionsRevoked = target.active_sessions.length;
    const timestamp = nowIso();

    const newLog: ExternalUserAuditLog = {
      id: `ext-log-${Date.now()}`,
      user_id: userId,
      action: 'delete',
      summary: `User soft-deleted (${target.email}) · ${sessionsRevoked} session(s) revoked`,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      records: records.map((r) =>
        r.id === userId
          ? {
              ...r,
              status: 'deleted',
              deleted_at: timestamp,
              active_sessions: [],
              updated_at: timestamp,
            }
          : r,
      ),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true, sessionsRevoked };
  },

  restore: (userId) => {
    const { records, auditLogs } = get();
    const target = records.find((r) => r.id === userId);
    if (!target || target.status !== 'deleted') return { ok: false, error: 'Deleted user not found.' };

    const timestamp = nowIso();
    const newLog: ExternalUserAuditLog = {
      id: `ext-log-${Date.now()}`,
      user_id: userId,
      action: 'restore',
      summary: 'User restored as inactive',
      actor: 'Super Admin',
      timestamp,
    };

    set({
      records: records.map((r) =>
        r.id === userId
          ? { ...r, status: 'inactive', deleted_at: null, updated_at: timestamp }
          : r,
      ),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  resendInvite: (userId) => {
    const { records, auditLogs } = get();
    const target = records.find((r) => r.id === userId);
    if (!target) return { ok: false, error: 'User not found.' };
    if (target.status !== 'pending_setup') {
      return { ok: false, error: 'Invite can only be resent for pending_setup users.' };
    }

    const timestamp = nowIso();
    const expiresAt = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
    const nextResends = target.invite_status.resends + 1;

    const newLog: ExternalUserAuditLog = {
      id: `ext-log-${Date.now()}`,
      user_id: userId,
      action: 'invite_resent',
      summary: `Invite resent to ${target.email} (resend #${nextResends})`,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      records: records.map((r) =>
        r.id === userId
          ? {
              ...r,
              invite_status: {
                ...r.invite_status,
                sent_at: timestamp,
                expires_at: expiresAt,
                resends: nextResends,
                invite_token: `inv-${r.role}-${userId}-${Date.now()}`,
              },
              updated_at: timestamp,
            }
          : r,
      ),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  forceLogout: (userId) => {
    const { records, auditLogs } = get();
    const target = records.find((r) => r.id === userId);
    if (!target) return { ok: false, error: 'User not found.' };

    const count = target.active_sessions.length;
    const timestamp = nowIso();
    const newLog: ExternalUserAuditLog = {
      id: `ext-log-${Date.now()}`,
      user_id: userId,
      action: 'force_logout',
      summary: `Force logout: ${count} active session(s) revoked`,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      records: records.map((r) =>
        r.id === userId ? { ...r, active_sessions: [], updated_at: timestamp } : r,
      ),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true, sessionsRevoked: count };
  },

  resetDemoData: () => {
    set({
      records: INITIAL_EXTERNAL_USERS,
      auditLogs: INITIAL_EXTERNAL_AUDIT_LOGS,
    });
  },
}));
