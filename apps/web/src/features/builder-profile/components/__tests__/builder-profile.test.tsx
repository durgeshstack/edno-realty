import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BuilderProfilePage } from '../builder-profile-page';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock('../../api/builder-profile-api', () => ({
  builderProfileApi: {
    getProfile: vi.fn().mockResolvedValue({
      id: 1,
      builder_code: 'BLD0001',
      name: 'ABC Developers',
      type: 'national',
      gstin: '08AAACA1234A1Z5',
      pan: 'AAACA1234A',
      rera_number: 'RJ/RERA/2026/001',
      status: 'active',
      onboarded_at: '2026-12-01T10:00:00Z',
      contacts: {
        authorized_contact: 'Mr. Sharma',
        contact_mobile: '9876543210',
        contact_email: 'info@abcdev.com',
        login_email: 'sharma@abcdev.com',
        login_email_verified: true,
        email_verified_at: '2026-12-01T10:00:00Z',
      },
      agreement: {
        uploaded: true,
        file_name: 'agreement.pdf',
        signed_at: '2026-12-05T10:00:00Z',
      },
      mapped_cities: [
        { id: 1, name: 'Jaipur', state_code: 'RJ', mapped_since: '2026-12-01T10:00:00Z' },
      ],
      security: {
        twofa_enabled: true,
        password_changed_at: '2026-12-01T10:00:00Z',
        last_login_at: '2026-12-24T09:00:00Z',
        last_login_ip: '127.0.0.1',
      },
    }),
  },
}));

describe('Builder Profile UI (BB-06)', () => {
  it('renders all profile sections, locked compliance icons, mapped cities, and edit modals', async () => {
    render(<BuilderProfilePage />);

    await waitFor(() => {
      expect(screen.getByText(/My Profile · ABC Developers/)).toBeTruthy();
    });

    expect(screen.getByText('BLD0001')).toBeTruthy();
    expect(screen.getByText('08AAACA1234A1Z5')).toBeTruthy();
    expect(screen.getByText('AAACA1234A')).toBeTruthy();
    expect(screen.getByText('agreement.pdf')).toBeTruthy();
    expect(screen.getByText('Jaipur (RJ)')).toBeTruthy();
    expect(screen.getAllByLabelText('Locked').length).toBe(4);
    expect(screen.getByRole('link', { name: /Manage Security/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Edit Company Info/i }));
    expect(screen.getByText(/GSTIN \(08AAACA1234A1Z5\) and PAN \(AAACA1234A\) are compliance-locked/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    expect(screen.getByText('Change Login Email')).toBeTruthy();
  });
});
