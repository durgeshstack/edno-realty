import { render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cityExternalApi } from '../../api/city-external-api';
import { CityBuildersListPage } from '../city-builders-list-page';
import { CityPartnersListPage } from '../city-partners-list-page';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

describe('City Admin External Views UI (RESPONSIBILITY-CA-09)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders read-only CityBuildersListPage with info banner', async () => {
    vi.spyOn(cityExternalApi, 'listBuilders').mockResolvedValue({
      data: [
        {
          id: 1,
          builder_code: 'BLD0001',
          name: 'ABC Developers',
          type: 'national',
          rera_number: 'RJ/RERA/2026/001',
          contact_person: 'Mr. Sharma',
          contact_email: 'info@abcdev.com',
          contact_mobile: '9876543210',
          login_email: 'sharma@abcdev.com',
          status: 'active',
          city_mapping_status: 'active',
          city_mapped_since: '2026-12-01T10:00:00Z',
          own_city_projects_count: 3,
          own_city_units_count: 180,
          own_city_bookings_count: 45,
          own_city_confirmed_bookings: 40,
          created_at: '2026-12-01T10:00:00Z',
        },
      ],
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
      pagination: { current_page: 1, per_page: 20, total: 1, total_pages: 1 },
      filters: { search: null, type: 'all', status: 'all' },
    });
    vi.spyOn(cityExternalApi, 'buildersStats').mockResolvedValue({
      city_id: 1,
      total_builders: 1,
      by_type: { national: 1 },
      by_status: { active: 1 },
      with_agreement: 1,
      without_agreement: 0,
      total_projects: 3,
      total_units: 180,
    });

    render(<CityBuildersListPage />);
    await waitFor(() => {
      expect(screen.getByText('Builders · Jaipur')).toBeInTheDocument();
    });
    expect(screen.getByText('ABC Developers')).toBeInTheDocument();
    expect(screen.getByText(/handled by Super Admin/i)).toBeInTheDocument();
  });

  it('renders read-only CityPartnersListPage with masked mobile', async () => {
    vi.spyOn(cityExternalApi, 'listPartners').mockResolvedValue({
      data: [
        {
          id: 10,
          partner_code: 'PART0001',
          referral_code: 'RAJESH10',
          name: 'Sharma Properties',
          category: 'professional',
          business_name: 'Sharma Properties',
          mobile: '98765****0',
          email: 'rajesh@example.com',
          pan: 'AA****234A',
          status: 'approved',
          city_mapping_status: 'active',
          city_mapped_since: '2026-12-01T10:00:00Z',
          own_city_leads_count: 45,
          own_city_bookings_count: 8,
          own_city_commission_earned: 440000,
          own_city_commission_paid: 300000,
          own_city_commission_payable: 140000,
          created_at: '2026-12-01T10:00:00Z',
        },
      ],
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
      pagination: { current_page: 1, per_page: 20, total: 1, total_pages: 1 },
      filters: { search: null, category: 'all', status: 'all' },
    });
    vi.spyOn(cityExternalApi, 'partnersStats').mockResolvedValue({
      city_id: 1,
      total_partners: 1,
      by_category: { professional: 1 },
      by_status: { approved: 1 },
      total_leads_from_partners: 45,
      total_bookings_from_partners: 8,
      total_commission_earned: 440000,
      total_commission_paid: 300000,
      total_commission_payable: 140000,
    });

    render(<CityPartnersListPage />);
    await waitFor(() => {
      expect(screen.getByText('Partners · Jaipur')).toBeInTheDocument();
    });
    expect(screen.getByText('Sharma Properties')).toBeInTheDocument();
    expect(screen.getByText('98765****0')).toBeInTheDocument();
  });
});
