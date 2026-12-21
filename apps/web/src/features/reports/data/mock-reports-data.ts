import {
  DEFAULT_REPORT_PAGE_SIZE,
  getReportByCode,
  type DropdownOption,
  type ReportCode,
} from '@real-estate/shared';
import type {
  DemoRolePersona,
  ReportDataPayload,
  ReportExportHistoryItem,
  ReportFilterState,
  SavedReportFilterItem,
} from '../types';

export const REPORT_CITY_OPTIONS: DropdownOption<string>[] = [];

export const REPORT_BUILDER_OPTIONS: DropdownOption<string>[] = [];

export const REPORT_PROJECT_OPTIONS: DropdownOption<string>[] = [];

export const REPORT_PARTNER_OPTIONS: DropdownOption<string>[] = [];

export const REPORT_EMPLOYEE_OPTIONS: DropdownOption<string>[] = [];

export const REPORT_SOURCE_OPTIONS: DropdownOption<string>[] = [
  { value: 'partner', label: 'Partner' },
  { value: 'portal', label: 'Portal' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'walk_in', label: 'Walk-in' },
];

export const DEMO_ROLE_PERSONAS: DemoRolePersona[] = [
  { id: 1, role: 'super_admin', label: 'Super Admin (All Reports & Cities)', name: 'Super Admin', city_id: null, partner_id: null, builder_id: null },
  { id: 2, role: 'city_admin', label: 'City Admin (Assigned City)', name: 'City Admin', city_id: 1, partner_id: null, builder_id: null },
  { id: 20, role: 'accountant', label: 'Accountant (Commissions & Finance)', name: 'Accountant', city_id: null, partner_id: null, builder_id: null },
  { id: 30, role: 'marketing', label: 'Marketing (Leads & City)', name: 'Marketing', city_id: null, partner_id: null, builder_id: null },
  { id: 10, role: 'partner', label: 'Partner (Own Data Only)', name: 'Partner', city_id: null, partner_id: 10, builder_id: null },
  { id: 101, role: 'builder', label: 'Builder (Own Projects Only)', name: 'Builder', city_id: null, partner_id: null, builder_id: 1 },
];

export function getDefaultReportFilters(): ReportFilterState {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const lastDay = String(new Date(Date.UTC(y, now.getUTCMonth() + 1, 0)).getUTCDate()).padStart(2, '0');
  return {
    from: `${y}-${m}-01`,
    to: `${y}-${m}-${lastDay}`,
    preset: 'month',
    city_id: null,
    builder_id: null,
    project_id: null,
    partner_id: null,
    employee_id: null,
    cities: [],
    source: null,
    status: null,
    category: null,
    role: null,
    severity: null,
    type: null,
  };
}

export const INITIAL_SAVED_FILTERS: SavedReportFilterItem[] = [];

export const INITIAL_EXPORT_HISTORY: ReportExportHistoryItem[] = [];

export function buildReportDataPayload(params: {
  reportCode: ReportCode;
  filters: ReportFilterState;
  persona: DemoRolePersona;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  cacheHit?: boolean;
}): ReportDataPayload {
  const def = getReportByCode(params.reportCode)!;
  const page = Math.max(1, params.page ?? 1);
  const perPage = params.limit ?? DEFAULT_REPORT_PAGE_SIZE;

  return {
    report_code: def.code,
    report_name: def.name,
    summary: [],
    charts: [],
    columns: [],
    rows: [],
    total_rows: 0,
    export_estimated_rows: 0,
    page,
    per_page: perPage,
    total_pages: 1,
    generated_at: new Date().toISOString(),
    cache: {
      source: def.cache_source,
      ttl_seconds: def.cache_ttl_seconds,
      hit: Boolean(params.cacheHit && def.cache_ttl_seconds > 0),
    },
  };
}
