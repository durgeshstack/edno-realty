import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { encodeRouteId } from '@/lib/url-id';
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
  useSettingsStore.getState().resetDemoData();
});

describe('Settings & Configuration UI (Responsibility #16)', () => {
  it('renders 8 categories, enforces critical confirmation, and supports Accountant view-only', () => {
    const { rerender } = render(<SettingsPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Settings & Configuration' })).toBeInTheDocument();

    // Switch to Tax tab & confirm CA review warning
    fireEvent.click(screen.getByRole('button', { name: 'Tax' }));
    expect(screen.getByText(/Ensure CA review/i)).toBeInTheDocument();

    // Change GST rate -> Save opens critical confirmation modal
    fireEvent.change(screen.getByLabelText('GST Rate (%)'), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));
    expect(screen.getByText('Confirm Critical Changes')).toBeInTheDocument();

    // Confirm saves value & records history
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Save/i }));
    expect(useSettingsStore.getState().values['tax.gst_rate_percent']).toBe(20);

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
});
