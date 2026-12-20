import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { encodeRouteId } from '@/lib/url-id';
import { useAuditStore } from '../../stores/audit-store';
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
  useAuditStore.getState().resetDemoData();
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
});
