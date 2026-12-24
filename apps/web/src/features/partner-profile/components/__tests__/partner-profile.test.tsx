import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PartnerProfilePage } from '../partner-profile-page';

vi.mock('../../api/partner-profile-api', () => ({
  partnerProfileApi: {
    getProfile: vi.fn().mockResolvedValue({
      id: 10,
      partner_code: 'PART0001',
      referral_code: 'RAJESH10',
      share_link: 'https://app.company.com?ref=RAJESH10',
      referral_code_changed_at: null,
      referral_code_next_change_allowed_at: null,
      category: 'professional',
      category_display: 'Professional',
      name: 'Rajesh Kumar',
      status: 'approved',
      status_display: 'Approved',
      email: 'rajesh@example.com',
      mobile: '9876543210',
      email_verified: true,
      mobile_verified: true,
      pan: 'AAACA1234A',
      pan_verified: true,
      kyc_status: 'verified',
      kyc_status_display: 'Verified',
      kyc_documents: {
        pan_image_url: 'https://s3/pan.jpg',
        aadhaar_image_url: 'https://s3/aadhaar.jpg',
        business_proof_url: null,
        rera_cert_url: null,
        uploaded_at: '2026-12-01T10:00:00Z',
      },
      bank_details: {
        bank_name: 'HDFC Bank',
        account_holder: 'Rajesh Kumar',
        account_number: 'XXXX7890',
        ifsc: 'HDFC0001234',
        verified: true,
      },
      business_info: {
        business_name: 'Sharma Properties',
        gstin: '08AAACA1234A1Z5',
        business_address: '123 MG Road, Jaipur',
        rera_agent_number: 'RJ/RERA/AG/2026/001',
      },
      mapped_cities: [{ id: 1, name: 'Jaipur', state_code: 'RJ', mapped_since: '2026-12-01T10:00:00Z' }],
      approved_at: '2026-12-01T10:00:00Z',
      actions_available: {
        can_edit_basic_info: true,
        can_change_email: true,
        can_change_mobile: true,
        can_edit_business_info: true,
        can_edit_bank_details: true,
        can_reupload_kyc: false,
        can_customize_referral_code: true,
        can_edit_pan: false,
        can_edit_category: false,
        can_edit_partner_code: false,
        can_change_city_mapping: false,
      },
    }),
  },
}));

describe('PartnerProfilePage (PP-07)', () => {
  it('renders basic info, business info, masked bank details, KYC docs, referral code, and mapped cities', async () => {
    render(<PartnerProfilePage />);

    await waitFor(() => {
      expect(screen.getByText('PART0001')).toBeTruthy();
    });

    expect(screen.getByText('My Profile · Rajesh Kumar')).toBeTruthy();
    expect(screen.getByText('Sharma Properties')).toBeTruthy();
    expect(screen.getByText('XXXX7890')).toBeTruthy();
    expect(screen.getByText('AAACA1234A')).toBeTruthy();
    expect(screen.getByText('RAJESH10')).toBeTruthy();
    expect(screen.getByText('Jaipur (RJ)')).toBeTruthy();
  });
});
