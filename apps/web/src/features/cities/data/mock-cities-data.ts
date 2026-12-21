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
} from '../types';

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

export const INITIAL_CITY_ADMINS: CityAdminUser[] = [];

export const INITIAL_CITIES: CityRecord[] = [];

export const INITIAL_CITY_AUDIT_LOGS: CityAuditEvent[] = [];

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
