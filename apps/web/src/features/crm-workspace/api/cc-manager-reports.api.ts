import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient, ApiClientError, getAccessToken, getApiBaseUrl } from '@/lib/api-client';

export interface CcmReportCatalogItem {
  code: string;
  slug: string;
  name: string;
  description: string;
  url: string;
  supports_chart: boolean;
  chart_type: 'funnel' | 'pie' | 'bar' | 'line' | null;
  requires_executive: boolean;
  supports_export: string[];
}

export interface CcmReportCatalogResponse {
  categories: Array<{
    category: string;
    label: string;
    reports: CcmReportCatalogItem[];
  }>;
}

export interface CcmReportFilterOptions {
  executives: Array<{ id: number; employee_code: string; name: string }>;
  projects: Array<{ id: number; name: string }>;
  statuses: Array<{ value: string; label: string }>;
  sources: Array<{ value: string; label: string }>;
  sla_options: Array<{ value: string; label: string }>;
  followup_options: Array<{ value: string; label: string }>;
}

export interface CcmReportChart {
  type: 'funnel' | 'pie' | 'bar' | 'line';
  label: string;
  secondaryLabel?: string;
  data: Array<{ label: string; value: number; secondaryValue?: number }>;
}

export interface CcmReportResponse {
  report_code: string;
  report_slug: string;
  report_name: string;
  report_description: string;
  scope: { city: { id: number; name: string }; team_size: number };
  filters: {
    from: string;
    to: string;
    executive_id: number | null;
    project_id: number | null;
    status: string;
    source: string;
    sla: string;
    followup_due: string;
    search: string | null;
  };
  summary: Array<{ key: string; label: string; value: string | number }>;
  chart: CcmReportChart | null;
  table: {
    columns: Array<{ key: string; label: string; sortable: boolean; align?: 'left' | 'right' }>;
    rows: Array<Record<string, string | number | null>>;
  };
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
  generated_at: string;
  cache: { source: 'cache' | 'live'; ttl_seconds: number };
}

export interface CcmReportQueryParams {
  from?: string;
  to?: string;
  executive_id?: number;
  project_id?: number;
  status?: string;
  source?: string;
  sla?: string;
  followup_due?: string;
  search?: string;
  page?: number;
  limit?: number;
  sort_by?: string;
  sort_order?: string;
  bypass_cache?: boolean;
}

const BASE = '/crm/cc-manager/reports';

export async function fetchCcmReportCatalog() {
  const res = await apiClient.get<ApiSuccessResponse<CcmReportCatalogResponse>>(`${BASE}/catalog`);
  return res.data;
}

export async function fetchCcmReportFilters() {
  const res = await apiClient.get<ApiSuccessResponse<CcmReportFilterOptions>>(`${BASE}/filters`);
  return res.data;
}

export async function fetchCcmReport(reportCodeOrSlug: string, params: CcmReportQueryParams) {
  const res = await apiClient.get<ApiSuccessResponse<CcmReportResponse>>(
    `${BASE}/${encodeURIComponent(reportCodeOrSlug)}`,
    {
      params: {
        ...params,
        bypass_cache: params.bypass_cache ? 'true' : undefined,
      } as Record<string, string | number | undefined>,
    },
  );
  return res.data;
}

export async function downloadCcmReportExcel(
  reportCodeOrSlug: string,
  params: CcmReportQueryParams,
): Promise<string> {
  const qs = new URLSearchParams({ format: 'excel' });
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '' && v !== 'all' && k !== 'bypass_cache') qs.set(k, String(v));
  }
  const url = `${getApiBaseUrl()}${BASE}/${encodeURIComponent(reportCodeOrSlug)}/export?${qs.toString()}`;
  const token = getAccessToken();
  const res = await fetch(url, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new ApiClientError('Failed to export report', res.status, 'EXPORT_FAILED');
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const fileName = match?.[1] ?? `${reportCodeOrSlug}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
  return fileName;
}
