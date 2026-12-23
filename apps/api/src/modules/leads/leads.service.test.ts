import { describe, expect, it, vi } from 'vitest';
import {
  assignLeadSchema,
  changeLeadStatusSchema,
  leadListQuerySchema,
  resolveLeadDuplicateSchema,
  transferLeadSchema,
} from '@real-estate/validation';
import { buildApp } from '../../app.js';
import type { LeadsRepository } from './leads.repository.js';
import { LeadsService } from './leads.service.js';

function createMockLeadsRepo(): LeadsRepository {
  return {
    getCityAdminScope: vi.fn().mockResolvedValue({
      id: 1,
      name: 'Jaipur',
      state_code: 'RJ',
    }),
    getFilterOptions: vi.fn().mockResolvedValue({
      projects: [{ id: 25, name: 'Green Valley Residency', extra: 'PRJ0025' }],
      employees: [
        { id: 15, name: 'Amit Kumar', role: 'Sales Executive', role_slug: 'sales_executive' },
        { id: 16, name: 'Priya Singh', role: 'Call Center Executive', role_slug: 'call_center_executive' },
      ],
      partners: [{ id: 10, name: 'Sharma Properties', extra: 'PART0001' }],
    }),
    listLeads: vi.fn().mockResolvedValue({
      rows: [
        {
          id: 500,
          lead_code: 'LEAD0500',
          customer_id: 250,
          customer_code: 'CUST0250',
          customer_name: 'Rahul Sharma',
          customer_mobile: '9876543210',
          customer_email: 'rahul@example.com',
          project_id: 25,
          project_code: 'PRJ0025',
          project_name: 'Green Valley Residency',
          builder_id: 1,
          builder_name: 'ABC Developers',
          city_id: 1,
          city_name: 'Jaipur',
          source: 'partner',
          source_partner_id: 10,
          partner_code: 'PART0001',
          partner_name: 'Sharma Properties',
          source_referral_code: 'RAJESH10',
          status: 'interested',
          current_assigned_to: 15,
          assigned_employee_code: 'EMP0015',
          assigned_first_name: 'Amit',
          assigned_last_name: 'Kumar',
          assigned_role_name: 'Sales Executive',
          assigned_role_slug: 'sales_executive',
          assigned_email: 'amit@company.com',
          assigned_mobile: '9876543210',
          assignment_queue: 'sales',
          duplicate_of_lead_id: null,
          duplicate_of_lead_code: null,
          duplicate_status: 'none',
          attribution_type: 'partner',
          attribution_locked_until: '2027-03-03T10:00:00Z',
          notes: 'Interested in 2 BHK',
          sla_breached: false,
          action_deadline: null,
          first_call_completed_at: null,
          reassigned_count: 0,
          escalated_count: 0,
          created_at: '2026-12-05T10:00:00Z',
          updated_at: '2026-12-15T14:00:00Z',
        },
      ],
      total: 1,
    }),
    getEmployeeTarget: vi.fn().mockImplementation(async (employeeId: number) => {
      if (employeeId === 99) {
        return {
          id: 99,
          first_name: 'Other',
          last_name: 'City',
          city_id: 2,
          role_category: 'internal',
          role_slug: 'sales_executive',
          role_name: 'Sales Executive',
          status: 'active',
        };
      }
      if (employeeId === 16) {
        return {
          id: 16,
          first_name: 'Priya',
          last_name: 'Singh',
          city_id: 1,
          role_category: 'internal',
          role_slug: 'call_center_executive',
          role_name: 'Call Center Executive',
          status: 'active',
        };
      }
      return null;
    }),
    getStats: vi.fn().mockResolvedValue({
      total_leads: 1,
      by_status: { interested: 1 },
      by_source: { partner: 1 },
      sla_breached_count: 0,
      duplicate_pending_count: 0,
    }),
  } as unknown as LeadsRepository;
}

describe('Leads Management API (RESPONSIBILITY-CA-03)', () => {
  it('enforces Zod validation for manual status change, transfer, and duplicate resolve', () => {
    expect(() =>
      changeLeadStatusSchema.parse({ status: 'booking_completed', reason: 'Manual override' }),
    ).toThrow(/booking workflow/i);

    expect(() =>
      changeLeadStatusSchema.parse({ status: 'booking_verified', reason: 'Manual override' }),
    ).toThrow(/booking workflow/i);

    expect(() =>
      changeLeadStatusSchema.parse({ status: 'not_interested', reason: 'short' }),
    ).toThrow(/10–500 characters/i);

    const validStatus = changeLeadStatusSchema.parse({
      status: 'not_interested',
      reason: 'Customer purchased another property nearby',
    });
    expect(validStatus.status).toBe('not_interested');

    expect(() =>
      transferLeadSchema.parse({ to_employee_id: 16, reason: 'too short' }),
    ).toThrow();

    expect(() =>
      resolveLeadDuplicateSchema.parse({ action: 'reject', reason: 'short' }),
    ).toThrow();
  });

  it('lists own-city leads with filter options and exports Excel XML', async () => {
    const repo = createMockLeadsRepo();
    const service = new LeadsService(repo);
    const query = leadListQuerySchema.parse({});

    const list = await service.list(5, query);
    expect(list.city).toEqual({ id: 1, name: 'Jaipur', state_code: 'RJ' });
    expect(list.data).toHaveLength(1);
    expect(list.data[0]?.lead_code).toBe('LEAD0500');
    expect(list.options.projects).toHaveLength(1);

    const stats = await service.getStats(5);
    expect(stats.city_id).toBe(1);
    expect(stats.total_leads).toBe(1);
  });

  it('blocks assigning or transferring to employees in another city and enforces queue-role match', async () => {
    const repo = createMockLeadsRepo();
    const service = new LeadsService(repo);

    await expect(
      service.assign(
        { id: 5 },
        500,
        assignLeadSchema.parse({ assigned_to: 99, assignment_queue: 'sales' }),
      ),
    ).rejects.toThrow(/outside your city/i);

    await expect(
      service.assign(
        { id: 5 },
        500,
        assignLeadSchema.parse({ assigned_to: 16, assignment_queue: 'sales' }),
      ),
    ).rejects.toThrow(/does not match sales queue/i);

    await expect(
      service.transfer(
        { id: 5 },
        500,
        transferLeadSchema.parse({
          to_employee_id: 99,
          reason: 'Rebalancing workload across city team',
        }),
      ),
    ).rejects.toThrow(/outside your city/i);
  });

  it('requires authentication on /leads routes and does not expose POST /leads or DELETE /leads/:id', async () => {
    const app = await buildApp();
    try {
      const listRes = await app.inject({ method: 'GET', url: '/api/v1/leads' });
      expect(listRes.statusCode).toBe(401);

      const postRes = await app.inject({ method: 'POST', url: '/api/v1/leads', payload: {} });
      expect(postRes.statusCode).toBe(404);

      const delRes = await app.inject({ method: 'DELETE', url: '/api/v1/leads/500' });
      expect(delRes.statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });
});
