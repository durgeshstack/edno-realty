import type {
  InventoryBuilderRef,
  InventoryCityRef,
  InventoryProjectRef,
  UnitChangeRequest,
  VerifiedUnitRecord,
} from '../../types';

export const INVENTORY_CITIES_CATALOG: InventoryCityRef[] = [
  { id: 1, name: 'Jaipur', state_code: 'RJ' },
  { id: 2, name: 'Delhi', state_code: 'DL' },
  { id: 3, name: 'Pune', state_code: 'MH' },
];

export const INVENTORY_BUILDERS_CATALOG: InventoryBuilderRef[] = [
  { id: 1, builder_code: 'BLD0001', name: 'ABC Developers', contact_email: 'info@abcdev.com' },
  { id: 2, builder_code: 'BLD0002', name: 'XYZ Builders', contact_email: 'projects@xyzbuilders.in' },
];

export const INVENTORY_PROJECTS_CATALOG: Array<
  InventoryProjectRef & { city_id: number; builder_id: number }
> = [
  { id: 25, project_code: 'PRJ0025', name: 'Green Valley Residency', city_id: 1, builder_id: 1 },
  { id: 28, project_code: 'PRJ0028', name: 'Sunrise Villas', city_id: 1, builder_id: 1 },
  { id: 26, project_code: 'PRJ0026', name: 'Skyline Towers', city_id: 2, builder_id: 2 },
];

export const MIN_REJECT_REASON_LEN = 10;
export const MAX_REJECT_REASON_LEN = 500;
export const MAX_BULK_VERIFY_IDS = 100;

export function validateRejectReason(reason: string): string | null {
  const trimmed = reason.trim();
  if (trimmed.length < MIN_REJECT_REASON_LEN) {
    return `Reason must be at least ${MIN_REJECT_REASON_LEN} characters.`;
  }
  if (trimmed.length > MAX_REJECT_REASON_LEN) {
    return `Reason must not exceed ${MAX_REJECT_REASON_LEN} characters.`;
  }
  return null;
}

export function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatCompactINR(value: number): string {
  if (value >= 10000000) {
    return `₹${(value / 10000000).toFixed(2).replace(/\.00$/, '')}Cr`;
  }
  if (value >= 100000) {
    return `₹${(value / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  }
  return formatINR(value);
}

export function formatISTDateTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso))} IST`;
  } catch {
    return iso;
  }
}

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export const INITIAL_VERIFIED_UNITS: VerifiedUnitRecord[] = [
  {
    id: 1001,
    project_id: 25,
    unit_number: 'A-101',
    floor: '1',
    unit_type: '2 BHK',
    area_sqft: 1000,
    price: 4500000,
    status: 'available',
    is_booked: false,
    last_verified_at: '2026-12-15T10:00:00Z',
    deleted_at: null,
    deleted_by: null,
  },
  {
    id: 1002,
    project_id: 25,
    unit_number: 'A-102',
    floor: '1',
    unit_type: '3 BHK',
    area_sqft: 1400,
    price: 6500000,
    status: 'available',
    is_booked: false,
    last_verified_at: '2026-12-14T10:00:00Z',
    deleted_at: null,
    deleted_by: null,
  },
  {
    id: 1003,
    project_id: 28,
    unit_number: 'V-01',
    floor: 'G+1',
    unit_type: '4 BHK Villa',
    area_sqft: 2800,
    price: 18500000,
    status: 'booked',
    is_booked: true,
    last_verified_at: '2026-12-12T10:00:00Z',
    deleted_at: null,
    deleted_by: null,
  },
  {
    id: 2001,
    project_id: 26,
    unit_number: 'B-105',
    floor: '1',
    unit_type: 'Office Suite',
    area_sqft: 1200,
    price: 9500000,
    status: 'available',
    is_booked: false,
    last_verified_at: '2026-12-10T10:00:00Z',
    deleted_at: null,
    deleted_by: null,
  },
];

export const INITIAL_CHANGE_REQUESTS: UnitChangeRequest[] = [
  {
    id: 501,
    project: { id: 25, project_code: 'PRJ0025', name: 'Green Valley Residency' },
    builder: INVENTORY_BUILDERS_CATALOG[0]!,
    city: INVENTORY_CITIES_CATALOG[0]!,
    unit_id: 1001,
    unit_number: 'A-101',
    change_type: 'price',
    old_value: { price: 4500000 },
    new_value: { price: 5000000 },
    submitted_at: '2026-12-20T09:00:00Z',
    status: 'pending',
    superseded_at: null,
    bulk_id: null,
    reviewed_by: null,
    reviewed_at: null,
    rejection_reason: null,
  },
  {
    id: 502,
    project: { id: 25, project_code: 'PRJ0025', name: 'Green Valley Residency' },
    builder: INVENTORY_BUILDERS_CATALOG[0]!,
    city: INVENTORY_CITIES_CATALOG[0]!,
    unit_id: null,
    unit_number: 'A-201',
    change_type: 'new_unit',
    old_value: null,
    new_value: {
      unit_number: 'A-201',
      floor: '2',
      unit_type: '2 BHK',
      area_sqft: 1000,
      price: 4600000,
      status: 'available',
    },
    submitted_at: '2026-12-20T08:30:00Z',
    status: 'pending',
    superseded_at: null,
    bulk_id: null,
    reviewed_by: null,
    reviewed_at: null,
    rejection_reason: null,
  },
  {
    id: 503,
    project: { id: 25, project_code: 'PRJ0025', name: 'Green Valley Residency' },
    builder: INVENTORY_BUILDERS_CATALOG[0]!,
    city: INVENTORY_CITIES_CATALOG[0]!,
    unit_id: 1002,
    unit_number: 'A-102',
    change_type: 'status',
    old_value: { status: 'available' },
    new_value: { status: 'blocked' },
    submitted_at: '2026-12-19T14:00:00Z',
    status: 'pending',
    superseded_at: null,
    bulk_id: null,
    reviewed_by: null,
    reviewed_at: null,
    rejection_reason: null,
  },
  {
    id: 504,
    project: { id: 26, project_code: 'PRJ0026', name: 'Skyline Towers' },
    builder: INVENTORY_BUILDERS_CATALOG[1]!,
    city: INVENTORY_CITIES_CATALOG[1]!,
    unit_id: 2001,
    unit_number: 'B-105',
    change_type: 'removal',
    old_value: { unit_number: 'B-105', status: 'available', price: 9500000 },
    new_value: null,
    submitted_at: '2026-12-18T11:00:00Z',
    status: 'pending',
    superseded_at: null,
    bulk_id: null,
    reviewed_by: null,
    reviewed_at: null,
    rejection_reason: null,
  },
  {
    id: 505,
    project: { id: 28, project_code: 'PRJ0028', name: 'Sunrise Villas' },
    builder: INVENTORY_BUILDERS_CATALOG[0]!,
    city: INVENTORY_CITIES_CATALOG[0]!,
    unit_id: 1003,
    unit_number: 'V-01',
    change_type: 'price',
    old_value: { price: 18500000 },
    new_value: { price: 19500000 },
    submitted_at: '2026-12-19T10:00:00Z',
    status: 'pending',
    superseded_at: null,
    bulk_id: null,
    reviewed_by: null,
    reviewed_at: null,
    rejection_reason: null,
  },
  // Historical verified entry for unit A-101
  {
    id: 490,
    project: { id: 25, project_code: 'PRJ0025', name: 'Green Valley Residency' },
    builder: INVENTORY_BUILDERS_CATALOG[0]!,
    city: INVENTORY_CITIES_CATALOG[0]!,
    unit_id: 1001,
    unit_number: 'A-101',
    change_type: 'price',
    old_value: { price: 4000000 },
    new_value: { price: 4500000 },
    submitted_at: '2026-12-14T09:00:00Z',
    status: 'verified',
    superseded_at: null,
    bulk_id: null,
    reviewed_by: 'Rahul Sharma (City Admin)',
    reviewed_at: '2026-12-15T10:00:00Z',
    rejection_reason: null,
  },
];
