import * as React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cityAdminDashboardApi } from '../../api/city-admin-dashboard-api';
import { CityAdminDashboard } from '../city-admin-dashboard';

const replaceMock = vi.fn();
let currentSearchParams = new URLSearchParams('from=2026-12-01&to=2026-12-31');

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: replaceMock,
    push: vi.fn(),
  }),
  usePathname: () => '/city-admin/dashboard',
  useSearchParams: () => currentSearchParams,
}));

vi.mock('../../api/city-admin-dashboard-api', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    cityAdminDashboardApi: {
      getSummary: vi.fn(),
      getLeadFunnel: vi.fn(),
      getCommission: vi.fn(),
      getTopEmployees: vi.fn(),
      getTopPartners: vi.fn(),
      getProjectPerformance: vi.fn(),
      getPendingActions: vi.fn(),
      getActivityFeed: vi.fn(),
      exportDashboard: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(cityAdminDashboardApi);

function seedApiMocks() {
  mockedApi.getSummary.mockResolvedValue({
    city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
    filters: {
      from: '2026-12-01',
      to: '2026-12-31',
      previous_period: { from: '2026-10-31', to: '2026-11-30' },
    },
    kpi: {
      leads: { total: 2400, previous_total: 2133, delta_percent: 12.52 },
      site_visits: { total: 320, previous_total: 290, delta_percent: 10.34 },
      bookings: { total: 140, previous_total: 129, delta_percent: 8.53 },
      partners: { total: 15, previous_total: 14, delta_percent: 7.14 },
      customers: { total: 1250, previous_total: 1134, delta_percent: 10.23 },
    },
    lead_funnel: {
      stages: {
        total_leads: 2400,
        assigned: 2100,
        interested: 900,
        site_visit: 320,
        booking: 140,
        verified: 120,
      },
      conversion: { lead_to_booking_percent: 5.83, lead_to_verified_percent: 5.0 },
    },
    commission: {
      builder_received: 2200000,
      partner_payable: 880000,
      partner_paid: 500000,
    },
    pending_actions: {
      projects_pending_approval: 3,
      inventory_pending_verification: 15,
      bookings_pending_verification: 5,
      duplicate_leads_pending: 3,
      sla_breached_leads: 8,
    },
    generated_at: '2026-12-21T10:00:00Z',
    cache_ttl_seconds: 60,
    refreshed_manually: false,
  });

  mockedApi.getLeadFunnel.mockResolvedValue({
    stages: {
      total_leads: 2400,
      assigned: 2100,
      interested: 900,
      site_visit: 320,
      booking: 140,
      verified: 120,
    },
    previous_period: {
      total_leads: 2000,
      assigned: 1800,
      interested: 800,
      site_visit: 280,
      booking: 120,
      verified: 100,
    },
    delta_percent: {
      total_leads: 20,
      assigned: 16.67,
      interested: 12.5,
      site_visit: 14.29,
      booking: 16.67,
      verified: 20,
    },
    conversion: {
      lead_to_booking_percent: 5.83,
      lead_to_verified_percent: 5.0,
      assigned_to_booking_percent: 6.67,
    },
    generated_at: '2026-12-21T10:00:00Z',
  });

  mockedApi.getCommission.mockResolvedValue({
    builder_received: 2200000,
    partner_payable: 880000,
    partner_paid: 500000,
    generated_at: '2026-12-21T10:00:00Z',
  });

  mockedApi.getTopEmployees.mockResolvedValue({
    employees: [
      {
        id: '11',
        name: 'Amit Kumar',
        role: 'Sales Executive',
        city: 'Jaipur',
        bookings: 28,
        site_visits: 65,
      },
    ],
    generated_at: '2026-12-21T10:00:00Z',
  });

  mockedApi.getTopPartners.mockResolvedValue({
    partners: [
      {
        id: '21',
        name: 'Sharma Properties',
        city: 'Jaipur',
        bookings: 45,
        commission: 540000,
      },
    ],
    generated_at: '2026-12-21T10:00:00Z',
  });

  mockedApi.getProjectPerformance.mockResolvedValue({
    projects: [
      { id: '31', name: 'Green Valley', leads: 520, bookings: 32, conversion_percent: 6.15 },
    ],
    total_count: 1,
    generated_at: '2026-12-21T10:00:00Z',
  });

  mockedApi.getPendingActions.mockResolvedValue({
    pending_actions: {
      projects_pending_approval: 3,
      inventory_pending_verification: 15,
      bookings_pending_verification: 5,
      duplicate_leads_pending: 3,
      sla_breached_leads: 8,
    },
    generated_at: '2026-12-21T10:00:00Z',
  });

  mockedApi.getActivityFeed.mockResolvedValue({
    events: [
      {
        id: 'evt-1',
        type: 'booking_confirmed',
        title: 'Booking confirmed: A-101, Green Valley',
        timestamp: '2026-12-21T09:58:00Z',
        link: '/super-admin/bookings',
      },
    ],
    generated_at: '2026-12-21T10:00:00Z',
  });
}

describe('CityAdminDashboard (RESPONSIBILITY-CA-01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentSearchParams = new URLSearchParams('from=2026-12-01&to=2026-12-31');
    seedApiMocks();
  });

  it('renders city-scoped KPIs, funnel, read-only commission, team, partners, projects, pending actions, and feed', async () => {
    render(<CityAdminDashboard />);

    await waitFor(() => {
      expect(screen.getByText(/City Admin Dashboard · Jaipur \(RJ\)/i)).toBeInTheDocument();
    });

    expect(screen.getAllByText('2,400').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Read-only')).toBeInTheDocument();
    expect(screen.getByText('Amit Kumar')).toBeInTheDocument();
    expect(screen.getByText('Sharma Properties')).toBeInTheDocument();
    expect(screen.getByText('Green Valley')).toBeInTheDocument();
    expect(screen.getByText('Projects pending approval')).toBeInTheDocument();
    expect(screen.getByText('Booking confirmed: A-101, Green Valley')).toBeInTheDocument();
  });

  it('triggers manual refresh with bypass_cache=true', async () => {
    render(<CityAdminDashboard />);

    await waitFor(() => {
      expect(mockedApi.getSummary).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));

    await waitFor(() => {
      expect(mockedApi.getSummary).toHaveBeenCalledWith({
        from: '2026-12-01',
        to: '2026-12-31',
        bypass_cache: true,
      });
    });
  });

  it('renders isolated widget error with Retry and shows All caught up when pending counts are zero', async () => {
    mockedApi.getCommission.mockRejectedValueOnce(new Error('Commission timeout'));
    mockedApi.getPendingActions.mockResolvedValueOnce({
      pending_actions: {
        projects_pending_approval: 0,
        inventory_pending_verification: 0,
        bookings_pending_verification: 0,
        duplicate_leads_pending: 0,
        sla_breached_leads: 0,
      },
      generated_at: '2026-12-21T10:00:00Z',
    });

    render(<CityAdminDashboard />);

    await waitFor(() => {
      expect(screen.getByText(/Unable to load Commission View/i)).toBeInTheDocument();
      expect(screen.getByText('All caught up!')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(mockedApi.getCommission).toHaveBeenCalledTimes(2);
    });
  });
});
