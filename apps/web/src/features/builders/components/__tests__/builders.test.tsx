import { render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { isValidGSTIN, isValidPAN } from '../../data/mock-builders-data';
import { useBuildersStore } from '../../stores/builders-store';

vi.mock('../../data/mock-builders-data', () => import('./fixtures'));
import { BuilderDetailPage } from '../builder-detail-page';
import { BuildersListPage } from '../builders-list-page';

const pushMock = vi.fn();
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
    push: pushMock,
  }),
  usePathname: () => '/super-admin/builders',
  useSearchParams: () => currentSearchParams,
}));

describe('Builder Onboarding (RESPONSIBILITY #7)', () => {
  beforeEach(() => {
    pushMock.mockClear();
    replaceMock.mockClear();
    currentSearchParams = new URLSearchParams();
    useBuildersStore.getState().resetDemoData();
  });

  it('validates GSTIN and PAN formats', () => {
    expect(isValidGSTIN('08AAACA1234A1Z5')).toBe(true);
    expect(isValidGSTIN('INVALID')).toBe(false);
    expect(isValidPAN('AAACA1234A')).toBe(true);
    expect(isValidPAN('12345')).toBe(false);
  });

  it('creates builder with pending_setup and allows contact_email === login_email', () => {
    const res = useBuildersStore.getState().createBuilder({
      name: 'Prestige Realty',
      type: 'national',
      gstin: '29AAACP1234A1Z9',
      pan: 'AAACP1234A',
      rera_number: 'KA/RERA/2026/100',
      authorized_contact: 'Vikram Rao',
      contact_mobile: '9876543288',
      contact_email: 'owner@prestigerealty.in',
      login_email: 'owner@prestigerealty.in',
      city_ids: [1, 7],
      invite_expiry_hours: 48,
    });
    expect(res.ok).toBe(true);
    const created = useBuildersStore.getState().builders.find((b) => b.id === res.createdId);
    expect(created?.status).toBe('pending_setup');
    expect(created?.cities.map((c) => c.name)).toEqual(['Jaipur', 'Bengaluru']);
  });

  it('auto-archives published projects and revokes sessions on deactivate', () => {
    const res = useBuildersStore.getState().changeStatus(1, 'deactivated');
    expect(res.ok).toBe(true);
    expect(res.projectsArchived).toBe(2);
    expect(res.sessionsRevoked).toBe(1);
    const updated = useBuildersStore.getState().builders.find((b) => b.id === 1);
    expect(updated?.projects.filter((p) => p.status === 'published').length).toBe(0);
    expect(updated?.projects.filter((p) => p.status === 'archived').length).toBe(2);
  });

  it('blocks delete when published projects or active bookings exist', () => {
    const blocked = useBuildersStore.getState().softDelete(1);
    expect(blocked.ok).toBe(false);
    expect(blocked.deleteBlocked?.reason).toBe('both');

    const ok = useBuildersStore.getState().softDelete(4); // Metro Infra has 0 projects/bookings
    expect(ok.ok).toBe(true);
  });

  it('blocks removing a city with published projects', () => {
    const blocked = useBuildersStore.getState().removeCity(1, 1); // Jaipur has 2 published
    expect(blocked.ok).toBe(false);

    const allowed = useBuildersStore.getState().removeCity(1, 2); // Delhi has 0 published
    expect(allowed.ok).toBe(true);
  });

  it('renders Builders list hiding deleted builders by default', () => {
    render(<BuildersListPage />);
    expect(screen.getByRole('heading', { name: 'Builders' })).toBeInTheDocument();
    expect(screen.getByText('ABC Developers')).toBeInTheDocument();
    expect(screen.getByText('Shivalik Group')).toBeInTheDocument();
    expect(screen.queryByText('Legacy Estates')).not.toBeInTheDocument();
  });

  it('renders Builder Detail page with agreement, cities, projects, and audit log', () => {
    render(<BuilderDetailPage builderId={1} />);
    expect(screen.getByRole('heading', { name: /abc developers · bld0001/i })).toBeInTheDocument();
    expect(screen.getByText('abc_developers_agreement_2026.pdf')).toBeInTheDocument();
    expect(screen.getByText('Green Valley Residency')).toBeInTheDocument();
    expect(screen.getByText(/cities \(2\)/i)).toBeInTheDocument();
  });
});
