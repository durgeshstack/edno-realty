import { describe, expect, it, vi } from 'vitest';
import { customerListQuerySchema, updateCustomerSchema } from '@real-estate/validation';
import { buildApp } from '../../app.js';
import type { CustomersRepository } from './customers.repository.js';
import { CustomersService, maskCustomerMobile } from './customers.service.js';

function createMockCustomersRepo(): CustomersRepository {
  return {
    getCityAdminScope: vi.fn().mockResolvedValue({
      id: 1,
      name: 'Jaipur',
      state_code: 'RJ',
    }),
    getPartnerOptions: vi.fn().mockResolvedValue([{ id: 10, name: 'Sharma Properties' }]),
    listCustomers: vi.fn().mockResolvedValue({
      rows: [
        {
          id: 250,
          customer_code: 'CUST0250',
          first_name: 'Rahul',
          last_name: 'Sharma',
          email: 'rahul@example.com',
          mobile: '9876543210',
          email_verified: true,
          mobile_verified: true,
          city_id: 1,
          city_name: 'Jaipur',
          state_code: 'RJ',
          address: '123 MG Road',
          source: 'partner',
          source_partner_id: 10,
          partner_name: 'Sharma Properties',
          partner_code: 'PART0001',
          source_referral_code: 'RAJESH10',
          attribution_type: 'partner',
          attribution_locked_until: '2027-03-03T10:00:00Z',
          consent_given: true,
          consent_at: '2026-12-05T10:00:00Z',
          consent_ip: '1.2.3.4',
          status: 'active',
          last_login_at: '2026-12-20T09:00:00Z',
          created_at: '2026-12-05T10:00:00Z',
          updated_at: '2026-12-20T09:00:00Z',
          leads_count: 1,
          bookings_count: 1,
          total_value: 4500000,
        },
      ],
      total: 1,
    }),
    getStats: vi.fn().mockResolvedValue({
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
    }),
  } as unknown as CustomersRepository;
}

describe('Customers Management API (RESPONSIBILITY-CA-06)', () => {
  it('masks mobile in list view and validates edit_reason & locked fields', async () => {
    expect(maskCustomerMobile('9876543210')).toBe('98765****0');

    expect(() =>
      updateCustomerSchema.parse({
        first_name: 'Rahul',
        last_name: 'Sharma',
        mobile: '9876543210',
        edit_reason: 'short',
      }),
    ).toThrow(/10–500 characters/i);

    const repo = createMockCustomersRepo();
    const service = new CustomersService(repo);

    await expect(
      service.update(
        { id: 5 },
        250,
        updateCustomerSchema.parse({
          first_name: 'Rahul',
          last_name: 'Sharma',
          email: 'rahul@example.com',
          mobile: '9876543210',
          edit_reason: 'Customer requested contact info update',
        }),
        { source: 'marketing' },
      ),
    ).rejects.toThrow(/locked fields/i);
  });

  it('lists city-scoped customers with masked mobile and returns stats', async () => {
    const repo = createMockCustomersRepo();
    const service = new CustomersService(repo);

    const list = await service.list(5, customerListQuerySchema.parse({}));
    expect(list.city.name).toBe('Jaipur');
    expect(list.data).toHaveLength(1);
    expect(list.data[0]?.mobile).toBe('98765****0');
    expect(list.data[0]?.customer_code).toBe('CUST0250');

    const stats = await service.getStats(5);
    expect(stats.city_id).toBe(1);
    expect(stats.total_customers).toBe(1250);
  });

  it('requires auth on /customers and does not expose POST or DELETE', async () => {
    const app = await buildApp();
    try {
      const listRes = await app.inject({ method: 'GET', url: '/api/v1/customers' });
      expect(listRes.statusCode).toBe(401);

      const postRes = await app.inject({ method: 'POST', url: '/api/v1/customers', payload: {} });
      expect(postRes.statusCode).toBe(404);

      const delRes = await app.inject({ method: 'DELETE', url: '/api/v1/customers/250' });
      expect(delRes.statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });
});
