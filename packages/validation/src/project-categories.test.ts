import { describe, expect, it } from 'vitest';
import {
  computeEffectiveFieldConfig,
  DIMENSIONS_REGEX,
  isWithinCityRadius,
  isWithinIndia,
  sanitizeProjectAttributes,
  validateProjectCoordinates,
  validateReraNumber,
  type FieldConfigMap,
} from './project-categories.js';

const MOCK_CONFIG: FieldConfigMap = {
  APARTMENT: { visible: ['total_floors', 'parking', 'amenities'], required: ['total_floors', 'parking'] },
  PLOT: { visible: ['amenities', 'dimensions', 'road_width_ft'], required: ['dimensions'] },
  FACTORY: { visible: ['total_floors', 'parking', 'amenities', 'power_kva'], required: ['power_kva'] },
};

describe('project-categories utilities (v1.1)', () => {
  it('computes union of visible and required fields for mixed projects', () => {
    const cfg = computeEffectiveFieldConfig(['APARTMENT', 'PLOT'], MOCK_CONFIG);
    expect(cfg.visible).toEqual(
      expect.arrayContaining(['total_floors', 'parking', 'amenities', 'dimensions', 'road_width_ft']),
    );
    expect(cfg.visible).not.toContain('power_kva');
    expect(cfg.required).toEqual(expect.arrayContaining(['total_floors', 'parking', 'dimensions']));
  });

  it('strips hidden and empty attributes before submit', () => {
    const cleaned = sanitizeProjectAttributes(
      {
        total_floors: 12,
        parking: 250,
        amenities: ['pool'],
        power_kva: 500, // hidden for APARTMENT + PLOT
        dimensions: '', // empty
      },
      ['APARTMENT', 'PLOT'],
      MOCK_CONFIG,
    );
    expect(cleaned).toEqual({ total_floors: 12, parking: 250, amenities: ['pool'] });
    expect(cleaned.power_kva).toBeUndefined();
    expect(cleaned.dimensions).toBeUndefined();
  });

  it('validates RERA numbers strictly and rejects malformed values', () => {
    expect(validateReraNumber('RAJ/P/2023/12345', 'RJ').valid).toBe(true);
    expect(validateReraNumber('TESFHHJKL:', 'RJ').valid).toBe(false);
    expect(validateReraNumber('INVALID', 'RJ').valid).toBe(false);
    expect(validateReraNumber('MH/PR/2024/12345', 'MH').valid).toBe(true);
    expect(validateReraNumber('UP/P/2025/1234', null).valid).toBe(true);
  });

  it('rejects out-of-India and out-of-city-radius coordinates', () => {
    // Indonesia pin from bug report
    expect(isWithinIndia(-3.509698, 119.119564)).toBe(false);
    expect(validateProjectCoordinates(-3.509698, 119.119564).error).toBe('Location must be within India');

    // Jaipur pin within 100km of Jaipur center
    expect(isWithinIndia(26.9124, 75.7873)).toBe(true);
    expect(isWithinCityRadius(26.9124, 75.7873, { lat: 26.9124, lng: 75.7873 }, 100)).toBe(true);

    // Mumbai pin outside 100km of Jaipur
    const res = validateProjectCoordinates(19.076, 72.8777, {
      name: 'Jaipur',
      centerLat: 26.9124,
      centerLng: 75.7873,
      radiusKm: 100,
    });
    expect(res.valid).toBe(false);
    expect(res.error).toBe('Location must be within 100km of Jaipur');
  });

  it('validates plot dimensions format', () => {
    expect(DIMENSIONS_REGEX.test('30x50 ft')).toBe(true);
    expect(DIMENSIONS_REGEX.test('12.5 × 20 m')).toBe(true);
    expect(DIMENSIONS_REGEX.test('invalid')).toBe(false);
  });
});
