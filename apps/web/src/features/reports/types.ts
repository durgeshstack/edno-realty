import type {
  ReportCacheSource,
  ReportChartType,
  ReportCode,
  ReportExportFormat,
} from '@real-estate/shared';

export interface ReportFilterState {
  from: string;
  to: string;
  preset: 'today' | 'week' | 'month' | 'quarter' | 'year' | 'custom';
  city_id: number | null;
  builder_id: number | null;
  project_id: number | null;
  partner_id: number | null;
  employee_id: number | null;
  cities: number[];
  source: string | null;
  status: string | null;
  category: string | null;
  role: string | null;
  severity: string | null;
  type: string | null;
}

export interface ReportSummaryCard {
  label: string;
  value: string;
  sublabel?: string;
}

export interface ReportChartDatum {
  label: string;
  value: number;
  secondary?: number;
  color?: string;
}

export interface ReportChartConfig {
  type: ReportChartType;
  title: string;
  value_label: string;
  secondary_label?: string;
  data: ReportChartDatum[];
}

export interface ReportColumnDef {
  key: string;
  label: string;
  sortable?: boolean;
  align?: 'left' | 'right';
  format?: 'text' | 'number' | 'currency' | 'percent' | 'date' | 'status';
  link_prefix?: string;
  link_id_key?: string;
}

export interface ReportRow {
  id: string;
  [key: string]: string | number | null | undefined;
}

export interface ReportDataPayload {
  report_code: ReportCode;
  report_name: string;
  summary: ReportSummaryCard[];
  charts: ReportChartConfig[];
  columns: ReportColumnDef[];
  rows: ReportRow[];
  total_rows: number;
  export_estimated_rows: number;
  page: number;
  per_page: number;
  total_pages: number;
  generated_at: string;
  cache: {
    source: ReportCacheSource;
    ttl_seconds: number;
    hit: boolean;
  };
}

export interface SavedReportFilterItem {
  id: number;
  user_id: number;
  report_code: ReportCode;
  filter_name: string;
  filter_config: Partial<ReportFilterState>;
  is_default: boolean;
  created_at: string;
}

export interface ReportExportHistoryItem {
  id: number;
  report_code: ReportCode;
  report_name: string;
  user_id: number;
  user_name: string;
  user_city_id: number | null;
  export_format: ReportExportFormat;
  filters: Partial<ReportFilterState>;
  row_count: number;
  file_name: string;
  file_size_bytes: number;
  status: 'completed' | 'failed';
  created_at: string;
}

export interface DemoRolePersona {
  id: number;
  role: string;
  label: string;
  name: string;
  city_id: number | null;
  partner_id: number | null;
  builder_id: number | null;
}
