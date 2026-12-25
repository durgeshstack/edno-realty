import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { builderNotificationsApi } from '../../api/builder-notifications-api';
import { BuilderNotificationsPage } from '../builder-notifications-page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('../../api/builder-notifications-api', () => ({
  builderNotificationsApi: {
    list: vi.fn().mockResolvedValue({
      data: [
        {
          id: 5001,
          type: 'booking_confirmation_needed',
          type_display: 'Booking Confirmation Needed',
          title: 'Booking needs confirmation: BOOK-2026-0001',
          message: 'Rahul Sharma booked A-101 for ₹45,00,000.',
          reference_type: 'booking',
          reference_id: 100,
          link: '/builder/bookings/100',
          priority: 'urgent',
          countdown: {
            deadline: '2026-12-31T10:00:00Z',
            days_remaining: 6,
            hours_remaining: 14,
          },
          is_read: false,
          read_at: null,
          created_at: new Date().toISOString(),
        },
        {
          id: 5000,
          type: 'project_approved',
          type_display: 'Project Approved',
          title: 'Project approved: Green Valley Residency',
          message: 'Your project has been approved and published.',
          reference_type: 'project',
          reference_id: 25,
          link: '/builder/projects/25',
          priority: 'normal',
          countdown: null,
          is_read: true,
          read_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
        },
      ],
      pagination: { current_page: 1, per_page: 20, total: 2, total_pages: 1 },
      filters: { type: 'all', category: 'all', priority: 'all', read_status: 'all' },
    }),
    getFilters: vi.fn().mockResolvedValue({
      types: [
        {
          value: 'booking_confirmation_needed',
          label: 'Booking Confirmation Needed',
          category: 'bookings',
          priority: 'urgent',
        },
      ],
      categories: [
        { value: 'bookings', label: 'Bookings' },
        { value: 'projects', label: 'Projects' },
      ],
      priorities: [
        { value: 'urgent', label: 'Urgent' },
        { value: 'high', label: 'High' },
      ],
      read_statuses: [
        { value: 'all', label: 'All' },
        { value: 'unread', label: 'Unread' },
        { value: 'read', label: 'Read' },
      ],
    }),
    markAllRead: vi.fn().mockResolvedValue({
      marked_count: 1,
      unread_count: 0,
      urgent_unread_count: 0,
      message: 'All notifications marked as read.',
    }),
    markRead: vi.fn(),
    markUnread: vi.fn(),
  },
}));

describe('BuilderNotificationsPage (BB-08)', () => {
  it('renders urgent booking countdown, normal notification, filters, and Mark All Read button', async () => {
    render(<BuilderNotificationsPage />);
    await waitFor(() => {
      expect(screen.getByText(/Booking needs confirmation: BOOK-2026-0001/i)).toBeInTheDocument();
      expect(screen.getByText(/Project approved: Green Valley Residency/i)).toBeInTheDocument();
      expect(screen.getByText(/Confirm within 6 days, 14 hours/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Mark All Read/i })).toBeInTheDocument();
      expect(screen.getByText(/Showing 1–2 of 2/i)).toBeInTheDocument();
    });
    expect(builderNotificationsApi.list).toHaveBeenCalledTimes(1);
  });
});
