import { render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { customersApi } from '../../api/customers-api';
import { CustomersListPage } from '../customers-list-page';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

describe('City Admin Customers UI (RESPONSIBILITY-CA-06)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders CustomersListPage with city scope, masked mobile, and KPIs', async () => {
    vi.spyOn(customersApi, 'list').mockResolvedValue({
      data: [
        {
          id: 250,
          customer_code: 'CUST0250',
          first_name: 'Rahul',
          last_name: 'Sharma',
          full_name: 'Rahul Sharma',
          mobile: '98765****0',
          email: 'rahul@example.com',
          source: 'partner',
          source_partner: { id: 10, name: 'Sharma Properties', partner_code: 'PART0001' },
          attribution_type: 'partner',
          attribution_locked_until: '2027-03-03T10:00:00Z',
          consent_given: true,
          status: 'active',
          leads_count: 1,
          bookings_count: 1,
          total_value: 4500000,
          created_at: '2026-12-05T10:00:00Z',
          last_login_at: '2026-12-20T09:00:00Z',
        },
      ],
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
      pagination: { current_page: 1, per_page: 20, total: 1, total_pages: 1 },
      filters: { source: 'all', attribution_type: 'all', consent_given: 'all' },
      options: { partners: [{ id: 10, name: 'Sharma Properties' }] },
    });

    vi.spyOn(customersApi, 'stats').mockResolvedValue({
      city_id: 1,
      total_customers: 1250,
      this_month: {
        new_customers: 150,
        active_customers: 1200,
        customers_with_booking: 140,
        conversion_percent: 11.2,
      },
      by_source: { partner: 600 },
      by_attribution: { partner: 600, company: 650 },
      consent_given: 1200,
      consent_pending: 50,
    });

    render(<CustomersListPage />);

    await waitFor(() => {
      expect(screen.getByText('Customers · Jaipur')).toBeInTheDocument();
    });

    expect(screen.getByText('CUST0250')).toBeInTheDocument();
    expect(screen.getByText('Rahul Sharma')).toBeInTheDocument();
    expect(screen.getByText('98765****0')).toBeInTheDocument();
    expect(screen.getByText('1,250')).toBeInTheDocument();
  });
});
