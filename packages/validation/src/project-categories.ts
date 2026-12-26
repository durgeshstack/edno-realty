export type FieldKey =
  | 'total_floors'
  | 'parking'
  | 'amenities'
  | 'dimensions'
  | 'road_width_ft'
  | 'power_kva';

export interface SubCategoryFieldConfig {
  visible: FieldKey[];
  required: FieldKey[];
}

export type FieldConfigMap = Record<string, SubCategoryFieldConfig>;

/**
 * Union of visible & required fields across all selected sub-categories.
 * Required fields are always forced into visible as a safety net.
 */
export function computeEffectiveFieldConfig(
  subCategoryCodes: string[],
  configMap: FieldConfigMap,
): SubCategoryFieldConfig {
  const visible = new Set<FieldKey>();
  const required = new Set<FieldKey>();

  for (const code of subCategoryCodes) {
    const cfg = configMap[code];
    if (!cfg) continue;
    for (const f of cfg.visible) visible.add(f);
    for (const f of cfg.required) required.add(f);
  }

  for (const f of required) visible.add(f);

  return {
    visible: Array.from(visible),
    required: Array.from(required),
  };
}

/**
 * Remove hidden / empty attribute keys before submit or DB write.
 */
export function sanitizeProjectAttributes(
  attributes: Record<string, unknown>,
  subCategoryCodes: string[],
  configMap: FieldConfigMap,
): Record<string, unknown> {
  const { visible } = computeEffectiveFieldConfig(subCategoryCodes, configMap);
  const allowed = new Set<string>(visible);
  const cleaned: Record<string, unknown> = {};

  for (const [k, v] of Object.entries(attributes ?? {})) {
    if (!allowed.has(k)) continue;
    if (v === '' || v === null || v === undefined) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    cleaned[k] = v;
  }

  return cleaned;
}

export const RERA_REGEX = /^[A-Z]{2,4}(?:\/[A-Z]+)*\/\d{4}\/\d{3,6}$/;

export const RERA_PATTERN_BY_STATE: Record<string, RegExp> = {
  RJ: /^RAJ\/(?:P|RAA)\/\d{4}\/\d{4,5}$/,
  MH: /^MH\/(?:PR|RAA|HAA)\/\d{4}\/\d{4,5}$/,
};

export const DIMENSIONS_REGEX = /^\d+(\.\d+)?\s*[x×]\s*\d+(\.\d+)?\s*(ft|m)$/i;

export function validateReraNumber(
  raw: string,
  stateCode?: string | null,
): { valid: boolean; normalized: string; error?: string } {
  const normalized = raw.trim().toUpperCase();
  if (normalized.length < 10 || normalized.length > 30) {
    return {
      valid: false,
      normalized,
      error: 'Invalid RERA format. Expected e.g. RAJ/P/2023/12345',
    };
  }
  const statePattern = stateCode ? RERA_PATTERN_BY_STATE[stateCode.trim().toUpperCase()] : undefined;
  const pattern = statePattern ?? RERA_REGEX;
  if (!pattern.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Invalid RERA format. Expected e.g. RAJ/P/2023/12345',
    };
  }
  return { valid: true, normalized };
}

export const INDIA_BOUNDS = {
  minLat: 6.5,
  maxLat: 37.5,
  minLng: 68.0,
  maxLng: 97.5,
} as const;

export function isWithinIndia(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return (
    lat >= INDIA_BOUNDS.minLat &&
    lat <= INDIA_BOUNDS.maxLat &&
    lng >= INDIA_BOUNDS.minLng &&
    lng <= INDIA_BOUNDS.maxLng
  );
}

export function isWithinCityRadius(
  lat: number,
  lng: number,
  cityCenter: { lat: number; lng: number },
  radiusKm = 100,
): boolean {
  const R = 6371;
  const dLat = ((lat - cityCenter.lat) * Math.PI) / 180;
  const dLng = ((lng - cityCenter.lng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((cityCenter.lat * Math.PI) / 180) *
      Math.cos((lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  const d = 2 * R * Math.asin(Math.sqrt(a));
  return d <= radiusKm;
}

export function validateProjectCoordinates(
  lat: number,
  lng: number,
  city?: { name: string; centerLat: number | null; centerLng: number | null; radiusKm?: number | null },
): { valid: boolean; error?: string } {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { valid: false, error: 'Latitude and longitude must be valid numbers' };
  }
  if (!isWithinIndia(lat, lng)) {
    return { valid: false, error: 'Location must be within India' };
  }
  if (
    city &&
    city.centerLat !== null &&
    city.centerLng !== null &&
    Number.isFinite(city.centerLat) &&
    Number.isFinite(city.centerLng)
  ) {
    const radius = city.radiusKm && city.radiusKm > 0 ? city.radiusKm : 100;
    if (!isWithinCityRadius(lat, lng, { lat: city.centerLat, lng: city.centerLng }, radius)) {
      return { valid: false, error: `Location must be within ${radius}km of ${city.name}` };
    }
  }
  return { valid: true };
}
