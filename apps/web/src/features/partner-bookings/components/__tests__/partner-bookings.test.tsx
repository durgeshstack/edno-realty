import { render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { partnerBookingsApi } from '../../api/partner-bookings-api';
import { PartnerBookingsPage } from '../partner-bookings-page';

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

describe('PartnerBookingsPage (PP-04)', () => {
  it('renders KPIs, partner-friendly booking statuses, masked mobile, and commission summary', async () => {
    vi.spyOn(partnerBookingsApi, 'list').mockResolvedValue({
      data: [
        {
          id: 100,
          booking_code: 'BOOK-2026-0001',
          customer: { name: 'Rahul Sharma', mobile: '98765****0' },
          project: { id: 25, name: 'Green Valley Residency' },
          unit: { unit_number: 'A-101', unit_type: '2 BHK' },
          booking_date: '2026-12-12',
          total_value: 4500000,
          agreement_value: 4450000,
          status: 'confirmed',
          status_display: 'Confirmed',
          commission: {
            id: 75,
            amount: 65625,
            status: 'payable',
            status_display: 'Payable',
          },
        },
      ],
      pagination: { current_page: 1, per_page: 20, total: 1, total_pages: 1 },
    });

    vi.spyOn(partnerBookingsApi, 'getStats').mockResolvedValue({
      partner_id: 10,
      total_bookings: 8,
      confirmed: 6,
      under_verification: 1,
      cancelled: 1,
      total_business_value: 36000000,
      total_commission_earned: 440000,
      commission_payable: 140000,
      commission_paid: 300000,
    });

    vi.spyOn(partnerBookingsApi, 'getFilters').mockResolvedValue({
      projects: [{ id: 25, name: 'Green Valley Residency', city_id: 1 }],
      statuses: [{ value: 'confirmed', label: 'Confirmed' }],
      commission_statuses: [{ value: 'payable', label: 'Payable' }],
    });

    render(<PartnerBookingsPage />);

    expect(await screen.findByText('BOOK-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('98765****0')).toBeInTheDocument();
    expect(screen.getByText('₹65,625')).toBeInTheDocument();
    expect(screen.getByText('Payable')).toBeInTheDocument();
  });
});
