import { create } from 'zustand';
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

export const useProjectsStore = create<ProjectsStoreState>((set, get) => ({
  projects: INITIAL_PROJECTS,
  history: INITIAL_PROJECT_HISTORY,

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
