import { create } from 'zustand';
import { ApiClientError } from '@/lib/api-client';
import { buildersApi } from '../api/builders-api';
import {
  ACTIVE_CITIES_LIST,
  INITIAL_BUILDERS,
  INITIAL_BUILDER_AUDIT_LOGS,
  isValidGSTIN,
  isValidPAN,
} from '../data/mock-builders-data';
import type {
  BuilderAuditLog,
  BuilderDeleteBlockDetails,
  BuilderRecord,
  BuilderStatus,
  BuilderType,
} from '../types';

export interface BuilderMutationResult {
  ok: boolean;
  error?: string;
  createdId?: number;
  projectsArchived?: number;
  sessionsRevoked?: number;
  deleteBlocked?: BuilderDeleteBlockDetails;
}

interface BuildersStoreState {
  builders: BuilderRecord[];
  auditLogs: BuilderAuditLog[];
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;
  isUnauthorized: boolean;

  // Live API-backed methods (persist in PostgreSQL)
  loadBuilders: (force?: boolean) => Promise<void>;
  createBuilderAsync: (input: {
    name: string;
    type: BuilderType;
    gstin: string;
    pan: string;
    rera_number: string;
    authorized_contact: string;
    contact_mobile: string;
    contact_email: string;
    login_email: string;
    city_ids: number[];
    invite_expiry_hours: number;
  }) => Promise<BuilderMutationResult>;
  updateBuilderAsync: (
    builderId: number,
    input: {
      name: string;
      type: BuilderType;
      gstin: string;
      pan: string;
      rera_number: string;
      authorized_contact: string;
      contact_mobile: string;
      contact_email: string;
      login_email: string;
    },
  ) => Promise<BuilderMutationResult>;
  changeStatusAsync: (
    builderId: number,
    nextStatus: Extract<BuilderStatus, 'active' | 'inactive' | 'suspended' | 'deactivated'>,
  ) => Promise<BuilderMutationResult>;
  softDeleteAsync: (builderId: number) => Promise<BuilderMutationResult>;
  restoreAsync: (builderId: number) => Promise<BuilderMutationResult>;
  addCitiesAsync: (builderId: number, cityIds: number[]) => Promise<BuilderMutationResult>;
  removeCityAsync: (builderId: number, cityId: number) => Promise<BuilderMutationResult>;
  uploadAgreementAsync: (builderId: number, fileName: string) => Promise<BuilderMutationResult>;
  removeAgreementAsync: (builderId: number) => Promise<BuilderMutationResult>;
  resendInviteAsync: (builderId: number) => Promise<BuilderMutationResult>;
  forceLogoutAsync: (builderId: number) => Promise<BuilderMutationResult>;

  createBuilder: (input: {
    name: string;
    type: BuilderType;
    gstin: string;
    pan: string;
    rera_number: string;
    authorized_contact: string;
    contact_mobile: string;
    contact_email: string;
    login_email: string;
    city_ids: number[];
    invite_expiry_hours: number;
  }) => BuilderMutationResult;
  updateBuilder: (
    builderId: number,
    input: {
      name: string;
      type: BuilderType;
      gstin: string;
      pan: string;
      rera_number: string;
      authorized_contact: string;
      contact_mobile: string;
      contact_email: string;
      login_email: string;
    },
  ) => BuilderMutationResult;
  changeStatus: (
    builderId: number,
    nextStatus: Extract<BuilderStatus, 'active' | 'inactive' | 'suspended' | 'deactivated'>,
  ) => BuilderMutationResult;
  softDelete: (builderId: number) => BuilderMutationResult;
  restore: (builderId: number) => BuilderMutationResult;
  addCities: (builderId: number, cityIds: number[]) => BuilderMutationResult;
  removeCity: (builderId: number, cityId: number) => BuilderMutationResult;
  uploadAgreement: (builderId: number, fileName: string) => BuilderMutationResult;
  removeAgreement: (builderId: number) => BuilderMutationResult;
  resendInvite: (builderId: number) => BuilderMutationResult;
  forceLogout: (builderId: number) => BuilderMutationResult;
  resetDemoData: () => void;
}

function nowIso(): string {
  return new Date().toISOString();
}

function getApiError(err: unknown): { message: string; isUnauthorized: boolean } {
  if (err instanceof ApiClientError) {
    return {
      message: err.status === 401 ? 'Please sign in as Super Admin to manage builders.' : err.message,
      isUnauthorized: err.status === 401,
    };
  }
  return { message: err instanceof Error ? err.message : 'Request failed.', isUnauthorized: false };
}

export const useBuildersStore = create<BuildersStoreState>((set, get) => ({
  builders: INITIAL_BUILDERS,
  auditLogs: INITIAL_BUILDER_AUDIT_LOGS,
  isLoading: false,
  hasLoaded: false,
  error: null,
  isUnauthorized: false,

  loadBuilders: async (force = false) => {
    const state = get();
    if (state.isLoading) return;
    if (!force && state.hasLoaded && !state.error) return;
    set({ isLoading: true, error: null, isUnauthorized: false });
    try {
      const data = await buildersApi.list();
      set({
        builders: data.builders,
        auditLogs: data.audit_logs,
        isLoading: false,
        hasLoaded: true,
        error: null,
        isUnauthorized: false,
      });
    } catch (err) {
      const parsed = getApiError(err);
      set({ isLoading: false, hasLoaded: false, error: parsed.message, isUnauthorized: parsed.isUnauthorized });
    }
  },

  createBuilderAsync: async (input) => {
    try {
      const created = await buildersApi.create(input);
      await get().loadBuilders(true);
      return { ok: true, createdId: created.id };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  updateBuilderAsync: async (builderId, input) => {
    try {
      await buildersApi.update(builderId, input);
      await get().loadBuilders(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  changeStatusAsync: async (builderId, nextStatus) => {
    try {
      const res = await buildersApi.changeStatus(builderId, nextStatus);
      await get().loadBuilders(true);
      return { ok: true, projectsArchived: res.projects_archived };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  softDeleteAsync: async (builderId) => {
    try {
      await buildersApi.softDelete(builderId);
      await get().loadBuilders(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  restoreAsync: async (builderId) => {
    try {
      await buildersApi.restore(builderId);
      await get().loadBuilders(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  addCitiesAsync: async (builderId, cityIds) => {
    try {
      await buildersApi.addCities(builderId, cityIds);
      await get().loadBuilders(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  removeCityAsync: async (builderId, cityId) => {
    try {
      await buildersApi.removeCity(builderId, cityId);
      await get().loadBuilders(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  uploadAgreementAsync: async (builderId, fileName) => {
    try {
      await buildersApi.uploadAgreement(builderId, fileName);
      await get().loadBuilders(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  removeAgreementAsync: async (builderId) => {
    try {
      await buildersApi.removeAgreement(builderId);
      await get().loadBuilders(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  resendInviteAsync: async (builderId) => {
    try {
      await buildersApi.resendInvite(builderId);
      await get().loadBuilders(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  forceLogoutAsync: async (builderId) => {
    try {
      const res = await buildersApi.forceLogout(builderId);
      await get().loadBuilders(true);
      return { ok: true, sessionsRevoked: res.sessions_revoked };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  createBuilder: (input) => {
    const name = input.name.trim();
    const gstin = input.gstin.trim().toUpperCase();
    const pan = input.pan.trim().toUpperCase();
    const loginEmail = input.login_email.trim().toLowerCase();
    const contactEmail = input.contact_email.trim().toLowerCase();
    const mobile = input.contact_mobile.trim();

    if (name.length < 2) return { ok: false, error: 'Builder name must be at least 2 characters.' };
    if (!isValidGSTIN(gstin)) return { ok: false, error: 'Invalid GSTIN format (15 characters).' };
    if (!isValidPAN(pan)) return { ok: false, error: 'Invalid PAN format (e.g., AAACA1234A).' };
    if (!input.authorized_contact.trim()) {
      return { ok: false, error: 'Authorized contact name is required.' };
    }
    if (!/^\d{10}$/.test(mobile)) {
      return { ok: false, error: 'Contact mobile must be exactly 10 digits.' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      return { ok: false, error: 'Invalid contact email.' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail)) {
      return { ok: false, error: 'Invalid login email.' };
    }

    const { builders, auditLogs } = get();
    if (builders.some((b) => b.status !== 'deleted' && b.login_email.toLowerCase() === loginEmail)) {
      return { ok: false, error: 'A builder with this login email already exists.' };
    }

    const nextId = builders.reduce((max, b) => Math.max(max, b.id), 0) + 1;
    const timestamp = nowIso();
    const expiryHours = Math.min(168, Math.max(24, input.invite_expiry_hours || 48));
    const expiresAt = new Date(Date.now() + expiryHours * 3600 * 1000).toISOString();

    const cities = input.city_ids
      .map((cid) => ACTIVE_CITIES_LIST.find((c) => c.id === cid))
      .filter((c): c is { id: number; name: string; state_code: string } => Boolean(c))
      .map((c) => ({ ...c, status: 'active' as const, published_projects: 0 }));

    const newBuilder: BuilderRecord = {
      id: nextId,
      builder_code: `BLD${String(nextId).padStart(4, '0')}`,
      name,
      type: input.type,
      gstin,
      pan,
      rera_number: input.rera_number.trim(),
      authorized_contact: input.authorized_contact.trim(),
      contact_mobile: mobile,
      contact_email: contactEmail,
      login_email: loginEmail,
      agreement_document_name: null,
      agreement_signed_at: null,
      cities,
      projects: [],
      active_bookings_count: 0,
      status: 'pending_setup',
      twofa_enabled: false,
      email_verified_at: null,
      last_login_at: null,
      last_login_ip: null,
      onboarded_by: 'Super Admin',
      created_at: timestamp,
      updated_at: timestamp,
      deleted_at: null,
      invite_status: {
        sent_at: timestamp,
        expires_at: expiresAt,
        completed_at: null,
        resends: 0,
        invite_token: `builder-invite-${nextId}-${Date.now()}`,
      },
      active_sessions: [],
    };

    const newLogs: BuilderAuditLog[] = [
      {
        id: `bld-log-${Date.now()}-2`,
        builder_id: nextId,
        action: 'invite_sent',
        summary: `Invite sent to ${loginEmail} (expires in ${expiryHours}h)`,
        actor: 'Super Admin',
        timestamp,
      },
      {
        id: `bld-log-${Date.now()}-1`,
        builder_id: nextId,
        action: 'create',
        summary: `Builder onboarded: ${name} (${input.type})`,
        actor: 'Super Admin',
        timestamp,
      },
    ];

    set({
      builders: [newBuilder, ...builders],
      auditLogs: [...newLogs, ...auditLogs],
    });

    return { ok: true, createdId: nextId };
  },

  updateBuilder: (builderId, input) => {
    const gstin = input.gstin.trim().toUpperCase();
    const pan = input.pan.trim().toUpperCase();
    const loginEmail = input.login_email.trim().toLowerCase();

    if (input.name.trim().length < 2) {
      return { ok: false, error: 'Builder name must be at least 2 characters.' };
    }
    if (!isValidGSTIN(gstin)) return { ok: false, error: 'Invalid GSTIN format.' };
    if (!isValidPAN(pan)) return { ok: false, error: 'Invalid PAN format.' };
    if (!/^\d{10}$/.test(input.contact_mobile.trim())) {
      return { ok: false, error: 'Contact mobile must be 10 digits.' };
    }

    const { builders, auditLogs } = get();
    if (
      builders.some(
        (b) => b.id !== builderId && b.status !== 'deleted' && b.login_email.toLowerCase() === loginEmail,
      )
    ) {
      return { ok: false, error: 'Another builder already uses this login email.' };
    }

    const timestamp = nowIso();
    set({
      builders: builders.map((b) =>
        b.id === builderId
          ? {
              ...b,
              name: input.name.trim(),
              type: input.type,
              gstin,
              pan,
              rera_number: input.rera_number.trim(),
              authorized_contact: input.authorized_contact.trim(),
              contact_mobile: input.contact_mobile.trim(),
              contact_email: input.contact_email.trim().toLowerCase(),
              login_email: loginEmail,
              updated_at: timestamp,
            }
          : b,
      ),
      auditLogs: [
        {
          id: `bld-log-${Date.now()}`,
          builder_id: builderId,
          action: 'update',
          summary: `Builder details updated (${input.name.trim()})`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  changeStatus: (builderId, nextStatus) => {
    const { builders, auditLogs } = get();
    const target = builders.find((b) => b.id === builderId);
    if (!target) return { ok: false, error: 'Builder not found.' };

    const isDeactivating =
      nextStatus === 'deactivated' || nextStatus === 'inactive' || nextStatus === 'suspended';
    const projectsArchived = isDeactivating
      ? target.projects.filter((p) => p.status === 'published').length
      : 0;
    const sessionsRevoked = isDeactivating ? target.active_sessions.length : 0;
    const timestamp = nowIso();

    set({
      builders: builders.map((b) =>
        b.id === builderId
          ? {
              ...b,
              status: nextStatus,
              projects: isDeactivating
                ? b.projects.map((p) => (p.status === 'published' ? { ...p, status: 'archived' } : p))
                : b.projects,
              cities: isDeactivating
                ? b.cities.map((c) => ({ ...c, published_projects: 0 }))
                : b.cities,
              active_sessions: isDeactivating ? [] : b.active_sessions,
              updated_at: timestamp,
            }
          : b,
      ),
      auditLogs: [
        {
          id: `bld-log-${Date.now()}`,
          builder_id: builderId,
          action: 'status_change',
          summary: `Status changed: ${target.status} → ${nextStatus}${projectsArchived > 0 ? ` (${projectsArchived} project(s) auto-archived)` : ''}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });

    return { ok: true, projectsArchived, sessionsRevoked };
  },

  softDelete: (builderId) => {
    const { builders, auditLogs } = get();
    const target = builders.find((b) => b.id === builderId);
    if (!target) return { ok: false, error: 'Builder not found.' };

    const publishedCount = target.projects.filter((p) => p.status === 'published').length;
    const activeBookings = target.active_bookings_count;
    if (publishedCount > 0 || activeBookings > 0) {
      return {
        ok: false,
        error: 'Cannot delete builder with published projects or active bookings.',
        deleteBlocked: {
          reason:
            publishedCount > 0 && activeBookings > 0
              ? 'both'
              : publishedCount > 0
                ? 'published_projects_exist'
                : 'active_bookings_exist',
          published_projects_count: publishedCount,
          active_bookings_count: activeBookings,
        },
      };
    }

    const sessionsRevoked = target.active_sessions.length;
    const timestamp = nowIso();
    set({
      builders: builders.map((b) =>
        b.id === builderId
          ? { ...b, status: 'deleted', deleted_at: timestamp, active_sessions: [], updated_at: timestamp }
          : b,
      ),
      auditLogs: [
        {
          id: `bld-log-${Date.now()}`,
          builder_id: builderId,
          action: 'delete',
          summary: `Builder soft-deleted (${target.name})`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true, sessionsRevoked };
  },

  restore: (builderId) => {
    const { builders, auditLogs } = get();
    const target = builders.find((b) => b.id === builderId);
    if (!target || target.status !== 'deleted') return { ok: false, error: 'Deleted builder not found.' };
    const timestamp = nowIso();
    set({
      builders: builders.map((b) =>
        b.id === builderId ? { ...b, status: 'deactivated', deleted_at: null, updated_at: timestamp } : b,
      ),
      auditLogs: [
        {
          id: `bld-log-${Date.now()}`,
          builder_id: builderId,
          action: 'restore',
          summary: 'Builder restored as deactivated',
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  addCities: (builderId, cityIds) => {
    const { builders, auditLogs } = get();
    const target = builders.find((b) => b.id === builderId);
    if (!target) return { ok: false, error: 'Builder not found.' };

    const existingIds = new Set(target.cities.map((c) => c.id));
    const toAdd = cityIds
      .filter((cid) => !existingIds.has(cid))
      .map((cid) => ACTIVE_CITIES_LIST.find((c) => c.id === cid))
      .filter((c): c is { id: number; name: string; state_code: string } => Boolean(c))
      .map((c) => ({ ...c, status: 'active' as const, published_projects: 0 }));

    if (toAdd.length === 0) return { ok: true };

    const timestamp = nowIso();
    set({
      builders: builders.map((b) =>
        b.id === builderId
          ? { ...b, cities: [...b.cities, ...toAdd], updated_at: timestamp }
          : b,
      ),
      auditLogs: [
        {
          id: `bld-log-${Date.now()}`,
          builder_id: builderId,
          action: 'city_added',
          summary: `Added cities: ${toAdd.map((c) => c.name).join(', ')}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  removeCity: (builderId, cityId) => {
    const { builders, auditLogs } = get();
    const target = builders.find((b) => b.id === builderId);
    if (!target) return { ok: false, error: 'Builder not found.' };
    const mapping = target.cities.find((c) => c.id === cityId);
    if (!mapping) return { ok: false, error: 'City mapping not found.' };

    if (mapping.published_projects > 0) {
      return {
        ok: false,
        error: `Cannot remove ${mapping.name}: builder has ${mapping.published_projects} published project(s) in this city.`,
      };
    }

    const timestamp = nowIso();
    set({
      builders: builders.map((b) =>
        b.id === builderId
          ? { ...b, cities: b.cities.filter((c) => c.id !== cityId), updated_at: timestamp }
          : b,
      ),
      auditLogs: [
        {
          id: `bld-log-${Date.now()}`,
          builder_id: builderId,
          action: 'city_removed',
          summary: `Removed city mapping: ${mapping.name}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  uploadAgreement: (builderId, fileName) => {
    const timestamp = nowIso();
    const { builders, auditLogs } = get();
    set({
      builders: builders.map((b) =>
        b.id === builderId
          ? { ...b, agreement_document_name: fileName, agreement_signed_at: timestamp, updated_at: timestamp }
          : b,
      ),
      auditLogs: [
        {
          id: `bld-log-${Date.now()}`,
          builder_id: builderId,
          action: 'agreement_uploaded',
          summary: `Agreement uploaded: ${fileName}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  removeAgreement: (builderId) => {
    const timestamp = nowIso();
    const { builders, auditLogs } = get();
    const target = builders.find((b) => b.id === builderId);
    set({
      builders: builders.map((b) =>
        b.id === builderId
          ? { ...b, agreement_document_name: null, agreement_signed_at: null, updated_at: timestamp }
          : b,
      ),
      auditLogs: [
        {
          id: `bld-log-${Date.now()}`,
          builder_id: builderId,
          action: 'agreement_removed',
          summary: `Agreement removed: ${target?.agreement_document_name ?? 'document'}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  resendInvite: (builderId) => {
    const { builders, auditLogs } = get();
    const target = builders.find((b) => b.id === builderId);
    if (!target) return { ok: false, error: 'Builder not found.' };
    if (target.status !== 'pending_setup') {
      return { ok: false, error: 'Invite can only be resent for pending_setup builders.' };
    }
    const timestamp = nowIso();
    const expiresAt = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
    set({
      builders: builders.map((b) =>
        b.id === builderId
          ? {
              ...b,
              invite_status: {
                ...b.invite_status,
                sent_at: timestamp,
                expires_at: expiresAt,
                resends: b.invite_status.resends + 1,
                invite_token: `builder-invite-${builderId}-${Date.now()}`,
              },
              updated_at: timestamp,
            }
          : b,
      ),
      auditLogs: [
        {
          id: `bld-log-${Date.now()}`,
          builder_id: builderId,
          action: 'invite_resent',
          summary: `Invite resent to ${target.login_email}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  forceLogout: (builderId) => {
    const { builders, auditLogs } = get();
    const target = builders.find((b) => b.id === builderId);
    if (!target) return { ok: false, error: 'Builder not found.' };
    const count = target.active_sessions.length;
    const timestamp = nowIso();
    set({
      builders: builders.map((b) =>
        b.id === builderId ? { ...b, active_sessions: [], updated_at: timestamp } : b,
      ),
      auditLogs: [
        {
          id: `bld-log-${Date.now()}`,
          builder_id: builderId,
          action: 'force_logout',
          summary: `Force logout: ${count} session(s) revoked`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true, sessionsRevoked: count };
  },

  resetDemoData: () => {
    set({
      builders: INITIAL_BUILDERS,
      auditLogs: INITIAL_BUILDER_AUDIT_LOGS,
    });
  },
}));
