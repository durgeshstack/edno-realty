import { create } from 'zustand';
import { ApiClientError } from '@/lib/api-client';
import { inventoryApi } from '../api/inventory-api';
import {
  INITIAL_CHANGE_REQUESTS,
  INITIAL_VERIFIED_UNITS,
  MAX_BULK_VERIFY_IDS,
  validateRejectReason,
} from '../data/mock-inventory-data';
import type {
  BulkVerifyItemFailure,
  BulkVerifyItemSuccess,
  BulkVerifyResult,
  InventoryChangeType,
  UnitChangeRequest,
  UnitStatus,
  VerifiedUnitRecord,
} from '../types';

export interface InventoryMutationResult {
  ok: boolean;
  error?: string;
  code?: 'not_found' | 'not_pending' | 'unit_booked' | 'validation';
}

interface InventoryStoreState {
  units: VerifiedUnitRecord[];
  requests: UnitChangeRequest[];
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;
  isUnauthorized: boolean;

  // Live API-backed methods (persist in PostgreSQL)
  loadInventory: (force?: boolean) => Promise<void>;
  verifySingleAsync: (requestId: number) => Promise<InventoryMutationResult>;
  rejectSingleAsync: (requestId: number, reason: string) => Promise<InventoryMutationResult>;
  bulkVerifyAsync: (
    ids: number[],
  ) => Promise<{ ok: boolean; error?: string; result?: BulkVerifyResult }>;
  proposeChangeAsync: (input: {
    unitId: number;
    changeType: Extract<InventoryChangeType, 'price' | 'status'>;
    newPrice?: number;
    newStatus?: UnitStatus;
  }) => Promise<InventoryMutationResult>;

  verifySingle: (requestId: number, reviewerName: string) => InventoryMutationResult;
  rejectSingle: (requestId: number, reason: string, reviewerName: string) => InventoryMutationResult;
  bulkVerify: (
    ids: number[],
    reviewerName: string,
  ) => { ok: boolean; error?: string; result?: BulkVerifyResult };
  proposeChange: (input: {
    unitId: number;
    changeType: Extract<InventoryChangeType, 'price' | 'status'>;
    newPrice?: number;
    newStatus?: UnitStatus;
  }) => InventoryMutationResult;
  resetDemoData: () => void;
}

function nowIso(): string {
  return new Date().toISOString();
}

function getApiError(err: unknown): { message: string; isUnauthorized: boolean } {
  if (err instanceof ApiClientError) {
    return {
      message: err.status === 401 ? 'Please sign in as Super Admin to manage inventory.' : err.message,
      isUnauthorized: err.status === 401,
    };
  }
  return { message: err instanceof Error ? err.message : 'Request failed.', isUnauthorized: false };
}

export const useInventoryStore = create<InventoryStoreState>((set, get) => ({
  units: INITIAL_VERIFIED_UNITS,
  requests: INITIAL_CHANGE_REQUESTS,
  isLoading: false,
  hasLoaded: false,
  error: null,
  isUnauthorized: false,

  loadInventory: async (force = false) => {
    const state = get();
    if (state.isLoading) return;
    if (!force && state.hasLoaded && !state.error) return;
    set({ isLoading: true, error: null, isUnauthorized: false });
    try {
      const data = await inventoryApi.list();
      set({
        units: data.units,
        requests: data.requests,
        isLoading: false,
        hasLoaded: true,
        error: null,
        isUnauthorized: false,
      });
    } catch (err) {
      const parsed = getApiError(err);
      set({ isLoading: false, hasLoaded: false, error: parsed.message, isUnauthorized: parsed.isUnauthorized });
    }
  },

  verifySingleAsync: async (requestId) => {
    try {
      const data = await inventoryApi.verifySingle(requestId);
      set({ units: data.units, requests: data.requests });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  rejectSingleAsync: async (requestId, reason) => {
    try {
      const data = await inventoryApi.rejectSingle(requestId, reason);
      set({ units: data.units, requests: data.requests });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  bulkVerifyAsync: async (ids) => {
    try {
      const result = await inventoryApi.bulkVerify(ids);
      await get().loadInventory(true);
      return { ok: true, result };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  proposeChangeAsync: async (input) => {
    try {
      await inventoryApi.propose({
        unit_id: input.unitId,
        change_type: input.changeType,
        new_price: input.newPrice,
        new_status: input.newStatus,
      });
      await get().loadInventory(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  verifySingle: (requestId, reviewerName) => {
    const { requests, units } = get();
    const req = requests.find((r) => r.id === requestId);
    if (!req) return { ok: false, code: 'not_found', error: 'Change request not found.' };
    if (req.status !== 'pending') {
      return { ok: false, code: 'not_pending', error: 'Only pending requests can be verified.' };
    }

    const timestamp = nowIso();
    let updatedUnits = [...units];
    let resolvedUnitId = req.unit_id;

    if (req.change_type === 'new_unit') {
      const nv = req.new_value;
      if (!nv?.unit_number || !nv.floor || !nv.unit_type || !nv.area_sqft || nv.price === undefined) {
        return { ok: false, code: 'validation', error: 'Incomplete new unit payload.' };
      }
      const nextUnitId = units.reduce((max, u) => Math.max(max, u.id), 1000) + 1;
      resolvedUnitId = nextUnitId;
      updatedUnits = [
        ...updatedUnits,
        {
          id: nextUnitId,
          project_id: req.project.id,
          unit_number: nv.unit_number,
          floor: nv.floor,
          unit_type: nv.unit_type,
          area_sqft: nv.area_sqft,
          price: nv.price,
          status: nv.status ?? 'available',
          is_booked: false,
          last_verified_at: timestamp,
          deleted_at: null,
          deleted_by: null,
        },
      ];
    } else {
      const unit = units.find((u) => u.id === req.unit_id);
      if (!unit) return { ok: false, code: 'not_found', error: 'Target unit not found.' };
      if (unit.is_booked || unit.status === 'booked' || unit.status === 'sold') {
        return {
          ok: false,
          code: 'unit_booked',
          error: `Cannot verify: unit ${unit.unit_number} is booked/sold.`,
        };
      }

      if (req.change_type === 'price' && req.new_value?.price !== undefined) {
        updatedUnits = updatedUnits.map((u) =>
          u.id === unit.id
            ? { ...u, price: req.new_value!.price!, last_verified_at: timestamp }
            : u,
        );
      } else if (req.change_type === 'status' && req.new_value?.status) {
        updatedUnits = updatedUnits.map((u) =>
          u.id === unit.id
            ? { ...u, status: req.new_value!.status!, last_verified_at: timestamp }
            : u,
        );
      } else if (req.change_type === 'removal') {
        updatedUnits = updatedUnits.map((u) =>
          u.id === unit.id
            ? { ...u, deleted_at: timestamp, deleted_by: reviewerName, last_verified_at: timestamp }
            : u,
        );
      }
    }

    set({
      units: updatedUnits,
      requests: requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              unit_id: resolvedUnitId,
              status: 'verified',
              reviewed_by: reviewerName,
              reviewed_at: timestamp,
            }
          : r,
      ),
    });

    return { ok: true };
  },

  rejectSingle: (requestId, reason, reviewerName) => {
    const { requests } = get();
    const req = requests.find((r) => r.id === requestId);
    if (!req) return { ok: false, code: 'not_found', error: 'Change request not found.' };
    if (req.status !== 'pending') {
      return { ok: false, code: 'not_pending', error: 'Only pending requests can be rejected.' };
    }
    const reasonError = validateRejectReason(reason);
    if (reasonError) return { ok: false, code: 'validation', error: reasonError };

    const timestamp = nowIso();
    set({
      requests: requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'rejected',
              reviewed_by: reviewerName,
              reviewed_at: timestamp,
              rejection_reason: reason.trim(),
            }
          : r,
      ),
    });

    return { ok: true };
  },

  bulkVerify: (ids, reviewerName) => {
    if (ids.length === 0) {
      return { ok: false, error: 'Select at least 1 change request.' };
    }
    if (ids.length > MAX_BULK_VERIFY_IDS) {
      return { ok: false, error: `Maximum ${MAX_BULK_VERIFY_IDS} IDs allowed per bulk verify.` };
    }

    const verified: BulkVerifyItemSuccess[] = [];
    const failed: BulkVerifyItemFailure[] = [];

    for (const id of ids) {
      const req = get().requests.find((r) => r.id === id);
      if (!req) {
        failed.push({
          id,
          change_type: 'price',
          unit_number: `#${id}`,
          error: 'not_found',
          message: 'Change request not found.',
        });
        continue;
      }
      const res = get().verifySingle(id, reviewerName);
      if (res.ok) {
        verified.push({
          id,
          change_type: req.change_type,
          unit_number: req.unit_number,
          status: 'verified',
        });
      } else {
        failed.push({
          id,
          change_type: req.change_type,
          unit_number: req.unit_number,
          error: res.code ?? 'error',
          message: res.error ?? 'Failed to verify.',
        });
      }
    }

    return {
      ok: true,
      result: {
        verified,
        failed,
        summary: {
          total: ids.length,
          verified: verified.length,
          failed: failed.length,
        },
      },
    };
  },

  proposeChange: ({ unitId, changeType, newPrice, newStatus }) => {
    const { units, requests } = get();
    const unit = units.find((u) => u.id === unitId && !u.deleted_at);
    if (!unit) return { ok: false, code: 'not_found', error: 'Unit not found.' };
    if (unit.is_booked || unit.status === 'booked' || unit.status === 'sold') {
      return { ok: false, code: 'unit_booked', error: 'Cannot modify a booked/sold unit.' };
    }

    const timestamp = nowIso();
    const existingSample = requests.find((r) => r.project.id === unit.project_id);
    if (!existingSample) return { ok: false, code: 'not_found', error: 'Project metadata not found.' };

    const nextId = requests.reduce((max, r) => Math.max(max, r.id), 500) + 1;
    const newReq: UnitChangeRequest = {
      id: nextId,
      project: existingSample.project,
      builder: existingSample.builder,
      city: existingSample.city,
      unit_id: unit.id,
      unit_number: unit.unit_number,
      change_type: changeType,
      old_value: changeType === 'price' ? { price: unit.price } : { status: unit.status },
      new_value: changeType === 'price' ? { price: newPrice } : { status: newStatus },
      submitted_at: timestamp,
      status: 'pending',
      superseded_at: null,
      bulk_id: null,
      reviewed_by: null,
      reviewed_at: null,
      rejection_reason: null,
    };

    // Latest wins (BR-10): supersede any existing pending request for same (unit_id, change_type)
    const updatedRequests = requests.map((r) =>
      r.unit_id === unitId && r.change_type === changeType && r.status === 'pending'
        ? { ...r, status: 'superseded' as const, superseded_at: timestamp }
        : r,
    );

    set({ requests: [newReq, ...updatedRequests] });
    return { ok: true };
  },

  resetDemoData: () => {
    set({
      units: INITIAL_VERIFIED_UNITS,
      requests: INITIAL_CHANGE_REQUESTS,
    });
  },
}));
