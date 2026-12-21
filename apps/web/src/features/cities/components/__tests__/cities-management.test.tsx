import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  INDIAN_STATES,
  generateCitySlug,
  validateCitiesCsv,
} from '../../data/mock-cities-data';
import { useCitiesStore } from '../../stores/cities-store';
import {
  INITIAL_CITIES,
  INITIAL_CITY_ADMINS,
  INITIAL_CITY_AUDIT_LOGS,
} from './fixtures';
import { CitiesListPage } from '../cities-list-page';
import { CityDetailPage } from '../city-detail-page';

const replaceMock = vi.fn();
let currentSearchParams = new URLSearchParams();

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: replaceMock,
    push: vi.fn(),
  }),
  usePathname: () => '/super-admin/cities',
  useSearchParams: () => currentSearchParams,
}));

describe('Cities Management (RESPONSIBILITY-03)', () => {
  beforeEach(() => {
    replaceMock.mockClear();
    currentSearchParams = new URLSearchParams();
    useCitiesStore.setState({
      cities: INITIAL_CITIES,
      admins: INITIAL_CITY_ADMINS,
      auditLogs: INITIAL_CITY_AUDIT_LOGS,
    });
  });

  it('has all 36 Indian states and UTs seeded for dropdown', () => {
    expect(INDIAN_STATES.length).toBe(36);
  });

  it('auto-generates unique slugs and appends state code on collision', () => {
    const existing = useCitiesStore.getState().cities;
    expect(generateCitySlug('New Delhi', 'DL', existing)).toBe('new-delhi');
    expect(generateCitySlug('Jaipur', 'RJ', existing)).toBe('jaipur-rj');
  });

  it('blocks status change and delete when city has active data', () => {
    const store = useCitiesStore.getState();
    const statusRes = store.changeCityStatus(1, 'inactive'); // Jaipur has active data
    expect(statusRes.ok).toBe(false);
    expect(statusRes.blocked?.can_change_status).toBe(false);

    const deleteRes = store.softDeleteCity(1);
    expect(deleteRes.ok).toBe(false);
    expect(deleteRes.blocked?.can_delete).toBe(false);
  });

  it('allows soft delete and restore when city has no active data', () => {
    const store = useCitiesStore.getState();
    const deleteRes = store.softDeleteCity(4); // Lucknow has 0 active partners/builders/projects
    expect(deleteRes.ok).toBe(true);
    expect(useCitiesStore.getState().cities.find((c) => c.id === 4)?.is_deleted).toBe(true);

    const restoreRes = useCitiesStore.getState().restoreCity(4);
    expect(restoreRes.ok).toBe(true);
    expect(useCitiesStore.getState().cities.find((c) => c.id === 4)?.is_deleted).toBe(false);
  });

  it('reassigns admin and unassigns the previous admin', () => {
    const store = useCitiesStore.getState();
    const res = store.assignCityAdmin(1, 13); // Reassign Jaipur from Rahul (10) to Neha (13)
    expect(res.ok).toBe(true);

    const state = useCitiesStore.getState();
    expect(state.admins.find((a) => a.id === 10)?.city_id).toBeNull();
    expect(state.admins.find((a) => a.id === 13)?.city_id).toBe(1);
  });

  it('validates CSV rows for state codes, DB duplicates, and intra-CSV duplicates', () => {
    const csv = [
      'state_code,city_name,status',
      'RJ,Jodhpur,active',
      'RJ,Jodhpur,active',
      'RJ,Jaipur,active',
      'XX,BadState,active',
    ].join('\n');

    const result = validateCitiesCsv(csv, useCitiesStore.getState().cities);
    expect('error' in result).toBe(false);
    if (!('error' in result)) {
      expect(result.summary).toEqual({ total_rows: 4, valid: 1, invalid: 3 });
      expect(result.invalid_rows.map((r) => r.error)).toEqual([
        'Duplicate in CSV',
        'City already exists in this state',
        'Invalid state code: XX',
      ]);
    }
  });

  it('renders Cities list hiding soft-deleted cities by default', () => {
    render(<CitiesListPage />);

    expect(screen.getByRole('heading', { name: 'Cities' })).toBeInTheDocument();
    expect(screen.getByText('Jaipur')).toBeInTheDocument();
    expect(screen.getByText('Lucknow')).toBeInTheDocument();
    expect(screen.queryByText('Bhopal')).not.toBeInTheDocument(); // soft-deleted hidden

    fireEvent.click(screen.getByRole('button', { name: /add city/i }));
    expect(screen.getByRole('heading', { name: 'Add City' })).toBeInTheDocument();
  });

  it('renders City Detail page with 7 stats, admin info, and recent activity', () => {
    render(<CityDetailPage cityId={1} />);

    expect(screen.getByRole('heading', { name: 'Jaipur' })).toBeInTheDocument();
    expect(screen.getByText('Rahul Sharma')).toBeInTheDocument();
    expect(screen.getByText('Active Partners')).toBeInTheDocument();
    expect(screen.getByText('Total Leads')).toBeInTheDocument();
    expect(screen.getByText('2,400')).toBeInTheDocument();
    expect(screen.getByText('Bookings This Month')).toBeInTheDocument();
    expect(screen.getByText(/recent activity/i)).toBeInTheDocument();
  });
});
