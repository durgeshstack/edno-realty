import { describe, expect, it } from 'vitest';
import { buildProjectDetailHref, slugifyProjectName } from './slug';

describe('property-detail slug helpers (CP-02)', () => {
  it('slugifies project names safely', () => {
    expect(slugifyProjectName('Green Valley Residency')).toBe('green-valley-residency');
    expect(slugifyProjectName('Apex @ Ajmer Road!')).toBe('apex-ajmer-road');
    expect(slugifyProjectName('   ')).toBe('project');
  });

  it('builds SEO-friendly detail hrefs with optional origin coords', () => {
    expect(buildProjectDetailHref(25, 'Green Valley Residency')).toBe(
      '/projects/25/green-valley-residency',
    );
    expect(
      buildProjectDetailHref(25, 'Green Valley Residency', {
        latitude: 26.8689,
        longitude: 75.7123,
      }),
    ).toBe('/projects/25/green-valley-residency?lat=26.8689&lng=75.7123');
  });
});
