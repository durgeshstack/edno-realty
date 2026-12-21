import { render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MAX_BULK_VERIFY_IDS, validateRejectReason } from '../../data/mock-inventory-data';
import { useInventoryStore } from '../../stores/inventory-store';
import { INITIAL_CHANGE_REQUESTS, INITIAL_VERIFIED_UNITS } from './fixtures';
import { InventoryDetailPage } from '../inventory-detail-page';
import { InventoryPendingQueuePage } from '../inventory-pending-queue-page';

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
  useInventoryStore.setState({
    units: INITIAL_VERIFIED_UNITS,
    requests: INITIAL_CHANGE_REQUESTS,
  });
});

describe('Inventory verification validators', () => {
  it('validates 10-500 char reject reason', () => {
    expect(validateRejectReason('too short')).not.toBeNull();
    expect(validateRejectReason('Price revision exceeds approved launch range.')).toBeNull();
  });
});

describe('Inventory store dual-control & business rules', () => {
  it('verifies a price change, updates unit verified price & last_verified_at', () => {
    const res = useInventoryStore.getState().verifySingle(501, 'City Admin');
    expect(res.ok).toBe(true);

    const req = useInventoryStore.getState().requests.find((r) => r.id === 501);
    const unit = useInventoryStore.getState().units.find((u) => u.id === 1001);
    expect(req?.status).toBe('verified');
    expect(unit?.price).toBe(5000000);
  });

  it('verifies a new_unit request by creating the unit in verified inventory', () => {
    const beforeCount = useInventoryStore.getState().units.length;
    const res = useInventoryStore.getState().verifySingle(502, 'Super Admin');
    expect(res.ok).toBe(true);

    const afterUnits = useInventoryStore.getState().units;
    expect(afterUnits.length).toBe(beforeCount + 1);
    expect(afterUnits.some((u) => u.unit_number === 'A-201')).toBe(true);
  });

  it('verifies a removal request via soft delete (deleted_at + deleted_by)', () => {
    const res = useInventoryStore.getState().verifySingle(504, 'Super Admin');
    expect(res.ok).toBe(true);

    const unit = useInventoryStore.getState().units.find((u) => u.id === 2001);
    expect(unit?.deleted_at).toBeTruthy();
    expect(unit?.deleted_by).toBe('Super Admin');
  });

  it('rejects a change with mandatory reason and keeps verified unit state unchanged', () => {
    const invalid = useInventoryStore.getState().rejectSingle(501, 'short', 'City Admin');
    expect(invalid.ok).toBe(false);

    const valid = useInventoryStore
      .getState()
      .rejectSingle(501, 'Exceeds approved market rate for Phase 1.', 'City Admin');
    expect(valid.ok).toBe(true);

    const req = useInventoryStore.getState().requests.find((r) => r.id === 501);
    const unit = useInventoryStore.getState().units.find((u) => u.id === 1001);
    expect(req?.status).toBe('rejected');
    expect(unit?.price).toBe(4500000);
  });

  it('blocks verification on booked/sold units and supports partial success in bulkVerify', () => {
    const res = useInventoryStore.getState().bulkVerify([501, 505], 'Super Admin');
    expect(res.ok).toBe(true);
    expect(res.result?.summary.verified).toBe(1);
    expect(res.result?.summary.failed).toBe(1);
    expect(res.result?.failed[0]?.error).toBe('unit_booked');
  });

  it('rejects bulkVerify exceeding max 100 IDs', () => {
    const ids = Array.from({ length: MAX_BULK_VERIFY_IDS + 1 }, (_, i) => i + 1);
    const res = useInventoryStore.getState().bulkVerify(ids, 'Super Admin');
    expect(res.ok).toBe(false);
  });

  it('applies latest-wins rule by superseding prior pending request for same (unit, change_type)', () => {
    const res = useInventoryStore.getState().proposeChange({
      unitId: 1001,
      changeType: 'price',
      newPrice: 4800000,
    });
    expect(res.ok).toBe(true);

    const oldReq = useInventoryStore.getState().requests.find((r) => r.id === 501);
    expect(oldReq?.status).toBe('superseded');
    expect(oldReq?.superseded_at).toBeTruthy();

    const pendingFor1001 = useInventoryStore
      .getState()
      .requests.filter((r) => r.unit_id === 1001 && r.status === 'pending');
    expect(pendingFor1001).toHaveLength(1);
    expect(pendingFor1001[0]?.new_value?.price).toBe(4800000);
  });
});

describe('Inventory verification UI screens', () => {
  it('scopes City Admin queue to own city only', () => {
    render(<InventoryPendingQueuePage roleScope="city_admin" scopedCityId={1} />);
    expect(screen.getByText('A-101')).toBeInTheDocument();
    expect(screen.queryByText('B-105')).not.toBeInTheDocument();
  });

  it('shows all pending changes for Super Admin', () => {
    render(<InventoryPendingQueuePage roleScope="super_admin" />);
    expect(screen.getByText('A-101')).toBeInTheDocument();
    expect(screen.getByText('B-105')).toBeInTheDocument();
  });

  it('blocks City Admin from viewing another city inventory change detail', () => {
    render(<InventoryDetailPage requestId={504} roleScope="city_admin" scopedCityId={1} />);
    expect(screen.getByText(/You don't have access to this inventory change/i)).toBeInTheDocument();
  });

  it('renders detail page with price diff and disables Verify & Apply for booked units', () => {
    const { rerender } = render(<InventoryDetailPage requestId={501} roleScope="super_admin" />);
    expect(screen.getByText('Review Inventory Change · A-101')).toBeInTheDocument();
    expect(screen.getByText(/\+11\.1%/)).toBeInTheDocument();

    rerender(<InventoryDetailPage requestId={505} roleScope="super_admin" />);
    expect(screen.getByText(/Unit Booked \/ Sold:/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Verify & Apply/i })).toBeDisabled();
  });
});
