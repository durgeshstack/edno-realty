import { describe, expect, it } from 'vitest';
import {
  customerMapsAutocompleteQuerySchema,
  customerMapsReverseGeocodeQuerySchema,
  discoveryProjectIdParamSchema,
  discoveryProjectsQuerySchema,
} from './customer-discovery.schema.js';
import { calculateHaversineKm } from './customer-discovery.service.js';

describe('customer-discovery helpers & schemas (CP-01)', () => {
  describe('calculateHaversineKm', () => {
    it('returns 0 for identical coordinates', () => {
      expect(calculateHaversineKm(26.9124, 75.7873, 26.9124, 75.7873)).toBe(0);
    });

    it('computes realistic distance between Jaipur Ajmer Road and MI Road', () => {
      const dist = calculateHaversineKm(26.8689, 75.7123, 26.9154, 75.8142);
      expect(dist).toBeGreaterThan(9);
      expect(dist).toBeLessThan(13);
    });

    it('computes approximate distance between Jaipur and Delhi', () => {
      const dist = calculateHaversineKm(26.9124, 75.7873, 28.6139, 77.209);
      expect(dist).toBeGreaterThan(220);
      expect(dist).toBeLessThan(260);
    });
  });

  describe('discoveryProjectsQuerySchema', () => {
    it('uses sensible defaults when empty', () => {
      const parsed = discoveryProjectsQuerySchema.parse({});
      expect(parsed.page).toBe(1);
      expect(parsed.limit).toBe(20);
      expect(parsed.sort_by).toBe('relevance');
      expect(parsed.city_id).toBeUndefined();
      expect(parsed.radius_km).toBeUndefined();
    });

    it('parses full filter query params cleanly', () => {
      const parsed = discoveryProjectsQuerySchema.parse({
        city_id: '1',
        q: 'green valley',
        latitude: '26.8689',
        longitude: '75.7123',
        radius_km: '10',
        project_type: 'Residential',
        property_type: '3 BHK',
        bhk: '3',
        min_price: '4000000',
        max_price: '7000000',
        builder_id: '2',
        sort_by: 'price_low',
        page: '2',
        limit: '20',
      });

      expect(parsed.city_id).toBe(1);
      expect(parsed.radius_km).toBe(10);
      expect(parsed.project_type).toBe('residential');
      expect(parsed.bhk).toBe('3');
      expect(parsed.min_price).toBe(4000000);
      expect(parsed.max_price).toBe(7000000);
      expect(parsed.builder_id).toBe(2);
      expect(parsed.sort_by).toBe('price_low');
      expect(parsed.page).toBe(2);
    });

    it('normalizes "all" and "any" values to undefined', () => {
      const parsed = discoveryProjectsQuerySchema.parse({
        city_id: 'all',
        radius_km: 'any',
        project_type: 'all',
        property_type: 'all',
        bhk: 'all',
      });

      expect(parsed.city_id).toBeUndefined();
      expect(parsed.radius_km).toBeUndefined();
      expect(parsed.project_type).toBeUndefined();
      expect(parsed.property_type).toBeUndefined();
      expect(parsed.bhk).toBeUndefined();
    });

    it('rejects unsupported radius values', () => {
      const res = discoveryProjectsQuerySchema.safeParse({ radius_km: '7' });
      expect(res.success).toBe(false);
    });

    it('rejects out-of-range coordinates', () => {
      expect(discoveryProjectsQuerySchema.safeParse({ latitude: '95' }).success).toBe(false);
      expect(discoveryProjectsQuerySchema.safeParse({ longitude: '190' }).success).toBe(false);
    });

    it('rejects limits above 100', () => {
      expect(discoveryProjectsQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
    });
  });

  describe('maps & param schemas', () => {
    it('validates autocomplete minimum query length', () => {
      expect(customerMapsAutocompleteQuerySchema.safeParse({ q: 'a' }).success).toBe(false);
      expect(customerMapsAutocompleteQuerySchema.safeParse({ q: 'Ajmer Road' }).success).toBe(true);
    });

    it('validates reverse geocode lat/lng bounds', () => {
      expect(
        customerMapsReverseGeocodeQuerySchema.safeParse({ lat: '26.91', lng: '75.78' }).success,
      ).toBe(true);
      expect(
        customerMapsReverseGeocodeQuerySchema.safeParse({ lat: 'bad', lng: '75.78' }).success,
      ).toBe(false);
    });

    it('validates project id param', () => {
      expect(discoveryProjectIdParamSchema.parse({ id: '25' }).id).toBe(25);
      expect(discoveryProjectIdParamSchema.safeParse({ id: '0' }).success).toBe(false);
    });
  });
});
