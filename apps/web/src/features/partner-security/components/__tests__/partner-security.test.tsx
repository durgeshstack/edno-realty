import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PartnerSecurityPage } from '../partner-security-page';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock('../../api/partner-security-api', () => ({
  partnerSecurityApi: {
    getOverview: vi.fn().mockResolvedValue({
      partner_id: 10,
      twofa: { enabled: true, enabled_at: '2026-12-01T10:00:00Z', backup_codes_remaining: 8 },
      password: { last_changed_at: '2026-12-01T10:00:00Z', days_since_change: 23 },
      sessions: { active_count: 2, max_allowed: 5 },
      login_summary: {
        last_login_at: '2026-12-24T10:00:00Z',
        last_login_ip: '1.2.3.4',
        failed_attempts_last_7_days: 1,
      },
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
          id: 123,
          ip_address: '1.2.3.4',
          user_agent: 'Chrome on Linux',
          device_type: 'web',
          created_at: '2026-12-24T10:00:00Z',
          last_active_at: '2026-12-24T10:30:00Z',
          expires_at: '2026-12-24T11:30:00Z',
          is_current: true,
          actions_available: { can_logout: false },
        },
      ],
      total: 1,
      max_allowed: 5,
    }),
    listLoginHistory: vi.fn().mockResolvedValue({
      data: [
        {
          id: 1000,
          status: 'success',
          ip_address: '1.2.3.4',
          user_agent: 'Chrome on Linux',
          failure_reason: null,
          created_at: '2026-12-24T10:00:00Z',
        },
      ],
      pagination: { current_page: 1, per_page: 5, total: 1, total_pages: 1 },
    }),
  },
}));

describe('PartnerSecurityPage (PP-08)', () => {
  it('renders password status, 2FA enabled state, active sessions, and recent login history', async () => {
    render(<PartnerSecurityPage />);

    await waitFor(() => {
      expect(screen.getByText('Enabled')).toBeTruthy();
    });

    expect(screen.getByText('Change Password')).toBeTruthy();
    expect(screen.getByText('8/10')).toBeTruthy();
    expect(screen.getByText('Current Session')).toBeTruthy();
    expect(screen.getByText('Chrome on Linux')).toBeTruthy();
    expect(screen.getByText('Success')).toBeTruthy();
  });
});
