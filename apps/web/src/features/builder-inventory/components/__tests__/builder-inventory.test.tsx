import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BuilderInventoryPage } from '../builder-inventory-page';
import { BuilderUnitDetailPage } from '../builder-unit-detail-page';
import { BuilderChangeRequestsPage } from '../builder-change-requests-page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ id: '10' }),
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock('../../api/builder-inventory-api', () => ({
  builderInventoryApi: {
    list: vi.fn().mockResolvedValue({
      units: [
        {
          id: 10,
          unit_code: 'UNT00010',
          unit_number: 'A-101',
          floor: '1',
          unit_type: '2 BHK',
          area_sqft: 1000,
          price: 4500000,
          status: 'available',
          project: { id: 2, name: 'Green Valley Residency', project_code: 'PRJ0002' },
          last_verified_at: '2026-12-20T10:00:00Z',
          updated_at: '2026-12-20T10:00:00Z',
          pending_changes: [
            {
              id: 50,
              project_id: 2,
              unit_id: 10,
              unit_number: 'A-101',
              change_type: 'price',
              old_value: { price: 4500000 },
              new_value: { price: 5000000 },
              status: 'pending',
              bulk_id: null,
              notes: null,
              rejection_reason: null,
              submitted_at: '2026-12-21T10:00:00Z',
              reviewed_at: null,
              superseded_at: null,
              cancelled_at: null,
            },
          ],
        },
        {
          id: 11,
          unit_code: 'UNT00011',
          unit_number: 'A-102',
          floor: '1',
          unit_type: '3 BHK',
          area_sqft: 1400,
          price: 6500000,
          status: 'booked',
          project: { id: 2, name: 'Green Valley Residency', project_code: 'PRJ0002' },
          last_verified_at: '2026-12-20T10:00:00Z',
          updated_at: '2026-12-20T10:00:00Z',
          pending_changes: [],
        },
      ],
      pagination: { page: 1, limit: 20, total: 2, total_pages: 1 },
    }),
    getStats: vi.fn().mockResolvedValue({
      builder_id: 1,
      total_units: 2,
      by_status: { available: 1, on_hold: 0, booked: 1, sold: 0, blocked: 0 },
      pending_changes: { total: 1, by_type: { price: 1, status: 0, new_unit: 0, removal: 0 } },
      recent_changes: { verified_last_7_days: 0, rejected_last_7_days: 0 },
    }),
    getFilters: vi.fn().mockResolvedValue({
      projects: [{ id: 2, name: 'Green Valley Residency', project_code: 'PRJ0002' }],
      unit_statuses: [
        { value: 'available', label: 'Available' },
        { value: 'booked', label: 'Booked' },
      ],
      change_types: [{ value: 'price', label: 'Price Change' }],
      change_statuses: [{ value: 'pending', label: 'Pending Admin Verification' }],
    }),
    getUnitDetail: vi.fn().mockResolvedValue({
      id: 10,
      unit_code: 'UNT00010',
      unit_number: 'A-101',
      floor: '1',
      unit_type: '2 BHK',
      area_sqft: 1000,
      price: 4500000,
      status: 'available',
      project: { id: 2, name: 'Green Valley Residency', project_code: 'PRJ0002' },
      last_verified_at: '2026-12-20T10:00:00Z',
      booking_info: null,
      pending_changes: [
        {
          id: 50,
          project_id: 2,
          unit_id: 10,
          unit_number: 'A-101',
          change_type: 'price',
          old_value: { price: 4500000 },
          new_value: { price: 5000000 },
          status: 'pending',
          bulk_id: null,
          notes: 'Market revision',
          rejection_reason: null,
          submitted_at: '2026-12-21T10:00:00Z',
          reviewed_at: null,
          superseded_at: null,
          cancelled_at: null,
        },
      ],
      change_history: [],
    }),
    listChangeRequests: vi.fn().mockResolvedValue({
      change_requests: [
        {
          id: 51,
          project_id: 2,
          project_name: 'Green Valley Residency',
          project_code: 'PRJ0002',
          unit_id: 10,
          unit_number: 'A-101',
          change_type: 'price',
          old_value: { price: 4500000 },
          new_value: { price: 5500000 },
          status: 'rejected',
          bulk_id: null,
          notes: null,
          rejection_reason: 'Exceeds market rate',
          submitted_at: '2026-12-21T10:00:00Z',
          reviewed_at: '2026-12-22T10:00:00Z',
          superseded_at: null,
          cancelled_at: null,
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, total_pages: 1 },
    }),
  },
}));

describe('Builder Inventory UI (BB-03)', () => {
  it('renders inventory list, disables bulk checkbox on booked units, and opens Bulk Price Change modal', async () => {
    render(<BuilderInventoryPage />);

    await waitFor(() => {
      expect(screen.getByText('A-101')).toBeTruthy();
    });

    const checkboxA101 = screen.getByLabelText('Select A-101') as HTMLInputElement;
    const checkboxA102 = screen.getByLabelText('Select A-102') as HTMLInputElement;
    expect(checkboxA101.disabled).toBe(false);
    expect(checkboxA102.disabled).toBe(true);

    fireEvent.click(checkboxA101);
    expect(screen.getByText('1 unit(s) selected')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bulk Price Change' }));
    expect(screen.getByText(/Bulk Price Change \(1 units\)/)).toBeTruthy();
  });

  it('renders unit detail with structural locks, pending change cancel button, and proposal actions', async () => {
    render(<BuilderUnitDetailPage />);

    await waitFor(() => {
      expect(screen.getByText('A-101 · Green Valley Residency')).toBeTruthy();
    });

    expect(screen.getAllByLabelText('Locked').length).toBe(4);
    expect(screen.getByRole('button', { name: /Cancel Pending Change/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Propose Price Change/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Propose Status Change/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Request Removal/i })).toBeTruthy();
  });

  it('renders change requests list with rejection reason', async () => {
    render(<BuilderChangeRequestsPage />);

    await waitFor(() => {
      expect(screen.getByText('A-101')).toBeTruthy();
    });

    expect(screen.getByText(/Exceeds market rate/)).toBeTruthy();
  });
});
