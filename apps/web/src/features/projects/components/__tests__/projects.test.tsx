import { render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { validateProjectReason } from '../../data/mock-projects-data';
import { useProjectsStore } from '../../stores/projects-store';
import { INITIAL_PROJECTS, INITIAL_PROJECT_HISTORY } from './fixtures';
import { ProjectDetailPage } from '../project-detail-page';
import { ProjectsListPage } from '../projects-list-page';
import { ProjectsPendingQueuePage } from '../projects-pending-queue-page';

const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams(),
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
  useProjectsStore.setState({
    projects: INITIAL_PROJECTS,
    history: INITIAL_PROJECT_HISTORY,
  });
  mockPush.mockClear();
});

describe('Project reason validation', () => {
  it('enforces 10-1000 character mandatory reasons', () => {
    expect(validateProjectReason('short')).not.toBeNull();
    expect(validateProjectReason('Missing RERA certificate and 2 floor plans')).toBeNull();
  });
});

describe('Projects store state transitions', () => {
  it('approves a pending_approval project to published and logs history', () => {
    const res = useProjectsStore
      .getState()
      .approveProject(25, { type: 'city_admin', name: 'Rahul Sharma' }, 'All docs verified');
    expect(res.ok).toBe(true);

    const updated = useProjectsStore.getState().projects.find((p) => p.id === 25);
    expect(updated?.status).toBe('published');
    expect(updated?.reviewed_by).toBe('Rahul Sharma');
    expect(updated?.published_at).toBeTruthy();

    const hist = useProjectsStore.getState().history.find((h) => h.project_id === 25 && h.action === 'approved');
    expect(hist).toBeDefined();
  });

  it('rejects a pending_approval project only with a valid mandatory reason', () => {
    const invalid = useProjectsStore
      .getState()
      .rejectProject(25, 'too short', { type: 'super_admin', name: 'Super Admin' });
    expect(invalid.ok).toBe(false);

    const valid = useProjectsStore
      .getState()
      .rejectProject(25, 'Missing RERA certificate and updated price sheet.', {
        type: 'super_admin',
        name: 'Super Admin',
      });
    expect(valid.ok).toBe(true);
    const updated = useProjectsStore.getState().projects.find((p) => p.id === 25);
    expect(updated?.status).toBe('rejected');
    expect(updated?.rejection_reason).toContain('Missing RERA certificate');
  });

  it('unpublishes a published project back to draft with reason', () => {
    const res = useProjectsStore
      .getState()
      .unpublishProject(28, 'RERA compliance update required before continuing sales.', {
        type: 'city_admin',
        name: 'Rahul Sharma',
      });
    expect(res.ok).toBe(true);
    const updated = useProjectsStore.getState().projects.find((p) => p.id === 28);
    expect(updated?.status).toBe('draft');
    expect(updated?.unpublished_reason).toContain('RERA compliance');
  });

  it('blocks archiving a project that has active bookings', () => {
    const res = useProjectsStore
      .getState()
      .archiveProject(28, 'Trying to archive project with active bookings.', {
        type: 'super_admin',
        name: 'Super Admin',
      });
    expect(res.ok).toBe(false);
    expect(res.archiveBlocked?.active_bookings_count).toBe(3);
  });

  it('allows archiving a project with zero active bookings', () => {
    const res = useProjectsStore
      .getState()
      .archiveProject(29, 'Builder discontinued Metro Business Park permanently.', {
        type: 'super_admin',
        name: 'Super Admin',
      });
    expect(res.ok).toBe(true);
    const updated = useProjectsStore.getState().projects.find((p) => p.id === 29);
    expect(updated?.status).toBe('archived');
  });

  it('saves internal notes and records history', () => {
    const res = useProjectsStore
      .getState()
      .saveInternalNotes(25, 'Checked RERA portal entry.', { type: 'super_admin', name: 'Super Admin' });
    expect(res.ok).toBe(true);
    const updated = useProjectsStore.getState().projects.find((p) => p.id === 25);
    expect(updated?.internal_notes).toBe('Checked RERA portal entry.');
  });
});

describe('Project approval UI screens', () => {
  it('scopes City Admin pending queue to own city only', () => {
    render(<ProjectsPendingQueuePage roleScope="city_admin" scopedCityId={1} />);
    expect(screen.getByText('Green Valley Residency')).toBeInTheDocument();
    expect(screen.queryByText('Skyline Towers')).not.toBeInTheDocument();
  });

  it('shows all pending projects for Super Admin including cities without City Admin', () => {
    render(<ProjectsPendingQueuePage roleScope="super_admin" />);
    expect(screen.getByText('Green Valley Residency')).toBeInTheDocument();
    expect(screen.getByText('Skyline Towers')).toBeInTheDocument();
    expect(screen.getByText('Emerald Heights')).toBeInTheDocument();
  });

  it('renders ProjectsListPage excluding archived by default', () => {
    render(<ProjectsListPage roleScope="super_admin" />);
    expect(screen.getByText('Projects')).toBeInTheDocument();
    expect(screen.getByText('Sunrise Villas')).toBeInTheDocument();
    expect(screen.queryByText('Royal Courtyard Phase 1')).not.toBeInTheDocument();
  });

  it('blocks City Admin from viewing another city project detail', () => {
    render(<ProjectDetailPage projectId={26} roleScope="city_admin" scopedCityId={1} />);
    expect(screen.getByText(/You don't have access to this project/i)).toBeInTheDocument();
  });

  it('renders tabbed review detail for pending project', () => {
    render(<ProjectDetailPage projectId={25} roleScope="super_admin" fromQueue />);
    expect(screen.getByText('Review: Green Valley Residency')).toBeInTheDocument();
    expect(screen.getByText('Approve & Publish')).toBeInTheDocument();
    expect(screen.getByText('Reject')).toBeInTheDocument();
    expect(screen.getByText(/Media \(6\)/)).toBeInTheDocument();
    expect(screen.getByText(/Units \(100\)/)).toBeInTheDocument();
  });
});
