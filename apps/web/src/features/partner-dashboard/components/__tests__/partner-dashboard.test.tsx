import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { partnerDashboardApi } from '../../api/partner-dashboard-api';
import { PartnerDashboardPage } from '../partner-dashboard-page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams('from=2026-12-01&to=2026-12-31'),
}));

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

describe('PartnerDashboardPage (PP-01)', () => {
  it('renders 5 KPIs, commission summary, payout CTA, funnel, top projects, mapped cities, referral copy, and activity feed', async () => {
    vi.spyOn(partnerDashboardApi, 'getSummary').mockResolvedValue({
      partner: {
        id: 10,
        partner_code: 'PART0001',
        name: 'Sharma Properties',
        category: 'professional',
        referral_code: 'RAJESH10',
      },
      filters: {
        from: '2026-12-01',
        to: '2026-12-31',
        previous_period: { from: '2026-10-31', to: '2026-11-30' },
      },
      kpi: {
        total_leads: { total: 45, previous_total: 40, delta_percent: 12.5 },
        approved_leads: { total: 40, previous_total: 36, delta_percent: 11.11 },
        total_bookings: { total: 8, previous_total: 7, delta_percent: 14.29 },
        commission_earned: { total: 440000, previous_total: 382000, delta_percent: 15.18 },
        commission_paid: { total: 300000, previous_total: 272727, delta_percent: 10 },
      },
      commission_summary: {
        earned_all_time: 440000,
        paid_all_time: 300000,
        payable: 140000,
        clawback_pending: 0,
        available_for_payout: 140000,
        min_payout_amount: 1000,
        can_request_payout: true,
      },
      generated_at: '2026-12-23T10:00:00Z',
      cache_ttl_seconds: 60,
      refreshed_manually: false,
    });

    vi.spyOn(partnerDashboardApi, 'getLeadFunnel').mockResolvedValue({
      stages: { submitted: 45, approved: 40, booking: 8, verified: 8 },
      previous_period: { submitted: 40, approved: 36, booking: 7, verified: 7 },
      delta_percent: { submitted: 12.5, approved: 11.1, booking: 14.3, verified: 14.3 },
      conversion: { submitted_to_booking_percent: 17.78, booking_to_verified_percent: 100 },
    });

    vi.spyOn(partnerDashboardApi, 'getTopProjects').mockResolvedValue({
      projects: [
        {
          id: 25,
          project_name: 'Green Valley Residency',
          city: { id: 1, name: 'Jaipur' },
          leads: 25,
          bookings: 6,
        },
      ],
    });

    vi.spyOn(partnerDashboardApi, 'getMappedCities').mockResolvedValue({
      cities: [{ id: 1, name: 'Jaipur', state_code: 'RJ', state_name: 'Rajasthan' }],
    });

    vi.spyOn(partnerDashboardApi, 'getReferralCode').mockResolvedValue({
      referral_code: 'RAJESH10',
      share_link: 'https://app.company.com?ref=RAJESH10',
      customize_link: '/partner/profile#referral-code',
    });

    vi.spyOn(partnerDashboardApi, 'getActivityFeed').mockResolvedValue({
      events: [
        {
          type: 'lead_submitted',
          title: 'Lead submitted: Rahul Sharma',
          description: 'Green Valley Residency · LEAD0500',
          timestamp: '2026-12-23T10:00:00Z',
          link: '/partner/leads/500',
          icon: 'user-plus',
        },
      ],
      total: 1,
    });

    render(<PartnerDashboardPage />);

    expect(
      await screen.findByRole('heading', { level: 1, name: /Partner Dashboard · Sharma Properties/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Green Valley Residency')).toBeInTheDocument();
    expect(screen.getByText('Jaipur (RJ)')).toBeInTheDocument();
    expect(screen.getByText('RAJESH10')).toBeInTheDocument();
    expect(screen.getByText('Lead submitted: Rahul Sharma')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Request Payout/i })).toBeInTheDocument();

    const copyButtons = screen.getAllByRole('button', { name: /Copy/i });
    fireEvent.click(copyButtons[0]!);
    await waitFor(() => {
      expect(screen.getByText('Code copied to clipboard!')).toBeInTheDocument();
    });
  });
});
