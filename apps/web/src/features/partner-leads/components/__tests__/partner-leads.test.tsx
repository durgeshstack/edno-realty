import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { partnerLeadsApi } from '../../api/partner-leads-api';
import { PartnerLeadsPage } from '../partner-leads-page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(''),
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

describe('PartnerLeadsPage (PP-02)', () => {
  it('renders KPIs, partner-friendly lead list, and Submit Lead modal with mandatory consent', async () => {
    vi.spyOn(partnerLeadsApi, 'list').mockResolvedValue({
      data: [
        {
          id: 500,
          lead_code: 'LEAD0500',
          customer: { name: 'Rahul Sharma', mobile: '98765****0' },
          project: { id: 25, name: 'Green Valley Residency' },
          status: 'booking_verified',
          status_display: 'Booking Confirmed',
          duplicate_status: 'pending_review',
          submitted_at: '2026-12-23T10:00:00Z',
          updated_at: '2026-12-23T10:00:00Z',
        },
      ],
      pagination: { current_page: 1, per_page: 20, total: 1, total_pages: 1 },
    });

    vi.spyOn(partnerLeadsApi, 'getStats').mockResolvedValue({
      partner_id: 10,
      total_leads: 45,
      approved_leads: 40,
      duplicate_pending: 3,
      rejected_leads: 2,
      bookings_confirmed: 8,
      commission_payable: 140000,
    });

    vi.spyOn(partnerLeadsApi, 'getFilters').mockResolvedValue({
      mapped_cities: [{ id: 1, name: 'Jaipur', state_code: 'RJ' }],
      projects_in_mapped_cities: [{ id: 25, name: 'Green Valley Residency', city_id: 1 }],
      statuses: [{ value: 'new', label: 'New' }],
    });

    render(<PartnerLeadsPage />);

    expect(await screen.findByText('LEAD0500')).toBeInTheDocument();
    expect(screen.getByText('98765****0')).toBeInTheDocument();
    expect(screen.getByText('Booking Confirmed')).toBeInTheDocument();
    expect(screen.getByText('Duplicate review')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Submit Lead/i }));
    await waitFor(() => {
      expect(screen.getByText('Submit New Lead')).toBeInTheDocument();
    });
    const submitBtn = screen.getByRole('button', { name: /^Submit Lead$/i });
    expect(submitBtn).toBeDisabled();
  });
});
