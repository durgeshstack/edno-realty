import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/auth-store';
import { useReportsStore } from '../../stores/reports-store';
import {
  DEMO_ROLE_PERSONAS,
  INITIAL_EXPORT_HISTORY,
  INITIAL_SAVED_FILTERS,
} from './fixtures';

vi.mock('../../data/mock-reports-data', () => import('./fixtures'));
import { ExportHistoryPage } from '../export-history-page';
import { ReportViewPage } from '../report-view-page';
import { ReportsCatalogPage } from '../reports-catalog-page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(''),
}));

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
  useReportsStore.setState({
    activePersona: DEMO_ROLE_PERSONAS[0]!,
    savedFilters: INITIAL_SAVED_FILTERS,
    exportHistory: INITIAL_EXPORT_HISTORY,
    cacheVersion: 1,
  });
});

describe('Reports Center store invariants', () => {
  it('enforces unique saved filter names, single default, and 100k export limit', () => {
    const s = useReportsStore.getState();
    const save1 = s.saveFilterPreset({
      report_code: 'LEAD_FUNNEL',
      filter_name: 'My Preset',
      filter_config: { from: '2026-12-01', to: '2026-12-31' },
      is_default: true,
    });
    expect(save1.ok).toBe(true);

    const dup = useReportsStore.getState().saveFilterPreset({
      report_code: 'LEAD_FUNNEL',
      filter_name: 'my preset',
      filter_config: { from: '2026-12-01', to: '2026-12-31' },
      is_default: false,
    });
    expect(dup.ok).toBe(false);

    const save2 = useReportsStore.getState().saveFilterPreset({
      report_code: 'LEAD_FUNNEL',
      filter_name: 'Second Default',
      filter_config: { from: '2026-11-01', to: '2026-11-30' },
      is_default: true,
    });
    expect(save2.ok).toBe(true);

    const defaults = useReportsStore
      .getState()
      .savedFilters.filter((f) => f.user_id === 1 && f.report_code === 'LEAD_FUNNEL' && f.is_default);
    expect(defaults).toHaveLength(1);
    expect(defaults[0]?.filter_name).toBe('Second Default');

    const overLimit = useReportsStore.getState().logExport({
      report_code: 'LEAD_DETAIL',
      report_name: 'Lead Detail Report',
      export_format: 'excel',
      filters: {},
      row_count: 100001,
      file_size_bytes: 0,
      export_date: '2026-12-21',
    });
    expect(overLimit.ok).toBe(false);
  });
});

describe('Reports Center UI screens', () => {
  it('renders categorized catalog with search filtering and linked finance shortcuts', () => {
    render(<ReportsCatalogPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Reports Center' })).toBeInTheDocument();
    expect(screen.getByText('Lead Funnel Report')).toBeInTheDocument();
    expect(screen.getByText('Trial Balance')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search reports'), { target: { value: 'SLA' } });
    expect(screen.getByText('SLA Breach Report')).toBeInTheDocument();
    expect(screen.queryByText('City Comparison')).not.toBeInTheDocument();
  });

  it('renders generic report view with Chart/Table toggle and 403 block for unauthorized role', () => {
    const { rerender } = render(<ReportViewPage reportSlug="lead-funnel" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Lead Funnel Report' })).toBeInTheDocument();
    expect(screen.getByText('Lead-to-Verified Funnel')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Table/i }));
    expect(screen.getByRole('cell', { name: 'Total Leads' })).toBeInTheDocument();

    useReportsStore.getState().setActivePersona('partner');
    rerender(<ReportViewPage reportSlug="sla-breach" />);
    expect(screen.getByText(/You don't have access to this report/i)).toBeInTheDocument();
  });

  it('renders role-scoped Export History page', () => {
    const { rerender } = render(<ExportHistoryPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Export History' })).toBeInTheDocument();
    expect(screen.getByText('LeadDetailReport_2026-12-21.xlsx')).toBeInTheDocument();

    useReportsStore.getState().setActivePersona('partner');
    rerender(<ExportHistoryPage />);
    expect(screen.getByText('No exports yet')).toBeInTheDocument();
  });

  it('scopes ReportsCatalogPage and ReportViewPage for city_admin role (17 reports, blocks excluded)', () => {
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

    const { rerender } = render(<ReportsCatalogPage />);
    expect(screen.getByText(/Showing 17 items for/i)).toBeInTheDocument();
    expect(screen.getByText(/Financial statements, city comparisons, and marketing ROI reports/i)).toBeInTheDocument();
    expect(screen.queryByText('Trial Balance')).not.toBeInTheDocument();

    rerender(<ReportViewPage reportSlug="city-comparison" />);
    expect(screen.getByText(/You don't have access to this report/i)).toBeInTheDocument();
  });
});
