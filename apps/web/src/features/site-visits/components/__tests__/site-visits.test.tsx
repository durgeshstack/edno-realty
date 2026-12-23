import { render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { siteVisitsApi } from '../../api/site-visits-api';
import { SiteVisitsCalendarPage } from '../site-visits-calendar-page';
import { SiteVisitsListPage } from '../site-visits-list-page';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

describe('City Admin Site Visits UI (RESPONSIBILITY-CA-04)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders SiteVisitsListPage with city scope, KPIs, and site visit rows', async () => {
    vi.spyOn(siteVisitsApi, 'list').mockResolvedValue({
      data: [
        {
          id: 200,
          site_visit_code: 'SV-2026-0200',
          lead: {
            id: 500,
            lead_code: 'LEAD0500',
            customer: { id: 250, name: 'Rahul Sharma', mobile: '9876543210' },
            status: 'site_visit_scheduled',
          },
          project: {
            id: 25,
            name: 'Green Valley Residency',
            builder: { id: 1, name: 'ABC Developers' },
          },
          scheduled_date: '2026-12-28',
          scheduled_time: '10:00',
          assigned_sales_executive: {
            id: 15,
            employee_code: 'EMP0015',
            name: 'Amit Kumar',
            mobile: '9876543211',
          },
          status: 'scheduled',
          feedback: null,
          has_feedback: false,
          reschedule_count: 0,
          created_at: '2026-12-08T10:00:00Z',
          updated_at: '2026-12-08T10:00:00Z',
          actions_available: { can_cancel: true, can_reassign: true, can_reschedule: true },
        },
      ],
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
      pagination: { current_page: 1, per_page: 20, total: 1, total_pages: 1 },
      filters: {
        status: 'all',
        project_id: null,
        assigned_to: null,
        date_from: null,
        date_to: null,
      },
      options: {
        projects: [{ id: 25, name: 'Green Valley Residency' }],
        executives: [
          { id: 15, name: 'Amit Kumar', role: 'Sales Executive', role_slug: 'sales_executive' },
        ],
      },
    });

    vi.spyOn(siteVisitsApi, 'stats').mockResolvedValue({
      city_id: 1,
      today: { scheduled: 12, completed: 0, cancelled: 1, no_show: 0 },
      this_week: {
        total: 45,
        scheduled: 20,
        completed: 22,
        cancelled: 2,
        no_show: 1,
        completion_rate_percent: 95.65,
      },
      this_month: {
        total: 320,
        scheduled: 150,
        completed: 140,
        cancelled: 20,
        no_show: 10,
        completion_rate_percent: 43.75,
        no_show_rate_percent: 3.13,
      },
      by_executive: [],
    });

    render(<SiteVisitsListPage />);

    await waitFor(() => {
      expect(screen.getByText('Site Visits · Jaipur')).toBeInTheDocument();
    });

    expect(screen.getByText('SV-2026-0200')).toBeInTheDocument();
    expect(screen.getByText('Rahul Sharma')).toBeInTheDocument();
    expect(screen.getByText('Green Valley Residency')).toBeInTheDocument();
    expect(screen.getByText('Amit Kumar')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
  });

  it('renders SiteVisitsCalendarPage with monthly summary', async () => {
    vi.spyOn(siteVisitsApi, 'calendar').mockResolvedValue({
      month: 12,
      year: 2026,
      view: 'month',
      days: [
        {
          date: '2026-12-28',
          total: 2,
          scheduled: 1,
          completed: 1,
          cancelled: 0,
          no_show: 0,
          visits: [
            {
              id: 200,
              site_visit_code: 'SV-2026-0200',
              scheduled_time: '10:00',
              customer_name: 'Rahul Sharma',
              project_name: 'Green Valley Residency',
              assigned_to: 'Amit Kumar',
              status: 'scheduled',
            },
          ],
        },
      ],
      summary: { total_visits: 2, scheduled: 1, completed: 1, cancelled: 0, no_show: 0 },
    });
    vi.spyOn(siteVisitsApi, 'list').mockResolvedValue({
      data: [],
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
      pagination: { current_page: 1, per_page: 20, total: 0, total_pages: 1 },
      filters: {
        status: 'all',
        project_id: null,
        assigned_to: null,
        date_from: null,
        date_to: null,
      },
      options: { projects: [], executives: [] },
    });

    render(<SiteVisitsCalendarPage />);

    await waitFor(() => {
      expect(screen.getByText(/Total: 2/)).toBeInTheDocument();
    });
    expect(screen.getByText(/Scheduled: 1/)).toBeInTheDocument();
  });
});
