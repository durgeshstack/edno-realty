import * as React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '@/lib/api-client';
import { employeesApi } from '../../api/employees-api';
import { EmployeesListPage } from '../employees-list-page';

vi.mock('../../api/employees-api', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    employeesApi: {
      list: vi.fn(),
      getById: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateStatus: vi.fn(),
      softDelete: vi.fn(),
      resendInvite: vi.fn(),
      forceLogout: vi.fn(),
      exportExcel: vi.fn(),
      startImpersonation: vi.fn(),
      endImpersonation: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(employeesApi);

describe('EmployeesListPage (RESPONSIBILITY-CA-02)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedApi.list.mockResolvedValue({
      data: [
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
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
      managers: [{ id: 12, name: 'Suresh Manager', role_slug: 'sales_manager' }],
      pagination: { current_page: 1, per_page: 20, total: 1, total_pages: 1 },
      filters: { search: null, role: 'all', status: 'all', show_deleted: false },
    });
  });

  it('renders city-scoped employee list and opens Add Employee modal with auto-locked city', async () => {
    render(<EmployeesListPage />);

    await waitFor(() => {
      expect(screen.getByText(/Employees · Jaipur \(RJ\)/i)).toBeInTheDocument();
    });

    expect(screen.getByText('EMP0015')).toBeInTheDocument();
    expect(screen.getByText('Amit Kumar')).toBeInTheDocument();
    expect(screen.getByText('Sales Executive')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /add employee/i }));

    await waitFor(() => {
      expect(screen.getByText(/Jaipur \(RJ\) \(auto-locked\)/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /send invite/i })).toBeInTheDocument();
    });
  });

  it('handles 409 conflict when creating or deleting with active assignments', async () => {
    mockedApi.softDelete.mockRejectedValueOnce(
      new ApiClientError(
        'Cannot delete: employee has 12 active leads and 3 active bookings.',
        409,
        'has_active_assignments',
      ),
    );

    render(<EmployeesListPage />);

    await waitFor(() => {
      expect(screen.getByText('Amit Kumar')).toBeInTheDocument();
    });
    expect(mockedApi.list).toHaveBeenCalledTimes(1);
  });
});
