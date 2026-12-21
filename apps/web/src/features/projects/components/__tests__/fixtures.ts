import type { ProjectBuilderRef, ProjectCityRef, ProjectRecord, ProjectReviewHistoryEntry } from '../../types';

export const PROJECT_CITIES_CATALOG: ProjectCityRef[] = [
  { id: 1, name: 'Jaipur', state_code: 'RJ', has_city_admin: true },
  { id: 2, name: 'Delhi', state_code: 'DL', has_city_admin: true },
  { id: 3, name: 'Ahmedabad', state_code: 'GJ', has_city_admin: false },
  { id: 4, name: 'Pune', state_code: 'MH', has_city_admin: true },
  { id: 5, name: 'Mumbai', state_code: 'MH', has_city_admin: true },
];

export const PROJECT_BUILDERS_CATALOG: ProjectBuilderRef[] = [
  {
    id: 1,
    builder_code: 'BLD0001',
    name: 'ABC Developers',
    type: 'national',
    contact_email: 'info@abcdev.com',
    contact_mobile: '9876543210',
  },
  {
    id: 2,
    builder_code: 'BLD0002',
    name: 'XYZ Builders',
    type: 'regional',
    contact_email: 'projects@xyzbuilders.in',
    contact_mobile: '9822334455',
  },
  {
    id: 3,
    builder_code: 'BLD0003',
    name: 'Surya Estates',
    type: 'local',
    contact_email: 'hello@suryaestates.com',
    contact_mobile: '9811223344',
  },
];

export const MIN_REASON_LENGTH = 10;
export const MAX_REASON_LENGTH = 1000;

export function validateProjectReason(reason: string): string | null {
  const trimmed = reason.trim();
  if (trimmed.length < MIN_REASON_LENGTH) {
    return `Reason must be at least ${MIN_REASON_LENGTH} characters.`;
  }
  if (trimmed.length > MAX_REASON_LENGTH) {
    return `Reason must not exceed ${MAX_REASON_LENGTH} characters.`;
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

export const INITIAL_PROJECTS: ProjectRecord[] = [
  {
    id: 25,
    project_code: 'PRJ0025',
    name: 'Green Valley Residency',
    description:
      'Premium gated residential township with landscaped gardens, clubhouse, swimming pool, and 24x7 security on Ajmer Road.',
    project_type: 'residential',
    location: 'Ajmer Road, Jaipur',
    rera_number: 'RJ/RERA/2026/001',
    status: 'pending_approval',
    builder: PROJECT_BUILDERS_CATALOG[0]!,
    city: PROJECT_CITIES_CATALOG[0]!,
    media: [
      { id: 101, type: 'image', label: 'Elevation Front View', file_name: 'elevation_front.jpg', url: '#preview-101', sort_order: 0 },
      { id: 102, type: 'image', label: 'Clubhouse Pool Deck', file_name: 'clubhouse.jpg', url: '#preview-102', sort_order: 1 },
      { id: 103, type: 'video', label: 'Walkthrough Film', file_name: 'walkthrough.mp4', url: '#preview-103', sort_order: 2 },
      { id: 104, type: 'floor_plan', label: '2 BHK & 3 BHK Floor Plan', file_name: 'floor_plan_a.pdf', url: '#preview-104', sort_order: 3 },
      { id: 105, type: 'brochure', label: 'Project Brochure', file_name: 'green_valley_brochure.pdf', url: '#preview-105', sort_order: 4 },
      { id: 106, type: 'price_list', label: 'Launch Price Sheet', file_name: 'price_list_dec2026.pdf', url: '#preview-106', sort_order: 5 },
    ],
    units: {
      total: 100,
      by_status: { available: 85, on_hold: 10, blocked: 5 },
      sample: [
        { id: 1001, unit_number: 'A-101', floor: '1', unit_type: '2 BHK', area_sqft: 1050, price: 4500000, status: 'available' },
        { id: 1002, unit_number: 'A-102', floor: '1', unit_type: '3 BHK', area_sqft: 1420, price: 6500000, status: 'available' },
        { id: 1003, unit_number: 'B-201', floor: '2', unit_type: '2 BHK', area_sqft: 1080, price: 4700000, status: 'on_hold' },
        { id: 1004, unit_number: 'B-204', floor: '2', unit_type: '3 BHK', area_sqft: 1450, price: 6750000, status: 'blocked' },
      ],
    },
    active_bookings_count: 0,
    submitted_at: '2026-12-20T09:00:00Z',
    reviewed_by: null,
    reviewed_at: null,
    published_at: null,
    rejection_reason: null,
    unpublished_by: null,
    unpublished_at: null,
    unpublished_reason: null,
    archived_by: null,
    archived_at: null,
    archived_reason: null,
    internal_notes: '',
    created_at: '2026-12-18T11:00:00Z',
    updated_at: '2026-12-20T09:00:00Z',
  },
  {
    id: 26,
    project_code: 'PRJ0026',
    name: 'Skyline Towers',
    description: 'Grade-A commercial office spaces with high-speed elevators, metro connectivity, and multi-level parking.',
    project_type: 'commercial',
    location: 'Aerocity, Delhi',
    rera_number: 'DL/RERA/2026/014',
    status: 'pending_approval',
    builder: PROJECT_BUILDERS_CATALOG[1]!,
    city: PROJECT_CITIES_CATALOG[1]!,
    media: [
      { id: 201, type: 'image', label: 'Glass Facade View', file_name: 'skyline_facade.jpg', url: '#preview-201', sort_order: 0 },
      { id: 202, type: 'floor_plan', label: 'Office Floor Plate', file_name: 'office_plate.pdf', url: '#preview-202', sort_order: 1 },
      { id: 203, type: 'brochure', label: 'Commercial Brochure', file_name: 'skyline_brochure.pdf', url: '#preview-203', sort_order: 2 },
    ],
    units: {
      total: 80,
      by_status: { available: 70, on_hold: 8, blocked: 2 },
      sample: [
        { id: 2001, unit_number: 'T1-401', floor: '4', unit_type: 'Office Suite', area_sqft: 1800, price: 14500000, status: 'available' },
        { id: 2002, unit_number: 'T1-502', floor: '5', unit_type: 'Retail Shop', area_sqft: 950, price: 9800000, status: 'on_hold' },
      ],
    },
    active_bookings_count: 0,
    submitted_at: '2026-12-19T14:30:00Z',
    reviewed_by: null,
    reviewed_at: null,
    published_at: null,
    rejection_reason: null,
    unpublished_by: null,
    unpublished_at: null,
    unpublished_reason: null,
    archived_by: null,
    archived_at: null,
    archived_reason: null,
    internal_notes: '',
    created_at: '2026-12-15T10:00:00Z',
    updated_at: '2026-12-19T14:30:00Z',
  },
  {
    id: 27,
    project_code: 'PRJ0027',
    name: 'Emerald Heights',
    description: 'Boutique 3 & 4 BHK residences with sky deck amenities and no assigned City Admin (Super Admin approval required).',
    project_type: 'residential',
    location: 'SG Highway, Ahmedabad',
    rera_number: '',
    status: 'pending_approval',
    builder: PROJECT_BUILDERS_CATALOG[2]!,
    city: PROJECT_CITIES_CATALOG[2]!,
    media: [
      { id: 301, type: 'image', label: 'Aerial View', file_name: 'emerald_aerial.jpg', url: '#preview-301', sort_order: 0 },
    ],
    units: {
      total: 48,
      by_status: { available: 48, on_hold: 0, blocked: 0 },
      sample: [
        { id: 3001, unit_number: 'C-301', floor: '3', unit_type: '3 BHK', area_sqft: 1650, price: 7800000, status: 'available' },
      ],
    },
    active_bookings_count: 0,
    submitted_at: '2026-12-19T08:15:00Z',
    reviewed_by: null,
    reviewed_at: null,
    published_at: null,
    rejection_reason: null,
    unpublished_by: null,
    unpublished_at: null,
    unpublished_reason: null,
    archived_by: null,
    archived_at: null,
    archived_reason: null,
    internal_notes: 'No City Admin assigned for Ahmedabad — Super Admin review needed.',
    created_at: '2026-12-16T09:00:00Z',
    updated_at: '2026-12-19T08:15:00Z',
  },
  {
    id: 28,
    project_code: 'PRJ0028',
    name: 'Sunrise Villas',
    description: 'Luxury duplex villas with private lawns and solar roofing in Vaishali Nagar.',
    project_type: 'residential',
    location: 'Vaishali Nagar, Jaipur',
    rera_number: 'RJ/RERA/2025/089',
    status: 'published',
    builder: PROJECT_BUILDERS_CATALOG[0]!,
    city: PROJECT_CITIES_CATALOG[0]!,
    media: [
      { id: 401, type: 'image', label: 'Villa Courtyard', file_name: 'villa_courtyard.jpg', url: '#preview-401', sort_order: 0 },
      { id: 402, type: 'brochure', label: 'Villa Brochure', file_name: 'sunrise_villas.pdf', url: '#preview-402', sort_order: 1 },
    ],
    units: {
      total: 40,
      by_status: { available: 28, on_hold: 7, blocked: 5 },
      sample: [
        { id: 4001, unit_number: 'V-01', floor: 'G+1', unit_type: '4 BHK Villa', area_sqft: 2800, price: 18500000, status: 'available' },
        { id: 4002, unit_number: 'V-02', floor: 'G+1', unit_type: '4 BHK Villa', area_sqft: 2800, price: 18500000, status: 'on_hold' },
      ],
    },
    active_bookings_count: 3,
    submitted_at: '2026-12-01T10:00:00Z',
    reviewed_by: 'Rahul Sharma (City Admin)',
    reviewed_at: '2026-12-02T11:30:00Z',
    published_at: '2026-12-02T11:30:00Z',
    rejection_reason: null,
    unpublished_by: null,
    unpublished_at: null,
    unpublished_reason: null,
    archived_by: null,
    archived_at: null,
    archived_reason: null,
    internal_notes: 'Verified brochure and price sheet.',
    created_at: '2026-11-28T09:00:00Z',
    updated_at: '2026-12-02T11:30:00Z',
  },
  {
    id: 29,
    project_code: 'PRJ0029',
    name: 'Metro Business Park',
    description: 'Smart office spaces adjacent to Baner metro station with LEED Gold certification.',
    project_type: 'commercial',
    location: 'Baner, Pune',
    rera_number: 'MH/RERA/2026/041',
    status: 'rejected',
    builder: PROJECT_BUILDERS_CATALOG[1]!,
    city: PROJECT_CITIES_CATALOG[3]!,
    media: [],
    units: {
      total: 60,
      by_status: { available: 60, on_hold: 0, blocked: 0 },
      sample: [],
    },
    active_bookings_count: 0,
    submitted_at: '2026-12-10T10:00:00Z',
    reviewed_by: 'Super Admin',
    reviewed_at: '2026-12-11T15:00:00Z',
    published_at: null,
    rejection_reason: 'Missing floor plans, brochure, and launch price list. Please upload complete media before resubmitting.',
    unpublished_by: null,
    unpublished_at: null,
    unpublished_reason: null,
    archived_by: null,
    archived_at: null,
    archived_reason: null,
    internal_notes: 'Builder informed via portal.',
    created_at: '2026-12-08T10:00:00Z',
    updated_at: '2026-12-11T15:00:00Z',
  },
  {
    id: 30,
    project_code: 'PRJ0030',
    name: 'Royal Courtyard Phase 1',
    description: 'Completed and discontinued project archived for historical records.',
    project_type: 'residential',
    location: 'Malviya Nagar, Jaipur',
    rera_number: 'RJ/RERA/2023/011',
    status: 'archived',
    builder: PROJECT_BUILDERS_CATALOG[0]!,
    city: PROJECT_CITIES_CATALOG[0]!,
    media: [],
    units: {
      total: 32,
      by_status: { available: 0, on_hold: 0, blocked: 32 },
      sample: [],
    },
    active_bookings_count: 0,
    submitted_at: '2026-01-10T10:00:00Z',
    reviewed_by: 'Super Admin',
    reviewed_at: '2026-01-12T10:00:00Z',
    published_at: '2026-01-12T10:00:00Z',
    rejection_reason: null,
    unpublished_by: null,
    unpublished_at: null,
    unpublished_reason: null,
    archived_by: 'Super Admin',
    archived_at: '2026-11-20T16:00:00Z',
    archived_reason: 'All inventory sold out and project closed permanently.',
    internal_notes: '',
    created_at: '2026-01-05T10:00:00Z',
    updated_at: '2026-11-20T16:00:00Z',
  },
];

export const INITIAL_PROJECT_HISTORY: ProjectReviewHistoryEntry[] = [
  {
    id: 'prh-1',
    project_id: 25,
    from_status: 'draft',
    to_status: 'pending_approval',
    action: 'submitted',
    actor_type: 'builder',
    actor_name: 'ABC Developers',
    reason: null,
    internal_notes: null,
    created_at: '2026-12-20T09:00:00Z',
  },
  {
    id: 'prh-2',
    project_id: 26,
    from_status: 'draft',
    to_status: 'pending_approval',
    action: 'submitted',
    actor_type: 'builder',
    actor_name: 'XYZ Builders',
    reason: null,
    internal_notes: null,
    created_at: '2026-12-19T14:30:00Z',
  },
  {
    id: 'prh-3',
    project_id: 27,
    from_status: 'draft',
    to_status: 'pending_approval',
    action: 'submitted',
    actor_type: 'builder',
    actor_name: 'Surya Estates',
    reason: null,
    internal_notes: null,
    created_at: '2026-12-19T08:15:00Z',
  },
  {
    id: 'prh-4',
    project_id: 28,
    from_status: 'draft',
    to_status: 'pending_approval',
    action: 'submitted',
    actor_type: 'builder',
    actor_name: 'ABC Developers',
    reason: null,
    internal_notes: null,
    created_at: '2026-12-01T10:00:00Z',
  },
  {
    id: 'prh-5',
    project_id: 28,
    from_status: 'pending_approval',
    to_status: 'published',
    action: 'approved',
    actor_type: 'city_admin',
    actor_name: 'Rahul Sharma (City Admin)',
    reason: null,
    internal_notes: 'Verified brochure and price sheet.',
    created_at: '2026-12-02T11:30:00Z',
  },
  {
    id: 'prh-6',
    project_id: 29,
    from_status: 'pending_approval',
    to_status: 'rejected',
    action: 'rejected',
    actor_type: 'super_admin',
    actor_name: 'Super Admin',
    reason: 'Missing floor plans, brochure, and launch price list. Please upload complete media before resubmitting.',
    internal_notes: 'Builder informed via portal.',
    created_at: '2026-12-11T15:00:00Z',
  },
  {
    id: 'prh-7',
    project_id: 30,
    from_status: 'published',
    to_status: 'archived',
    action: 'archived',
    actor_type: 'super_admin',
    actor_name: 'Super Admin',
    reason: 'All inventory sold out and project closed permanently.',
    internal_notes: null,
    created_at: '2026-11-20T16:00:00Z',
  },
];
