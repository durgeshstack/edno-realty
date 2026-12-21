import { create } from 'zustand';
import { ApiClientError } from '@/lib/api-client';
import { rolesApi } from '../api/roles-api';
import {
  INITIAL_ROLE_AUDIT_LOGS,
  INITIAL_ROLES,
  calculatePermissionDiff,
  generateRoleSlug,
} from '../data/permission-catalog';
import type { RoleAuditLog, RoleRecord } from '../types';

export function isRoleEditableBySuperAdmin(role: RoleRecord): boolean {
  return role.role_category === 'external' && role.slug !== 'super_admin';
}

export function isRoleDeletableBySuperAdmin(role: RoleRecord): boolean {
  return (
    role.role_category === 'external' &&
    !role.is_system &&
    role.created_by_type === 'super_admin' &&
    role.users.length === 0
  );
}

export function isRoleDeactivatableBySuperAdmin(role: RoleRecord): boolean {
  return role.role_category === 'external' && !role.is_system && role.slug !== 'super_admin';
}

export function isRoleClonableBySuperAdmin(role: RoleRecord): boolean {
  return role.role_category === 'external' && role.slug !== 'super_admin';
}

interface RoleMutationResult {
  ok: boolean;
  error?: string;
  createdId?: number;
}

interface RolesStoreState {
  roles: RoleRecord[];
  auditLogs: RoleAuditLog[];
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;
  isUnauthorized: boolean;

  // Live API-backed methods (persist in PostgreSQL)
  loadRoles: (force?: boolean) => Promise<void>;
  loadRoleDetail: (roleId: number) => Promise<void>;
  createRoleAsync: (input: {
    name: string;
    description: string;
    copyFromRoleId: number | null;
  }) => Promise<RoleMutationResult>;
  updateRoleInfoAsync: (
    roleId: number,
    input: { name: string; description: string },
  ) => Promise<RoleMutationResult>;
  updateRolePermissionsAsync: (
    roleId: number,
    nextPermissions: string[],
  ) => Promise<RoleMutationResult>;
  toggleRoleStatusAsync: (roleId: number, isActive: boolean) => Promise<RoleMutationResult>;
  cloneRoleAsync: (
    sourceRoleId: number,
    input: { name: string; description: string },
  ) => Promise<RoleMutationResult>;
  deleteRoleAsync: (roleId: number) => Promise<RoleMutationResult>;

  // Pure in-memory helpers (for isolated unit tests)
  createRole: (input: {
    name: string;
    description: string;
    copyFromRoleId: number | null;
  }) => RoleMutationResult;
  updateRoleInfo: (
    roleId: number,
    input: { name: string; description: string },
  ) => RoleMutationResult;
  updateRolePermissions: (roleId: number, nextPermissions: string[]) => RoleMutationResult;
  toggleRoleStatus: (roleId: number, isActive: boolean) => RoleMutationResult;
  cloneRole: (
    sourceRoleId: number,
    input: { name: string; description: string },
  ) => RoleMutationResult;
  deleteRole: (roleId: number) => RoleMutationResult;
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
          ? 'Please sign in as Super Admin to manage roles.'
          : err.message,
      isUnauthorized: err.status === 401,
    };
  }
  return {
    message: err instanceof Error ? err.message : 'Request failed. Please try again.',
    isUnauthorized: false,
  };
}

export const useRolesStore = create<RolesStoreState>((set, get) => ({
  roles: INITIAL_ROLES,
  auditLogs: INITIAL_ROLE_AUDIT_LOGS,
  isLoading: false,
  hasLoaded: false,
  error: null,
  isUnauthorized: false,

  loadRoles: async (force = false) => {
    const state = get();
    if (state.isLoading) return;
    if (!force && state.hasLoaded && !state.error) return;
    set({ isLoading: true, error: null, isUnauthorized: false });
    try {
      const data = await rolesApi.listRoles();
      set({
        roles: data.roles,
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

  loadRoleDetail: async (roleId) => {
    set({ isLoading: true, error: null, isUnauthorized: false });
    try {
      const data = await rolesApi.getRoleDetail(roleId);
      const others = get().roles.filter((r) => r.id !== data.role.id);
      const otherLogs = get().auditLogs.filter((l) => l.role_id !== roleId);
      set({
        roles: [data.role, ...others],
        auditLogs: [...data.audit_logs, ...otherLogs],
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

  createRoleAsync: async ({ name, description, copyFromRoleId }) => {
    try {
      const created = await rolesApi.createRole({
        name,
        description,
        copy_from_role_id: copyFromRoleId,
      });
      await get().loadRoles(true);
      return { ok: true, createdId: created.id };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  updateRoleInfoAsync: async (roleId, input) => {
    try {
      const updated = await rolesApi.updateRole(roleId, input);
      set({ roles: get().roles.map((r) => (r.id === roleId ? updated : r)) });
      void get().loadRoleDetail(roleId);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  updateRolePermissionsAsync: async (roleId, nextPermissions) => {
    try {
      const updated = await rolesApi.updatePermissions(roleId, nextPermissions);
      set({ roles: get().roles.map((r) => (r.id === roleId ? updated : r)) });
      void get().loadRoleDetail(roleId);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  toggleRoleStatusAsync: async (roleId, isActive) => {
    try {
      const updated = await rolesApi.toggleStatus(roleId, isActive);
      set({ roles: get().roles.map((r) => (r.id === roleId ? updated : r)) });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  cloneRoleAsync: async (sourceRoleId, input) => {
    try {
      const cloned = await rolesApi.cloneRole(sourceRoleId, input);
      await get().loadRoles(true);
      return { ok: true, createdId: cloned.id };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  deleteRoleAsync: async (roleId) => {
    try {
      await rolesApi.deleteRole(roleId);
      set({ roles: get().roles.filter((r) => r.id !== roleId) });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  createRole: ({ name, description, copyFromRoleId }) => {
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 50) {
      return { ok: false, error: 'Role name must be between 2 and 50 characters.' };
    }

    const { roles, auditLogs } = get();
    const duplicate = roles.find(
      (r) => r.role_category === 'external' && r.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      return { ok: false, error: `An external role named "${trimmed}" already exists.` };
    }

    const sourceRole =
      copyFromRoleId !== null ? roles.find((r) => r.id === copyFromRoleId) : undefined;
    const permissions = sourceRole ? [...sourceRole.permissions] : [];

    const nextId = roles.reduce((max, r) => Math.max(max, r.id), 0) + 1;
    const slug = generateRoleSlug(trimmed, roles);
    const timestamp = nowIso();

    const newRole: RoleRecord = {
      id: nextId,
      name: trimmed,
      slug,
      description: description.trim(),
      role_category: 'external',
      created_by_type: 'super_admin',
      is_system: false,
      is_active: true,
      permissions,
      users: [],
      created_at: timestamp,
      updated_at: timestamp,
    };

    const newLog: RoleAuditLog = {
      id: `ra-${Date.now()}`,
      role_id: nextId,
      action: 'create',
      summary: `Custom external role created: ${trimmed} (${permissions.length} permissions)`,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      roles: [...roles, newRole],
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true, createdId: nextId };
  },

  updateRoleInfo: (roleId, { name, description }) => {
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 50) {
      return { ok: false, error: 'Role name must be between 2 and 50 characters.' };
    }

    const { roles, auditLogs } = get();
    const target = roles.find((r) => r.id === roleId);
    if (!target) return { ok: false, error: 'Role not found.' };
    if (!isRoleEditableBySuperAdmin(target)) {
      return { ok: false, error: 'This role cannot be edited by Super Admin.' };
    }

    const duplicate = roles.find(
      (r) =>
        r.id !== roleId &&
        r.role_category === 'external' &&
        r.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      return { ok: false, error: `An external role named "${trimmed}" already exists.` };
    }

    const timestamp = nowIso();
    const newLog: RoleAuditLog = {
      id: `ra-${Date.now()}`,
      role_id: roleId,
      action: 'update',
      summary: `Role info updated: "${target.name}" → "${trimmed}"`,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      roles: roles.map((r) =>
        r.id === roleId
          ? { ...r, name: trimmed, description: description.trim(), updated_at: timestamp }
          : r,
      ),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  updateRolePermissions: (roleId, nextPermissions) => {
    const { roles, auditLogs } = get();
    const target = roles.find((r) => r.id === roleId);
    if (!target) return { ok: false, error: 'Role not found.' };
    if (!isRoleEditableBySuperAdmin(target)) {
      return { ok: false, error: 'Permissions for this role are locked or view-only.' };
    }

    const diff = calculatePermissionDiff(target, nextPermissions);
    if (diff.added.length === 0 && diff.removed.length === 0) {
      return { ok: true };
    }

    const timestamp = nowIso();
    const newLog: RoleAuditLog = {
      id: `ra-${Date.now()}`,
      role_id: roleId,
      action: 'permission_update',
      summary: `Permission updated (${diff.currentCount} → ${diff.newCount}): +${diff.added.length} added, −${diff.removed.length} removed`,
      actor: 'Super Admin',
      timestamp,
      added: diff.added,
      removed: diff.removed,
    };

    set({
      roles: roles.map((r) =>
        r.id === roleId
          ? { ...r, permissions: [...new Set(nextPermissions)], updated_at: timestamp }
          : r,
      ),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  toggleRoleStatus: (roleId, isActive) => {
    const { roles, auditLogs } = get();
    const target = roles.find((r) => r.id === roleId);
    if (!target) return { ok: false, error: 'Role not found.' };
    if (!isRoleDeactivatableBySuperAdmin(target)) {
      return { ok: false, error: 'Only custom external roles can be deactivated or reactivated.' };
    }

    const timestamp = nowIso();
    const newLog: RoleAuditLog = {
      id: `ra-${Date.now()}`,
      role_id: roleId,
      action: isActive ? 'activate' : 'deactivate',
      summary: isActive ? 'Role reactivated' : 'Role deactivated',
      actor: 'Super Admin',
      timestamp,
    };

    set({
      roles: roles.map((r) =>
        r.id === roleId ? { ...r, is_active: isActive, updated_at: timestamp } : r,
      ),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  cloneRole: (sourceRoleId, { name, description }) => {
    const { roles, auditLogs } = get();
    const source = roles.find((r) => r.id === sourceRoleId);
    if (!source) return { ok: false, error: 'Source role not found.' };
    if (!isRoleClonableBySuperAdmin(source)) {
      return { ok: false, error: 'Super Admin and internal roles cannot be cloned.' };
    }

    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 50) {
      return { ok: false, error: 'Role name must be between 2 and 50 characters.' };
    }

    const duplicate = roles.find(
      (r) => r.role_category === 'external' && r.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      return { ok: false, error: `An external role named "${trimmed}" already exists.` };
    }

    const nextId = roles.reduce((max, r) => Math.max(max, r.id), 0) + 1;
    const slug = generateRoleSlug(trimmed, roles);
    const timestamp = nowIso();

    const cloned: RoleRecord = {
      id: nextId,
      name: trimmed,
      slug,
      description: description.trim() || `Cloned from ${source.name}`,
      role_category: 'external',
      created_by_type: 'super_admin',
      is_system: false,
      is_active: true,
      permissions: [...source.permissions],
      users: [],
      created_at: timestamp,
      updated_at: timestamp,
    };

    const newLog: RoleAuditLog = {
      id: `ra-${Date.now()}`,
      role_id: nextId,
      action: 'clone',
      summary: `Cloned from "${source.name}" (${source.permissions.length} permissions)`,
      actor: 'Super Admin',
      timestamp,
    };

    set({
      roles: [...roles, cloned],
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true, createdId: nextId };
  },

  deleteRole: (roleId) => {
    const { roles, auditLogs } = get();
    const target = roles.find((r) => r.id === roleId);
    if (!target) return { ok: false, error: 'Role not found.' };
    if (target.is_system) {
      return { ok: false, error: 'System roles cannot be deleted.' };
    }
    if (target.role_category !== 'external') {
      return { ok: false, error: 'Internal roles cannot be deleted by Super Admin.' };
    }
    if (target.users.length > 0) {
      return {
        ok: false,
        error: `Cannot delete: ${target.users.length} assigned user(s) still have this role.`,
      };
    }

    const newLog: RoleAuditLog = {
      id: `ra-${Date.now()}`,
      role_id: roleId,
      action: 'delete',
      summary: `Custom role deleted: ${target.name}`,
      actor: 'Super Admin',
      timestamp: nowIso(),
    };

    set({
      roles: roles.filter((r) => r.id !== roleId),
      auditLogs: [newLog, ...auditLogs],
    });

    return { ok: true };
  },

  resetDemoData: () => {
    set({
      roles: INITIAL_ROLES,
      auditLogs: INITIAL_ROLE_AUDIT_LOGS,
    });
  },
}));
