export interface AuthenticatedCustomer {
  id: number;
  customer_code: string;
  name: string;
  email: string;
  mobile: string | null;
  sessionId: number;
}

export interface CustomerSessionItem {
  id: number;
  ip_address: string | null;
  user_agent: string | null;
  device_type: 'mobile' | 'tablet' | 'web';
  created_at: string;
  expires_at: string;
  is_current: boolean;
  actions_available: {
    can_logout: boolean;
  };
}

export interface CustomerEnquiryListItem {
  id: number;
  lead_code: string;
  status: string;
  status_display: string;
  status_tone: string;
  project: {
    id: number;
    name: string;
    location: string | null;
  };
  site_visits_count: number;
  booking_code: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerEnquiryDetail {
  id: number;
  lead_code: string;
  status: string;
  status_display: string;
  status_tone: string;
  project: {
    id: number;
    project_code: string;
    name: string;
    location: string | null;
    city: {
      id: number;
      name: string;
      state_code: string;
    };
    project_type: string;
    builder: {
      id: number;
      name: string;
    };
    view_link: string;
  };
  notes: string | null;
  timeline: Array<{
    date: string;
    status: string;
    actor: string;
  }>;
  site_visits: Array<{
    id: number;
    site_visit_code: string;
    scheduled_date: string;
    scheduled_time: string | null;
    status: string;
    status_display: string;
    status_tone: string;
  }>;
  booking: {
    booking_code: string;
    booking_date: string;
    status: string;
    status_display: string;
  } | null;
  created_at: string;
  updated_at: string;
  actions_available: {
    can_edit: false;
    can_delete: false;
    can_view_project: true;
    can_view_site_visits: true;
  };
}

export interface CustomerSiteVisitListItem {
  id: number;
  site_visit_code: string;
  project: {
    id: number;
    name: string;
  };
  lead: {
    id: number;
    lead_code: string;
  };
  scheduled_date: string;
  scheduled_time: string | null;
  status: string;
  status_display: string;
  status_tone: string;
  requested_at: string | null;
  created_at: string;
}

export interface CustomerSiteVisitDetail {
  id: number;
  site_visit_code: string;
  status: string;
  status_display: string;
  status_tone: string;
  project: {
    id: number;
    project_code: string;
    name: string;
    location: string | null;
    latitude: number | null;
    longitude: number | null;
    view_link: string;
  };
  lead: {
    id: number;
    lead_code: string;
    view_link: string;
  };
  visit: {
    scheduled_date: string;
    scheduled_time: string | null;
    formatted: string;
    requested_at: string | null;
    confirmed_at: string | null;
    completed_at: string | null;
  };
  customer_notes: string | null;
  feedback: string | null;
  team: {
    assigned: boolean;
    executive_display: string;
  };
  actions_available: {
    can_cancel: false;
    can_reschedule: false;
    can_view_lead: true;
    can_view_project: true;
  };
}

export interface CustomerProfileResponse {
  id: number;
  customer_code: string;
  name: string;
  email: string;
  mobile: string | null;
  email_verified: boolean;
  mobile_verified: boolean;
  city: {
    id: number;
    name: string;
  } | null;
  created_at: string;
  actions_available: {
    can_edit_name: true;
    can_edit_mobile: true;
    can_change_email: true;
    can_delete_account: false;
  };
}
