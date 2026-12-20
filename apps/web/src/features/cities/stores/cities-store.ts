import { create } from 'zustand';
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
} from '../types';

interface MutationResult {
  ok: boolean;
  error?: string;
  blocked?: ActiveDataCheckResult;
  createdId?: number;
}

interface CitiesStoreState {
  cities: CityRecord[];
  admins: CityAdminUser[];
  auditLogs: CityAuditEvent[];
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

export const useCitiesStore = create<CitiesStoreState>((set, get) => ({
  cities: INITIAL_CITIES,
  admins: INITIAL_CITY_ADMINS,
  auditLogs: INITIAL_CITY_AUDIT_LOGS,

  createCity: ({ state_id, name, city_admin_id, status }) => {
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 100) {
      return { ok: false, error: 'City name must be between 2 and 100 characters.' };
    }

    const state = INDIAN_STATES.find((s) => s.id === state_id);
    if (!state) {
      return { ok: false, error: 'Please select a valid state.' };
    }

    const { cities, admins, auditLogs } = get();
    const duplicate = cities.find(
      (c) =>
        !c.is_deleted &&
        c.state.id === state.id &&
        c.name.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      return { ok: false, error: `"${trimmed}" already exists in ${state.name}.` };
    }

    if (city_admin_id !== null) {
      const targetAdmin = admins.find((a) => a.id === city_admin_id);
      if (!targetAdmin) {
        return { ok: false, error: 'Selected city admin does not exist.' };
      }
      if (targetAdmin.city_id !== null) {
        return { ok: false, error: 'This user is already assigned to another city.' };
      }
    }

    const nextId = cities.reduce((max, c) => Math.max(max, c.id), 0) + 1;
    const slug = generateCitySlug(trimmed, state.code, cities);
    const timestamp = nowIso();

    const newCity: CityRecord = {
      id: nextId,
      name: trimmed,
      slug,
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

    const nextAdmins =
      city_admin_id !== null
        ? admins.map((a) => (a.id === city_admin_id ? { ...a, city_id: nextId } : a))
        : admins;

    const newLog: CityAuditEvent = {
      id: `log-${Date.now()}`,
      city_id: nextId,
      action: 'create',
      summary: `City created: ${trimmed} (${state.code}), slug: ${slug}`,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      cities: [newCity, ...cities],
      admins: nextAdmins,
      auditLogs: [newLog, ...auditLogs],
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
    const newLog: CityAuditEvent = {
      id: `log-${Date.now()}`,
      city_id: cityId,
      action: 'update',
      summary: `City renamed: "${target.name}" → "${trimmed}"`,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      cities: cities.map((c) =>
        c.id === cityId ? { ...c, name: trimmed, updated_at: timestamp } : c,
      ),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  changeCityStatus: (cityId, nextStatus) => {
    const { cities, auditLogs } = get();
    const target = cities.find((c) => c.id === cityId);
    if (!target) return { ok: false, error: 'City not found.' };

    if (target.status === 'active' && nextStatus === 'inactive') {
      const check = checkCityActiveData(target);
      if (!check.can_change_status) {
        return {
          ok: false,
          error: 'Cannot deactivate: city has active partners/builders/projects.',
          blocked: check,
        };
      }
    }

    const timestamp = nowIso();
    const newLog: CityAuditEvent = {
      id: `log-${Date.now()}`,
      city_id: cityId,
      action: 'update',
      summary: `Status changed: ${target.status} → ${nextStatus}`,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      cities: cities.map((c) =>
        c.id === cityId ? { ...c, status: nextStatus, updated_at: timestamp } : c,
      ),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  softDeleteCity: (cityId) => {
    const { cities, admins, auditLogs } = get();
    const target = cities.find((c) => c.id === cityId);
    if (!target) return { ok: false, error: 'City not found.' };

    const check = checkCityActiveData(target);
    if (!check.can_delete) {
      return {
        ok: false,
        error: 'Cannot delete: city has active partners/builders/projects.',
        blocked: check,
      };
    }

    const timestamp = nowIso();
    const nextAdmins =
      target.city_admin_id !== null
        ? admins.map((a) => (a.id === target.city_admin_id ? { ...a, city_id: null } : a))
        : admins;

    const newLog: CityAuditEvent = {
      id: `log-${Date.now()}`,
      city_id: cityId,
      action: 'delete',
      summary: 'City soft-deleted (is_deleted → true)',
      actor: 'Super Admin',
      timestamp,
    };

    set({
      cities: cities.map((c) =>
        c.id === cityId
          ? {
              ...c,
              is_deleted: true,
              deleted_at: timestamp,
              city_admin_id: null,
              updated_at: timestamp,
            }
          : c,
      ),
      admins: nextAdmins,
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  restoreCity: (cityId) => {
    const { cities, auditLogs } = get();
    const target = cities.find((c) => c.id === cityId);
    if (!target || !target.is_deleted) {
      return { ok: false, error: 'Deleted city not found.' };
    }

    const timestamp = nowIso();
    const newLog: CityAuditEvent = {
      id: `log-${Date.now()}`,
      city_id: cityId,
      action: 'restore',
      summary: 'City restored (is_deleted → false)',
      actor: 'Super Admin',
      timestamp,
    };

    set({
      cities: cities.map((c) =>
        c.id === cityId
          ? { ...c, is_deleted: false, deleted_at: null, updated_at: timestamp }
          : c,
      ),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  assignCityAdmin: (cityId, newAdminId) => {
    const { cities, admins, auditLogs } = get();
    const target = cities.find((c) => c.id === cityId);
    if (!target) return { ok: false, error: 'City not found.' };

    const newAdmin = admins.find((a) => a.id === newAdminId);
    if (!newAdmin) return { ok: false, error: 'Invalid city admin.' };
    if (newAdmin.city_id !== null && newAdmin.city_id !== cityId) {
      return { ok: false, error: 'This user is already assigned to another city.' };
    }

    const oldAdminId = target.city_admin_id;
    const oldAdmin = oldAdminId ? admins.find((a) => a.id === oldAdminId) : null;
    const timestamp = nowIso();

    const nextAdmins = admins.map((a) => {
      if (a.id === oldAdminId) return { ...a, city_id: null };
      if (a.id === newAdminId) return { ...a, city_id: cityId };
      return a;
    });

    const summary = oldAdmin
      ? `Admin reassigned: ${oldAdmin.name} → ${newAdmin.name}`
      : `Admin assigned: ${newAdmin.name} (${newAdmin.email})`;

    const newLog: CityAuditEvent = {
      id: `log-${Date.now()}`,
      city_id: cityId,
      action: 'assign_admin',
      summary,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      cities: cities.map((c) =>
        c.id === cityId ? { ...c, city_admin_id: newAdminId, updated_at: timestamp } : c,
      ),
      admins: nextAdmins,
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  unassignCityAdmin: (cityId) => {
    const { cities, admins, auditLogs } = get();
    const target = cities.find((c) => c.id === cityId);
    if (!target || target.city_admin_id === null) {
      return { ok: false, error: 'No admin assigned to this city.' };
    }

    const oldAdmin = admins.find((a) => a.id === target.city_admin_id);
    const timestamp = nowIso();

    const nextAdmins = admins.map((a) =>
      a.id === target.city_admin_id ? { ...a, city_id: null } : a,
    );

    const newLog: CityAuditEvent = {
      id: `log-${Date.now()}`,
      city_id: cityId,
      action: 'unassign_admin',
      summary: `Admin unassigned: ${oldAdmin?.name ?? 'Unknown'}`,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      cities: cities.map((c) =>
        c.id === cityId ? { ...c, city_admin_id: null, updated_at: timestamp } : c,
      ),
      admins: nextAdmins,
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  bulkCreateCities: (rows) => {
    const { cities, auditLogs } = get();
    let workingCities = [...cities];
    const newLogs: CityAuditEvent[] = [];
    const timestamp = nowIso();
    let nextId = workingCities.reduce((max, c) => Math.max(max, c.id), 0) + 1;

    rows.forEach((row) => {
      const state = INDIAN_STATES.find((s) => s.id === row.state_id);
      if (!state) return;

      const slug = generateCitySlug(row.city_name, state.code, workingCities);
      const city: CityRecord = {
        id: nextId,
        name: row.city_name,
        slug,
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
      };
      workingCities = [city, ...workingCities];
      newLogs.push({
        id: `log-${Date.now()}-${nextId}`,
        city_id: nextId,
        action: 'bulk_create',
        summary: `City created via CSV import: ${row.city_name} (${state.code})`,
        actor: 'Super Admin',
        timestamp,
      });
      nextId += 1;
    });

    set({
      cities: workingCities,
      auditLogs: [...newLogs, ...auditLogs],
    });

    return { created: newLogs.length };
  },

  resetDemoData: () => {
    set({
      cities: INITIAL_CITIES,
      admins: INITIAL_CITY_ADMINS,
      auditLogs: INITIAL_CITY_AUDIT_LOGS,
    });
  },
}));
