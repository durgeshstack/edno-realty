import { create } from 'zustand';
import { ApiClientError } from '@/lib/api-client';
import { projectsApi } from '../api/projects-api';
import {
  INITIAL_PROJECTS,
  INITIAL_PROJECT_HISTORY,
  validateProjectReason,
} from '../data/mock-projects-data';
import type {
  ArchiveBlockedDetails,
  ProjectActorType,
  ProjectRecord,
  ProjectReviewHistoryEntry,
} from '../types';

export interface ProjectMutationResult {
  ok: boolean;
  error?: string;
  archiveBlocked?: ArchiveBlockedDetails;
}

interface ProjectsStoreState {
  projects: ProjectRecord[];
  history: ProjectReviewHistoryEntry[];
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;
  isUnauthorized: boolean;

  // Live API-backed methods (persist in PostgreSQL)
  loadProjects: (force?: boolean) => Promise<void>;
  approveProjectAsync: (
    projectId: number,
    internalNotes?: string,
    options?: {
      billing_model?: 'commission' | 'lead_sale';
      builder_commission_percent?: number;
      lead_price?: number;
    },
  ) => Promise<ProjectMutationResult>;
  rejectProjectAsync: (projectId: number, reason: string) => Promise<ProjectMutationResult>;
  unpublishProjectAsync: (projectId: number, reason: string) => Promise<ProjectMutationResult>;
  publishProjectAsync: (projectId: number) => Promise<ProjectMutationResult>;
  archiveProjectAsync: (projectId: number, reason: string) => Promise<ProjectMutationResult>;
  saveInternalNotesAsync: (projectId: number, notes: string) => Promise<ProjectMutationResult>;

  approveProject: (
    projectId: number,
    actor: { type: ProjectActorType; name: string },
    internalNotes?: string,
  ) => ProjectMutationResult;

  rejectProject: (
    projectId: number,
    reason: string,
    actor: { type: ProjectActorType; name: string },
  ) => ProjectMutationResult;

  unpublishProject: (
    projectId: number,
    reason: string,
    actor: { type: ProjectActorType; name: string },
  ) => ProjectMutationResult;

  archiveProject: (
    projectId: number,
    reason: string,
    actor: { type: ProjectActorType; name: string },
  ) => ProjectMutationResult;

  saveInternalNotes: (
    projectId: number,
    notes: string,
    actor: { type: ProjectActorType; name: string },
  ) => ProjectMutationResult;

  resetDemoData: () => void;
}

function nowIso(): string {
  return new Date().toISOString();
}

function getApiError(err: unknown): { message: string; isUnauthorized: boolean } {
  if (err instanceof ApiClientError) {
    return {
      message: err.status === 401 ? 'Please sign in as Super Admin to manage projects.' : err.message,
      isUnauthorized: err.status === 401,
    };
  }
  return { message: err instanceof Error ? err.message : 'Request failed.', isUnauthorized: false };
}

export const useProjectsStore = create<ProjectsStoreState>((set, get) => ({
  projects: INITIAL_PROJECTS,
  history: INITIAL_PROJECT_HISTORY,
  isLoading: false,
  hasLoaded: false,
  error: null,
  isUnauthorized: false,

  loadProjects: async (force = false) => {
    const state = get();
    if (!force && (state.isLoading || (state.hasLoaded && !state.error))) return;
    set({ isLoading: true, error: null, isUnauthorized: false });
    try {
      const data = await projectsApi.list();
      set({
        projects: data.projects,
        history: data.history,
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

  approveProjectAsync: async (projectId, internalNotes, options) => {
    try {
      await projectsApi.approve(projectId, internalNotes, options);
      await get().loadProjects(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  rejectProjectAsync: async (projectId, reason) => {
    try {
      await projectsApi.reject(projectId, reason);
      await get().loadProjects(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  unpublishProjectAsync: async (projectId, reason) => {
    try {
      await projectsApi.unpublish(projectId, reason);
      await get().loadProjects(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  publishProjectAsync: async (projectId) => {
    try {
      await projectsApi.publish(projectId);
      await get().loadProjects(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  archiveProjectAsync: async (projectId, reason) => {
    try {
      await projectsApi.archive(projectId, reason);
      await get().loadProjects(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  saveInternalNotesAsync: async (projectId, notes) => {
    try {
      await projectsApi.saveNotes(projectId, notes);
      await get().loadProjects(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  approveProject: (projectId, actor, internalNotes) => {
    const { projects, history } = get();
    const target = projects.find((p) => p.id === projectId);
    if (!target) return { ok: false, error: 'Project not found.' };
    if (target.status !== 'pending_approval') {
      return { ok: false, error: 'Only projects pending approval can be approved.' };
    }

    const timestamp = nowIso();
    const note = internalNotes?.trim() || target.internal_notes;

    const entry: ProjectReviewHistoryEntry = {
      id: `prh-${Date.now()}`,
      project_id: projectId,
      from_status: 'pending_approval',
      to_status: 'published',
      action: 'approved',
      actor_type: actor.type,
      actor_name: actor.name,
      reason: null,
      internal_notes: internalNotes?.trim() || null,
      created_at: timestamp,
    };

    set({
      projects: projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              status: 'published',
              reviewed_by: actor.name,
              reviewed_at: timestamp,
              published_at: timestamp,
              internal_notes: note,
              rejection_reason: null,
              updated_at: timestamp,
            }
          : p,
      ),
      history: [entry, ...history],
    });

    return { ok: true };
  },

  rejectProject: (projectId, reason, actor) => {
    const { projects, history } = get();
    const target = projects.find((p) => p.id === projectId);
    if (!target) return { ok: false, error: 'Project not found.' };
    if (target.status !== 'pending_approval') {
      return { ok: false, error: 'Only projects pending approval can be rejected.' };
    }
    const reasonError = validateProjectReason(reason);
    if (reasonError) return { ok: false, error: reasonError };

    const timestamp = nowIso();
    const trimmed = reason.trim();

    const entry: ProjectReviewHistoryEntry = {
      id: `prh-${Date.now()}`,
      project_id: projectId,
      from_status: 'pending_approval',
      to_status: 'rejected',
      action: 'rejected',
      actor_type: actor.type,
      actor_name: actor.name,
      reason: trimmed,
      internal_notes: null,
      created_at: timestamp,
    };

    set({
      projects: projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              status: 'rejected',
              reviewed_by: actor.name,
              reviewed_at: timestamp,
              rejection_reason: trimmed,
              updated_at: timestamp,
            }
          : p,
      ),
      history: [entry, ...history],
    });

    return { ok: true };
  },

  unpublishProject: (projectId, reason, actor) => {
    const { projects, history } = get();
    const target = projects.find((p) => p.id === projectId);
    if (!target) return { ok: false, error: 'Project not found.' };
    if (target.status !== 'published') {
      return { ok: false, error: 'Only published projects can be unpublished.' };
    }
    const reasonError = validateProjectReason(reason);
    if (reasonError) return { ok: false, error: reasonError };

    const timestamp = nowIso();
    const trimmed = reason.trim();

    const entry: ProjectReviewHistoryEntry = {
      id: `prh-${Date.now()}`,
      project_id: projectId,
      from_status: 'published',
      to_status: 'draft',
      action: 'unpublished',
      actor_type: actor.type,
      actor_name: actor.name,
      reason: trimmed,
      internal_notes: null,
      created_at: timestamp,
    };

    set({
      projects: projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              status: 'draft',
              unpublished_by: actor.name,
              unpublished_at: timestamp,
              unpublished_reason: trimmed,
              updated_at: timestamp,
            }
          : p,
      ),
      history: [entry, ...history],
    });

    return { ok: true };
  },

  archiveProject: (projectId, reason, actor) => {
    const { projects, history } = get();
    const target = projects.find((p) => p.id === projectId);
    if (!target) return { ok: false, error: 'Project not found.' };
    if (target.status === 'archived') {
      return { ok: false, error: 'Project is already archived.' };
    }
    if (target.active_bookings_count > 0) {
      return {
        ok: false,
        error: `Cannot archive: project has ${target.active_bookings_count} active booking(s).`,
        archiveBlocked: { active_bookings_count: target.active_bookings_count },
      };
    }
    const reasonError = validateProjectReason(reason);
    if (reasonError) return { ok: false, error: reasonError };

    const timestamp = nowIso();
    const trimmed = reason.trim();

    const entry: ProjectReviewHistoryEntry = {
      id: `prh-${Date.now()}`,
      project_id: projectId,
      from_status: target.status,
      to_status: 'archived',
      action: 'archived',
      actor_type: actor.type,
      actor_name: actor.name,
      reason: trimmed,
      internal_notes: null,
      created_at: timestamp,
    };

    set({
      projects: projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              status: 'archived',
              archived_by: actor.name,
              archived_at: timestamp,
              archived_reason: trimmed,
              updated_at: timestamp,
            }
          : p,
      ),
      history: [entry, ...history],
    });

    return { ok: true };
  },

  saveInternalNotes: (projectId, notes, actor) => {
    const { projects, history } = get();
    const target = projects.find((p) => p.id === projectId);
    if (!target) return { ok: false, error: 'Project not found.' };

    const timestamp = nowIso();
    const trimmed = notes.trim();

    const entry: ProjectReviewHistoryEntry = {
      id: `prh-${Date.now()}`,
      project_id: projectId,
      from_status: target.status,
      to_status: target.status,
      action: 'internal_notes_update',
      actor_type: actor.type,
      actor_name: actor.name,
      reason: null,
      internal_notes: trimmed,
      created_at: timestamp,
    };

    set({
      projects: projects.map((p) =>
        p.id === projectId ? { ...p, internal_notes: trimmed, updated_at: timestamp } : p,
      ),
      history: [entry, ...history],
    });

    return { ok: true };
  },

  resetDemoData: () => {
    set({
      projects: INITIAL_PROJECTS,
      history: INITIAL_PROJECT_HISTORY,
    });
  },
}));
