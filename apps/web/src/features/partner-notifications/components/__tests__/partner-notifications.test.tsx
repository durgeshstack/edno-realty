import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PartnerNotificationsPage } from '../partner-notifications-page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('../../api/partner-notifications-api', () => ({
  partnerNotificationsApi: {
    list: vi.fn().mockResolvedValue({
      data: [
        {
          id: 5001,
          type: 'booking_confirmed',
          type_display: 'Booking Confirmed',
          title: 'Booking confirmed!',
          message: 'Your booking BOOK-2026-0001 is confirmed.',
          reference_type: 'booking',
          reference_id: 100,
          link: '/partner/bookings/100',
          is_read: false,
          read_at: null,
          created_at: new Date().toISOString(),
        },
        {
          id: 5000,
          type: 'commission_earned',
          type_display: 'Commission Earned',
          title: 'Commission earned: ₹65,625',
          message: 'Commission calculated for BOOK-2026-0001.',
          reference_type: 'partner_commission',
          reference_id: 75,
          link: '/partner/commissions/75',
          is_read: true,
          read_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
        },
      ],
      pagination: { current_page: 1, per_page: 20, total: 2, total_pages: 1 },
    }),
    getFilters: vi.fn().mockResolvedValue({
      types: [{ value: 'booking_confirmed', label: 'Booking Confirmed', category: 'bookings' }],
      categories: [
        { value: 'leads', label: 'Leads' },
        { value: 'bookings', label: 'Bookings' },
      ],
      read_statuses: [
        { value: 'all', label: 'All' },
        { value: 'unread', label: 'Unread' },
      ],
    }),
  },
}));

describe('PartnerNotificationsPage (PP-09)', () => {
  it('renders notification list with read/unread states and Mark All Read button', async () => {
    render(<PartnerNotificationsPage />);

    await waitFor(() => {
      expect(screen.getByText('Booking confirmed!')).toBeTruthy();
    });

    expect(screen.getByText('Commission earned: ₹65,625')).toBeTruthy();
    expect(screen.getByText('Mark All Read')).toBeTruthy();
    expect(screen.getByText('Mark Read')).toBeTruthy();
    expect(screen.getByText('Mark Unread')).toBeTruthy();
  });
});
