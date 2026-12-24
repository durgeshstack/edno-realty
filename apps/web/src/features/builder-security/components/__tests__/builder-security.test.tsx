import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BuilderSecurityPage } from '../builder-security-page';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock('../../api/builder-security-api', () => ({
  builderSecurityApi: {
    getOverview: vi.fn().mockResolvedValue({
      twofa: { enabled: false, enabled_at: null, backup_codes_remaining: 0 },
      password: { last_changed_at: '2026-12-01T10:00:00Z' },
      sessions: { active_count: 1 },
      last_login: { at: '2026-12-24T10:00:00Z', ip_address: '127.0.0.1' },
      failed_attempts_7d: 0,
      password_policy: {
        min_length: 8,
        require_upper: true,
        require_lower: true,
        require_number: true,
        require_special: true,
      },
    }),
    listSessions: vi.fn().mockResolvedValue({
      sessions: [
        {
          id: 1,
          device_type: 'web',
          user_agent: 'Mozilla/5.0',
          ip_address: '127.0.0.1',
          last_active_at: '2026-12-24T10:00:00Z',
          created_at: '2026-12-24T10:00:00Z',
          expires_at: '2026-12-31T10:00:00Z',
          is_current: true,
        },
      ],
      total: 1,
    }),
    listLoginHistory: vi.fn().mockResolvedValue({
      data: [
        {
          id: 10,
          status: 'success',
          failure_reason: null,
          ip_address: '127.0.0.1',
          user_agent: 'Mozilla/5.0',
          device_type: 'web',
          created_at: '2026-12-24T10:00:00Z',
        },
      ],
      pagination: { page: 1, limit: 5, total: 1, total_pages: 1 },
    }),
  },
}));

describe('Builder Security UI', () => {
  it('renders 2FA, Password, Active Sessions, Login Activity, and Change Password modal', async () => {
    render(<BuilderSecurityPage />);

    await waitFor(() => {
      expect(screen.getByText('Two-Factor Auth')).toBeTruthy();
    });

    expect(screen.getByText(/Active Sessions \(1\)/)).toBeTruthy();
    expect(screen.getByText(/\(Current Session\)/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /View Full History/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Change Password/i }));
    expect(screen.getByText('Minimum 8 characters')).toBeTruthy();
  });
});
