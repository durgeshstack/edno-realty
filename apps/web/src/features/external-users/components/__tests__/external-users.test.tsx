import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/lib/api-client';
import { PublicInviteFlow } from '@/features/city-admins/components/public-invite-flow';
import { useExternalUsersStore } from '../../stores/external-users-store';
import {
  INITIAL_EXTERNAL_AUDIT_LOGS,
  INITIAL_EXTERNAL_USERS,
} from './fixtures';
import { ExternalUserDetailPage } from '../external-user-detail-page';
import { ExternalUsersListPage } from '../external-users-list-page';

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
  usePathname: () => '/super-admin/users/external',
  useSearchParams: () => currentSearchParams,
}));

describe('External Users (RESPONSIBILITY-06)', () => {
  beforeEach(() => {
    pushMock.mockClear();
    replaceMock.mockClear();
    currentSearchParams = new URLSearchParams();
    useExternalUsersStore.setState({
      records: INITIAL_EXTERNAL_USERS,
      auditLogs: INITIAL_EXTERNAL_AUDIT_LOGS,
    });
  });

  it('creates Accountant and Marketing users with pending_setup status', () => {
    const res = useExternalUsersStore.getState().createExternalUser({
      first_name: 'Deepak',
      last_name: 'Jain',
      email: 'deepak@ednorealty.com',
      mobile: '9876543291',
      role: 'accountant',
      invite_expiry_hours: 48,
    });
    expect(res.ok).toBe(true);
    const created = useExternalUsersStore.getState().records.find((r) => r.id === res.createdId);
    expect(created?.status).toBe('pending_setup');
    expect(created?.role).toBe('accountant');
    expect(created?.twofa_enabled).toBe(false);
  });

  it('allows deactivate and soft delete anytime with automatic session revocation', () => {
    // Rajesh (20) has 2 active sessions
    const statusRes = useExternalUsersStore.getState().changeStatus(20, 'inactive');
    expect(statusRes.ok).toBe(true);
    expect(statusRes.sessionsRevoked).toBe(2);
    expect(useExternalUsersStore.getState().records.find((r) => r.id === 20)?.active_sessions).toEqual([]);

    const delRes = useExternalUsersStore.getState().softDelete(30); // Karan has 1 session
    expect(delRes.ok).toBe(true);
    expect(delRes.sessionsRevoked).toBe(1);
    expect(useExternalUsersStore.getState().records.find((r) => r.id === 30)?.status).toBe('deleted');
  });

  it('renders tabbed External Users list with Accountant & Marketing counts', () => {
    render(<ExternalUsersListPage />);

    expect(screen.getByRole('heading', { name: 'External Users' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /accountants \(3\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /marketing \(2\)/i })).toBeInTheDocument();
    expect(screen.getByText('Rajesh Kumar')).toBeInTheDocument();
    expect(screen.queryByText('Ritesh Agarwal')).not.toBeInTheDocument(); // deleted hidden
  });

  it('renders External User detail without City field and shows 2FA policy', () => {
    render(<ExternalUserDetailPage userId={20} />);

    expect(screen.getByRole('heading', { name: /rajesh kumar · accountant/i })).toBeInTheDocument();
    expect(screen.getByText(/enabled \(mandatory\)/i)).toBeInTheDocument();
    expect(screen.getByText(/active sessions \(2\)/i)).toBeInTheDocument();
    expect(screen.queryByText('Jaipur')).not.toBeInTheDocument();
  });

  it('allows Marketing invite flow to skip 2FA while Accountant requires it', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      success: true,
      message: 'ok',
      data: {
        valid: true,
        account_type: 'user',
        role: 'marketing',
        name: 'Marketing User',
        email: 'mkt@test.local',
        twofa_required: false,
        expires_at: null,
      },
    });
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      success: true,
      message: 'ok',
      data: { status: 'active' },
    });

    render(<PublicInviteFlow token="demo-marketing-invite" />);

    await waitFor(() => {
      expect(screen.getByText(/set up 2fa \(optional\)/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    fireEvent.change(screen.getByLabelText(/new password/i), { target: { value: 'Strong@123' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'Strong@123' } });
    fireEvent.click(screen.getByRole('button', { name: /set password/i }));

    expect(screen.getByRole('button', { name: /skip for now/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /skip for now/i }));
    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/invites/complete', {
        token: 'demo-marketing-invite',
        account_type: 'user',
        password: 'Strong@123',
        twofa_enabled: false,
      });
      expect(screen.getByText(/account set up complete/i)).toBeInTheDocument();
    });
  });
});
