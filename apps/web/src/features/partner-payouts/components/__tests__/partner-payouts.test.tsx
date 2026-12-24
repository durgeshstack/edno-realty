import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PartnerPayoutsPage } from '../partner-payouts-page';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock('../../api/partner-payouts-api', () => ({
  partnerPayoutsApi: {
    getSummary: vi.fn().mockResolvedValue({
      partner_id: 10,
      available_for_payout: 140000,
      payable_commission: 140000,
      clawback_pending: 0,
      pending_payout: 0,
      total_paid: 300000,
      total_payouts_count: 3,
      min_payout_amount: 1000,
      tds_rate_percent: 2,
      can_request_payout: true,
      request_payout_blocked_reason: null,
      request_payout_blocked_message: null,
      active_pending_payout: null,
      bank_details: {
        bank_name: 'HDFC Bank',
        account_holder: 'Rajesh Kumar',
        account_number: 'XXXX7890',
        ifsc: 'HDFC0001234',
        verified: true,
      },
      bank_details_complete: true,
      itemized_preview: [
        {
          commission_id: 75,
          booking_code: 'BOOK-2026-0001',
          project_name: 'Green Valley Residency',
          amount: 140000,
        },
      ],
    }),
    getFilters: vi.fn().mockResolvedValue({
      statuses: [
        { value: 'pending', label: 'Pending Approval' },
        { value: 'paid', label: 'Paid' },
      ],
    }),
    list: vi.fn().mockResolvedValue({
      data: [
        {
          id: 25,
          payout_code: 'PAYOUT-2026-001',
          total_payable: 140000,
          clawback_deduction: 0,
          tds_deduction: 2800,
          net_amount: 137200,
          status: 'paid',
          status_display: 'Paid',
          requested_at: '2026-12-24T10:00:00Z',
          approved_at: '2026-12-25T11:00:00Z',
          paid_at: '2026-12-26T10:00:00Z',
          payment_mode: 'NEFT',
          payment_reference: 'NEFT-20261226-0001',
        },
      ],
      pagination: { current_page: 1, per_page: 20, total: 1, total_pages: 1 },
    }),
  },
}));

describe('PartnerPayoutsPage (PP-06)', () => {
  it('renders payout KPIs, masked bank details, Request Payout CTA, and payout history', async () => {
    render(<PartnerPayoutsPage />);

    await waitFor(() => {
      expect(screen.getByText('₹1,40,000', { selector: 'p' })).toBeTruthy();
    });

    expect(screen.getByText('₹3,00,000')).toBeTruthy();
    expect(screen.getByText(/HDFC Bank · XXXX7890 ·/i)).toBeTruthy();
    expect(screen.getByText('PAYOUT-2026-001')).toBeTruthy();
    expect(screen.getByText('₹1,37,200')).toBeTruthy();
    expect(screen.getByText('Request Payout')).toBeTruthy();
  });
});
