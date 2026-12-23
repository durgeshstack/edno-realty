import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/lib/api-client';
import { useCitiesStore } from '@/features/cities/stores/cities-store';
import { validatePasswordPolicy } from '../../data/mock-city-admins-data';
import { mergeAvailableCities, useCityAdminsStore } from '../../stores/city-admins-store';

vi.mock('../../data/mock-city-admins-data', () => import('./fixtures'));
import { CityAdminDetailPage } from '../city-admin-detail-page';
import { CityAdminsListPage } from '../city-admins-list-page';
import { PublicInviteFlow } from '../public-invite-flow';

const pushMock = vi.fn();
const replaceMock = vi.fn();
let currentSearchParams = new URLSearchParams();

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: replaceMock,
    push: pushMock,
  }),
  usePathname: () => '/super-admin/users/city-admins',
  useSearchParams: () => currentSearchParams,
}));

describe('City Admin Creation & Impersonation (RESPONSIBILITY-05)', () => {
  beforeEach(() => {
    pushMock.mockClear();
    replaceMock.mockClear();
    currentSearchParams = new URLSearchParams();
    useCityAdminsStore.getState().resetDemoData();
  });

  it('creates an invite-based City Admin with pending_setup status', () => {
    const res = useCityAdminsStore.getState().createCityAdmin({
      first_name: 'Ramesh',
      last_name: 'Gupta',
      email: 'ramesh@ednorealty.com',
      mobile: '9876543299',
      city_id: 5, // Indore (unassigned)
      invite_expiry_hours: 48,
    });
    expect(res.ok).toBe(true);
    const created = useCityAdminsStore.getState().records.find((r) => r.id === res.createdId);
    expect(created?.status).toBe('pending_setup');
    expect(created?.twofa_enabled).toBe(false);
    expect(created?.city?.name).toBe('Indore');
  });

  it('blocks deactivation when assigned city has active data, auto-unassigns otherwise', () => {
    // Rahul (10) -> Jaipur (has active data)
    const blocked = useCityAdminsStore.getState().changeStatus(10, 'inactive');
    expect(blocked.ok).toBe(false);
    expect(blocked.blocked?.reason).toBe('active_data_block');

    // Neha (13) -> Lucknow (0 active data)
    const allowed = useCityAdminsStore.getState().changeStatus(13, 'inactive');
    expect(allowed.ok).toBe(true);
    expect(allowed.cityUnassigned).toBe(true);
    expect(useCityAdminsStore.getState().records.find((r) => r.id === 13)?.city).toBeNull();
  });

  it('blocks delete when any city is assigned', () => {
    const res = useCityAdminsStore.getState().softDelete(13); // Lucknow assigned
    expect(res.ok).toBe(false);
    expect(res.blocked?.reason).toBe('city_assigned');

    const okRes = useCityAdminsStore.getState().softDelete(15); // Sneha unassigned
    expect(okRes.ok).toBe(true);
  });

  it('starts and ends impersonation session with audit logs containing both IDs', () => {
    const startRes = useCityAdminsStore
      .getState()
      .startImpersonation(10, 'AdminPass@123', 'read_only');
    expect(startRes.ok).toBe(true);
    expect(useCityAdminsStore.getState().activeImpersonation?.mode).toBe('read_only');

    const startLog = useCityAdminsStore.getState().auditLogs[0];
    expect(startLog?.impersonator_id).toBe(1);
    expect(startLog?.impersonated_user_id).toBe(10);

    useCityAdminsStore.getState().endImpersonation('manual');
    expect(useCityAdminsStore.getState().activeImpersonation).toBeNull();
  });

  it('validates password policy', () => {
    expect(validatePasswordPolicy('weak').valid).toBe(false);
    expect(validatePasswordPolicy('Strong@123').valid).toBe(true);
  });

  it('renders City Admins list hiding deleted users by default', () => {
    render(<CityAdminsListPage />);

    expect(screen.getByRole('heading', { name: 'City Admins' })).toBeInTheDocument();
    expect(screen.getByText('Rahul Sharma')).toBeInTheDocument();
    expect(screen.getByText('Anil Joshi')).toBeInTheDocument();
    expect(screen.queryByText('Kunal Rathore')).not.toBeInTheDocument(); // deleted hidden
  });

  it('renders City Admin detail page with invite history and active sessions', () => {
    render(<CityAdminDetailPage userId={10} />);

    expect(screen.getByRole('heading', { name: /rahul sharma/i })).toBeInTheDocument();
    expect(screen.getByText(/active sessions \(2\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /force logout all/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /impersonate/i })).toBeInTheDocument();
  });

  it('walks through public invite flow and handles expired token', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      success: true,
      message: 'ok',
      data: {
        valid: true,
        account_type: 'user',
        role: 'city_admin',
        name: 'Rahul Sharma',
        email: 'rahul@test.local',
        twofa_required: true,
        expires_at: null,
      },
    });

    const { unmount } = render(<PublicInviteFlow token="expired" />);
    expect(screen.getByText(/invite link expired/i)).toBeInTheDocument();
    unmount();

    render(<PublicInviteFlow token="demo-invite-token" />);
    await waitFor(() => {
      expect(screen.getByText(/welcome to edno realty/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(screen.getByRole('heading', { name: /^set password$/i })).toBeInTheDocument();
  });

  it('shows active cities created in Cities store inside City Admin dropdown and allows assignment', () => {
    useCitiesStore.setState({ cities: [], admins: [], auditLogs: [] });
    useCityAdminsStore.setState({ records: [], auditLogs: [] });
    const createdCity = useCitiesStore.getState().createCity({
      state_id: 1,
      name: 'Visakhapatnam',
      city_admin_id: null,
      status: 'active',
    });
    expect(createdCity.ok).toBe(true);

    const available = mergeAvailableCities(useCitiesStore.getState().cities);
    expect(available.some((c) => c.id === createdCity.createdId && c.name === 'Visakhapatnam')).toBe(
      true,
    );

    const adminRes = useCityAdminsStore.getState().createCityAdmin({
      first_name: 'Meera',
      last_name: 'Nair',
      email: 'meera.nair@test.local',
      mobile: '9876501234',
      city_id: createdCity.createdId ?? null,
      invite_expiry_hours: 48,
    });
    expect(adminRes.ok).toBe(true);
    const createdAdmin = useCityAdminsStore.getState().records.find((r) => r.id === adminRes.createdId);
    expect(createdAdmin?.city?.name).toBe('Visakhapatnam');
  });
});
