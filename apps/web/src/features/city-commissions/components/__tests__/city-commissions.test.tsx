import { render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cityCommissionsApi } from '../../api/city-commissions-api';
import { CityBuilderCommissionsPage } from '../city-builder-commissions-page';
import { CityPartnerCommissionsPage } from '../city-partner-commissions-page';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

describe('City Admin Commission View UI (RESPONSIBILITY-CA-10)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders read-only CityBuilderCommissionsPage with info banner', async () => {
    vi.spyOn(cityCommissionsApi, 'listBuilderCommissions').mockResolvedValue({
      data: [
        {
          id: 50,
          builder: { id: 1, builder_code: 'BLD0001', name: 'ABC Developers' },
          project: { id: 25, name: 'Green Valley Residency', project_code: 'PRJ0025' },
          booking: { id: 100, booking_code: 'BOOK-2026-0001', agreement_value: 4450000 },
          builder_commission_percent: 4,
          expected_amount: 178000,
          received_amount: 178000,
          tds_deducted: 3560,
          received_date: '2026-12-20',
          payment_reference: 'NEFT-20261220-0001',
          status: 'received',
          entry_by: { id: 3, name: 'Rajesh Accountant' },
          created_at: '2026-12-14T16:00:00Z',
          updated_at: '2026-12-20T10:00:00Z',
        },
      ],
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
      pagination: { current_page: 1, per_page: 20, total: 1, total_pages: 1 },
    });
    vi.spyOn(cityCommissionsApi, 'builderCommissionsStats').mockResolvedValue({
      city_id: 1,
      total_builder_commissions: 1,
      by_status: { received: 1 },
      total_expected: 178000,
      total_received: 178000,
      total_pending: 0,
      total_tds_deducted: 3560,
    });

    render(<CityBuilderCommissionsPage />);
    await waitFor(() => {
      expect(screen.getByText('Builder Commissions · Jaipur')).toBeInTheDocument();
    });
    expect(screen.getByText('BOOK-2026-0001')).toBeInTheDocument();
    expect(screen.getByText(/managed by Accountant/i)).toBeInTheDocument();
  });

  it('renders read-only CityPartnerCommissionsPage with tabs', async () => {
    vi.spyOn(cityCommissionsApi, 'listPartnerCommissions').mockResolvedValue({
      data: [
        {
          id: 75,
          partner: {
            id: 10,
            partner_code: 'PART0001',
            name: 'Sharma Properties',
            category: 'professional',
          },
          project: { id: 25, name: 'Green Valley Residency' },
          booking: { id: 100, booking_code: 'BOOK-2026-0001', agreement_value: 4450000 },
          commission_rule: { id: 1, rule_code: 'CR-2026-001' },
          base_amount: 4450000,
          applicable_rate: 1.25,
          base_commission_amount: 55625,
          flat_bonus_amount: 10000,
          extra_rate_bonus_amount: 0,
          campaign_bonus_amount: 0,
          total_amount: 65625,
          status: 'payable',
          calculated_at: '2026-12-14T16:00:00Z',
          payable_at: '2026-12-14T16:00:00Z',
          paid_at: null,
          created_at: '2026-12-14T16:00:00Z',
        },
      ],
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
      pagination: { current_page: 1, per_page: 20, total: 1, total_pages: 1 },
    });
    vi.spyOn(cityCommissionsApi, 'partnerCommissionsStats').mockResolvedValue({
      city_id: 1,
      total_partner_commissions: 1,
      by_status: { payable: 1 },
      total_calculated: 65625,
      total_payable: 65625,
      total_paid: 0,
      total_clawback_pending: 0,
    });
    vi.spyOn(cityCommissionsApi, 'listRules').mockResolvedValue({
      data: [],
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
      pagination: { current_page: 1, per_page: 20, total: 0, total_pages: 1 },
    });
    vi.spyOn(cityCommissionsApi, 'listTrueUps').mockResolvedValue({
      data: [],
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
      pagination: { current_page: 1, per_page: 20, total: 0, total_pages: 1 },
    });
    vi.spyOn(cityCommissionsApi, 'listCampaigns').mockResolvedValue({
      data: [],
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
      pagination: { current_page: 1, per_page: 20, total: 0, total_pages: 1 },
    });

    render(<CityPartnerCommissionsPage />);
    await waitFor(() => {
      expect(screen.getByText('Partner Commissions · Jaipur')).toBeInTheDocument();
    });
    expect(screen.getByText('Sharma Properties')).toBeInTheDocument();
    expect(screen.getByText('Commission Rules')).toBeInTheDocument();
  });
});
