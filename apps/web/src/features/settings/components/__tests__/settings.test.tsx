import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeRouteId } from '@/lib/url-id';
import { useAuthStore } from '@/stores/auth-store';
import { citySettingsApi, settingsApi } from '../../api/settings-api';
import { useSettingsStore } from '../../stores/settings-store';
import { IntegrationsPage } from '../integrations-page';
import { NotificationTemplatesPage } from '../notification-templates-page';
import { SettingsHistoryPage } from '../settings-history-page';
import { SettingsPage } from '../settings-page';
import { TemplateEditorPage } from '../template-editor-page';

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
  useSettingsStore.getState().resetDemoData();
});

describe('Settings & Configuration UI (Responsibility #16)', () => {
  it('renders 8 categories, enforces critical confirmation, and supports Accountant view-only', async () => {
    const saveSpy = vi.spyOn(settingsApi, 'saveCategory').mockImplementation(async (input) => {
      const s = useSettingsStore.getState();
      return {
        values: { ...s.values, ...input.updates },
        templates: s.templates,
        history: s.history,
        last_updated_at: new Date().toISOString(),
        last_updated_by: 'Super Admin',
      };
    });
    vi.spyOn(settingsApi, 'getState').mockImplementation(async () => {
      const s = useSettingsStore.getState();
      return {
        values: s.values,
        templates: s.templates,
        history: s.history,
        last_updated_at: s.lastUpdatedAt,
        last_updated_by: s.lastUpdatedBy,
      };
    });

    const { rerender } = render(<SettingsPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Settings & Configuration' })).toBeInTheDocument();

    // Switch to Tax tab & confirm CA review warning
    fireEvent.click(screen.getByRole('button', { name: 'Tax' }));
    expect(screen.getByText(/Ensure CA review/i)).toBeInTheDocument();

    // Change GST rate -> Save opens critical confirmation modal
    fireEvent.change(screen.getByLabelText('GST Rate (%)'), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));
    expect(screen.getByText('Confirm Critical Changes')).toBeInTheDocument();

    // Confirm saves value via API & records history
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Save/i }));
    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith({
        category: 'tax',
        updates: expect.objectContaining({ 'tax.gst_rate_percent': 20 }),
        confirmed: true,
      });
      expect(useSettingsStore.getState().values['tax.gst_rate_percent']).toBe(20);
    });

    // Accountant persona shows view-only banner
    useSettingsStore.getState().setActivePersona('accountant');
    rerender(<SettingsPage />);
    expect(screen.getByText(/View-only mode/i)).toBeInTheDocument();
  });

  it('renders templates list, read-only OTP template editor, integrations, and history', () => {
    const { rerender } = render(<NotificationTemplatesPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Notification Templates' })).toBeInTheDocument();
    expect(screen.getByText('Partner Approved')).toBeInTheDocument();

    // OTP system template #19 is locked read-only
    rerender(<TemplateEditorPage encodedId={encodeRouteId(19)} />);
    expect(screen.getByText(/System OTP template — read-only/i)).toBeInTheDocument();

    // Integrations test connection
    rerender(<IntegrationsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Test Email Connection/i }));
    expect(screen.getByText(/Connection check simulated via SMTP/i)).toBeInTheDocument();

    // Settings history
    rerender(<SettingsHistoryPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Settings Change History' })).toBeInTheDocument();
  });

  it('renders read-only SettingsPage for city_admin with Super Admin banner', async () => {
    vi.spyOn(citySettingsApi, 'getAllSettings').mockResolvedValue({
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
      read_only: true,
      categories: { company: { 'company.name': 'ABC Realty' } },
      warnings: ['Tax configuration — CA review required for changes. Contact Super Admin.'],
      metadata: { last_updated_at: '2026-12-20T10:00:00Z', managed_by: 'Super Admin' },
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

    render(<SettingsPage />);
    expect(await screen.findByText(/Settings are managed by Super Admin/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Export JSON/i })).not.toBeInTheDocument();
  });
});
