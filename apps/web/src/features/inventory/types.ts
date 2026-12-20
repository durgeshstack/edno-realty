export type InventoryChangeType = 'price' | 'status' | 'new_unit' | 'removal';

export type ChangeRequestStatus = 'pending' | 'verified' | 'rejected' | 'superseded';

export type UnitStatus = 'available' | 'on_hold' | 'blocked' | 'booked' | 'sold';

export interface InventoryProjectRef {
  id: number;
  project_code: string;
  name: string;
}

export interface InventoryBuilderRef {
  id: number;
  builder_code: string;
  name: string;
  contact_email: string;
}

export interface InventoryCityRef {
  id: number;
  name: string;
  state_code: string;
}

export interface VerifiedUnitRecord {
  id: number;
  project_id: number;
  unit_number: string;
  floor: string;
  unit_type: string;
  area_sqft: number;
  price: number;
  status: UnitStatus;
  is_booked: boolean;
  last_verified_at: string;
  deleted_at: string | null;
  deleted_by: string | null;
}

export interface NewUnitPayload {
  unit_number: string;
  floor: string;
  unit_type: string;
  area_sqft: number;
  price: number;
  status: Extract<UnitStatus, 'available' | 'on_hold' | 'blocked'>;
}

export interface UnitChangeRequest {
  id: number;
  project: InventoryProjectRef;
  builder: InventoryBuilderRef;
  city: InventoryCityRef;
  unit_id: number | null;
  unit_number: string;
  change_type: InventoryChangeType;
  old_value: {
    price?: number;
    status?: UnitStatus;
    unit_number?: string;
  } | null;
  new_value: {
    price?: number;
    status?: UnitStatus;
    unit_number?: string;
    floor?: string;
    unit_type?: string;
    area_sqft?: number;
  } | null;
  submitted_at: string;
  status: ChangeRequestStatus;
  superseded_at: string | null;
  bulk_id: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
}

export interface BulkVerifyItemSuccess {
  id: number;
  change_type: InventoryChangeType;
  unit_number: string;
  status: 'verified';
}

export interface BulkVerifyItemFailure {
  id: number;
  change_type: InventoryChangeType;
  unit_number: string;
  error: string;
  message: string;
}

export interface BulkVerifyResult {
  verified: BulkVerifyItemSuccess[];
  failed: BulkVerifyItemFailure[];
  summary: {
    total: number;
    verified: number;
    failed: number;
  };
}
