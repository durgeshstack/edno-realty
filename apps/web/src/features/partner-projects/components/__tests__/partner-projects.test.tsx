import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { partnerProjectsApi } from '../../api/partner-projects-api';
import { PartnerProjectsPage } from '../partner-projects-page';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
  }
});

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('PartnerProjectsPage (PP-03)', () => {
  it('renders mapped-city published projects in card view and supports list toggle', async () => {
    vi.spyOn(partnerProjectsApi, 'list').mockResolvedValue({
      data: [
        {
          id: 25,
          project_code: 'PRJ0025',
          name: 'Green Valley Residency',
          project_type: 'residential',
          location: 'Ajmer Road, Jaipur',
          rera_number: 'RJ/RERA/2026/001',
          primary_image_url: null,
          city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
          builder: { id: 1, name: 'ABC Developers', type: 'national' },
          price_range: { min: 4500000, max: 6500000, avg: 5500000 },
          available_units_count: 85,
          total_units_count: 100,
          last_verified_at: '2026-12-24T08:00:00Z',
          published_at: '2026-12-21T10:00:00Z',
        },
      ],
      pagination: { current_page: 1, per_page: 20, total: 1, total_pages: 1 },
    });

    vi.spyOn(partnerProjectsApi, 'getStats').mockResolvedValue({
      partner_id: 10,
      total_projects: 1,
      total_available_units: 85,
      min_price_across_all: 4500000,
      max_price_across_all: 6500000,
    });

    vi.spyOn(partnerProjectsApi, 'getFilters').mockResolvedValue({
      mapped_cities: [{ id: 1, name: 'Jaipur', state_code: 'RJ' }],
      project_types: [{ value: 'residential', label: 'Residential' }],
      builders: [{ id: 1, name: 'ABC Developers', type: 'national' }],
    });

    render(<PartnerProjectsPage />);

    expect(await screen.findByText('Green Valley Residency')).toBeInTheDocument();
    expect(screen.getByText('85 units available')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /List/i }));
    await waitFor(() => {
      expect(screen.getByRole('columnheader', { name: 'Price Range' })).toBeInTheDocument();
    });
  });
});
