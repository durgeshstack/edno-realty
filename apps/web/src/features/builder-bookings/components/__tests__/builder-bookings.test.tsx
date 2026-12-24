import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BuilderBookingsPage } from '../builder-bookings-page';
import { BuilderBookingDetailPage } from '../builder-booking-detail-page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ id: '100' }),
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock('../../api/builder-bookings-api', () => ({
  builderBookingsApi: {
    list: vi.fn().mockResolvedValue({
      bookings: [
        {
          id: 100,
          booking_code: 'BOOK-2026-0001',
          booking_date: '2026-12-24',
          booking_amount: 200000,
          total_value: 4500000,
          agreement_value: 4450000,
          status: 'pending',
          status_display: 'Pending Confirmation',
          customer: { name: 'Rahul Sharma', mobile_masked: '98765****0' },
          project: { id: 2, name: 'Green Valley Residency' },
          unit: { unit_number: 'A-101', unit_type: '2 BHK' },
          deadline: {
            deadline: '2026-12-25T10:00:00Z',
            days_remaining: 1,
            hours_remaining: 4,
            is_urgent: true,
            is_expired: false,
          },
          created_at: '2026-12-24T10:00:00Z',
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, total_pages: 1 },
    }),
    getStats: vi.fn().mockResolvedValue({
      builder_id: 1,
      total_bookings: 1,
      by_status: {
        pending: 1,
        builder_confirmed: 0,
        crm_verified: 0,
        confirmed: 0,
        rejected: 0,
        cancelled: 0,
        auto_cancelled: 0,
      },
      pending_confirmations: 1,
      urgent_pending: 1,
      total_confirmed_value: 0,
    }),
    getFilters: vi.fn().mockResolvedValue({
      projects: [{ id: 2, name: 'Green Valley Residency' }],
      statuses: [{ value: 'pending', label: 'Pending Confirmation' }],
    }),
    getDetail: vi.fn().mockResolvedValue({
      id: 100,
      booking_code: 'BOOK-2026-0001',
      booking_date: '2026-12-24',
      booking_amount: 200000,
      total_value: 4500000,
      agreement_value: 4450000,
      status: 'pending',
      status_display: 'Pending Confirmation',
      customer: { name: 'Rahul Sharma', mobile: '9876543210', email: 'rahul@example.com' },
      project: { id: 2, name: 'Green Valley Residency', project_code: 'PRJ0002' },
      unit: {
        id: 10,
        unit_number: 'A-101',
        unit_type: '2 BHK',
        floor: '1',
        area_sqft: 1000,
        listed_price: 4500000,
      },
      deadline: {
        deadline: '2026-12-25T10:00:00Z',
        days_remaining: 1,
        hours_remaining: 4,
        is_urgent: true,
        is_expired: false,
      },
      builder_confirmed_at: null,
      builder_notes: null,
      crm_verified_at: null,
      crm_verification_status: null,
      rejection_info: null,
      cancellation_info: null,
      commission: {
        commission_percent: 4,
        base_amount: 4450000,
        expected_amount: 178000,
        paid_amount: 0,
        status: 'pending',
        paid_date: null,
      },
      timeline: [
        {
          date: '2026-12-24T10:00:00Z',
          status: 'pending',
          display: 'Booking Created',
          actor_type: 'company',
          actor_name: 'Company Team',
          notes: null,
        },
      ],
      created_at: '2026-12-24T10:00:00Z',
    }),
  },
}));

describe('Builder Bookings UI (BB-04)', () => {
  it('renders bookings list with urgent banner, masked mobile, countdown, and opens Confirm modal', async () => {
    render(<BuilderBookingsPage />);

    await waitFor(() => {
      expect(screen.getByText('BOOK-2026-0001')).toBeTruthy();
    });

    expect(screen.getByText('98765****0')).toBeTruthy();
    expect(screen.getByText(/need urgent confirmation/)).toBeTruthy();
    expect(screen.getByText('1d 4h')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(screen.getByText(/Confirm Booking · BOOK-2026-0001/)).toBeTruthy();
  });

  it('renders booking detail with customer info, commission payable, timeline, and Confirm/Reject buttons', async () => {
    render(<BuilderBookingDetailPage />);

    await waitFor(() => {
      expect(screen.getByText(/BOOK-2026-0001 · Pending Confirmation/)).toBeTruthy();
    });

    expect(screen.getByText('Rahul Sharma')).toBeTruthy();
    expect(screen.getByText('9876543210')).toBeTruthy();
    expect(screen.getByText('Commission Payable (To Edno Realty)')).toBeTruthy();
    expect(screen.getByText('Company Team')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Confirm Booking/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Reject Booking/i })).toBeTruthy();
  });
});
