/**
 * Shared City Admin Communication Log contracts (RESPONSIBILITY-CA-11).
 */

export const COMMUNICATION_CHANNELS = ['call', 'whatsapp', 'sms', 'email'] as const;
export type CommunicationChannel = (typeof COMMUNICATION_CHANNELS)[number];

export const COMMUNICATION_DIRECTIONS = ['inbound', 'outbound'] as const;
export type CommunicationDirection = (typeof COMMUNICATION_DIRECTIONS)[number];

export const COMMUNICATION_ENTITY_TYPES = ['lead', 'customer', 'booking'] as const;
export type CommunicationEntityType = (typeof COMMUNICATION_ENTITY_TYPES)[number];

export const COMMUNICATION_STATUSES = [
  'initiated',
  'completed',
  'delivered',
  'failed',
  'busy',
  'no_answer',
  'voicemail',
] as const;
export type CommunicationStatus = (typeof COMMUNICATION_STATUSES)[number];

export interface CityCommunicationListItem {
  id: number;
  entity: {
    type: CommunicationEntityType | string;
    id: number;
    label: string;
  };
  customer: {
    id: number;
    name: string;
    mobile: string;
  } | null;
  channel: CommunicationChannel | string;
  direction: CommunicationDirection | string;
  content: string | null;
  duration: number | null;
  duration_formatted: string | null;
  has_recording: boolean;
  status: string | null;
  user: {
    id: number;
    name: string;
    role: string;
  } | null;
  provider_ref: string | null;
  created_at: string;
}

export interface CityCommunicationListResponse {
  data: CityCommunicationListItem[];
  city: { id: number; name: string; state_code?: string };
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
  options: {
    employees: Array<{ id: number; name: string; role: string }>;
  };
}

export interface CityCommunicationDetailRecord {
  id: number;
  entity: {
    type: string;
    id: number;
    label: string;
    view_link: string;
  };
  customer: {
    id: number;
    customer_code: string | null;
    name: string;
    mobile: string;
    email: string | null;
    view_link: string;
  } | null;
  channel: string;
  direction: string;
  content: string | null;
  duration: number | null;
  duration_formatted: string | null;
  has_recording: boolean;
  recording_signed_url: string | null;
  recording_expires_in: number | null;
  provider_ref: string | null;
  status: string | null;
  user: {
    id: number;
    employee_code: string | null;
    name: string;
    role: string;
    view_link: string;
  } | null;
  created_at: string;
  actions_available: {
    can_play_recording: boolean;
    can_download_recording: boolean;
    can_edit: false;
    can_delete: false;
  };
}

export interface CityCommunicationsStatsResponse {
  city_id: number;
  today: {
    total: number;
    calls: number;
    whatsapp: number;
    sms: number;
    email: number;
  };
  this_month: {
    total: number;
    calls: number;
    whatsapp: number;
    sms: number;
    email: number;
    by_status: Record<string, number>;
  };
  by_employee: Array<{
    user_id: number;
    name: string;
    role: string;
    total: number;
    calls: number;
    whatsapp: number;
    sms: number;
    email: number;
  }>;
  recordings_available: number;
}
