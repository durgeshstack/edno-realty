import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALL_PERMISSION_KEYS,
  PERMISSION_MODULES,
  calculatePermissionDiff,
} from '../../data/permission-catalog';
import { useRolesStore } from '../../stores/roles-store';
import { INITIAL_ROLES, INITIAL_ROLE_AUDIT_LOGS } from './fixtures';
import { RoleDetailPage } from '../role-detail-page';
import { RolesListPage } from '../roles-list-page';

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
  usePathname: () => '/super-admin/roles',
  useSearchParams: () => currentSearchParams,
}));

describe('Roles & Permissions (RESPONSIBILITY-04)', () => {
  beforeEach(() => {
    pushMock.mockClear();
    replaceMock.mockClear();
    currentSearchParams = new URLSearchParams();
    useRolesStore.setState({
      roles: INITIAL_ROLES,
      auditLogs: INITIAL_ROLE_AUDIT_LOGS,
    });
  });

  it('seeds all 19 curated permission modules (83 permissions)', () => {
    expect(PERMISSION_MODULES.length).toBe(19);
    expect(ALL_PERMISSION_KEYS.length).toBe(83);
  });

  it('locks super_admin role and internal roles from editing, cloning, or deleting', () => {
    const store = useRolesStore.getState();

    // Super Admin locked
    expect(store.updateRoleInfo(1, { name: 'Hacked', description: '' }).ok).toBe(false);
    expect(store.updateRolePermissions(1, ['city.view']).ok).toBe(false);
    expect(store.cloneRole(1, { name: 'Clone SA', description: '' }).ok).toBe(false);
    expect(store.toggleRoleStatus(1, false).ok).toBe(false);
    expect(store.deleteRole(1).ok).toBe(false);

    // Internal role (Call Center Manager id=6) view-only
    expect(store.updateRolePermissions(6, ['city.view']).ok).toBe(false);
    expect(store.deleteRole(6).ok).toBe(false);
  });

  it('clones an external role and deletes custom role only when zero users', () => {
    const store = useRolesStore.getState();
    const cloneRes = store.cloneRole(3, { name: 'Accountant Jr', description: 'Cloned' });
    expect(cloneRes.ok).toBe(true);
    const clonedId = cloneRes.createdId as number;

    const cloned = useRolesStore.getState().roles.find((r) => r.id === clonedId);
    expect(cloned?.permissions.length).toBe(
      useRolesStore.getState().roles.find((r) => r.id === 3)?.permissions.length,
    );

    // Can delete custom role with 0 users
    expect(useRolesStore.getState().deleteRole(clonedId).ok).toBe(true);

    // Cannot delete system role
    expect(useRolesStore.getState().deleteRole(3).ok).toBe(false);
  });

  it('computes permission diff and critical removal warnings', () => {
    const accountant = useRolesStore.getState().roles.find((r) => r.slug === 'accountant')!;
    const next = [...accountant.permissions.filter((k) => k !== 'finance.delete'), 'city.create'];
    const diff = calculatePermissionDiff(accountant, next);

    expect(diff.added).toEqual(['city.create']);
    expect(diff.removed).toEqual(['finance.delete']);
    expect(diff.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it('renders Roles list with External and Internal (View Only) sections', () => {
    render(<RolesListPage />);

    expect(screen.getByRole('heading', { name: 'Roles & Permissions' })).toBeInTheDocument();
    expect(screen.getByText(/external roles \(6\)/i)).toBeInTheDocument();
    expect(screen.getByText(/internal roles \(4\) — view only/i)).toBeInTheDocument();
    expect(screen.getByText('Super Admin')).toBeInTheDocument();
    expect(screen.getByText('Accountant')).toBeInTheDocument();
    expect(screen.getByText('Call Center Manager')).toBeInTheDocument();
  });

  it('shows locked banner on Super Admin detail and view-only banner on Internal role', () => {
    const { unmount } = render(<RoleDetailPage roleId={1} />);
    expect(screen.getByText(/super admin role is locked/i)).toBeInTheDocument();
    unmount();

    render(<RoleDetailPage roleId={6} />);
    expect(screen.getByText(/managed by city admin/i)).toBeInTheDocument();
  });

  it('shows live diff preview when toggling a permission on Accountant', () => {
    render(<RoleDetailPage roleId={3} />);

    const citiesCreateCheckbox = screen.getByRole('checkbox', { name: 'Cities Create' });
    fireEvent.click(citiesCreateCheckbox);

    expect(screen.getByText(/changes preview:/i)).toBeInTheDocument();
    expect(screen.getByText(/\+ Cities \/ Create/i)).toBeInTheDocument();
  });
});
