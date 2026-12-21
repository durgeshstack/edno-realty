import { render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { isValidIFSC, isValidPAN, isValidReferralCode } from '../../data/mock-partners-data';
import { usePartnersStore } from '../../stores/partners-store';

vi.mock('../../data/mock-partners-data', () => import('./fixtures'));
import { PartnerDetailPage } from '../partner-detail-page';
import { PartnerPendingQueuePage } from '../partner-pending-queue-page';
import { PartnerRegisterWizard } from '../partner-register-wizard';
import { PartnerReviewPage } from '../partner-review-page';
import { PartnersListPage } from '../partners-list-page';

const mockReplace = vi.fn();
const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
  usePathname: () => '/super-admin/partners',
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
  usePartnersStore.getState().resetDemoData();
  mockReplace.mockClear();
  mockPush.mockClear();
});

describe('Partner validators', () => {
  it('validates PAN, IFSC, and referral code formats', () => {
    expect(isValidPAN('AAACA1234A')).toBe(true);
    expect(isValidPAN('INVALID')).toBe(false);
    expect(isValidIFSC('HDFC0001234')).toBe(true);
    expect(isValidIFSC('HDFC1001234')).toBe(false);
    expect(isValidReferralCode('SHARMA01')).toBe(true);
    expect(isValidReferralCode('ab')).toBe(false);
  });
});

describe('Partners store business rules', () => {
  it('approves a pending request and generates partner_code and referral_code', () => {
    const res = usePartnersStore.getState().approvePendingRequest(101, [1, 2], 'Verified');
    expect(res.ok).toBe(true);
    expect(res.createdId).toBeDefined();

    const created = usePartnersStore.getState().partners.find((p) => p.id === res.createdId);
    expect(created).toBeDefined();
    expect(created?.partner_code).toMatch(/^PART\d{4}$/);
    expect(created?.status).toBe('pending_password_setup');
    expect(created?.cities).toHaveLength(2);
  });

  it('rejects a pending request with reason', () => {
    const res = usePartnersStore.getState().rejectPendingRequest(102, 'Blurry PAN scan');
    expect(res.ok).toBe(true);
    const updated = usePartnersStore.getState().pendingRequests.find((r) => r.id === 102);
    expect(updated?.status).toBe('rejected');
    expect(updated?.rejection_reason).toBe('Blurry PAN scan');
  });

  it('blocks direct create without city or with duplicate PAN/email', () => {
    const noCity = usePartnersStore.getState().directCreatePartner({
      category: 'individual',
      name: 'New Partner',
      email: 'new.partner@example.com',
      mobile: '9998887776',
      business_name: '',
      gstin: '',
      business_address: '',
      rera_agent_number: '',
      pan: 'ZZZCZ9999Z',
      bank_account_name: '',
      bank_account_number: '',
      bank_ifsc: '',
      bank_name: '',
      city_ids: [],
    });
    expect(noCity.ok).toBe(false);

    const dupPending = usePartnersStore.getState().directCreatePartner({
      category: 'professional',
      name: 'Rajesh Duplicate',
      email: 'rajesh.sharma@example.com',
      mobile: '9998887775',
      business_name: 'Dup Agency',
      gstin: '',
      business_address: '',
      rera_agent_number: '',
      pan: 'YYYCY8888Y',
      bank_account_name: '',
      bank_account_number: '',
      bank_ifsc: '',
      bank_name: '',
      city_ids: [1],
    });
    expect(dupPending.ok).toBe(false);
  });

  it('blocks deletion when partner has leads/commissions/payouts', () => {
    const withData = usePartnersStore
      .getState()
      .partners.find((p) => p.total_leads > 0 || p.commission_total > 0);
    expect(withData).toBeDefined();
    const res = usePartnersStore.getState().softDelete(withData!.id);
    expect(res.ok).toBe(false);
    expect(res.deleteBlocked).toBeDefined();
  });

  it('blocks removing a city with active leads', () => {
    const target = usePartnersStore
      .getState()
      .partners.find((p) => p.cities.some((c) => c.active_leads > 0));
    expect(target).toBeDefined();
    const activeCity = target!.cities.find((c) => c.active_leads > 0)!;
    const res = usePartnersStore.getState().removeCity(target!.id, activeCity.id);
    expect(res.ok).toBe(false);
  });
});

describe('Partner pages rendering', () => {
  it('renders PartnersListPage with pending approvals link', () => {
    render(<PartnersListPage />);
    expect(screen.getByText('Partners')).toBeInTheDocument();
    expect(screen.getByText(/Pending Approvals/i)).toBeInTheDocument();
  });

  it('renders PartnerPendingQueuePage with pending items', () => {
    render(<PartnerPendingQueuePage />);
    expect(screen.getByText(/Pending Partner Approvals/i)).toBeInTheDocument();
    expect(screen.getByText(/REQ-2026-0005/)).toBeInTheDocument();
  });

  it('renders PartnerReviewPage for a pending request', () => {
    render(<PartnerReviewPage requestId={101} />);
    expect(screen.getByRole('heading', { name: /Sharma Properties/ })).toBeInTheDocument();
    expect(screen.getByText('Approve & Send Setup Link')).toBeInTheDocument();
  });

  it('renders PartnerDetailPage for an existing partner', () => {
    const first = usePartnersStore.getState().partners[0];
    expect(first).toBeDefined();
    render(<PartnerDetailPage partnerId={first!.id} />);
    expect(screen.getByText(first!.partner_code)).toBeInTheDocument();
  });

  it('renders PartnerRegisterWizard step 1', () => {
    render(<PartnerRegisterWizard />);
    expect(screen.getByText('Channel Partner Registration')).toBeInTheDocument();
    expect(screen.getByText(/Step 1: Basic Information/)).toBeInTheDocument();
  });
});
