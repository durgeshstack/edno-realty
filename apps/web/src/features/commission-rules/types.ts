export type PartnerCategoryScope = 'professional' | 'individual' | 'any';

export type CommissionBaseType =
  | 'agreement_value'
  | 'unit_price'
  | 'agreement_plus_gst'
  | 'agreement_minus_gst'
  | 'agreement_minus_discount'
  | 'custom_flat_amount';

export type EvaluationPeriod = 'monthly' | 'quarterly';

export type SlabCalculationType = 'all_units' | 'incremental';

export type CommissionRuleStatus = 'active' | 'inactive' | 'expired';

export type CampaignBonusType = 'flat' | 'extra_percent';

export type CampaignApplicability = 'per_booking' | 'once_per_partner';

export interface CommissionSlab {
  id: number;
  min_units: number;
  max_units: number | null;
  rate_percent: number;
  flat_bonus_amount: number;
  extra_rate_percent: number;
}

export interface CommissionProjectRef {
  id: number;
  project_code: string;
  name: string;
  city_name: string;
  builder_id: number;
  builder_name: string;
}

export interface CommissionRule {
  id: number;
  rule_code: string;
  rule_name: string;
  project: CommissionProjectRef;
  partner_category: PartnerCategoryScope;
  commission_base_type: CommissionBaseType;
  custom_commission_base: number | null;
  evaluation_period: EvaluationPeriod;
  slab_calculation_type: SlabCalculationType;
  effective_from: string;
  effective_to: string | null;
  is_active: boolean;
  notes: string;
  slabs: CommissionSlab[];
  active_bookings_count: number;
  calculated_commissions: number;
  total_commission_amount: number;
  deactivated_by: string | null;
  deactivated_at: string | null;
  deactivation_reason: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CampaignBonus {
  id: number;
  campaign_code: string;
  name: string;
  description: string;
  start_date: string;
  end_date: string;
  project_id: number | null;
  partner_category: PartnerCategoryScope | null;
  property_type: string | null;
  min_units: number;
  bonus_type: CampaignBonusType;
  bonus_value: number;
  applicability: CampaignApplicability;
  is_active: boolean;
  deactivation_reason: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CommissionSettings {
  default_evaluation_period: EvaluationPeriod;
  default_base_type: CommissionBaseType;
  default_slab_calc_type: SlabCalculationType;
  auto_calculate_on_confirm: boolean;
  clawback_window_days: number;
}

export interface BuilderCommissionConfig {
  builder_id: number;
  builder_code: string;
  builder_name: string;
  default_commission_percent: number;
}

export interface ProjectCommissionOverride {
  project_id: number;
  project_code: string;
  project_name: string;
  builder_id: number;
  builder_commission_percent: number | null;
}

export interface CommissionAuditLog {
  id: string;
  entity_type: 'commission_rule' | 'campaign_bonus' | 'project' | 'builder' | 'setting';
  entity_id: number | string;
  action:
    | 'create'
    | 'update'
    | 'deactivate'
    | 'activate'
    | 'clone';
  summary: string;
  actor: string;
  timestamp: string;
}

export interface SlabValidationResult {
  errors: string[];
  warnings: string[];
}

import type {
  CampaignBonusAppliedItem,
  QuarterlyTrueUpLedgerEntry,
  TrueUpAction,
} from '@real-estate/shared';

export interface SimulationResult {
  input: {
    units_count: number;
    base_per_unit: number;
    total_base_amount: number;
  };
  applied_config: {
    commission_base_type: CommissionBaseType;
    evaluation_period: EvaluationPeriod;
    slab_calculation_type: SlabCalculationType;
  };
  calculation: {
    slab_unlocked: CommissionSlab | null;
    base_commission: number;
    flat_bonus: number;
    extra_rate_bonus: number;
    campaign_bonus_total: number;
    total_commission: number;
  };
  monthly_advance_simulation: {
    lowest_rate: number;
    advance_per_unit: number;
    total_advance: number;
  };
  true_up_simulation: {
    due_total: number;
    already_advanced: number;
    base_delta: number;
    delta: number;
    action: TrueUpAction;
    ledger_entries: QuarterlyTrueUpLedgerEntry[];
  };
  incremental_breakdown: Array<{
    slab_label: string;
    units_in_slab: number;
    rate_percent: number;
    base_amount: number;
    commission: number;
    flat_bonus: number;
    extra_rate_bonus: number;
  }>;
  applied_campaigns: CampaignBonusAppliedItem[];
}
