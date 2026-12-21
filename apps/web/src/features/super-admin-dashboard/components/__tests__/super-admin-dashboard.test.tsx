import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '@/lib/api-client';
import { dashboardApi } from '../../api/dashboard-api';
import {
  DASHBOARD_FILTERS_STORAGE_KEY,
  validateDateRange,
} from '../../hooks/use-dashboard-filters';
import { getCascadedProjects } from '../../utils/dashboard-utils';
import { SuperAdminDashboard } from '../super-admin-dashboard';

const replaceMock = vi.fn();
let currentSearchParams = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: replaceMock,
    push: vi.fn(),
  }),
  usePathname: () => '/super-admin/dashboard',
  useSearchParams: () => currentSearchParams,
}));

vi.mock('../../api/dashboard-api', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    dashboardApi: {
      getFilterOptions: vi.fn(),
      getSummary: vi.fn(),
      getLeadFunnel: vi.fn(),
      getCommission: vi.fn(),
      getFinance: vi.fn(),
      getCityPerformance: vi.fn(),
      getTopPartners: vi.fn(),
      getEmployeePerformance: vi.fn(),
      getActivityFeed: vi.fn(),
      getAlerts: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(dashboardApi);

const SAMPLE_FILTER_OPTIONS = {
  dateRanges: [
    { value: 'today' as const, label: 'Today' },
    { value: 'week' as const, label: 'This Week' },
    { value: 'month' as const, label: 'This Month' },
    { value: 'quarter' as const, label: 'This Quarter' },
    { value: 'year' as const, label: 'This Year' },
    { value: 'custom' as const, label: 'Custom Range' },
  ],
  cities: [
    { value: '1', label: 'Ahmedabad' },
    { value: '2', label: 'Pune' },
  ],
  builders: [
    { value: '1', label: 'Prestige Group' },
    { value: '4', label: 'Shivalik Group' },
  ],
  projects: [
    { value: '101', label: 'Green Valley Heights', builderId: '1', cityId: '1' },
    { value: '102', label: 'Shivalik Harmony', builderId: '4', cityId: '1' },
    { value: '103', label: 'Prestige Parkview', builderId: '1', cityId: '2' },
  ],
  sources: [
    { value: 'partner' as const, label: 'Partner' },
    { value: 'customer_portal' as const, label: 'Customer Portal' },
    { value: 'marketing' as const, label: 'Marketing' },
    { value: 'walk_in' as const, label: 'Walk-in' },
    { value: 'company_customer' as const, label: 'Company Customer' },
  ],
};

function setupSuccessResponses() {
  mockedApi.getFilterOptions.mockResolvedValue(SAMPLE_FILTER_OPTIONS);
  mockedApi.getSummary.mockResolvedValue({
    filters: {
      from: '2026-12-01',
      to: '2026-12-31',
      city_id: null,
      builder_id: null,
      project_id: null,
      source: null,
      previous_period: { from: '2026-10-31', to: '2026-11-30' },
    },
    kpi: {
      builders: { total: 12, active: 12, delta_percent: 9.09 },
      projects: { total: 45, published: 42, draft: 3, delta_percent: 13.51 },
      partners: { total: 30, approved: 28, pending: 2, delta_percent: -3.45 },
      employees: { total: 85, active: 82, delta_percent: 2.5 },
      customers: { total: 1250, new_this_period: 150, delta_percent: 13.64 },
    },
    alerts: {
      projects_pending_approval: 3,
      partners_pending_approval: 5,
      builder_commission_pending: 2,
      payouts_pending: 2,
      sla_breached_leads: 8,
    },
    generated_at: '2026-12-20T10:30:00Z',
    cache_ttl_seconds: 60,
    refreshed_manually: false,
  });
  mockedApi.getLeadFunnel.mockResolvedValue({
    stages: {
      total_leads: 5400,
      assigned: 4800,
      interested: 2100,
      site_visit: 800,
      booking: 320,
      verified: 280,
    },
    previous_period: {
      total_leads: 4900,
      assigned: 4300,
      interested: 1850,
      site_visit: 700,
      booking: 290,
      verified: 250,
    },
    delta_percent: {
      total_leads: 10.2,
      assigned: 11.63,
      interested: 13.51,
      site_visit: 14.29,
      booking: 10.34,
      verified: 12.0,
    },
    conversion: {
      lead_to_booking_percent: 5.93,
      lead_to_verified_percent: 5.19,
      assigned_to_booking_percent: 6.67,
    },
    generated_at: '2026-12-20T10:30:00Z',
  });
  mockedApi.getCommission.mockResolvedValue({
    builder_commission: {
      received_total: 4500000,
      pending_total: 850000,
      received_delta_percent: 14.2,
    },
    partner_commission: {
      payable_total: 1800000,
      paid_total: 2200000,
      payable_delta_percent: -4.5,
    },
    generated_at: '2026-12-20T10:30:00Z',
  });
  mockedApi.getFinance.mockResolvedValue({
    income: 4500000,
    expenses: 3300000,
    profit: 1200000,
    profit_percent: 26.67,
    profit_delta_percent: 18.4,
    generated_at: '2026-12-20T10:30:00Z',
  });
  mockedApi.getCityPerformance.mockResolvedValue({
    cities: [
      {
        id: '1',
        city: 'Ahmedabad',
        leads: 1620,
        site_visits: 248,
        bookings: 104,
        conversion: 6.42,
        commission_received: 1420000,
        partner_payable: 560000,
      },
    ],
    total_cities: 1,
    generated_at: '2026-12-20T10:30:00Z',
  });
  mockedApi.getTopPartners.mockResolvedValue({
    partners: Array.from({ length: 10 }, (_, idx) => ({
      id: String(idx + 1),
      name: idx === 9 ? 'Landmark Ventures' : `Partner ${idx + 1}`,
      city: 'Ahmedabad',
      bookings: 50 - idx,
      commission: (50 - idx) * 10000,
    })),
    generated_at: '2026-12-20T10:30:00Z',
  });
  mockedApi.getEmployeePerformance.mockResolvedValue({
    employees: [
      {
        id: '1',
        name: 'Amit Kumar',
        role: 'Sales Executive',
        city: 'Ahmedabad',
        bookings: 28,
        site_visits: 65,
      },
      {
        id: '2',
        name: 'Priya Singh',
        role: 'Call Center Executive',
        city: 'Pune',
        leads_handled: 180,
        conversions: 45,
      },
    ],
    generated_at: '2026-12-20T10:30:00Z',
  });
  mockedApi.getActivityFeed.mockResolvedValue({
    events: [
      {
        id: 'partner-1',
        type: 'partner_registered',
        title: 'New partner registered: Sharma Properties',
        timestamp: '2026-12-20T10:28:00Z',
        link: '/super-admin/partners',
      },
      {
        id: 'booking-1',
        type: 'booking_confirmed',
        title: 'Booking confirmed: A-101, Green Valley',
        timestamp: '2026-12-20T10:25:00Z',
        link: '/super-admin/bookings',
      },
    ],
    generated_at: '2026-12-20T10:30:00Z',
  });
  mockedApi.getAlerts.mockResolvedValue({
    alerts: {
      projects_pending_approval: 3,
      partners_pending_approval: 5,
      builder_commission_pending: 2,
      payouts_pending: 2,
      sla_breached_leads: 8,
    },
    generated_at: '2026-12-20T10:30:00Z',
  });
}

function renderWithQueryClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe('SuperAdminDashboard (Live API integration)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    replaceMock.mockClear();
    currentSearchParams = new URLSearchParams();
    window.localStorage.clear();
    setupSuccessResponses();
  });

  it('renders all 5 dashboard rows from live API responses with Live Data badge', async () => {
    renderWithQueryClient(<SuperAdminDashboard />);

    expect(screen.getByRole('heading', { name: /super admin dashboard/i })).toBeInTheDocument();
    expect(screen.getByText('Live Data')).toBeInTheDocument();
    expect(screen.queryByText(/static preview data/i)).not.toBeInTheDocument();

    const kpiSection = within(await screen.findByRole('region', { name: /key platform metrics/i }));
    expect(kpiSection.getByText('Total Builders')).toBeInTheDocument();
    expect(kpiSection.getByText('Total Projects')).toBeInTheDocument();
    expect(kpiSection.getByText('Total Partners')).toBeInTheDocument();
    expect(kpiSection.getByText('Total Employees')).toBeInTheDocument();
    expect(kpiSection.getByText('Total Customers')).toBeInTheDocument();
    expect(kpiSection.getByText('+9.1%')).toBeInTheDocument();
    expect(kpiSection.getByText('-3.5%')).toBeInTheDocument();

    expect(await screen.findByText('Lead Funnel')).toBeInTheDocument();
    expect(screen.getByText('5.93%')).toBeInTheDocument();
    expect(screen.getAllByText('₹45,00,000').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('₹12,00,000')).toBeInTheDocument();
    expect(screen.getByText('Landmark Ventures')).toBeInTheDocument();
    expect(screen.getByText('Amit Kumar')).toBeInTheDocument();
    expect(screen.getByText('Priya Singh')).toBeInTheDocument();
    expect(screen.getByText(/3 projects pending approval/i)).toBeInTheDocument();
    expect(screen.getByText(/new partner registered: sharma properties/i)).toBeInTheDocument();
  });

  it('toggles top partners chart from Top 10 default to Top 5', async () => {
    renderWithQueryClient(<SuperAdminDashboard />);

    expect(await screen.findByText('Landmark Ventures')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Top 5' }));
    expect(screen.queryByText('Landmark Ventures')).not.toBeInTheDocument();
  });

  it('renders isolated widget error with Retry while other widgets succeed', async () => {
    mockedApi.getFinance.mockRejectedValue(new Error('Finance query timeout'));

    renderWithQueryClient(<SuperAdminDashboard />);

    expect(await screen.findByText('Finance Summary unavailable', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByText('Finance query timeout')).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: /key platform metrics/i })).toBeInTheDocument();

    mockedApi.getFinance.mockResolvedValue({
      income: 2000000,
      expenses: 500000,
      profit: 1500000,
      profit_percent: 75,
      profit_delta_percent: 10,
      generated_at: '2026-12-20T10:35:00Z',
    });

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('₹15,00,000')).toBeInTheDocument();
  });

  it('shows Sign in banner when API returns 401', async () => {
    mockedApi.getSummary.mockRejectedValue(new ApiClientError('Unauthorized', 401, 'UNAUTHORIZED'));

    renderWithQueryClient(<SuperAdminDashboard />);

    expect(
      await screen.findByText(/please sign in as a super admin to load live dashboard metrics/i),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /sign in/i }).length).toBeGreaterThanOrEqual(1);
  });

  it('passes bypass_cache=true on manual refresh', async () => {
    renderWithQueryClient(<SuperAdminDashboard />);
    await screen.findByText('Total Builders');

    const refreshBtn = screen.getByRole('button', { name: /refresh/i });
    await waitFor(() => expect(refreshBtn).not.toBeDisabled());
    fireEvent.click(refreshBtn);

    await waitFor(() => {
      const calls = mockedApi.getSummary.mock.calls;
      expect(calls.some((call) => call[0].bypass_cache === true)).toBe(true);
    });
  });

  it('hydrates filters from URL query params and persists to localStorage', async () => {
    currentSearchParams = new URLSearchParams(
      'from=2026-12-01&to=2026-12-31&city_id=1,2&source=partner,customer_portal',
    );

    renderWithQueryClient(<SuperAdminDashboard />);

    expect(await screen.findByRole('button', { name: /city:\s*ahmedabad/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /city:\s*pune/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /source:\s*partner/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /source:\s*customer portal/i })).toBeInTheDocument();

    const saved = JSON.parse(window.localStorage.getItem(DASHBOARD_FILTERS_STORAGE_KEY) ?? '{}');
    expect(saved.city).toEqual(['1', '2']);
    expect(saved.source).toEqual(['partner', 'customer_portal']);
  });

  it('validates max 2-year (730 days) custom date range and cascades projects', () => {
    expect(validateDateRange('2026-01-01', '2026-12-31')).toBeNull();
    expect(validateDateRange('2026-12-31', '2026-01-01')).toMatch(/before end date/i);
    expect(validateDateRange('2023-01-01', '2026-12-31')).toMatch(/730 days/i);

    const ahmedabadProjects = getCascadedProjects(SAMPLE_FILTER_OPTIONS.projects, ['1'], []);
    expect(ahmedabadProjects.map((p) => p.label)).toEqual([
      'Green Valley Heights',
      'Shivalik Harmony',
    ]);

    const ahmedabadShivalik = getCascadedProjects(SAMPLE_FILTER_OPTIONS.projects, ['1'], ['4']);
    expect(ahmedabadShivalik.map((p) => p.label)).toEqual(['Shivalik Harmony']);
  });
});
