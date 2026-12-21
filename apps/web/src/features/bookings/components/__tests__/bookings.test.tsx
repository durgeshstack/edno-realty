import { render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { validateBookingReason } from '../../data/mock-bookings-data';
import { useBookingsStore } from '../../stores/bookings-store';

vi.mock('../../data/mock-bookings-data', () => import('./fixtures'));
import { BookingDetailPage } from '../booking-detail-page';
import { BookingsListPage } from '../bookings-list-page';
import { BuilderBookingsPage } from '../builder-bookings-page';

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
  useBookingsStore.getState().resetDemoData();
});

describe('Booking validation', () => {
  it('enforces 10-500 char reason for CRM reject and cancellation', () => {
    expect(validateBookingReason('short')).not.toBeNull();
    expect(validateBookingReason('Booking amount mismatch against builder confirmation.')).toBeNull();
  });
});

describe('Bookings store lifecycle & business rules', () => {
  it('creates a booking with BOOK-YYYY-XXXX code and locks unit to on_hold', () => {
    const res = useBookingsStore.getState().createBooking({
      lead_id: 500,
      project_id: 25,
      unit_id: 1003,
      partner_id: 10,
      booking_date: '2026-12-20',
      booking_amount: 200000,
      total_value: 4600000,
      agreement_value: 4550000,
      sales_exec_id: 8,
      call_center_exec_id: 5,
      notes: 'Token paid',
    });
    expect(res.ok).toBe(true);
    const created = useBookingsStore.getState().bookings.find((b) => b.id === res.createdId);
    expect(created?.booking_code).toMatch(/^BOOK-\d{4}-\d{4}$/);
    expect(created?.status).toBe('pending');
    const unit = useBookingsStore.getState().units.find((u) => u.id === 1003);
    expect(unit?.status).toBe('on_hold');
  });

  it('prevents double-booking on a unit that already has an active booking', () => {
    const res = useBookingsStore.getState().createBooking({
      lead_id: 500,
      project_id: 25,
      unit_id: 1001,
      partner_id: 10,
      booking_date: '2026-12-20',
      booking_amount: 200000,
      total_value: 4500000,
      agreement_value: 4450000,
      sales_exec_id: 8,
      call_center_exec_id: null,
      notes: 'Duplicate attempt',
    });
    expect(res.ok).toBe(false);
  });

  it('allows edit only while pending and rejects edit after builder_confirmed', () => {
    const okEdit = useBookingsStore.getState().editBooking(
      101,
      { booking_amount: 550000, agreement_value: 9300000, notes: 'Updated', call_center_exec_id: 5 },
      'Vikram Singh',
    );
    expect(okEdit.ok).toBe(true);

    const blockedEdit = useBookingsStore.getState().editBooking(
      100,
      { booking_amount: 250000, agreement_value: 4400000, notes: 'Blocked', call_center_exec_id: 5 },
      'Amit Kumar',
    );
    expect(blockedEdit.ok).toBe(false);
  });

  it('runs builder confirm -> CRM verify -> auto-confirm and marks unit booked', () => {
    const bc = useBookingsStore.getState().builderConfirm(101, 'Confirmed at site');
    expect(bc.ok).toBe(true);
    expect(useBookingsStore.getState().bookings.find((b) => b.id === 101)?.status).toBe(
      'builder_confirmed',
    );

    const cv = useBookingsStore
      .getState()
      .crmVerify(101, { type: 'super_admin', name: 'Super Admin' }, 'Data matches');
    expect(cv.ok).toBe(true);
    expect(useBookingsStore.getState().bookings.find((b) => b.id === 101)?.status).toBe(
      'confirmed',
    );
    expect(useBookingsStore.getState().units.find((u) => u.id === 2001)?.status).toBe('booked');
  });

  it('releases unit on CRM reject and triggers 30-day clawback on confirmed cancel', () => {
    const rej = useBookingsStore
      .getState()
      .crmReject(100, 'Booking amount mismatch between CRM and builder receipt.', {
        type: 'city_admin',
        name: 'City Admin',
      });
    expect(rej.ok).toBe(true);
    expect(useBookingsStore.getState().units.find((u) => u.id === 1001)?.status).toBe('available');

    const cancelConfirmed = useBookingsStore
      .getState()
      .cancelBooking(102, 'customer_backed_out', 'Customer cancelled within 30 days of confirmation.', {
        type: 'super_admin',
        name: 'Super Admin',
      });
    expect(cancelConfirmed.ok).toBe(true);
    expect(cancelConfirmed.clawbackStatus).toBe('triggered');
    expect(useBookingsStore.getState().units.find((u) => u.id === 1002)?.status).toBe('available');
  });
});

describe('Booking UI screens', () => {
  it('scopes City Admin bookings list to own city only', () => {
    render(<BookingsListPage roleScope="city_admin" scopedCityId={1} />);
    expect(screen.getByText('BOOK-2026-0001')).toBeInTheDocument();
    expect(screen.queryByText('BOOK-2026-0002')).not.toBeInTheDocument();
  });

  it('shows all bookings for Super Admin', () => {
    render(<BookingsListPage roleScope="super_admin" />);
    expect(screen.getByText('BOOK-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('BOOK-2026-0002')).toBeInTheDocument();
  });

  it('blocks City Admin from viewing another city booking detail', () => {
    render(<BookingDetailPage bookingId={101} roleScope="city_admin" scopedCityId={1} />);
    expect(screen.getByText(/You don't have access to this booking/i)).toBeInTheDocument();
  });

  it('renders BookingDetailPage with Verify & Confirm for builder_confirmed booking', () => {
    render(<BookingDetailPage bookingId={100} roleScope="super_admin" />);
    expect(screen.getByText('BOOK-2026-0001 · Rahul Sharma')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Verify & Confirm/i })).toBeInTheDocument();
  });

  it('renders BuilderBookingsPage with pending confirmation countdown', () => {
    render(<BuilderBookingsPage />);
    expect(screen.getByText('My Bookings (Builder Portal)')).toBeInTheDocument();
    expect(screen.getByText(/Auto-cancel in/i)).toBeInTheDocument();
  });
});
