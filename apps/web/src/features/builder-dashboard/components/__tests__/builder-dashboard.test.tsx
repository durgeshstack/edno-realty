import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BuilderDashboardPage } from '../builder-dashboard-page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock('../../api/builder-dashboard-api', () => ({
  builderDashboardApi: {
    getSummary: vi.fn().mockResolvedValue({
      builder: { id: 1, builder_code: 'BLD0001', name: 'ABC Developers', type: 'national' },
      filters: { from: '2026-12-01', to: '2026-12-31', previous_period: { from: '2026-11-01', to: '2026-11-30' } },
      kpi: {
        total_projects: { total: 3, previous_total: 3, delta_percent: 0 },
        total_units: { total: 180, previous_total: 180, delta_percent: 0 },
        total_bookings: { total: 45, previous_total: 40, delta_percent: 12.5 },
        pending_confirmation: { total: 5, previous_total: 3, delta_percent: 66.67 },
        commission_received: { total: 5400000, previous_total: 4800000, delta_percent: 12.5 },
        commission_pending: { total: 1200000, previous_total: 1000000, delta_percent: 20 },
      },
      pending_actions: {
        projects_pending_approval: 2,
        bookings_pending_confirmation: 5,
        inventory_pending_verification: 15,
      },
      commission_summary: {
        expected_all_time: 6600000,
        received_all_time: 5400000,
        pending: 1200000,
        reversed: 0,
      },
      generated_at: '2026-12-24T10:00:00Z',
      cache_ttl_seconds: 60,
      refreshed_manually: false,
    }),
    getPendingBookings: vi.fn().mockResolvedValue({
      bookings: [
        {
          id: 100,
          booking_code: 'BOOK-2026-0001',
          customer: { name: 'Rahul Sharma' },
          project: { id: 25, name: 'Green Valley Residency' },
          unit: { unit_number: 'A-101', unit_type: '2 BHK' },
          booking_date: '2026-12-24',
          total_value: 4500000,
          agreement_value: 4450000,
          builder_action_deadline: '2026-12-31T10:00:00Z',
          days_until_auto_cancel: 7,
        },
      ],
      total: 1,
    }),
    getProjectStatus: vi.fn().mockResolvedValue({
      counts: { published: 1, pending_approval: 1, draft: 1, rejected: 0, archived: 0 },
      total: 3,
    }),
    getInventoryStatus: vi.fn().mockResolvedValue({
      counts: { available: 120, booked: 40, sold: 20, blocked: 0, on_hold: 0 },
      total: 180,
    }),
    getMappedCities: vi.fn().mockResolvedValue({
      cities: [{ id: 1, name: 'Jaipur', state_code: 'RJ' }],
    }),
    getActivityFeed: vi.fn().mockResolvedValue({
      events: [
        {
          type: 'booking_created',
          title: 'New booking: BOOK-2026-0001',
          description: 'Green Valley Residency · A-101 · ₹45,00,000',
          timestamp: '2026-12-24T10:00:00Z',
          link: '/builder/bookings/100',
          icon: 'check-circle',
        },
      ],
      total: 1,
    }),
  },
}));

describe('BuilderDashboardPage (BB-01)', () => {
  it('renders 6 KPI cards, pending actions, commission summary, pending bookings, status widgets, mapped cities, and activity feed', async () => {
    render(<BuilderDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText(/ABC Developers/)).toBeTruthy();
    });

    expect(screen.getByText('BOOK-2026-0001')).toBeTruthy();
    expect(screen.getByText('Jaipur (RJ)')).toBeTruthy();
    expect(screen.getByText('New booking: BOOK-2026-0001')).toBeTruthy();
    expect(screen.getByText('Confirm')).toBeTruthy();
    expect(screen.getByText('Reject')).toBeTruthy();
    expect(screen.getByText('Comm. Paid')).toBeTruthy();
    expect(screen.getByText('Comm. Payable')).toBeTruthy();
    expect(screen.getByText('Commission Payable (All-time)')).toBeTruthy();
    expect(screen.getByText('Paid to Company')).toBeTruthy();
    expect(screen.getByText('Outstanding')).toBeTruthy();
  });
});
