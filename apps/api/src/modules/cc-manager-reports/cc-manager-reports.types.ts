import type { CcmReportCode } from './cc-manager-reports.constants.js';

export interface CcmReportColumn {
  key: string;
  label: string;
  sortable: boolean;
  align?: 'left' | 'right';
}

export interface CcmReportChartPoint {
  label: string;
  value: number;
  secondaryValue?: number;
}

export interface CcmReportChart {
  type: 'funnel' | 'pie' | 'bar' | 'line';
  label: string;
  secondaryLabel?: string;
  data: CcmReportChartPoint[];
}

export type CcmReportRow = Record<string, string | number | null>;

export interface CcmReportResponse {
  report_code: CcmReportCode;
  report_slug: string;
  report_name: string;
  report_description: string;
  scope: {
    city: { id: number; name: string };
    team_size: number;
  };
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
    columns: CcmReportColumn[];
    rows: CcmReportRow[];
  };
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
  generated_at: string;
  cache: {
    source: 'cache' | 'live';
    ttl_seconds: number;
  };
}
