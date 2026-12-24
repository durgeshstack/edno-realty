import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BuilderCommissionPage } from '../builder-commission-page';
import { BuilderCommissionDetailPage } from '../builder-commission-detail-page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useParams: () => ({ id: '50' }),
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock('../../api/builder-commission-api', () => ({
  builderCommissionApi: {
    getSummary: vi.fn().mockResolvedValue({
      builder_id: 1,
      total_payable: 6600000,
      paid_to_company: 5400000,
      outstanding: 1200000,
      reversed: 0,
      tds_deducted: 108000,
      net_cash_paid: 5292000,
    }),
    getFilters: vi.fn().mockResolvedValue({
      projects: [{ id: 25, name: 'Green Valley Residency' }],
      statuses: [
        { value: 'pending', label: 'Pending Payment' },
        { value: 'received', label: 'Paid to Company' },
      ],
    }),
    list: vi.fn().mockResolvedValue({
      commissions: [
        {
          id: 50,
          booking: {
            id: 100,
            booking_code: 'BOOK-2026-0001',
            booking_date: '2026-12-12',
            status: 'confirmed',
            view_link: '/builder/bookings/100',
          },
          project: { id: 25, project_code: 'PRJ0025', name: 'Green Valley Residency' },
          calculation: {
            commission_percent: 4,
            commission_percent_source: 'project',
            base_amount: 4450000,
            base_type: 'agreement_value',
            commission_payable: 178000,
          },
          payment: {
            paid_to_company: 178000,
            tds_deducted: 3560,
            tds_rate_percent: 2,
            net_cash_paid: 174440,
            outstanding: 0,
            paid_on: '2026-12-20',
            payment_reference: 'NEFT-20261220-0001',
          },
          status: 'received',
          status_display: 'Paid to Company',
          calculated_at: '2026-12-14T16:00:00Z',
          paid_at: '2026-12-20',
          reversal_info: null,
          actions_available: {
            can_view_booking: true,
            can_edit: false,
            can_enter_payment: false,
          },
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, total_pages: 1 },
    }),
    getDetail: vi.fn().mockResolvedValue({
      id: 50,
      booking: {
        id: 100,
        booking_code: 'BOOK-2026-0001',
        booking_date: '2026-12-12',
        status: 'confirmed',
        view_link: '/builder/bookings/100',
      },
      project: { id: 25, project_code: 'PRJ0025', name: 'Green Valley Residency' },
      calculation: {
        commission_percent: 4,
        commission_percent_source: 'project',
        base_amount: 4450000,
        base_type: 'agreement_value',
        commission_payable: 178000,
      },
      payment: {
        paid_to_company: 178000,
        tds_deducted: 3560,
        tds_rate_percent: 2,
        net_cash_paid: 174440,
        outstanding: 0,
        paid_on: '2026-12-20',
        payment_reference: 'NEFT-20261220-0001',
      },
      status: 'received',
      status_display: 'Paid to Company',
      calculated_at: '2026-12-14T16:00:00Z',
      paid_at: '2026-12-20',
      reversal_info: null,
      actions_available: {
        can_view_booking: true,
        can_edit: false,
        can_enter_payment: false,
      },
    }),
  },
}));

describe('Builder Commission Payable UI (BB-05)', () => {
  it('renders 4 KPI cards, TDS & Net Cash Paid summary, and commission payable table', async () => {
    render(<BuilderCommissionPage />);

    await waitFor(() => {
      expect(screen.getByText('BOOK-2026-0001')).toBeTruthy();
    });

    expect(screen.getByText('Total Payable (All-time)')).toBeTruthy();
    expect(screen.getByText('Outstanding (Pending)')).toBeTruthy();
    expect(screen.getByText(/TDS Deducted \(by you\):/)).toBeTruthy();
    expect(screen.getByText(/Net Cash Paid:/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export Excel/i })).toBeTruthy();
  });

  it('renders read-only commission detail with Payment Details (You -> Company) and View Booking link', async () => {
    render(<BuilderCommissionDetailPage />);

    await waitFor(() => {
      expect(screen.getByText(/BOOK-2026-0001 · ₹1,78,000/)).toBeTruthy();
    });

    expect(screen.getByText('Calculation Breakdown')).toBeTruthy();
    expect(screen.getByText('Payment Details (You → Company)')).toBeTruthy();
    expect(screen.getByText('NEFT-20261220-0001')).toBeTruthy();
    expect(screen.getByRole('link', { name: /View Booking/i })).toBeTruthy();
  });
});
