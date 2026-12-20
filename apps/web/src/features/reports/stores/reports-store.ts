import { create } from 'zustand';
import {
  MAX_EXPORT_ROWS,
  buildExportFileName,
  type ReportCode,
  type ReportExportFormat,
} from '@real-estate/shared';
import {
  DEMO_ROLE_PERSONAS,
  INITIAL_EXPORT_HISTORY,
  INITIAL_SAVED_FILTERS,
} from '../data/mock-reports-data';
import type {
  DemoRolePersona,
  ReportExportHistoryItem,
  ReportFilterState,
  SavedReportFilterItem,
} from '../types';

export interface ReportsMutationResult {
  ok: boolean;
  error?: string;
  createdId?: number;
  fileName?: string;
}

interface ReportsStoreState {
  activePersona: DemoRolePersona;
  savedFilters: SavedReportFilterItem[];
  exportHistory: ReportExportHistoryItem[];
  cacheVersion: number;

  setActivePersona: (role: string) => void;
  saveFilterPreset: (input: {
    report_code: ReportCode;
    filter_name: string;
    filter_config: Partial<ReportFilterState>;
    is_default: boolean;
  }) => ReportsMutationResult;
  setDefaultFilterPreset: (filterId: number) => ReportsMutationResult;
  deleteFilterPreset: (filterId: number) => ReportsMutationResult;
  logExport: (input: {
    report_code: ReportCode;
    report_name: string;
    export_format: ReportExportFormat;
    filters: Partial<ReportFilterState>;
    row_count: number;
    file_size_bytes: number;
    export_date: string;
  }) => ReportsMutationResult;
  bustCache: () => void;
  resetDemoData: () => void;
}

export const useReportsStore = create<ReportsStoreState>((set, get) => ({
  activePersona: DEMO_ROLE_PERSONAS[0]!,
  savedFilters: INITIAL_SAVED_FILTERS,
  exportHistory: INITIAL_EXPORT_HISTORY,
  cacheVersion: 1,

  setActivePersona: (role) => {
    const found = DEMO_ROLE_PERSONAS.find((p) => p.role === role);
    if (found) set({ activePersona: found });
  },

  saveFilterPreset: (input) => {
    const { savedFilters, activePersona } = get();
    const trimmed = input.filter_name.trim();
    if (trimmed.length < 2) {
      return { ok: false, error: 'Filter name must be at least 2 characters.' };
    }
    const dup = savedFilters.some(
      (f) =>
        f.user_id === activePersona.id &&
        f.report_code === input.report_code &&
        f.filter_name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (dup) {
      return {
        ok: false,
        error: `Filter '${trimmed}' already exists for this report.`,
      };
    }

    const nextId = savedFilters.reduce((m, f) => Math.max(m, f.id), 0) + 1;
    const cleared = input.is_default
      ? savedFilters.map((f) =>
          f.user_id === activePersona.id && f.report_code === input.report_code
            ? { ...f, is_default: false }
            : f,
        )
      : savedFilters;

    set({
      savedFilters: [
        {
          id: nextId,
          user_id: activePersona.id,
          report_code: input.report_code,
          filter_name: trimmed,
          filter_config: input.filter_config,
          is_default: input.is_default,
          created_at: new Date().toISOString(),
        },
        ...cleared,
      ],
    });
    return { ok: true, createdId: nextId };
  },

  setDefaultFilterPreset: (filterId) => {
    const { savedFilters, activePersona } = get();
    const target = savedFilters.find((f) => f.id === filterId && f.user_id === activePersona.id);
    if (!target) return { ok: false, error: 'Saved filter not found.' };

    set({
      savedFilters: savedFilters.map((f) =>
        f.user_id === activePersona.id && f.report_code === target.report_code
          ? { ...f, is_default: f.id === filterId }
          : f,
      ),
    });
    return { ok: true };
  },

  deleteFilterPreset: (filterId) => {
    const { savedFilters, activePersona } = get();
    const target = savedFilters.find((f) => f.id === filterId && f.user_id === activePersona.id);
    if (!target) return { ok: false, error: 'Saved filter not found.' };
    set({ savedFilters: savedFilters.filter((f) => f.id !== filterId) });
    return { ok: true };
  },

  logExport: (input) => {
    const { exportHistory, activePersona } = get();
    if (input.row_count > MAX_EXPORT_ROWS) {
      return {
        ok: false,
        error: `Export limit exceeded (max ${MAX_EXPORT_ROWS.toLocaleString('en-IN')} rows). Narrow filters.`,
      };
    }

    const fileName = buildExportFileName(input.report_name, input.export_date, input.export_format);
    const nextId = exportHistory.reduce((m, e) => Math.max(m, e.id), 0) + 1;
    set({
      exportHistory: [
        {
          id: nextId,
          report_code: input.report_code,
          report_name: input.report_name,
          user_id: activePersona.id,
          user_name: activePersona.name,
          user_city_id: activePersona.city_id,
          export_format: input.export_format,
          filters: input.filters,
          row_count: input.row_count,
          file_name: fileName,
          file_size_bytes: input.file_size_bytes,
          status: 'completed',
          created_at: new Date().toISOString(),
        },
        ...exportHistory,
      ],
    });
    return { ok: true, createdId: nextId, fileName };
  },

  bustCache: () => set((s) => ({ cacheVersion: s.cacheVersion + 1 })),

  resetDemoData: () =>
    set({
      activePersona: DEMO_ROLE_PERSONAS[0]!,
      savedFilters: INITIAL_SAVED_FILTERS,
      exportHistory: INITIAL_EXPORT_HISTORY,
      cacheVersion: 1,
    }),
}));
