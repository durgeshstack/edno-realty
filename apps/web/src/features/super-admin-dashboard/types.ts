import type { DashboardDateRangePreset } from '@real-estate/shared';

export type {
  DashboardActivityFeedItem as ActivityFeedItem,
  DashboardAlerts as AlertsPayload,
  DashboardCityPerformanceRow as CityPerformanceRow,
  DashboardCommissionResponse as CommissionSummaryPayload,
  DashboardDateRangePreset as DateRangePreset,
  DashboardEmployeePerformanceItem as EmployeePerformanceItem,
  DashboardFilterOptionsResponse as DashboardFilterOptions,
  DashboardFinanceResponse as FinanceSummaryPayload,
  DashboardKpiSummary as KpiSummaryPayload,
  DashboardLeadFunnelResponse as LeadFunnelPayload,
  DashboardProjectFilterOption as ProjectFilterOption,
  DashboardTopPartnerItem as TopPartnerItem,
} from '@real-estate/shared';

export interface DashboardFiltersState {
  preset: DashboardDateRangePreset;
  from: string;
  to: string;
  city: string[];
  builder: string[];
  project: string[];
  source: string[];
}
