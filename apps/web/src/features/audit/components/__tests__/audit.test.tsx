import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeRouteId } from '@/lib/url-id';
import { useAuthStore } from '@/stores/auth-store';
import { cityAuditApi } from '../../api/audit-api';
import { useAuditStore } from '../../stores/audit-store';
import {
  AUDIT_ROLE_PERSONAS,
  INITIAL_AUDIT_LOGS,
  INITIAL_LOGIN_HISTORY,
} from './fixtures';
import { AuditLogsPage } from '../audit-logs-page';
import { EntityTrailPage } from '../entity-trail-page';
import { LoginHistoryPage } from '../login-history-page';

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
  useAuthStore.setState({ user: null, accessToken: null });
  useAuditStore.setState({
    activePersona: AUDIT_ROLE_PERSONAS[0]!,
    auditLogs: INITIAL_AUDIT_LOGS,
    loginHistory: INITIAL_LOGIN_HISTORY,
  });
});

describe('Audit Logs UI screens (Responsibility #15)', () => {
  it('filters impersonated actions, opens masked diff detail modal, and blocks unauthorized role', () => {
    const { rerender } = render(<AuditLogsPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Audit Logs' })).toBeInTheDocument();

    // Filter impersonated actions only
    fireEvent.click(screen.getByLabelText('Impersonated actions only'));
    expect(screen.getByText('crm_verify')).toBeInTheDocument();
    expect(screen.queryByText('bank_details_viewed')).not.toBeInTheDocument();

    // Open detail modal on impersonated row
    fireEvent.click(screen.getByText('Vikram Rathore'));
    expect(screen.getByText(/Impersonated by/i)).toBeInTheDocument();
    expect(screen.getByText('Changes (Old vs New)')).toBeInTheDocument();

    // Close modal & switch to unauthorized Marketing persona
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]!);
    useAuditStore.getState().setActivePersona('marketing');
    rerender(<AuditLogsPage />);
    expect(screen.getByText(/You don't have access to this audit log/i)).toBeInTheDocument();
  });

  it('renders masked sensitive fields in detail modal for partner update', () => {
    render(<AuditLogsPage />);
    fireEvent.click(screen.getByText('Sharma Properties', { selector: 'span' }));
    expect(screen.getByText('XXXXXXXX1234')).toBeInTheDocument();
    expect(screen.getByText('XXXXXXXX5678')).toBeInTheDocument();
  });

  it('renders chronological Entity Trail and role-scoped Login History', () => {
    const { rerender } = render(
      <EntityTrailPage entityType="booking" encodedEntityId={encodeRouteId(100)} />,
    );
    expect(screen.getByText(/Entity Trail · BOOK-2026-0001/i)).toBeInTheDocument();
    expect(screen.getByText(/4 actions/i)).toBeInTheDocument();

    rerender(<LoginHistoryPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Login History' })).toBeInTheDocument();
    expect(screen.getByText('bad_password')).toBeInTheDocument();
  });

  it('scopes AuditLogsPage and LoginHistoryPage to own city when user is city_admin', async () => {
    vi.spyOn(cityAuditApi, 'listAuditLogs').mockResolvedValue({
      city: { id: 1, name: 'Jaipur' },
      data: INITIAL_AUDIT_LOGS.filter((r) => r.city_id === 1),
      pagination: { current_page: 1, per_page: 50, total: 1, total_pages: 1 },
    });
    vi.spyOn(cityAuditApi, 'listLoginHistory').mockResolvedValue({
      city: { id: 1, name: 'Jaipur' },
      data: INITIAL_LOGIN_HISTORY,
      pagination: { current_page: 1, per_page: 50, total: 1, total_pages: 1 },
    });

    useAuthStore.setState({
      user: {
        id: '2',
        email: 'city@example.com',
        firstName: 'City',
        lastName: 'Admin',
        role: 'city_admin',
        permissions: [],
        isActive: true,
        emailVerifiedAt: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      accessToken: 'test-token',
    });

    render(<AuditLogsPage />);
    expect(await screen.findByText(/Global configuration changes \(roles, settings\)/i)).toBeInTheDocument();

    render(<LoginHistoryPage />);
    expect(await screen.findByRole('heading', { level: 1, name: /Login History · Jaipur/i })).toBeInTheDocument();
  });
});
