import { render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { leadsApi } from '../../api/leads-api';
import { DuplicateQueuePage } from '../duplicate-queue-page';
import { LeadsListPage } from '../leads-list-page';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

describe('City Admin Leads Management UI (RESPONSIBILITY-CA-03)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders LeadsListPage with city scope, KPIs, and lead rows', async () => {
    vi.spyOn(leadsApi, 'list').mockResolvedValue({
      data: [
        {
          id: 500,
          lead_code: 'LEAD0500',
          customer: {
            id: 250,
            name: 'Rahul Sharma',
            mobile: '9876543210',
            email: 'rahul@example.com',
          },
          project: { id: 25, name: 'Green Valley Residency' },
          source: 'partner',
          source_partner: { id: 10, name: 'Sharma Properties', partner_code: 'PART0001' },
          attribution_type: 'partner',
          attribution_locked_until: '2027-03-03T10:00:00Z',
          status: 'interested',
          assignment_queue: 'sales',
          current_assigned_to: {
            id: 15,
            name: 'Amit Kumar',
            role: 'Sales Executive',
            role_slug: 'sales_executive',
          },
          duplicate_status: 'none',
          sla_breached: false,
          created_at: '2026-12-05T10:00:00Z',
          updated_at: '2026-12-15T14:00:00Z',
        },
      ],
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
      pagination: { current_page: 1, per_page: 20, total: 1, total_pages: 1 },
      filters: { status: 'all', source: 'all', show_terminal: false },
      options: {
        projects: [{ id: 25, name: 'Green Valley Residency' }],
        employees: [
          { id: 15, name: 'Amit Kumar', role: 'Sales Executive', role_slug: 'sales_executive' },
        ],
        partners: [{ id: 10, name: 'Sharma Properties' }],
      },
    });

    vi.spyOn(leadsApi, 'stats').mockResolvedValue({
      city_id: 1,
      total_leads: 2400,
      by_status: { new: 50, interested: 300 },
      by_source: { partner: 1200 },
      sla_breached_count: 8,
      duplicate_pending_count: 3,
    });

    render(<LeadsListPage />);

    await waitFor(() => {
      expect(screen.getByText('Leads · Jaipur')).toBeInTheDocument();
    });

    expect(screen.getByText('LEAD0500')).toBeInTheDocument();
    expect(screen.getByText('Rahul Sharma')).toBeInTheDocument();
    expect(screen.getByText('Green Valley Residency')).toBeInTheDocument();
    expect(screen.getByText('Amit Kumar')).toBeInTheDocument();
    expect(screen.getByText('2,400')).toBeInTheDocument();
  });

  it('renders DuplicateQueuePage empty state when no duplicates are pending', async () => {
    vi.spyOn(leadsApi, 'duplicateQueue').mockResolvedValue({
      data: [],
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
      pagination: { current_page: 1, per_page: 20, total: 0, total_pages: 1 },
    });

    render(<DuplicateQueuePage />);

    await waitFor(() => {
      expect(screen.getByText(/All caught up! No duplicate leads/i)).toBeInTheDocument();
    });
  });
});
