import { create } from 'zustand';
import { ApiClientError } from '@/lib/api-client';
import { partnersApi } from '../api/partners-api';
import {
  INITIAL_PARTNERS,
  INITIAL_PARTNER_AUDIT_LOGS,
  INITIAL_PENDING_PARTNERS,
  PARTNER_CITIES_CATALOG,
  generateReferralCode,
  isValidIFSC,
  isValidPAN,
} from '../data/mock-partners-data';
import type {
  PartnerAuditLog,
  PartnerCategory,
  PartnerDeleteBlockDetails,
  PartnerRecord,
  PartnerStatus,
  PendingPartnerRequest,
} from '../types';

export interface PartnerMutationResult {
  ok: boolean;
  error?: string;
  createdId?: number;
  sessionsRevoked?: number;
  deleteBlocked?: PartnerDeleteBlockDetails;
}

interface PartnersStoreState {
  partners: PartnerRecord[];
  pendingRequests: PendingPartnerRequest[];
  auditLogs: PartnerAuditLog[];
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;
  isUnauthorized: boolean;

  // Live API-backed methods (persist in PostgreSQL)
  loadPartners: (force?: boolean) => Promise<void>;
  approvePendingRequestAsync: (
    requestId: number,
    cityIds: number[],
    notes: string,
  ) => Promise<PartnerMutationResult>;
  rejectPendingRequestAsync: (requestId: number, reason: string) => Promise<PartnerMutationResult>;
  directCreatePartnerAsync: (input: {
    category: PartnerCategory;
    name: string;
    email: string;
    mobile: string;
    business_name: string;
    gstin: string;
    business_address: string;
    rera_agent_number: string;
    pan: string;
    bank_account_name: string;
    bank_account_number: string;
    bank_ifsc: string;
    bank_name: string;
    city_ids: number[];
  }) => Promise<PartnerMutationResult>;
  updatePartnerAsync: (
    partnerId: number,
    input: {
      name: string;
      email: string;
      mobile: string;
      business_name: string;
      business_address: string;
    },
  ) => Promise<PartnerMutationResult>;
  changeStatusAsync: (
    partnerId: number,
    nextStatus: Extract<PartnerStatus, 'active' | 'suspended' | 'deactivated'>,
  ) => Promise<PartnerMutationResult>;
  softDeleteAsync: (partnerId: number) => Promise<PartnerMutationResult>;
  restoreAsync: (partnerId: number) => Promise<PartnerMutationResult>;
  addCitiesAsync: (partnerId: number, cityIds: number[]) => Promise<PartnerMutationResult>;
  removeCityAsync: (partnerId: number, cityId: number) => Promise<PartnerMutationResult>;
  resendInviteAsync: (partnerId: number) => Promise<PartnerMutationResult>;
  forceLogoutAsync: (partnerId: number) => Promise<PartnerMutationResult>;

  approvePendingRequest: (
    requestId: number,
    cityIds: number[],
    notes: string,
  ) => PartnerMutationResult;

  rejectPendingRequest: (requestId: number, reason: string) => PartnerMutationResult;

  directCreatePartner: (input: {
    category: PartnerCategory;
    name: string;
    email: string;
    mobile: string;
    business_name: string;
    gstin: string;
    business_address: string;
    rera_agent_number: string;
    pan: string;
    bank_account_name: string;
    bank_account_number: string;
    bank_ifsc: string;
    bank_name: string;
    city_ids: number[];
  }) => PartnerMutationResult;

  updatePartner: (
    partnerId: number,
    input: {
      name: string;
      email: string;
      mobile: string;
      business_name: string;
      business_address: string;
    },
  ) => PartnerMutationResult;

  changeStatus: (
    partnerId: number,
    nextStatus: Extract<PartnerStatus, 'active' | 'suspended' | 'deactivated'>,
  ) => PartnerMutationResult;

  softDelete: (partnerId: number) => PartnerMutationResult;
  restore: (partnerId: number) => PartnerMutationResult;
  addCities: (partnerId: number, cityIds: number[]) => PartnerMutationResult;
  removeCity: (partnerId: number, cityId: number) => PartnerMutationResult;
  resendInvite: (partnerId: number) => PartnerMutationResult;
  forceLogout: (partnerId: number) => PartnerMutationResult;
  resetDemoData: () => void;
}

function nowIso(): string {
  return new Date().toISOString();
}

function getApiError(err: unknown): { message: string; isUnauthorized: boolean } {
  if (err instanceof ApiClientError) {
    return {
      message: err.status === 401 ? 'Please sign in as Super Admin to manage partners.' : err.message,
      isUnauthorized: err.status === 401,
    };
  }
  return { message: err instanceof Error ? err.message : 'Request failed.', isUnauthorized: false };
}

export const usePartnersStore = create<PartnersStoreState>((set, get) => ({
  partners: INITIAL_PARTNERS,
  pendingRequests: INITIAL_PENDING_PARTNERS,
  auditLogs: INITIAL_PARTNER_AUDIT_LOGS,
  isLoading: false,
  hasLoaded: false,
  error: null,
  isUnauthorized: false,

  loadPartners: async (force = false) => {
    const state = get();
    if (state.isLoading) return;
    if (!force && state.hasLoaded && !state.error) return;
    set({ isLoading: true, error: null, isUnauthorized: false });
    try {
      const data = await partnersApi.list();
      set({
        partners: data.partners,
        pendingRequests: data.pending_requests,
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

  approvePendingRequestAsync: async (requestId, cityIds, notes) => {
    try {
      const created = await partnersApi.approveRequest(requestId, cityIds, notes);
      await get().loadPartners(true);
      return { ok: true, createdId: created.id };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  rejectPendingRequestAsync: async (requestId, reason) => {
    try {
      await partnersApi.rejectRequest(requestId, reason);
      await get().loadPartners(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  directCreatePartnerAsync: async (input) => {
    try {
      const created = await partnersApi.directCreate(input);
      await get().loadPartners(true);
      return { ok: true, createdId: created.id };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  updatePartnerAsync: async (partnerId, input) => {
    try {
      await partnersApi.update(partnerId, input);
      await get().loadPartners(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  changeStatusAsync: async (partnerId, nextStatus) => {
    try {
      await partnersApi.changeStatus(partnerId, nextStatus);
      await get().loadPartners(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  softDeleteAsync: async (partnerId) => {
    try {
      await partnersApi.softDelete(partnerId);
      await get().loadPartners(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  restoreAsync: async (partnerId) => {
    try {
      await partnersApi.restore(partnerId);
      await get().loadPartners(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  addCitiesAsync: async (partnerId, cityIds) => {
    try {
      await partnersApi.addCities(partnerId, cityIds);
      await get().loadPartners(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  removeCityAsync: async (partnerId, cityId) => {
    try {
      await partnersApi.removeCity(partnerId, cityId);
      await get().loadPartners(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  resendInviteAsync: async (partnerId) => {
    try {
      await partnersApi.resendInvite(partnerId);
      await get().loadPartners(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  forceLogoutAsync: async (partnerId) => {
    try {
      const res = await partnersApi.forceLogout(partnerId);
      await get().loadPartners(true);
      return { ok: true, sessionsRevoked: res.sessions_revoked };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  approvePendingRequest: (requestId, cityIds, notes) => {
    const { pendingRequests, partners, auditLogs } = get();
    const req = pendingRequests.find((r) => r.id === requestId && r.status === 'pending');
    if (!req) return { ok: false, error: 'Pending registration not found.' };

    const nextId = partners.reduce((max, p) => Math.max(max, p.id), 0) + 1;
    const partner_code = `PART${String(nextId).padStart(4, '0')}`;
    const referral_code = generateReferralCode(req.business_name || req.name, nextId);
    const timestamp = nowIso();

    const cities = cityIds
      .map((cid) => PARTNER_CITIES_CATALOG.find((c) => c.id === cid))
      .filter((c): c is { id: number; name: string; state_code: string } => Boolean(c))
      .map((c) => ({ ...c, status: 'active' as const, active_leads: 0 }));

    const newPartner: PartnerRecord = {
      id: nextId,
      partner_code,
      referral_code,
      name: req.name,
      email: req.email,
      mobile: req.mobile,
      category: req.category,
      business_name: req.business_name,
      gstin: req.gstin,
      business_address: req.business_address,
      rera_agent_number: req.rera_agent_number,
      pan: req.pan,
      bank: req.bank,
      cities,
      status: 'pending_password_setup',
      twofa_enabled: false,
      total_leads: 0,
      bookings_count: 0,
      commission_total: 0,
      commission_paid: 0,
      payouts_count: 0,
      invite_token: `partner-setup-${nextId}-${Date.now()}`,
      invite_resends: 0,
      last_login_at: null,
      last_login_ip: null,
      approved_by: 'Super Admin',
      approved_at: timestamp,
      created_at: timestamp,
      updated_at: timestamp,
      deleted_at: null,
      active_sessions: [],
    };

    const newLog: PartnerAuditLog = {
      id: `pl-${Date.now()}`,
      partner_id: nextId,
      action: 'approve',
      summary: `Approved: ${partner_code} · referral code ${referral_code}${notes ? ` · ${notes}` : ''}`,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      pendingRequests: pendingRequests.map((r) =>
        r.id === requestId ? { ...r, status: 'approved', internal_notes: notes } : r,
      ),
      partners: [newPartner, ...partners],
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true, createdId: nextId };
  },

  rejectPendingRequest: (requestId, reason) => {
    const { pendingRequests, auditLogs } = get();
    const req = pendingRequests.find((r) => r.id === requestId && r.status === 'pending');
    if (!req) return { ok: false, error: 'Pending registration not found.' };

    const timestamp = nowIso();
    set({
      pendingRequests: pendingRequests.map((r) =>
        r.id === requestId ? { ...r, status: 'rejected', rejection_reason: reason.trim() } : r,
      ),
      auditLogs: [
        {
          id: `pl-${Date.now()}`,
          partner_id: requestId,
          action: 'reject',
          summary: `Rejected registration: ${req.name}${reason.trim() ? ` (${reason.trim()})` : ''}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  directCreatePartner: (input) => {
    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();
    const mobile = input.mobile.trim();
    const pan = input.pan.trim().toUpperCase();
    const ifsc = input.bank_ifsc.trim().toUpperCase();

    if (name.length < 2) return { ok: false, error: 'Partner name is required.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Invalid email.' };
    if (!/^\d{10}$/.test(mobile)) return { ok: false, error: 'Mobile must be 10 digits.' };
    if (input.category === 'professional' && !input.business_name.trim()) {
      return { ok: false, error: 'Business name is required for Professional partners.' };
    }
    if (!isValidPAN(pan)) return { ok: false, error: 'Invalid PAN format (e.g., AAACA1234A).' };
    if (ifsc && !isValidIFSC(ifsc)) return { ok: false, error: 'Invalid IFSC format.' };
    if (input.city_ids.length === 0) {
      return { ok: false, error: 'Select at least 1 active city.' };
    }

    const { partners, pendingRequests, auditLogs } = get();
    const dupPartner = partners.find(
      (p) =>
        p.status !== 'deleted' &&
        (p.email.toLowerCase() === email || p.mobile === mobile || p.pan === pan),
    );
    const dupPending = pendingRequests.find(
      (r) =>
        r.status === 'pending' &&
        (r.email.toLowerCase() === email || r.mobile === mobile || r.pan === pan),
    );
    if (dupPartner || dupPending) {
      return { ok: false, error: 'A partner with this email, mobile, or PAN already exists.' };
    }

    const nextId = partners.reduce((max, p) => Math.max(max, p.id), 0) + 1;
    const partner_code = `PART${String(nextId).padStart(4, '0')}`;
    const referral_code = generateReferralCode(input.business_name || name, nextId);
    const timestamp = nowIso();

    const cities = input.city_ids
      .map((cid) => PARTNER_CITIES_CATALOG.find((c) => c.id === cid))
      .filter((c): c is { id: number; name: string; state_code: string } => Boolean(c))
      .map((c) => ({ ...c, status: 'active' as const, active_leads: 0 }));

    const newPartner: PartnerRecord = {
      id: nextId,
      partner_code,
      referral_code,
      name,
      email,
      mobile,
      category: input.category,
      business_name: input.business_name.trim(),
      gstin: input.gstin.trim().toUpperCase(),
      business_address: input.business_address.trim(),
      rera_agent_number: input.rera_agent_number.trim(),
      pan,
      bank: {
        account_name: input.bank_account_name.trim() || name,
        account_number: input.bank_account_number.trim(),
        ifsc,
        bank_name: input.bank_name.trim(),
      },
      cities,
      status: 'pending_password_setup',
      twofa_enabled: false,
      total_leads: 0,
      bookings_count: 0,
      commission_total: 0,
      commission_paid: 0,
      payouts_count: 0,
      invite_token: `partner-setup-${nextId}-${Date.now()}`,
      invite_resends: 0,
      last_login_at: null,
      last_login_ip: null,
      approved_by: 'Super Admin',
      approved_at: timestamp,
      created_at: timestamp,
      updated_at: timestamp,
      deleted_at: null,
      active_sessions: [],
    };

    set({
      partners: [newPartner, ...partners],
      auditLogs: [
        {
          id: `pl-${Date.now()}`,
          partner_id: nextId,
          action: 'create',
          summary: `Direct created: ${name} (${partner_code}, ${referral_code})`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });

    return { ok: true, createdId: nextId };
  },

  updatePartner: (partnerId, input) => {
    const { partners, auditLogs } = get();
    const target = partners.find((p) => p.id === partnerId);
    if (!target) return { ok: false, error: 'Partner not found.' };
    if (input.name.trim().length < 2) return { ok: false, error: 'Name is required.' };
    if (!/^\d{10}$/.test(input.mobile.trim())) return { ok: false, error: 'Mobile must be 10 digits.' };

    const timestamp = nowIso();
    set({
      partners: partners.map((p) =>
        p.id === partnerId
          ? {
              ...p,
              name: input.name.trim(),
              email: input.email.trim().toLowerCase(),
              mobile: input.mobile.trim(),
              business_name: input.business_name.trim(),
              business_address: input.business_address.trim(),
              updated_at: timestamp,
            }
          : p,
      ),
      auditLogs: [
        {
          id: `pl-${Date.now()}`,
          partner_id: partnerId,
          action: 'update',
          summary: `Partner updated (${input.name.trim()})`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  changeStatus: (partnerId, nextStatus) => {
    const { partners, auditLogs } = get();
    const target = partners.find((p) => p.id === partnerId);
    if (!target) return { ok: false, error: 'Partner not found.' };

    const isNonActive = nextStatus !== 'active';
    const sessionsRevoked = isNonActive ? target.active_sessions.length : 0;
    const timestamp = nowIso();
    set({
      partners: partners.map((p) =>
        p.id === partnerId
          ? {
              ...p,
              status: nextStatus,
              active_sessions: isNonActive ? [] : p.active_sessions,
              updated_at: timestamp,
            }
          : p,
      ),
      auditLogs: [
        {
          id: `pl-${Date.now()}`,
          partner_id: partnerId,
          action: 'status_change',
          summary: `Status changed: ${target.status} → ${nextStatus}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true, sessionsRevoked };
  },

  softDelete: (partnerId) => {
    const { partners, auditLogs } = get();
    const target = partners.find((p) => p.id === partnerId);
    if (!target) return { ok: false, error: 'Partner not found.' };

    if (target.total_leads > 0 || target.commission_total > 0 || target.payouts_count > 0) {
      return {
        ok: false,
        error: 'Cannot delete partner with leads, commissions, or payouts.',
        deleteBlocked: {
          total_leads: target.total_leads,
          commission_total: target.commission_total,
          payouts_count: target.payouts_count,
        },
      };
    }

    const sessionsRevoked = target.active_sessions.length;
    const timestamp = nowIso();
    set({
      partners: partners.map((p) =>
        p.id === partnerId
          ? { ...p, status: 'deleted', deleted_at: timestamp, active_sessions: [], updated_at: timestamp }
          : p,
      ),
      auditLogs: [
        {
          id: `pl-${Date.now()}`,
          partner_id: partnerId,
          action: 'delete',
          summary: `Partner soft-deleted (${target.name})`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true, sessionsRevoked };
  },

  restore: (partnerId) => {
    const { partners, auditLogs } = get();
    const target = partners.find((p) => p.id === partnerId);
    if (!target || target.status !== 'deleted') return { ok: false, error: 'Deleted partner not found.' };
    const timestamp = nowIso();
    set({
      partners: partners.map((p) =>
        p.id === partnerId ? { ...p, status: 'deactivated', deleted_at: null, updated_at: timestamp } : p,
      ),
      auditLogs: [
        {
          id: `pl-${Date.now()}`,
          partner_id: partnerId,
          action: 'restore',
          summary: 'Partner restored as deactivated',
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  addCities: (partnerId, cityIds) => {
    const { partners, auditLogs } = get();
    const target = partners.find((p) => p.id === partnerId);
    if (!target) return { ok: false, error: 'Partner not found.' };
    const existing = new Set(target.cities.map((c) => c.id));
    const toAdd = cityIds
      .filter((cid) => !existing.has(cid))
      .map((cid) => PARTNER_CITIES_CATALOG.find((c) => c.id === cid))
      .filter((c): c is { id: number; name: string; state_code: string } => Boolean(c))
      .map((c) => ({ ...c, status: 'active' as const, active_leads: 0 }));

    if (toAdd.length === 0) return { ok: true };
    const timestamp = nowIso();
    set({
      partners: partners.map((p) =>
        p.id === partnerId ? { ...p, cities: [...p.cities, ...toAdd], updated_at: timestamp } : p,
      ),
      auditLogs: [
        {
          id: `pl-${Date.now()}`,
          partner_id: partnerId,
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

  removeCity: (partnerId, cityId) => {
    const { partners, auditLogs } = get();
    const target = partners.find((p) => p.id === partnerId);
    if (!target) return { ok: false, error: 'Partner not found.' };
    const mapping = target.cities.find((c) => c.id === cityId);
    if (!mapping) return { ok: false, error: 'City mapping not found.' };
    if (mapping.active_leads > 0) {
      return {
        ok: false,
        error: `Cannot remove ${mapping.name}: partner has ${mapping.active_leads} active lead(s) in this city.`,
      };
    }

    const timestamp = nowIso();
    set({
      partners: partners.map((p) =>
        p.id === partnerId
          ? { ...p, cities: p.cities.filter((c) => c.id !== cityId), updated_at: timestamp }
          : p,
      ),
      auditLogs: [
        {
          id: `pl-${Date.now()}`,
          partner_id: partnerId,
          action: 'city_removed',
          summary: `Removed city: ${mapping.name}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  resendInvite: (partnerId) => {
    const { partners, auditLogs } = get();
    const target = partners.find((p) => p.id === partnerId);
    if (!target) return { ok: false, error: 'Partner not found.' };
    if (target.status !== 'pending_password_setup') {
      return { ok: false, error: 'Invite can only be resent for pending_password_setup partners.' };
    }
    const timestamp = nowIso();
    set({
      partners: partners.map((p) =>
        p.id === partnerId
          ? {
              ...p,
              invite_resends: p.invite_resends + 1,
              invite_token: `partner-setup-${partnerId}-${Date.now()}`,
              updated_at: timestamp,
            }
          : p,
      ),
      auditLogs: [
        {
          id: `pl-${Date.now()}`,
          partner_id: partnerId,
          action: 'invite_resent',
          summary: `Password setup email resent to ${target.email}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  forceLogout: (partnerId) => {
    const { partners, auditLogs } = get();
    const target = partners.find((p) => p.id === partnerId);
    if (!target) return { ok: false, error: 'Partner not found.' };
    const count = target.active_sessions.length;
    const timestamp = nowIso();
    set({
      partners: partners.map((p) =>
        p.id === partnerId ? { ...p, active_sessions: [], updated_at: timestamp } : p,
      ),
      auditLogs: [
        {
          id: `pl-${Date.now()}`,
          partner_id: partnerId,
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
      partners: INITIAL_PARTNERS,
      pendingRequests: INITIAL_PENDING_PARTNERS,
      auditLogs: INITIAL_PARTNER_AUDIT_LOGS,
    });
  },
}));
