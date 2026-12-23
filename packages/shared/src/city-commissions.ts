/**
 * Shared City Admin Commission View contracts (RESPONSIBILITY-CA-10).
 */

export interface CityCommissionRuleSlab {
  id: number;
  min_units: number;
  max_units: number | null;
  rate_percent: number;
  flat_bonus_amount: number;
  extra_rate_percent: number;
}

export interface CityCommissionRuleListItem {
  id: number;
  rule_code: string;
  rule_name: string;
  project: { id: number; name: string; project_code: string };
  partner_category: string;
  commission_base_type: string;
  evaluation_period: string;
  slab_calculation_type: string;
  effective_from: string;
  effective_to: string | null;
  is_active: boolean;
  slabs_count: number;
  slabs_preview: Array<Omit<CityCommissionRuleSlab, 'id'>>;
  created_at: string;
  updated_at: string;
}

export interface CityBuilderCommissionListItem {
  id: number;
  builder: { id: number; builder_code: string; name: string };
  project: { id: number; name: string; project_code: string };
  booking: { id: number; booking_code: string; agreement_value: number };
  builder_commission_percent: number;
  expected_amount: number;
  received_amount: number;
  tds_deducted: number;
  received_date: string | null;
  payment_reference: string | null;
  status: string;
  entry_by: { id: number; name: string } | null;
  created_at: string;
  updated_at: string;
}

export interface CityBuilderCommissionsStats {
  city_id: number;
  total_builder_commissions: number;
  by_status: Record<string, number>;
  total_expected: number;
  total_received: number;
  total_pending: number;
  total_tds_deducted: number;
}

export interface CityPartnerCommissionListItem {
  id: number;
  partner: { id: number; partner_code: string; name: string; category: string };
  project: { id: number; name: string };
  booking: { id: number; booking_code: string; agreement_value: number };
  commission_rule: { id: number; rule_code: string };
  base_amount: number;
  applicable_rate: number;
  base_commission_amount: number;
  flat_bonus_amount: number;
  extra_rate_bonus_amount: number;
  campaign_bonus_amount: number;
  total_amount: number;
  status: string;
  calculated_at: string;
  payable_at: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface CityPartnerCommissionsStats {
  city_id: number;
  total_partner_commissions: number;
  by_status: Record<string, number>;
  total_calculated: number;
  total_payable: number;
  total_paid: number;
  total_clawback_pending: number;
}

export interface CityQuarterlyTrueUpItem {
  id: number;
  partner: { id: number; name: string };
  commission_rule: { id: number; rule_code: string; rule_name: string };
  period: { year: number; quarter: number };
  total_units: number;
  aggregate_base: number;
  base_commission_due: number;
  flat_bonus_due: number;
  extra_rate_bonus_due: number;
  campaign_bonuses_due: number;
  total_commission_due: number;
  advances_paid: number;
  delta_amount: number;
  status: string;
  calculated_at: string;
  paid_at: string | null;
}

export interface CityCampaignBonusItem {
  id: number;
  campaign_code: string;
  name: string;
  description: string | null;
  start_date: string;
  end_date: string;
  project: { id: number; name: string } | null;
  partner_category: string | null;
  property_type: string | null;
  min_units: number;
  bonus_type: string;
  bonus_value: number;
  applicability: string;
  is_active: boolean;
  created_at: string;
}
