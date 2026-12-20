import { create } from 'zustand';
import {
  AVAILABLE_CITIES_CATALOG,
  INITIAL_CITY_ADMIN_AUDIT_LOGS,
  INITIAL_CITY_ADMIN_RECORDS,
} from '../data/mock-city-admins-data';
import type {
  ActiveImpersonation,
  CityAdminAuditLog,
  CityAdminBlockedDetails,
  CityAdminRecord,
  CityAdminStatus,
  ImpersonationMode,
} from '../types';

export interface CityAdminMutationResult {
  ok: boolean;
  error?: string;
  blocked?: CityAdminBlockedDetails;
  createdId?: number;
  cityUnassigned?: boolean;
  sessionsRevoked?: number;
}

interface CityAdminsStoreState {
  records: CityAdminRecord[];
  auditLogs: CityAdminAuditLog[];
  activeImpersonation: ActiveImpersonation | null;

  createCityAdmin: (input: {
    first_name: string;
    last_name: string;
    email: string;
    mobile: string;
    city_id: number | null;
    invite_expiry_hours: number;
  }) => CityAdminMutationResult;

  updateCityAdmin: (
    userId: number,
    input: { first_name: string; last_name: string; email: string; mobile: string },
  ) => CityAdminMutationResult;

  changeStatus: (
    userId: number,
    nextStatus: Extract<CityAdminStatus, 'active' | 'inactive' | 'suspended'>,
    reason?: string,
  ) => CityAdminMutationResult;

  softDelete: (userId: number) => CityAdminMutationResult;
  restore: (userId: number) => CityAdminMutationResult;
  assignCity: (userId: number, cityId: number) => CityAdminMutationResult;
  unassignCity: (userId: number) => CityAdminMutationResult;
  resendInvite: (userId: number) => CityAdminMutationResult;
  forceLogout: (userId: number) => CityAdminMutationResult;
  startImpersonation: (
    userId: number,
    password: string,
    mode: ImpersonationMode,
  ) => CityAdminMutationResult;
  endImpersonation: (reason?: 'manual' | 'expired') => void;
  resetDemoData: () => void;
}

function nowIso(): string {
  return new Date().toISOString();
}

export const useCityAdminsStore = create<CityAdminsStoreState>((set, get) => ({
  records: INITIAL_CITY_ADMIN_RECORDS,
  auditLogs: INITIAL_CITY_ADMIN_AUDIT_LOGS,
  activeImpersonation: null,

  createCityAdmin: ({ first_name, last_name, email, mobile, city_id, invite_expiry_hours }) => {
    const fName = first_name.trim();
    const lName = last_name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanMobile = mobile.trim();

    if (fName.length < 2) {
      return { ok: false, error: 'First name must be at least 2 characters.' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }
    if (!/^\d{10}$/.test(cleanMobile)) {
      return { ok: false, error: 'Mobile number must be exactly 10 digits.' };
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

    let cityRef = null;
    if (city_id !== null) {
      const targetCity = AVAILABLE_CITIES_CATALOG.find((c) => c.id === city_id);
      if (!targetCity) {
        return { ok: false, error: 'Selected city does not exist.' };
      }
      if (records.some((r) => r.status !== 'deleted' && r.city?.id === city_id)) {
        return { ok: false, error: `${targetCity.name} already has a City Admin assigned.` };
      }
      cityRef = targetCity;
    }

    const nextId = records.reduce((max, r) => Math.max(max, r.id), 0) + 1;
    const timestamp = nowIso();
    const expiresAt = new Date(Date.now() + invite_expiry_hours * 3600 * 1000).toISOString();
    const employee_code = `EMP${String(nextId).padStart(4, '0')}`;

    const newRecord: CityAdminRecord = {
      id: nextId,
      employee_code,
      first_name: fName,
      last_name: lName,
      email: cleanEmail,
      mobile: cleanMobile,
      city: cityRef,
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
        invite_token: `inv-${nextId}-${Date.now()}`,
      },
      active_sessions: [],
    };

    const newLogs: CityAdminAuditLog[] = [
      {
        id: `ca-log-${Date.now()}-2`,
        user_id: nextId,
        action: 'invite_sent',
        summary: `Invite email sent to ${cleanEmail} (expires in ${invite_expiry_hours}h)`,
        actor: 'Super Admin',
        timestamp,
      },
      {
        id: `ca-log-${Date.now()}-1`,
        user_id: nextId,
        action: 'create',
        summary: `City Admin created: ${fName} ${lName}`.trim(),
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

  updateCityAdmin: (userId, { first_name, last_name, email, mobile }) => {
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
    if (!target) return { ok: false, error: 'City Admin not found.' };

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
    const newLog: CityAdminAuditLog = {
      id: `ca-log-${Date.now()}`,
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

  changeStatus: (userId, nextStatus, reason) => {
    const { records, auditLogs } = get();
    const target = records.find((r) => r.id === userId);
    if (!target) return { ok: false, error: 'City Admin not found.' };

    let cityUnassigned = false;
    if (
      target.status === 'active' &&
      (nextStatus === 'inactive' || nextStatus === 'suspended') &&
      target.city
    ) {
      const { active_partners, active_builders, active_projects } = target.city;
      if (active_partners > 0 || active_builders > 0 || active_projects > 0) {
        return {
          ok: false,
          error: 'Cannot deactivate: assigned city has active data.',
          blocked: {
            reason: 'active_data_block',
            city_id: target.city.id,
            city_name: target.city.name,
            active_partners,
            active_builders,
            active_projects,
          },
        };
      }
      cityUnassigned = true;
    }

    const timestamp = nowIso();
    const newLog: CityAdminAuditLog = {
      id: `ca-log-${Date.now()}`,
      user_id: userId,
      action: 'status_change',
      summary: `Status changed: ${target.status} → ${nextStatus}${cityUnassigned ? ` (auto-unassigned ${target.city?.name})` : ''}${reason ? ` · ${reason}` : ''}`,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      records: records.map((r) =>
        r.id === userId
          ? {
              ...r,
              status: nextStatus,
              city: cityUnassigned ? null : r.city,
              active_sessions: nextStatus === 'active' ? r.active_sessions : [],
              updated_at: timestamp,
            }
          : r,
      ),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true, cityUnassigned };
  },

  softDelete: (userId) => {
    const { records, auditLogs } = get();
    const target = records.find((r) => r.id === userId);
    if (!target) return { ok: false, error: 'City Admin not found.' };

    if (target.city) {
      return {
        ok: false,
        error: 'Cannot delete: city admin is assigned to a city. Unassign city first.',
        blocked: {
          reason: 'city_assigned',
          city_id: target.city.id,
          city_name: target.city.name,
        },
      };
    }

    const timestamp = nowIso();
    const newLog: CityAdminAuditLog = {
      id: `ca-log-${Date.now()}`,
      user_id: userId,
      action: 'delete',
      summary: `City Admin soft-deleted (${target.email}) · all sessions revoked`,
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

    return { ok: true };
  },

  restore: (userId) => {
    const { records, auditLogs } = get();
    const target = records.find((r) => r.id === userId);
    if (!target || target.status !== 'deleted') {
      return { ok: false, error: 'Deleted City Admin not found.' };
    }

    const timestamp = nowIso();
    const newLog: CityAdminAuditLog = {
      id: `ca-log-${Date.now()}`,
      user_id: userId,
      action: 'restore',
      summary: 'City Admin restored as inactive',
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

  assignCity: (userId, cityId) => {
    const { records, auditLogs } = get();
    const target = records.find((r) => r.id === userId);
    if (!target) return { ok: false, error: 'City Admin not found.' };

    const cityRef = AVAILABLE_CITIES_CATALOG.find((c) => c.id === cityId);
    if (!cityRef) return { ok: false, error: 'City not found.' };

    const takenBy = records.find(
      (r) => r.id !== userId && r.status !== 'deleted' && r.city?.id === cityId,
    );
    if (takenBy) {
      return {
        ok: false,
        error: `${cityRef.name} is already assigned to ${takenBy.first_name} ${takenBy.last_name}.`,
      };
    }

    const timestamp = nowIso();
    const newLog: CityAdminAuditLog = {
      id: `ca-log-${Date.now()}`,
      user_id: userId,
      action: 'assign_admin',
      summary: target.city
        ? `City changed: ${target.city.name} → ${cityRef.name}`
        : `City assigned: ${cityRef.name}`,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      records: records.map((r) =>
        r.id === userId ? { ...r, city: cityRef, updated_at: timestamp } : r,
      ),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  unassignCity: (userId) => {
    const { records, auditLogs } = get();
    const target = records.find((r) => r.id === userId);
    if (!target || !target.city) return { ok: false, error: 'No city assigned.' };

    const timestamp = nowIso();
    const newLog: CityAdminAuditLog = {
      id: `ca-log-${Date.now()}`,
      user_id: userId,
      action: 'unassign_admin',
      summary: `City unassigned: ${target.city.name}`,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      records: records.map((r) =>
        r.id === userId ? { ...r, city: null, updated_at: timestamp } : r,
      ),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  resendInvite: (userId) => {
    const { records, auditLogs } = get();
    const target = records.find((r) => r.id === userId);
    if (!target) return { ok: false, error: 'City Admin not found.' };
    if (target.status !== 'pending_setup') {
      return { ok: false, error: 'Invite can only be resent for pending_setup users.' };
    }

    const timestamp = nowIso();
    const expiresAt = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
    const nextResends = target.invite_status.resends + 1;

    const newLog: CityAdminAuditLog = {
      id: `ca-log-${Date.now()}`,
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
                invite_token: `inv-${userId}-${Date.now()}`,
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
    if (!target) return { ok: false, error: 'City Admin not found.' };

    const count = target.active_sessions.length;
    const timestamp = nowIso();
    const newLog: CityAdminAuditLog = {
      id: `ca-log-${Date.now()}`,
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

  startImpersonation: (userId, password, mode) => {
    if (!password || password.trim().length < 4) {
      return { ok: false, error: 'Please re-enter your Super Admin password.' };
    }
    const { records, auditLogs } = get();
    const target = records.find((r) => r.id === userId);
    if (!target) return { ok: false, error: 'City Admin not found.' };
    if (target.status !== 'active') {
      return { ok: false, error: 'Only active City Admins can be impersonated.' };
    }

    const now = Date.now();
    const expiresAt = now + 30 * 60 * 1000; // 30 min max
    const fullName = `${target.first_name} ${target.last_name}`.trim();

    const newLog: CityAdminAuditLog = {
      id: `ca-log-${now}`,
      user_id: userId,
      action: 'impersonation_start',
      summary: `Impersonation started (${mode === 'read_only' ? 'Read-only' : 'Full access'}) · 30m limit`,
      actor: 'Super Admin',
      impersonator_id: 1,
      impersonated_user_id: userId,
      timestamp: new Date(now).toISOString(),
    };

    set({
      activeImpersonation: {
        session_id: `imp-${now}`,
        target_user_id: userId,
        target_name: fullName,
        target_city_name: target.city?.name ?? null,
        mode,
        started_at: now,
        expires_at: expiresAt,
      },
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  endImpersonation: (reason = 'manual') => {
    const { activeImpersonation, auditLogs } = get();
    if (!activeImpersonation) return;

    const now = Date.now();
    const durationSec = Math.max(0, Math.floor((now - activeImpersonation.started_at) / 1000));

    const newLog: CityAdminAuditLog = {
      id: `ca-log-${now}`,
      user_id: activeImpersonation.target_user_id,
      action: 'impersonation_end',
      summary: `Impersonation ended (${reason}, ${durationSec}s)`,
      actor: 'Super Admin',
      impersonator_id: 1,
      impersonated_user_id: activeImpersonation.target_user_id,
      timestamp: new Date(now).toISOString(),
    };

    set({
      activeImpersonation: null,
      auditLogs: [newLog, ...auditLogs],
    });
  },

  resetDemoData: () => {
    set({
      records: INITIAL_CITY_ADMIN_RECORDS,
      auditLogs: INITIAL_CITY_ADMIN_AUDIT_LOGS,
      activeImpersonation: null,
    });
  },
}));
