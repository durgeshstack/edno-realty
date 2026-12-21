import { create } from 'zustand';
import { ApiClientError } from '@/lib/api-client';
import { citiesApi } from '../api/cities-api';
import {
  INDIAN_STATES,
  INITIAL_CITIES,
  INITIAL_CITY_ADMINS,
  INITIAL_CITY_AUDIT_LOGS,
  checkCityActiveData,
  generateCitySlug,
} from '../data/mock-cities-data';
import type {
  ActiveDataCheckResult,
  CityAdminUser,
  CityAuditEvent,
  CityRecord,
  CityStatus,
  CsvValidRow,
  StateRecord,
} from '../types';

interface MutationResult {
  ok: boolean;
  error?: string;
  blocked?: ActiveDataCheckResult;
  createdId?: number;
}

interface CitiesStoreState {
  states: StateRecord[];
  cities: CityRecord[];
  admins: CityAdminUser[];
  auditLogs: CityAuditEvent[];
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;
  isUnauthorized: boolean;

  // Live API-backed methods (persist in PostgreSQL)
  loadCities: (force?: boolean) => Promise<void>;
  loadCityDetail: (cityId: number) => Promise<void>;
  createCityAsync: (input: {
    state_id: number;
    name: string;
    city_admin_id: number | null;
    status: CityStatus;
  }) => Promise<MutationResult>;
  updateCityAsync: (cityId: number, input: { name: string }) => Promise<MutationResult>;
  changeCityStatusAsync: (cityId: number, nextStatus: CityStatus) => Promise<MutationResult>;
  softDeleteCityAsync: (cityId: number) => Promise<MutationResult>;
  restoreCityAsync: (cityId: number) => Promise<MutationResult>;
  assignCityAdminAsync: (cityId: number, newAdminId: number) => Promise<MutationResult>;
  unassignCityAdminAsync: (cityId: number) => Promise<MutationResult>;
  bulkCreateCitiesAsync: (rows: CsvValidRow[]) => Promise<{ ok: boolean; created: number; skipped?: number; error?: string }>;

  // Pure in-memory helpers (used by isolated store unit tests)
  createCity: (input: {
    state_id: number;
    name: string;
    city_admin_id: number | null;
    status: CityStatus;
  }) => MutationResult;
  updateCity: (cityId: number, input: { name: string }) => MutationResult;
  changeCityStatus: (cityId: number, nextStatus: CityStatus) => MutationResult;
  softDeleteCity: (cityId: number) => MutationResult;
  restoreCity: (cityId: number) => MutationResult;
  assignCityAdmin: (cityId: number, newAdminId: number) => MutationResult;
  unassignCityAdmin: (cityId: number) => MutationResult;
  bulkCreateCities: (rows: CsvValidRow[]) => { created: number };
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
          ? 'Please sign in as Super Admin to manage cities.'
          : err.message,
      isUnauthorized: err.status === 401,
    };
  }
  return {
    message: err instanceof Error ? err.message : 'Request failed. Please try again.',
    isUnauthorized: false,
  };
}

export const useCitiesStore = create<CitiesStoreState>((set, get) => ({
  states: INDIAN_STATES,
  cities: INITIAL_CITIES,
  admins: INITIAL_CITY_ADMINS,
  auditLogs: INITIAL_CITY_AUDIT_LOGS,
  isLoading: false,
  hasLoaded: false,
  error: null,
  isUnauthorized: false,

  loadCities: async (force = false) => {
    const state = get();
    if (state.isLoading) return;
    if (!force && state.hasLoaded && !state.error) return;
    set({ isLoading: true, error: null, isUnauthorized: false });
    try {
      const [states, admins, cities] = await Promise.all([
        citiesApi.listStates(),
        citiesApi.listAdmins(),
        citiesApi.listCities({ show_deleted: true, limit: 100 }),
      ]);
      set({
        states: states.length > 0 ? states : INDIAN_STATES,
        admins,
        cities,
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

  loadCityDetail: async (cityId) => {
    set({ isLoading: true, error: null, isUnauthorized: false });
    try {
      const [detail, admins] = await Promise.all([
        citiesApi.getCityDetail(cityId),
        citiesApi.listAdmins(),
      ]);
      const existing = get().cities.filter((c) => c.id !== detail.city.id);
      const otherLogs = get().auditLogs.filter((l) => l.city_id !== cityId);
      set({
        cities: [detail.city, ...existing],
        admins,
        auditLogs: [...detail.audit_logs, ...otherLogs],
        isLoading: false,
        hasLoaded: true,
        error: null,
        isUnauthorized: false,
      });
    } catch (err) {
      const parsed = getApiError(err);
      set({
        isLoading: false,
        error: parsed.message,
        isUnauthorized: parsed.isUnauthorized,
      });
    }
  },

  createCityAsync: async (input) => {
    try {
      const created = await citiesApi.createCity(input);
      const admins = await citiesApi.listAdmins().catch(() => get().admins);
      set({
        cities: [...get().cities, created].sort((a, b) => a.name.localeCompare(b.name)),
        admins,
        error: null,
      });
      return { ok: true, createdId: created.id };
    } catch (err) {
      const parsed = getApiError(err);
      return { ok: false, error: parsed.message };
    }
  },

  updateCityAsync: async (cityId, input) => {
    try {
      const updated = await citiesApi.updateCity(cityId, input);
      set({
        cities: get().cities.map((c) => (c.id === cityId ? updated : c)),
      });
      void get().loadCityDetail(cityId);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  changeCityStatusAsync: async (cityId, nextStatus) => {
    const city = get().cities.find((c) => c.id === cityId);
    if (nextStatus === 'inactive' && city) {
      const check = checkCityActiveData(city);
      if (!check.can_change_status) {
        return { ok: false, blocked: check, error: 'City has active data.' };
      }
    }
    try {
      const updated = await citiesApi.updateCity(cityId, { status: nextStatus });
      set({ cities: get().cities.map((c) => (c.id === cityId ? updated : c)) });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  softDeleteCityAsync: async (cityId) => {
    const city = get().cities.find((c) => c.id === cityId);
    if (city) {
      const check = checkCityActiveData(city);
      if (!check.can_delete) {
        return { ok: false, blocked: check, error: 'City has active data.' };
      }
    }
    try {
      const deleted = await citiesApi.deleteCity(cityId);
      const admins = await citiesApi.listAdmins().catch(() => get().admins);
      set({
        cities: get().cities.map((c) => (c.id === cityId ? deleted : c)),
        admins,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  restoreCityAsync: async (cityId) => {
    try {
      const restored = await citiesApi.restoreCity(cityId);
      set({ cities: get().cities.map((c) => (c.id === cityId ? restored : c)) });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  assignCityAdminAsync: async (cityId, newAdminId) => {
    try {
      const updated = await citiesApi.assignAdmin(cityId, newAdminId);
      const admins = await citiesApi.listAdmins().catch(() => get().admins);
      set({
        cities: get().cities.map((c) => (c.id === cityId ? updated : c)),
        admins,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  unassignCityAdminAsync: async (cityId) => {
    try {
      const updated = await citiesApi.unassignAdmin(cityId);
      const admins = await citiesApi.listAdmins().catch(() => get().admins);
      set({
        cities: get().cities.map((c) => (c.id === cityId ? updated : c)),
        admins,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  bulkCreateCitiesAsync: async (rows) => {
    try {
      const res = await citiesApi.bulkUpload(rows);
      await get().loadCities(true);
      return { ok: true, created: res.created, skipped: res.skipped };
    } catch (err) {
      return { ok: false, created: 0, error: getApiError(err).message };
    }
  },

  createCity: ({ state_id, name, city_admin_id, status }) => {
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 100) {
      return { ok: false, error: 'City name must be between 2 and 100 characters.' };
    }
    const state = INDIAN_STATES.find((s) => s.id === state_id);
    if (!state) return { ok: false, error: 'Please select a valid state.' };

    const { cities, admins, auditLogs } = get();
    const duplicate = cities.find(
      (c) =>
        !c.is_deleted &&
        c.state.id === state.id &&
        c.name.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) return { ok: false, error: `"${trimmed}" already exists in ${state.name}.` };

    if (city_admin_id !== null) {
      const targetAdmin = admins.find((a) => a.id === city_admin_id);
      if (!targetAdmin) return { ok: false, error: 'Selected city admin does not exist.' };
      if (targetAdmin.city_id !== null) {
        return { ok: false, error: 'Selected city admin is already assigned to another city.' };
      }
    }

    const nextId = cities.reduce((max, c) => Math.max(max, c.id), 0) + 1;
    const timestamp = nowIso();
    const newCity: CityRecord = {
      id: nextId,
      name: trimmed,
      slug: generateCitySlug(trimmed, state.code, cities),
      state,
      city_admin_id,
      status,
      is_deleted: false,
      deleted_at: null,
      stats: {
        active_partners: 0,
        active_builders: 0,
        active_projects: 0,
        total_leads: 0,
        total_bookings: 0,
        leads_this_month: 0,
        bookings_this_month: 0,
      },
      created_by: 'Super Admin',
      created_at: timestamp,
      updated_at: timestamp,
    };

    set({
      cities: [...cities, newCity],
      admins:
        city_admin_id !== null
          ? admins.map((a) => (a.id === city_admin_id ? { ...a, city_id: nextId } : a))
          : admins,
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          city_id: nextId,
          action: 'create',
          summary: `Created city ${trimmed} (${state.code})`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true, createdId: nextId };
  },

  updateCity: (cityId, { name }) => {
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 100) {
      return { ok: false, error: 'City name must be between 2 and 100 characters.' };
    }
    const { cities, auditLogs } = get();
    const target = cities.find((c) => c.id === cityId);
    if (!target) return { ok: false, error: 'City not found.' };
    if (target.is_deleted) return { ok: false, error: 'Cannot edit a deleted city.' };
    const duplicate = cities.find(
      (c) =>
        c.id !== cityId &&
        !c.is_deleted &&
        c.state.id === target.state.id &&
        c.name.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      return { ok: false, error: `"${trimmed}" already exists in ${target.state.name}.` };
    }
    const timestamp = nowIso();
    set({
      cities: cities.map((c) =>
        c.id === cityId
          ? {
              ...c,
              name: trimmed,
              slug: generateCitySlug(
                trimmed,
                c.state.code,
                cities.filter((item) => item.id !== cityId),
              ),
              updated_at: timestamp,
            }
          : c,
      ),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          city_id: cityId,
          action: 'update',
          summary: `Renamed ${target.name} → ${trimmed}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  changeCityStatus: (cityId, nextStatus) => {
    const { cities, auditLogs } = get();
    const target = cities.find((c) => c.id === cityId);
    if (!target) return { ok: false, error: 'City not found.' };
    if (nextStatus === 'inactive') {
      const check = checkCityActiveData(target);
      if (!check.can_change_status) {
        return { ok: false, blocked: check, error: 'City has active data.' };
      }
    }
    const timestamp = nowIso();
    set({
      cities: cities.map((c) => (c.id === cityId ? { ...c, status: nextStatus, updated_at: timestamp } : c)),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          city_id: cityId,
          action: 'update',
          summary: `Status changed: ${target.status} → ${nextStatus}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  softDeleteCity: (cityId) => {
    const { cities, admins, auditLogs } = get();
    const target = cities.find((c) => c.id === cityId);
    if (!target) return { ok: false, error: 'City not found.' };
    const check = checkCityActiveData(target);
    if (!check.can_delete) {
      return { ok: false, blocked: check, error: 'City has active data.' };
    }
    const timestamp = nowIso();
    set({
      cities: cities.map((c) =>
        c.id === cityId
          ? { ...c, is_deleted: true, deleted_at: timestamp, status: 'inactive', city_admin_id: null, updated_at: timestamp }
          : c,
      ),
      admins: admins.map((a) => (a.city_id === cityId ? { ...a, city_id: null } : a)),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          city_id: cityId,
          action: 'delete',
          summary: `Soft-deleted city ${target.name}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  restoreCity: (cityId) => {
    const { cities, auditLogs } = get();
    const target = cities.find((c) => c.id === cityId);
    if (!target) return { ok: false, error: 'City not found.' };
    const timestamp = nowIso();
    set({
      cities: cities.map((c) =>
        c.id === cityId
          ? { ...c, is_deleted: false, deleted_at: null, status: 'active', updated_at: timestamp }
          : c,
      ),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          city_id: cityId,
          action: 'restore',
          summary: `Restored city ${target.name}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  assignCityAdmin: (cityId, newAdminId) => {
    const { cities, admins, auditLogs } = get();
    const target = cities.find((c) => c.id === cityId);
    if (!target) return { ok: false, error: 'City not found.' };
    const nextAdmin = admins.find((a) => a.id === newAdminId);
    if (!nextAdmin) return { ok: false, error: 'Admin not found.' };
    if (nextAdmin.city_id !== null && nextAdmin.city_id !== cityId) {
      return { ok: false, error: `${nextAdmin.name} is already assigned to another city.` };
    }
    const prevAdminId = target.city_admin_id;
    const timestamp = nowIso();
    set({
      cities: cities.map((c) =>
        c.id === cityId ? { ...c, city_admin_id: newAdminId, updated_at: timestamp } : c,
      ),
      admins: admins.map((a) => {
        if (a.id === newAdminId) return { ...a, city_id: cityId };
        if (prevAdminId !== null && a.id === prevAdminId) return { ...a, city_id: null };
        return a;
      }),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          city_id: cityId,
          action: 'assign_admin',
          summary: `Assigned ${nextAdmin.name} as City Admin`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  unassignCityAdmin: (cityId) => {
    const { cities, admins, auditLogs } = get();
    const target = cities.find((c) => c.id === cityId);
    if (!target) return { ok: false, error: 'City not found.' };
    const timestamp = nowIso();
    set({
      cities: cities.map((c) =>
        c.id === cityId ? { ...c, city_admin_id: null, updated_at: timestamp } : c,
      ),
      admins: admins.map((a) => (a.city_id === cityId ? { ...a, city_id: null } : a)),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          city_id: cityId,
          action: 'unassign_admin',
          summary: 'Unassigned City Admin',
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  bulkCreateCities: (rows) => {
    const { cities, auditLogs } = get();
    const working = [...cities];
    const newLogs: CityAuditEvent[] = [];
    let nextId = working.reduce((max, c) => Math.max(max, c.id), 0) + 1;
    const timestamp = nowIso();

    for (const row of rows) {
      const state = INDIAN_STATES.find((s) => s.id === row.state_id);
      if (!state) continue;
      const cityId = nextId++;
      working.push({
        id: cityId,
        name: row.city_name,
        slug: generateCitySlug(row.city_name, state.code, working),
        state,
        city_admin_id: null,
        status: row.status,
        is_deleted: false,
        deleted_at: null,
        stats: {
          active_partners: 0,
          active_builders: 0,
          active_projects: 0,
          total_leads: 0,
          total_bookings: 0,
          leads_this_month: 0,
          bookings_this_month: 0,
        },
        created_by: 'Super Admin',
        created_at: timestamp,
        updated_at: timestamp,
      });
      newLogs.push({
        id: `log-bulk-${cityId}-${Date.now()}`,
        city_id: cityId,
        action: 'bulk_create',
        summary: `Bulk-created city ${row.city_name} (${state.code})`,
        actor: 'Super Admin',
        timestamp,
      });
    }

    set({ cities: working, auditLogs: [...newLogs, ...auditLogs] });
    return { created: rows.length };
  },

  resetDemoData: () =>
    set({
      states: INDIAN_STATES,
      cities: INITIAL_CITIES,
      admins: INITIAL_CITY_ADMINS,
      auditLogs: INITIAL_CITY_AUDIT_LOGS,
      isLoading: false,
      hasLoaded: false,
      error: null,
      isUnauthorized: false,
    }),
}));
