import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PartnerCommissionPage } from '../partner-commission-page';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock('../../api/partner-commission-api', () => ({
  partnerCommissionApi: {
    getSummary: vi.fn().mockResolvedValue({
      partner_id: 10,
      total_earned: 440000,
      payable: 140000,
      paid: 300000,
      clawback_pending: 0,
      available_for_payout: 140000,
      commission_count: { total: 8, payable: 2, paid: 6, reversed: 0, clawback: 0 },
      generated_at: '2026-12-24T10:00:00Z',
    }),
    getFilters: vi.fn().mockResolvedValue({
      projects: [{ id: 25, name: 'Green Valley Residency' }],
      statuses: [
        { value: 'calculated', label: 'Pending' },
        { value: 'payable', label: 'Payable' },
        { value: 'paid', label: 'Paid' },
      ],
      entry_types: [{ value: 'monthly_advance', label: 'Monthly Advance' }],
      period_years: [2026],
      bookings: [{ id: 100, booking_code: 'BOOK-2026-0001' }],
      campaigns: [{ id: 5, name: 'December Festive Push' }],
    }),
    listByBooking: vi.fn().mockResolvedValue({
      data: [
        {
          id: 75,
          booking: { id: 100, booking_code: 'BOOK-2026-0001' },
          project: { id: 25, name: 'Green Valley Residency' },
          agreement_value: 4450000,
          applicable_rate: 1.25,
          base_commission_amount: 55625,
          flat_bonus_amount: 10000,
          extra_rate_bonus_amount: 0,
          campaign_bonus_amount: 0,
          total_amount: 65625,
          status: 'payable',
          status_display: 'Payable',
          calculated_at: '2026-12-14T16:00:00Z',
          paid_at: null,
        },
      ],
      pagination: { current_page: 1, per_page: 20, total: 1, total_pages: 1 },
    }),
    listLedger: vi.fn().mockResolvedValue({
      data: [],
      pagination: { current_page: 1, per_page: 20, total: 0, total_pages: 1 },
    }),
    listTrueUps: vi.fn().mockResolvedValue({
      data: [],
      pagination: { current_page: 1, per_page: 20, total: 0, total_pages: 1 },
    }),
    listCampaigns: vi.fn().mockResolvedValue({
      data: [],
      total: 0,
    }),
  },
}));

describe('PartnerCommissionPage (PP-05)', () => {
  it('renders all-time KPIs, available for payout CTA, 4 tabs, and commission list', async () => {
    render(<PartnerCommissionPage />);

    await waitFor(() => {
      expect(screen.getByText('₹4,40,000')).toBeTruthy();
    });

    expect(screen.getByText('BOOK-2026-0001')).toBeTruthy();
    expect(screen.getByText('Green Valley Residency')).toBeTruthy();
    expect(screen.getByText('₹65,625')).toBeTruthy();
    expect(screen.getByText('Payable', { selector: 'span' })).toBeTruthy();
    expect(screen.getByText('Request Payout')).toBeTruthy();
    expect(screen.getByText('By Booking')).toBeTruthy();
    expect(screen.getByText('Ledger Entries')).toBeTruthy();
    expect(screen.getByText('True-Ups')).toBeTruthy();
    expect(screen.getByText('Campaigns')).toBeTruthy();
  });
});
