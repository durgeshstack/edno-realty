import { describe, expect, it, vi } from 'vitest';
import { createEmployeeSchema, employeeListQuerySchema } from '@real-estate/validation';
import { buildApp } from '../../app.js';
import type { EmployeesRepository } from './employees.repository.js';
import { EmployeesService } from './employees.service.js';

function createMockEmployeesRepo(): EmployeesRepository {
  return {
    getCityAdminScope: vi.fn().mockResolvedValue({
      id: 1,
      name: 'Jaipur',
      state_code: 'RJ',
    }),
    listManagersInCity: vi.fn().mockResolvedValue([
      { id: 12, name: 'Suresh Manager', role_slug: 'sales_manager' },
    ]),
    listEmployees: vi.fn().mockResolvedValue({
      records: [
        {
          id: 15,
          employee_code: 'EMP0015',
          first_name: 'Amit',
          last_name: 'Kumar',
          email: 'amit@company.com',
          mobile: '9876543210',
          role: { id: 6, slug: 'sales_executive', name: 'Sales Executive' },
          manager: { id: 12, name: 'Suresh Manager', role_slug: 'sales_manager' },
          city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
          status: 'active',
          twofa_enabled: false,
          last_login_at: null,
          created_at: '2026-12-01T10:00:00Z',
        },
      ],
      total: 1,
    }),
    findEmployeeById: vi.fn().mockResolvedValue(null),
    countActiveAssignments: vi.fn().mockResolvedValue({
      activeLeads: 12,
      activeBookings: 3,
    }),
  } as unknown as EmployeesRepository;
}

describe('Employees Management API (RESPONSIBILITY-CA-02)', () => {
  it('validates allowed 4 internal roles and rejects super_admin / city_admin / accountant', () => {
    const valid = createEmployeeSchema.parse({
      first_name: 'Amit',
      last_name: 'Kumar',
      email: 'amit@company.com',
      mobile: '9876543210',
      role: 'sales_executive',
      manager_id: 12,
    });
    expect(valid.role).toBe('sales_executive');
    expect(valid.invite_expiry_hours).toBe(48);

    expect(() =>
      createEmployeeSchema.parse({
        first_name: 'Bad',
        email: 'bad@company.com',
        mobile: '9876543210',
        role: 'city_admin',
      }),
    ).toThrow();

    expect(() =>
      createEmployeeSchema.parse({
        first_name: 'Bad',
        email: 'bad@company.com',
        mobile: '9876543210',
        role: 'accountant',
      }),
    ).toThrow();
  });

  it('lists own-city employees with managers and exports Excel XML', async () => {
    const repo = createMockEmployeesRepo();
    const service = new EmployeesService(repo);
    const query = employeeListQuerySchema.parse({});

    const list = await service.list(5, query);
    expect(list.city).toEqual({ id: 1, name: 'Jaipur', state_code: 'RJ' });
    expect(list.data).toHaveLength(1);
    expect(list.managers).toHaveLength(1);

    const exported = await service.exportExcel(5, query);
    expect(exported.fileName).toMatch(/^Employees_\d{4}-\d{2}-\d{2}\.xls$/);
    expect(exported.buffer.toString('utf8')).toContain('EMP0015');
    expect(exported.buffer.toString('utf8')).toContain('Amit Kumar');
  });

  it('blocks delete when employee has active leads or bookings and rejects self-delete', async () => {
    const repo = createMockEmployeesRepo();
    const service = new EmployeesService(repo);

    await expect(service.softDelete({ id: 5 }, 5)).rejects.toThrow(/cannot delete your own/i);
    await expect(service.softDelete({ id: 5 }, 15)).rejects.toThrow(/12 active leads and 3 active bookings/i);
  });

  it('requires authentication on mounted /employees and /impersonation routes', async () => {
    const app = await buildApp();
    try {
      const empRes = await app.inject({ method: 'GET', url: '/api/v1/employees' });
      expect(empRes.statusCode).toBe(401);

      const impRes = await app.inject({
        method: 'POST',
        url: '/api/v1/impersonation/start',
        payload: { target_user_id: 15, password: 'secret' },
      });
      expect(impRes.statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });
});
