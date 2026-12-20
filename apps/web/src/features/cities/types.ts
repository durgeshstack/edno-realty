export type CityStatus = 'active' | 'inactive';

export interface StateRecord {
  id: number;
  name: string;
  code: string;
}

export interface CityAdminUser {
  id: number;
  name: string;
  email: string;
  mobile: string;
  city_id: number | null;
}

export interface CityStats {
  active_partners: number;
  active_builders: number;
  active_projects: number;
  total_leads: number;
  total_bookings: number;
  leads_this_month: number;
  bookings_this_month: number;
}

export interface CityAuditEvent {
  id: string;
  city_id: number;
  action:
    | 'create'
    | 'update'
    | 'delete'
    | 'restore'
    | 'assign_admin'
    | 'unassign_admin'
    | 'bulk_create';
  summary: string;
  actor: string;
  timestamp: string;
}

export interface CityRecord {
  id: number;
  name: string;
  slug: string;
  state: StateRecord;
  city_admin_id: number | null;
  status: CityStatus;
  is_deleted: boolean;
  deleted_at: string | null;
  stats: CityStats;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ActiveDataCheckResult {
  can_delete: boolean;
  can_change_status: boolean;
  active_data: {
    active_partners: number;
    active_builders: number;
    active_projects: number;
  };
}

export interface CsvValidRow {
  row_number: number;
  state_code: string;
  state_id: number;
  state_name: string;
  city_name: string;
  status: CityStatus;
}

export interface CsvInvalidRow {
  row_number: number;
  state_code: string;
  city_name: string;
  status: string;
  error: string;
}

export interface CsvValidationResult {
  valid_rows: CsvValidRow[];
  invalid_rows: CsvInvalidRow[];
  summary: {
    total_rows: number;
    valid: number;
    invalid: number;
  };
}
