import { render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cityCommunicationsApi } from '../../api/city-communications-api';
import { CityCommunicationsPage } from '../city-communications-page';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

describe('City Admin Communication Log UI (RESPONSIBILITY-CA-11)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders CityCommunicationsPage with stats, masked mobile, and info banner', async () => {
    vi.spyOn(cityCommunicationsApi, 'list').mockResolvedValue({
      data: [
        {
          id: 1000,
          entity: { type: 'lead', id: 500, label: 'LEAD0500' },
          customer: { id: 250, name: 'Rahul Sharma', mobile: '98765****0' },
          channel: 'call',
          direction: 'outbound',
          content: 'First call completed',
          duration: 180,
          duration_formatted: '3m 0s',
          has_recording: true,
          status: 'completed',
          user: { id: 15, name: 'Amit Kumar', role: 'Sales Executive' },
          provider_ref: 'exotel-call-abc123',
          created_at: '2026-12-05T10:10:00Z',
        },
      ],
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
      pagination: { current_page: 1, per_page: 20, total: 1, total_pages: 1 },
      options: { employees: [{ id: 15, name: 'Amit Kumar', role: 'Sales Executive' }] },
    });
    vi.spyOn(cityCommunicationsApi, 'stats').mockResolvedValue({
      city_id: 1,
      today: { total: 45, calls: 25, whatsapp: 12, sms: 6, email: 2 },
      this_month: {
        total: 1560,
        calls: 850,
        whatsapp: 420,
        sms: 220,
        email: 70,
        by_status: { completed: 800 },
      },
      by_employee: [],
      recordings_available: 850,
    });

    render(<CityCommunicationsPage />);
    await waitFor(() => {
      expect(screen.getByText('Communications · Jaipur')).toBeInTheDocument();
    });
    expect(screen.getByText('LEAD0500')).toBeInTheDocument();
    expect(screen.getByText('98765****0')).toBeInTheDocument();
    expect(screen.getByText('45')).toBeInTheDocument();
    expect(screen.getByText(/created by system integrations/i)).toBeInTheDocument();
  });
});
