import type {
  ActiveDataCheckResult,
  CityAdminUser,
  CityAuditEvent,
  CityRecord,
  CityStatus,
  CsvInvalidRow,
  CsvValidRow,
  CsvValidationResult,
  StateRecord,
} from '../../types';

export const MAX_CSV_ROWS = 1000;

/**
 * 36 Indian States & Union Territories (read-only dropdown source per RESPONSIBILITY-03 §5).
 */
export const INDIAN_STATES: StateRecord[] = [
  { id: 1, name: 'Andhra Pradesh', code: 'AP' },
  { id: 2, name: 'Arunachal Pradesh', code: 'AR' },
  { id: 3, name: 'Assam', code: 'AS' },
  { id: 4, name: 'Bihar', code: 'BR' },
  { id: 5, name: 'Chhattisgarh', code: 'CG' },
  { id: 6, name: 'Goa', code: 'GA' },
  { id: 7, name: 'Gujarat', code: 'GJ' },
  { id: 8, name: 'Haryana', code: 'HR' },
  { id: 9, name: 'Himachal Pradesh', code: 'HP' },
  { id: 10, name: 'Jharkhand', code: 'JH' },
  { id: 11, name: 'Karnataka', code: 'KA' },
  { id: 12, name: 'Kerala', code: 'KL' },
  { id: 13, name: 'Madhya Pradesh', code: 'MP' },
  { id: 14, name: 'Maharashtra', code: 'MH' },
  { id: 15, name: 'Manipur', code: 'MN' },
  { id: 16, name: 'Meghalaya', code: 'ML' },
  { id: 17, name: 'Mizoram', code: 'MZ' },
  { id: 18, name: 'Nagaland', code: 'NL' },
  { id: 19, name: 'Odisha', code: 'OD' },
  { id: 20, name: 'Punjab', code: 'PB' },
  { id: 21, name: 'Rajasthan', code: 'RJ' },
  { id: 22, name: 'Sikkim', code: 'SK' },
  { id: 23, name: 'Tamil Nadu', code: 'TN' },
  { id: 24, name: 'Telangana', code: 'TS' },
  { id: 25, name: 'Tripura', code: 'TR' },
  { id: 26, name: 'Uttar Pradesh', code: 'UP' },
  { id: 27, name: 'Uttarakhand', code: 'UK' },
  { id: 28, name: 'West Bengal', code: 'WB' },
  { id: 29, name: 'Andaman and Nicobar Islands', code: 'AN' },
  { id: 30, name: 'Chandigarh', code: 'CH' },
  { id: 31, name: 'Dadra and Nagar Haveli and Daman and Diu', code: 'DN' },
  { id: 32, name: 'Delhi', code: 'DL' },
  { id: 33, name: 'Jammu and Kashmir', code: 'JK' },
  { id: 34, name: 'Ladakh', code: 'LA' },
  { id: 35, name: 'Lakshadweep', code: 'LD' },
  { id: 36, name: 'Puducherry', code: 'PY' },
];

export const INITIAL_CITY_ADMINS: CityAdminUser[] = [
  { id: 10, name: 'Rahul Sharma', email: 'rahul@ednorealty.com', mobile: '9876543210', city_id: 1 },
  { id: 11, name: 'Priya Singh', email: 'priya@ednorealty.com', mobile: '9876543211', city_id: 2 },
  { id: 12, name: 'Amit Verma', email: 'amit@ednorealty.com', mobile: '9876543212', city_id: 3 },
  { id: 13, name: 'Neha Patel', email: 'neha@ednorealty.com', mobile: '9876543213', city_id: null },
  { id: 14, name: 'Vikram Joshi', email: 'vikram@ednorealty.com', mobile: '9876543214', city_id: null },
  { id: 15, name: 'Sneha Mehta', email: 'sneha@ednorealty.com', mobile: '9876543215', city_id: null },
];

export const INITIAL_CITIES: CityRecord[] = [
  {
    id: 1,
    name: 'Jaipur',
    slug: 'jaipur',
    state: { id: 21, name: 'Rajasthan', code: 'RJ' },
    city_admin_id: 10,
    status: 'active',
    is_deleted: false,
    deleted_at: null,
    stats: {
      active_partners: 5,
      active_builders: 3,
      active_projects: 12,
      total_leads: 2400,
      total_bookings: 140,
      leads_this_month: 180,
      bookings_this_month: 12,
    },
    created_by: 'Super Admin',
    created_at: '2026-10-01T09:30:00Z',
    updated_at: '2026-12-20T09:00:00Z',
  },
  {
    id: 2,
    name: 'Delhi',
    slug: 'delhi',
    state: { id: 32, name: 'Delhi', code: 'DL' },
    city_admin_id: 11,
    status: 'active',
    is_deleted: false,
    deleted_at: null,
    stats: {
      active_partners: 8,
      active_builders: 4,
      active_projects: 15,
      total_leads: 1800,
      total_bookings: 110,
      leads_this_month: 145,
      bookings_this_month: 9,
    },
    created_by: 'Super Admin',
    created_at: '2026-10-05T11:00:00Z',
    updated_at: '2026-12-18T14:20:00Z',
  },
  {
    id: 3,
    name: 'Ahmedabad',
    slug: 'ahmedabad',
    state: { id: 7, name: 'Gujarat', code: 'GJ' },
    city_admin_id: 12,
    status: 'active',
    is_deleted: false,
    deleted_at: null,
    stats: {
      active_partners: 6,
      active_builders: 3,
      active_projects: 9,
      total_leads: 1620,
      total_bookings: 104,
      leads_this_month: 128,
      bookings_this_month: 8,
    },
    created_by: 'Super Admin',
    created_at: '2026-10-12T10:15:00Z',
    updated_at: '2026-12-15T16:40:00Z',
  },
  {
    id: 4,
    name: 'Lucknow',
    slug: 'lucknow',
    state: { id: 26, name: 'Uttar Pradesh', code: 'UP' },
    city_admin_id: null,
    status: 'active',
    is_deleted: false,
    deleted_at: null,
    stats: {
      active_partners: 0,
      active_builders: 0,
      active_projects: 0,
      total_leads: 120,
      total_bookings: 4,
      leads_this_month: 14,
      bookings_this_month: 0,
    },
    created_by: 'Super Admin',
    created_at: '2026-11-02T08:45:00Z',
    updated_at: '2026-11-28T12:10:00Z',
  },
  {
    id: 5,
    name: 'Indore',
    slug: 'indore',
    state: { id: 13, name: 'Madhya Pradesh', code: 'MP' },
    city_admin_id: null,
    status: 'inactive',
    is_deleted: false,
    deleted_at: null,
    stats: {
      active_partners: 0,
      active_builders: 0,
      active_projects: 0,
      total_leads: 0,
      total_bookings: 0,
      leads_this_month: 0,
      bookings_this_month: 0,
    },
    created_by: 'Super Admin',
    created_at: '2026-11-18T13:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
  },
  {
    id: 6,
    name: 'Udaipur',
    slug: 'udaipur',
    state: { id: 21, name: 'Rajasthan', code: 'RJ' },
    city_admin_id: null,
    status: 'active',
    is_deleted: false,
    deleted_at: null,
    stats: {
      active_partners: 2,
      active_builders: 1,
      active_projects: 3,
      total_leads: 340,
      total_bookings: 18,
      leads_this_month: 32,
      bookings_this_month: 2,
    },
    created_by: 'Super Admin',
    created_at: '2026-11-22T09:15:00Z',
    updated_at: '2026-12-10T11:30:00Z',
  },
  {
    id: 7,
    name: 'Bhopal',
    slug: 'bhopal',
    state: { id: 13, name: 'Madhya Pradesh', code: 'MP' },
    city_admin_id: null,
    status: 'inactive',
    is_deleted: true,
    deleted_at: '2026-12-12T15:00:00Z',
    stats: {
      active_partners: 0,
      active_builders: 0,
      active_projects: 0,
      total_leads: 18,
      total_bookings: 0,
      leads_this_month: 0,
      bookings_this_month: 0,
    },
    created_by: 'Super Admin',
    created_at: '2026-10-20T10:00:00Z',
    updated_at: '2026-12-12T15:00:00Z',
  },
];

export const INITIAL_CITY_AUDIT_LOGS: CityAuditEvent[] = [
  {
    id: 'log-1',
    city_id: 1,
    action: 'assign_admin',
    summary: 'Admin assigned: Rahul Sharma (rahul@ednorealty.com)',
    actor: 'Super Admin',
    timestamp: '2026-12-20T09:00:00Z',
  },
  {
    id: 'log-2',
    city_id: 1,
    action: 'create',
    summary: 'City created: Jaipur (RJ), slug: jaipur',
    actor: 'Super Admin',
    timestamp: '2026-10-01T09:30:00Z',
  },
  {
    id: 'log-3',
    city_id: 2,
    action: 'assign_admin',
    summary: 'Admin assigned: Priya Singh (priya@ednorealty.com)',
    actor: 'Super Admin',
    timestamp: '2026-12-18T14:20:00Z',
  },
  {
    id: 'log-4',
    city_id: 7,
    action: 'delete',
    summary: 'City soft-deleted (is_deleted → true)',
    actor: 'Super Admin',
    timestamp: '2026-12-12T15:00:00Z',
  },
];

/**
 * Generates a unique global slug from city name; appends state code on collision.
 */
export function generateCitySlug(
  cityName: string,
  stateCode: string,
  existingCities: CityRecord[],
): string {
  const baseSlug = cityName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');

  const taken = new Set(existingCities.map((c) => c.slug.toLowerCase()));
  if (!taken.has(baseSlug)) return baseSlug;

  const withState = `${baseSlug}-${stateCode.toLowerCase()}`;
  if (!taken.has(withState)) return withState;

  let suffix = 2;
  while (taken.has(`${withState}-${suffix}`)) suffix += 1;
  return `${withState}-${suffix}`;
}

export function checkCityActiveData(city: CityRecord): ActiveDataCheckResult {
  const active_partners = city.stats.active_partners;
  const active_builders = city.stats.active_builders;
  const active_projects = city.stats.active_projects;
  const hasActive = active_partners > 0 || active_builders > 0 || active_projects > 0;
  return {
    can_delete: !hasActive,
    can_change_status: !hasActive,
    active_data: {
      active_partners,
      active_builders,
      active_projects,
    },
  };
}

export function formatISTDateTime(iso: string): string {
  try {
    return `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso))} IST`;
  } catch {
    return iso;
  }
}

export const CSV_TEMPLATE_CONTENT = [
  'state_code,city_name,status',
  'RJ,Jodhpur,active',
  'MH,Nagpur,active',
  'GJ,Vadodara,active',
  'KA,Mysuru,inactive',
].join('\n');

/**
 * Validates CSV text (`state_code,city_name,status`) against existing DB cities and intra-CSV duplicates.
 */
export function validateCitiesCsv(
  csvText: string,
  existingCities: CityRecord[],
): CsvValidationResult | { error: string } {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { error: 'CSV file is empty.' };
  }

  const headerLine = (lines[0] ?? '').toLowerCase().replace(/\s+/g, '');
  if (headerLine !== 'state_code,city_name,status' && headerLine !== 'state_code,city_name') {
    return { error: 'Invalid header. Expected: state_code,city_name,status' };
  }

  const dataLines = lines.slice(1);
  if (dataLines.length === 0) {
    return { error: 'CSV has no data rows.' };
  }
  if (dataLines.length > MAX_CSV_ROWS) {
    return { error: `CSV exceeds maximum limit of ${MAX_CSV_ROWS} rows (found ${dataLines.length}).` };
  }

  const stateByCode = new Map(INDIAN_STATES.map((s) => [s.code.toUpperCase(), s]));
  const existingPairs = new Set(
    existingCities
      .filter((c) => !c.is_deleted)
      .map((c) => `${c.state.code.toUpperCase()}::${c.name.trim().toLowerCase()}`),
  );
  const seenInCsv = new Set<string>();

  const valid_rows: CsvValidRow[] = [];
  const invalid_rows: CsvInvalidRow[] = [];

  dataLines.forEach((line, index) => {
    const row_number = index + 2;
    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const stateCodeRaw = (cols[0] ?? '').toUpperCase();
    const cityNameRaw = cols[1] ?? '';
    const statusRaw = (cols[2] ?? 'active').toLowerCase() || 'active';

    const state = stateByCode.get(stateCodeRaw);
    if (!state) {
      invalid_rows.push({
        row_number,
        state_code: stateCodeRaw || '(empty)',
        city_name: cityNameRaw || '(empty)',
        status: statusRaw,
        error: `Invalid state code: ${stateCodeRaw || '(empty)'}`,
      });
      return;
    }

    if (cityNameRaw.length < 2 || cityNameRaw.length > 100) {
      invalid_rows.push({
        row_number,
        state_code: stateCodeRaw,
        city_name: cityNameRaw || '(empty)',
        status: statusRaw,
        error: 'Invalid city name (must be 2–100 characters)',
      });
      return;
    }

    if (statusRaw !== 'active' && statusRaw !== 'inactive') {
      invalid_rows.push({
        row_number,
        state_code: stateCodeRaw,
        city_name: cityNameRaw,
        status: statusRaw,
        error: `Invalid status "${statusRaw}" (expected active or inactive)`,
      });
      return;
    }

    const pairKey = `${stateCodeRaw}::${cityNameRaw.toLowerCase()}`;
    if (existingPairs.has(pairKey)) {
      invalid_rows.push({
        row_number,
        state_code: stateCodeRaw,
        city_name: cityNameRaw,
        status: statusRaw,
        error: 'City already exists in this state',
      });
      return;
    }

    if (seenInCsv.has(pairKey)) {
      invalid_rows.push({
        row_number,
        state_code: stateCodeRaw,
        city_name: cityNameRaw,
        status: statusRaw,
        error: 'Duplicate in CSV',
      });
      return;
    }

    seenInCsv.add(pairKey);
    valid_rows.push({
      row_number,
      state_code: stateCodeRaw,
      state_id: state.id,
      state_name: state.name,
      city_name: cityNameRaw,
      status: statusRaw as CityStatus,
    });
  });

  return {
    valid_rows,
    invalid_rows,
    summary: {
      total_rows: dataLines.length,
      valid: valid_rows.length,
      invalid: invalid_rows.length,
    },
  };
}
