import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BuilderProjectsPage } from '../builder-projects-page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock('../../api/builder-projects-api', () => ({
  builderProjectsApi: {
    list: vi.fn().mockResolvedValue({
      projects: [
        {
          id: 25,
          project_code: 'PRJ0025',
          name: 'Green Valley Residency',
          status: 'draft',
          project_type: 'residential',
          city: { id: 1, name: 'Jaipur' },
          location: 'Ajmer Road, Jaipur',
          latitude: 26.8689,
          longitude: 75.7123,
          rera_number: 'RJ/RERA/2026/001',
          rejection_reason: null,
          units_count: 10,
          media_count: 3,
          cover_image_url: null,
          created_at: '2026-12-24T10:00:00Z',
          updated_at: '2026-12-24T10:00:00Z',
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, total_pages: 1 },
    }),
    getStats: vi.fn().mockResolvedValue({
      all: 1,
      draft: 1,
      pending_approval: 0,
      published: 0,
      rejected: 0,
      archived: 0,
    }),
    getFilters: vi.fn().mockResolvedValue({
      cities: [{ id: 1, name: 'Jaipur', state_code: 'RJ' }],
      statuses: ['draft', 'pending_approval', 'published', 'rejected', 'archived'],
      project_types: ['residential', 'commercial'],
    }),
  },
}));

describe('BuilderProjectsPage (BB-02)', () => {
  it('renders project list, status strip, and Create Project CTA', async () => {
    render(<BuilderProjectsPage />);

    await waitFor(() => {
      expect(screen.getByText('Green Valley Residency')).toBeTruthy();
    });

    expect(screen.getByText('PRJ0025')).toBeTruthy();
    expect(screen.getByText(/10 units/)).toBeTruthy();
    expect(screen.getByText(/3 media/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Create Project/i })).toBeTruthy();
  });
});
