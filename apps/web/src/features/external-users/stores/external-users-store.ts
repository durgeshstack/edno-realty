import { create } from 'zustand';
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

export const useExternalUsersStore = create<ExternalUsersStoreState>((set, get) => ({
  records: INITIAL_EXTERNAL_USERS,
  auditLogs: INITIAL_EXTERNAL_AUDIT_LOGS,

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
