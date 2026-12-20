import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DASHBOARD_FILTERS_STORAGE_KEY,
  validateDateRange,
} from '../../hooks/use-dashboard-filters';
import { getCascadedProjects } from '../../data/mock-dashboard-data';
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

describe('SuperAdminDashboard', () => {
  beforeEach(() => {
    replaceMock.mockClear();
    currentSearchParams = new URLSearchParams();
    window.localStorage.clear();
  });

  it('renders all 5 dashboard rows matching RESPONSIBILITY-02 spec', () => {
    render(<SuperAdminDashboard />);

    expect(screen.getByRole('heading', { name: /super admin dashboard/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /refresh/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^export$/i })).toBeInTheDocument();
    expect(screen.getByText(/last updated:/i)).toBeInTheDocument();

    // Row 1: KPI Cards
    const kpiSection = within(screen.getByRole('region', { name: /key platform metrics/i }));
    expect(kpiSection.getByText('Total Builders')).toBeInTheDocument();
    expect(kpiSection.getByText('Total Projects')).toBeInTheDocument();
    expect(kpiSection.getByText('Total Partners')).toBeInTheDocument();
    expect(kpiSection.getByText('Total Employees')).toBeInTheDocument();
    expect(kpiSection.getByText('Total Customers')).toBeInTheDocument();
    expect(kpiSection.getByText('+9.1%')).toBeInTheDocument();
    expect(kpiSection.getByText('-3.5%')).toBeInTheDocument();

    // Row 2: Lead Funnel + Commission + Finance
    expect(screen.getByText('Lead Funnel')).toBeInTheDocument();
    expect(screen.getByText('5.93%')).toBeInTheDocument();
    expect(screen.getByText('5.19%')).toBeInTheDocument();
    expect(screen.getByText('6.67%')).toBeInTheDocument();
    expect(screen.getAllByText('₹45,00,000').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('₹8,50,000')).toBeInTheDocument();
    expect(screen.getByText('₹18,00,000')).toBeInTheDocument();
    expect(screen.getByText('₹22,00,000')).toBeInTheDocument();
    expect(screen.getByText('₹12,00,000')).toBeInTheDocument();
    expect(screen.getByText('26.67%')).toBeInTheDocument();

    // Row 3: City Performance (Top 5) + Top Partners (Top 10 default)
    expect(screen.getByRole('button', { name: /export city-performance/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /export top-partners/i })).toBeInTheDocument();
    expect(screen.getByText('Landmark Ventures')).toBeInTheDocument();

    // Row 4: Employee Performance + Alerts (5 types)
    expect(screen.getByText('Amit Kumar')).toBeInTheDocument();
    expect(screen.getByText('Priya Singh')).toBeInTheDocument();
    expect(screen.getByText(/3 projects pending approval/i)).toBeInTheDocument();
    expect(screen.getByText(/5 partners pending approval/i)).toBeInTheDocument();
    expect(screen.getByText(/2 builder commissions pending/i)).toBeInTheDocument();
    expect(screen.getByText(/2 payouts pending/i)).toBeInTheDocument();
    expect(screen.getByText(/8 sla breached leads/i)).toBeInTheDocument();

    // Row 5: Activity Feed
    expect(screen.getByText(/new partner registered: sharma properties/i)).toBeInTheDocument();
    expect(screen.getByText(/booking confirmed: a-101, green valley/i)).toBeInTheDocument();
  });

  it('toggles top partners chart from Top 10 default to Top 5', () => {
    render(<SuperAdminDashboard />);

    expect(screen.getByText('Landmark Ventures')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Top 5' }));

    expect(screen.queryByText('Landmark Ventures')).not.toBeInTheDocument();
  });

  it('hydrates filters from URL query params (doc keys) and persists to localStorage', () => {
    currentSearchParams = new URLSearchParams(
      'from=2026-12-01&to=2026-12-31&city_id=1,2&source=partner,customer_portal',
    );

    render(<SuperAdminDashboard />);

    expect(screen.getByRole('button', { name: /city:\s*ahmedabad/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /city:\s*pune/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /source:\s*partner/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /source:\s*customer portal/i })).toBeInTheDocument();

    const saved = JSON.parse(window.localStorage.getItem(DASHBOARD_FILTERS_STORAGE_KEY) ?? '{}');
    expect(saved.city).toEqual(['1', '2']);
    expect(saved.source).toEqual(['partner', 'customer_portal']);
  });

  it('validates max 2-year (730 days) custom date range', () => {
    expect(validateDateRange('2026-01-01', '2026-12-31')).toBeNull();
    expect(validateDateRange('2026-12-31', '2026-01-01')).toMatch(/before end date/i);
    expect(validateDateRange('2023-01-01', '2026-12-31')).toMatch(/730 days/i);
  });

  it('cascades project options based on selected city and builder', () => {
    const ahmedabadProjects = getCascadedProjects(['1'], []);
    expect(ahmedabadProjects.map((p) => p.label)).toEqual([
      'Green Valley Heights',
      'Shivalik Harmony',
    ]);

    const ahmedabadShivalik = getCascadedProjects(['1'], ['4']);
    expect(ahmedabadShivalik.map((p) => p.label)).toEqual(['Shivalik Harmony']);
  });
});
