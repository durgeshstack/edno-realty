import { describe, expect, it } from 'vitest';
import {
  projectDetailQuerySchema,
  projectIdParamSchema,
  projectSimilarQuerySchema,
  projectUnitsQuerySchema,
} from './customer-projects.schema.js';
import { slugifyProjectName } from './customer-projects.service.js';

describe('customer-projects helpers & schemas (CP-02)', () => {
  describe('slugifyProjectName', () => {
    it('creates clean SEO slugs', () => {
      expect(slugifyProjectName('Green Valley Residency')).toBe('green-valley-residency');
      expect(slugifyProjectName('  Skyline Towers — Phase 2! ')).toBe('skyline-towers-phase-2');
      expect(slugifyProjectName('***')).toBe('project');
    });
  });

  describe('projectUnitsQuerySchema', () => {
    it('applies defaults for pagination and sorting', () => {
      const parsed = projectUnitsQuerySchema.parse({});
      expect(parsed.page).toBe(1);
      expect(parsed.limit).toBe(20);
      expect(parsed.sort_by).toBe('unit_number');
      expect(parsed.sort_order).toBe('asc');
      expect(parsed.bhk).toBeUndefined();
      expect(parsed.unit_type).toBeUndefined();
    });

    it('parses filter and sort options cleanly', () => {
      const parsed = projectUnitsQuerySchema.parse({
        unit_type: '3 BHK',
        bhk: '3',
        sort_by: 'price',
        sort_order: 'desc',
        page: '2',
        limit: '20',
      });
      expect(parsed.unit_type).toBe('3 BHK');
      expect(parsed.bhk).toBe('3');
      expect(parsed.sort_by).toBe('price');
      expect(parsed.sort_order).toBe('desc');
      expect(parsed.page).toBe(2);
    });

    it('normalizes "all" values to undefined', () => {
      const parsed = projectUnitsQuerySchema.parse({ unit_type: 'all', bhk: 'all' });
      expect(parsed.unit_type).toBeUndefined();
      expect(parsed.bhk).toBeUndefined();
    });

    it('rejects unsupported sort_by or bhk values', () => {
      expect(projectUnitsQuerySchema.safeParse({ sort_by: 'invalid_col' }).success).toBe(false);
      expect(projectUnitsQuerySchema.safeParse({ bhk: '9' }).success).toBe(false);
    });
  });

  describe('param, detail, and similar schemas', () => {
    it('validates positive integer project IDs', () => {
      expect(projectIdParamSchema.parse({ id: '42' }).id).toBe(42);
      expect(projectIdParamSchema.safeParse({ id: '0' }).success).toBe(false);
      expect(projectIdParamSchema.safeParse({ id: 'abc' }).success).toBe(false);
    });

    it('validates optional origin coords on detail query', () => {
      const parsed = projectDetailQuerySchema.parse({ lat: '26.91', lng: '75.78' });
      expect(parsed.lat).toBe(26.91);
      expect(parsed.lng).toBe(75.78);
      expect(projectDetailQuerySchema.safeParse({ lat: '120' }).success).toBe(false);
    });

    it('bounds similar projects limit between 1 and 6', () => {
      expect(projectSimilarQuerySchema.parse({}).limit).toBe(4);
      expect(projectSimilarQuerySchema.safeParse({ limit: '10' }).success).toBe(false);
    });
  });
});
