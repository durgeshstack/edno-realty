import { create } from 'zustand';
import { ApiClientError } from '@/lib/api-client';
import { commissionRulesApi } from '../api/commission-rules-api';
import {
  COMMISSION_PROJECTS_CATALOG,
  INITIAL_BUILDER_COMMISSIONS,
  INITIAL_CAMPAIGN_BONUSES,
  INITIAL_COMMISSION_AUDIT_LOGS,
  INITIAL_COMMISSION_RULES,
  INITIAL_COMMISSION_SETTINGS,
  INITIAL_PROJECT_COMMISSION_OVERRIDES,
  findOverlappingRule,
  validateSlabs,
} from '../data/mock-commission-rules-data';
import type {
  BuilderCommissionConfig,
  CampaignApplicability,
  CampaignBonus,
  CampaignBonusType,
  CommissionAuditLog,
  CommissionBaseType,
  CommissionRule,
  CommissionSettings,
  CommissionSlab,
  EvaluationPeriod,
  PartnerCategoryScope,
  ProjectCommissionOverride,
  SlabCalculationType,
} from '../types';

export interface CommissionMutationResult {
  ok: boolean;
  error?: string;
  createdId?: number;
  overlappingRule?: CommissionRule;
  warnings?: string[];
}

interface CommissionRulesStoreState {
  rules: CommissionRule[];
  campaigns: CampaignBonus[];
  builderCommissions: BuilderCommissionConfig[];
  projectOverrides: ProjectCommissionOverride[];
  settings: CommissionSettings;
  auditLogs: CommissionAuditLog[];
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;
  isUnauthorized: boolean;

  loadCommissionRules: (force?: boolean) => Promise<void>;
  createRuleAsync: (input: {
    rule_name: string;
    project_id: number;
    partner_category: PartnerCategoryScope;
    commission_base_type: CommissionBaseType;
    custom_commission_base: number | null;
    evaluation_period: EvaluationPeriod;
    slab_calculation_type: SlabCalculationType;
    effective_from: string;
    effective_to: string | null;
    notes: string;
    slabs: Omit<CommissionSlab, 'id'>[];
  }) => Promise<CommissionMutationResult>;
  updateRuleAsync: (
    ruleId: number,
    input: { rule_name: string; effective_to: string | null; notes: string },
  ) => Promise<CommissionMutationResult>;
  toggleRuleStatusAsync: (ruleId: number) => Promise<CommissionMutationResult>;
  deactivateRuleAsync: (ruleId: number, reason: string) => Promise<CommissionMutationResult>;
  cloneRuleAsync: (
    ruleId: number,
    input: { rule_name: string; effective_from: string; effective_to: string | null },
  ) => Promise<CommissionMutationResult>;
  createCampaignAsync: (input: {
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
  }) => Promise<CommissionMutationResult>;
  updateCampaignAsync: (
    campaignId: number,
    input: Record<string, unknown>,
  ) => Promise<CommissionMutationResult>;
  deactivateCampaignAsync: (
    campaignId: number,
    reason: string,
  ) => Promise<CommissionMutationResult>;
  updateSettingsAsync: (next: CommissionSettings) => Promise<CommissionMutationResult>;
  updateBuilderDefaultCommissionAsync: (
    builderId: number,
    percent: number,
  ) => Promise<CommissionMutationResult>;
  updateProjectBuilderCommissionAsync: (
    projectId: number,
    percent: number | null,
  ) => Promise<CommissionMutationResult>;

  createRule: (input: {
    rule_name: string;
    project_id: number;
    partner_category: PartnerCategoryScope;
    commission_base_type: CommissionBaseType;
    custom_commission_base: number | null;
    evaluation_period: EvaluationPeriod;
    slab_calculation_type: SlabCalculationType;
    effective_from: string;
    effective_to: string | null;
    notes: string;
    slabs: Omit<CommissionSlab, 'id'>[];
  }) => CommissionMutationResult;

  updateRule: (
    ruleId: number,
    input: {
      rule_name: string;
      effective_to: string | null;
      notes: string;
      slabs?: Array<Omit<CommissionSlab, 'id'> & { id?: number }>;
    },
  ) => CommissionMutationResult;

  toggleRuleStatus: (ruleId: number) => CommissionMutationResult;
  deactivateRule: (ruleId: number, reason: string) => CommissionMutationResult;
  cloneRule: (
    ruleId: number,
    input: { rule_name: string; effective_from: string; effective_to: string | null },
  ) => CommissionMutationResult;

  createCampaign: (input: {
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
  }) => CommissionMutationResult;

  updateCampaign: (
    campaignId: number,
    input: {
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
    },
  ) => CommissionMutationResult;

  deactivateCampaign: (campaignId: number, reason: string) => CommissionMutationResult;

  updateProjectBuilderCommission: (
    projectId: number,
    percent: number | null,
  ) => CommissionMutationResult;

  updateBuilderDefaultCommission: (
    builderId: number,
    percent: number,
  ) => CommissionMutationResult;

  updateSettings: (next: CommissionSettings) => CommissionMutationResult;
  resetDemoData: () => void;
}

function nowIso(): string {
  return new Date().toISOString();
}

export const useCommissionRulesStore = create<CommissionRulesStoreState>((set, get) => ({
  rules: INITIAL_COMMISSION_RULES,
  campaigns: INITIAL_CAMPAIGN_BONUSES,
  builderCommissions: INITIAL_BUILDER_COMMISSIONS,
  projectOverrides: INITIAL_PROJECT_COMMISSION_OVERRIDES,
  settings: INITIAL_COMMISSION_SETTINGS,
  auditLogs: INITIAL_COMMISSION_AUDIT_LOGS,
  isLoading: false,
  hasLoaded: false,
  error: null,
  isUnauthorized: false,

  loadCommissionRules: async (force = false) => {
    const s = get();
    if (!force && (s.isLoading || (s.hasLoaded && !s.error))) return;
    set({ isLoading: true, error: null, isUnauthorized: false });
    try {
      const data = await commissionRulesApi.list();
      set({
        rules: data.rules,
        campaigns: data.campaigns,
        settings: data.settings,
        builderCommissions: data.builder_commissions,
        projectOverrides: data.project_overrides,
        auditLogs: data.audit_logs,
        isLoading: false,
        hasLoaded: true,
        error: null,
        isUnauthorized: false,
      });
    } catch (err) {
      const isUnauthorized = err instanceof ApiClientError && err.status === 401;
      set({
        isLoading: false,
        hasLoaded: false,
        isUnauthorized,
        error: isUnauthorized
          ? 'Please sign in as Super Admin to manage commission rules.'
          : err instanceof Error
            ? err.message
            : 'Failed to load commission rules.',
      });
    }
  },

  createRuleAsync: async (input) => {
    try {
      const data = await commissionRulesApi.create(input);
      set({
        rules: data.rules,
        campaigns: data.campaigns,
        settings: data.settings,
        builderCommissions: data.builder_commissions,
        projectOverrides: data.project_overrides,
        auditLogs: data.audit_logs,
      });
      return { ok: true, createdId: data.created.id };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to create rule.' };
    }
  },

  updateRuleAsync: async (ruleId, input) => {
    try {
      const data = await commissionRulesApi.update(ruleId, input);
      set({
        rules: data.rules,
        campaigns: data.campaigns,
        settings: data.settings,
        builderCommissions: data.builder_commissions,
        projectOverrides: data.project_overrides,
        auditLogs: data.audit_logs,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to update rule.' };
    }
  },

  toggleRuleStatusAsync: async (ruleId) => {
    try {
      const data = await commissionRulesApi.toggle(ruleId);
      set({ rules: data.rules, auditLogs: data.audit_logs });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to toggle rule.' };
    }
  },

  deactivateRuleAsync: async (ruleId, reason) => {
    try {
      const data = await commissionRulesApi.deactivate(ruleId, reason);
      set({ rules: data.rules, auditLogs: data.audit_logs });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to deactivate rule.' };
    }
  },

  cloneRuleAsync: async (ruleId, input) => {
    try {
      const data = await commissionRulesApi.clone(ruleId, input);
      set({ rules: data.rules, auditLogs: data.audit_logs });
      return { ok: true, createdId: data.created.id };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to clone rule.' };
    }
  },

  createCampaignAsync: async (input) => {
    try {
      const data = await commissionRulesApi.createCampaign(input);
      set({ campaigns: data.campaigns, auditLogs: data.audit_logs });
      return { ok: true, createdId: data.createdId };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to create campaign.' };
    }
  },

  updateCampaignAsync: async (campaignId, input) => {
    try {
      const data = await commissionRulesApi.updateCampaign(campaignId, input);
      set({ campaigns: data.campaigns, auditLogs: data.audit_logs });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to update campaign.' };
    }
  },

  deactivateCampaignAsync: async (campaignId, reason) => {
    try {
      const data = await commissionRulesApi.deactivateCampaign(campaignId, reason);
      set({ campaigns: data.campaigns, auditLogs: data.audit_logs });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to deactivate campaign.' };
    }
  },

  updateSettingsAsync: async (next) => {
    try {
      const data = await commissionRulesApi.saveSettings(next);
      set({ settings: data.settings });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to save settings.' };
    }
  },

  updateBuilderDefaultCommissionAsync: async (builderId, percent) => {
    try {
      const data = await commissionRulesApi.updateBuilderDefault(builderId, percent);
      set({ builderCommissions: data.builder_commissions });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to save builder commission.' };
    }
  },

  updateProjectBuilderCommissionAsync: async (projectId, percent) => {
    try {
      const data = await commissionRulesApi.updateProjectOverride(projectId, percent);
      set({ projectOverrides: data.project_overrides });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to save project override.' };
    }
  },

  createRule: (input) => {
    const { rules, auditLogs } = get();
    const name = input.rule_name.trim();
    if (name.length < 2 || name.length > 200) {
      return { ok: false, error: 'Rule name must be between 2 and 200 characters.' };
    }
    const project = COMMISSION_PROJECTS_CATALOG.find((p) => p.id === input.project_id);
    if (!project) return { ok: false, error: 'Select a valid published project.' };
    if (
      input.commission_base_type === 'custom_flat_amount' &&
      (!input.custom_commission_base || input.custom_commission_base <= 0)
    ) {
      return { ok: false, error: 'Custom base amount must be greater than 0.' };
    }
    if (!input.effective_from) {
      return { ok: false, error: 'Effective from date is required.' };
    }
    if (input.effective_to && input.effective_to < input.effective_from) {
      return { ok: false, error: 'Effective to date cannot be earlier than Effective from.' };
    }

    const slabsWithIds: CommissionSlab[] = input.slabs.map((s, idx) => ({
      ...s,
      id: Date.now() + idx,
    }));
    const slabCheck = validateSlabs(slabsWithIds);
    if (slabCheck.errors.length > 0) {
      return { ok: false, error: slabCheck.errors[0], warnings: slabCheck.warnings };
    }

    const overlap = findOverlappingRule(rules, {
      project_id: input.project_id,
      partner_category: input.partner_category,
      effective_from: input.effective_from,
      effective_to: input.effective_to,
    });
    if (overlap) {
      return {
        ok: false,
        error: `Overlaps with active rule ${overlap.rule_code} (${overlap.rule_name}).`,
        overlappingRule: overlap,
      };
    }

    const nextId = rules.reduce((m, r) => Math.max(m, r.id), 0) + 1;
    const year = new Date().getFullYear();
    const rule_code = `CR-${year}-${String(nextId).padStart(3, '0')}`;
    const timestamp = nowIso();

    const newRule: CommissionRule = {
      id: nextId,
      rule_code,
      rule_name: name,
      project,
      partner_category: input.partner_category,
      commission_base_type: input.commission_base_type,
      custom_commission_base:
        input.commission_base_type === 'custom_flat_amount' ? input.custom_commission_base : null,
      evaluation_period: input.evaluation_period,
      slab_calculation_type: input.slab_calculation_type,
      effective_from: input.effective_from,
      effective_to: input.effective_to || null,
      is_active: true,
      notes: input.notes.trim(),
      slabs: slabsWithIds,
      active_bookings_count: 0,
      calculated_commissions: 0,
      total_commission_amount: 0,
      deactivated_by: null,
      deactivated_at: null,
      deactivation_reason: null,
      created_by: 'Super Admin',
      created_at: timestamp,
      updated_at: timestamp,
    };

    set({
      rules: [newRule, ...rules],
      auditLogs: [
        {
          id: `cal-${Date.now()}`,
          entity_type: 'commission_rule',
          entity_id: nextId,
          action: 'create',
          summary: `Created ${rule_code} (${name}, ${slabsWithIds.length} slabs)`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true, createdId: nextId, warnings: slabCheck.warnings };
  },

  updateRule: (ruleId, input) => {
    const { rules, auditLogs } = get();
    const target = rules.find((r) => r.id === ruleId);
    if (!target) return { ok: false, error: 'Commission rule not found.' };

    const name = input.rule_name.trim();
    if (name.length < 2 || name.length > 200) {
      return { ok: false, error: 'Rule name must be between 2 and 200 characters.' };
    }
    if (input.effective_to && input.effective_to < target.effective_from) {
      return { ok: false, error: 'Effective to date cannot be earlier than Effective from.' };
    }

    // Bug 3 Fix: Always validate effective-date overlap when updating effective_to
    if (target.is_active) {
      const overlap = findOverlappingRule(
        rules,
        {
          project_id: target.project.id,
          partner_category: target.partner_category,
          effective_from: target.effective_from,
          effective_to: input.effective_to || null,
        },
        ruleId,
      );
      if (overlap) {
        return {
          ok: false,
          error: `Updated effective dates overlap with active rule ${overlap.rule_code} (${overlap.rule_name}).`,
          overlappingRule: overlap,
        };
      }
    }

    let updatedSlabs = target.slabs;
    let warnings: string[] = [];
    if (input.slabs) {
      const today = new Date().toISOString().slice(0, 10);
      const slabsLocked = target.calculated_commissions > 0 && target.effective_from <= today;
      if (slabsLocked) {
        return {
          ok: false,
          error: 'Cannot edit slabs after bookings have been calculated. Clone this rule to create a new version.',
        };
      }
      const nextSlabs: CommissionSlab[] = input.slabs.map((s, idx) => ({
        ...s,
        id: s.id ?? Date.now() + idx,
      }));
      const slabCheck = validateSlabs(nextSlabs);
      if (slabCheck.errors.length > 0) {
        return { ok: false, error: slabCheck.errors[0], warnings: slabCheck.warnings };
      }
      updatedSlabs = nextSlabs;
      warnings = slabCheck.warnings;
    }

    const timestamp = nowIso();
    set({
      rules: rules.map((r) =>
        r.id === ruleId
          ? {
              ...r,
              rule_name: name,
              effective_to: input.effective_to || null,
              notes: input.notes.trim(),
              slabs: updatedSlabs,
              updated_at: timestamp,
            }
          : r,
      ),
      auditLogs: [
        {
          id: `cal-${Date.now()}`,
          entity_type: 'commission_rule',
          entity_id: ruleId,
          action: 'update',
          summary: `Updated ${target.rule_code} (${name})`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true, warnings };
  },

  toggleRuleStatus: (ruleId) => {
    const { rules, auditLogs } = get();
    const target = rules.find((r) => r.id === ruleId);
    if (!target) return { ok: false, error: 'Commission rule not found.' };

    const nextActive = !target.is_active;
    if (nextActive) {
      const overlap = findOverlappingRule(
        rules,
        {
          project_id: target.project.id,
          partner_category: target.partner_category,
          effective_from: target.effective_from,
          effective_to: target.effective_to,
        },
        ruleId,
      );
      if (overlap) {
        return {
          ok: false,
          error: `Cannot reactivate: overlaps with ${overlap.rule_code}.`,
          overlappingRule: overlap,
        };
      }
    }

    const timestamp = nowIso();
    set({
      rules: rules.map((r) =>
        r.id === ruleId
          ? {
              ...r,
              is_active: nextActive,
              deactivated_by: nextActive ? null : 'Super Admin',
              deactivated_at: nextActive ? null : timestamp,
              updated_at: timestamp,
            }
          : r,
      ),
      auditLogs: [
        {
          id: `cal-${Date.now()}`,
          entity_type: 'commission_rule',
          entity_id: ruleId,
          action: nextActive ? 'activate' : 'deactivate',
          summary: `${nextActive ? 'Reactivated' : 'Deactivated'} ${target.rule_code}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  deactivateRule: (ruleId, reason) => {
    const { rules, auditLogs } = get();
    const target = rules.find((r) => r.id === ruleId);
    if (!target) return { ok: false, error: 'Commission rule not found.' };

    const timestamp = nowIso();
    set({
      rules: rules.map((r) =>
        r.id === ruleId
          ? {
              ...r,
              is_active: false,
              deactivated_by: 'Super Admin',
              deactivated_at: timestamp,
              deactivation_reason: reason.trim() || 'Deactivated by Super Admin',
              updated_at: timestamp,
            }
          : r,
      ),
      auditLogs: [
        {
          id: `cal-${Date.now()}`,
          entity_type: 'commission_rule',
          entity_id: ruleId,
          action: 'deactivate',
          summary: `Deactivated ${target.rule_code}${reason.trim() ? `: ${reason.trim()}` : ''}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  cloneRule: (ruleId, input) => {
    const { rules, auditLogs } = get();
    const source = rules.find((r) => r.id === ruleId);
    if (!source) return { ok: false, error: 'Source rule not found.' };
    if (!input.rule_name.trim()) return { ok: false, error: 'Rule name is required.' };
    if (!input.effective_from) return { ok: false, error: 'Effective from date is required.' };
    if (input.effective_to && input.effective_to < input.effective_from) {
      return { ok: false, error: 'Effective to cannot be before Effective from.' };
    }

    const overlap = findOverlappingRule(rules, {
      project_id: source.project.id,
      partner_category: source.partner_category,
      effective_from: input.effective_from,
      effective_to: input.effective_to,
    });
    if (overlap) {
      return {
        ok: false,
        error: `Clone dates overlap with ${overlap.rule_code} (${overlap.rule_name}).`,
        overlappingRule: overlap,
      };
    }

    const nextId = rules.reduce((m, r) => Math.max(m, r.id), 0) + 1;
    const year = new Date().getFullYear();
    const rule_code = `CR-${year}-${String(nextId).padStart(3, '0')}`;
    const timestamp = nowIso();

    const cloned: CommissionRule = {
      ...source,
      id: nextId,
      rule_code,
      rule_name: input.rule_name.trim(),
      effective_from: input.effective_from,
      effective_to: input.effective_to || null,
      is_active: true,
      slabs: source.slabs.map((s, i) => ({ ...s, id: Date.now() + i })),
      active_bookings_count: 0,
      calculated_commissions: 0,
      total_commission_amount: 0,
      deactivated_by: null,
      deactivated_at: null,
      deactivation_reason: null,
      created_by: 'Super Admin',
      created_at: timestamp,
      updated_at: timestamp,
    };

    set({
      rules: [cloned, ...rules],
      auditLogs: [
        {
          id: `cal-${Date.now()}`,
          entity_type: 'commission_rule',
          entity_id: nextId,
          action: 'clone',
          summary: `Cloned ${source.rule_code} → ${rule_code}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true, createdId: nextId };
  },

  createCampaign: (input) => {
    const { campaigns, auditLogs } = get();
    if (input.name.trim().length < 2) return { ok: false, error: 'Campaign name is required.' };
    if (!input.start_date || !input.end_date || input.end_date <= input.start_date) {
      return { ok: false, error: 'End date must be after start date.' };
    }
    if (input.bonus_value <= 0) return { ok: false, error: 'Bonus value must be greater than 0.' };

    const warnings: string[] = [];
    if (input.applicability === 'once_per_partner' && input.min_units === 0) {
      warnings.push('No min units threshold set — this bonus will apply to every partner.');
    }

    const nextId = campaigns.reduce((m, c) => Math.max(m, c.id), 4) + 1;
    const year = new Date().getFullYear();
    const campaign_code = `CMP-${year}-${String(nextId).padStart(3, '0')}`;
    const timestamp = nowIso();

    const created: CampaignBonus = {
      id: nextId,
      campaign_code,
      name: input.name.trim(),
      description: input.description.trim(),
      start_date: input.start_date,
      end_date: input.end_date,
      project_id: input.project_id,
      partner_category: input.partner_category,
      property_type: input.property_type,
      min_units: Math.max(0, input.min_units),
      bonus_type: input.bonus_type,
      bonus_value: input.bonus_value,
      applicability: input.applicability,
      is_active: true,
      deactivation_reason: null,
      created_by: 'Super Admin',
      created_at: timestamp,
      updated_at: timestamp,
    };

    set({
      campaigns: [created, ...campaigns],
      auditLogs: [
        {
          id: `cal-${Date.now()}`,
          entity_type: 'campaign_bonus',
          entity_id: nextId,
          action: 'create',
          summary: `Created campaign ${campaign_code} (${created.name})`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true, createdId: nextId, warnings };
  },

  updateCampaign: (campaignId, input) => {
    const { campaigns, auditLogs } = get();
    const target = campaigns.find((c) => c.id === campaignId);
    if (!target) return { ok: false, error: 'Campaign not found.' };
    if (input.name.trim().length < 2) return { ok: false, error: 'Campaign name is required.' };
    if (!input.start_date || !input.end_date || input.end_date <= input.start_date) {
      return { ok: false, error: 'End date must be after start date.' };
    }
    if (input.bonus_value <= 0) return { ok: false, error: 'Bonus value must be greater than 0.' };

    const timestamp = nowIso();
    set({
      campaigns: campaigns.map((c) =>
        c.id === campaignId
          ? {
              ...c,
              ...input,
              name: input.name.trim(),
              description: input.description.trim(),
              min_units: Math.max(0, input.min_units),
              updated_at: timestamp,
            }
          : c,
      ),
      auditLogs: [
        {
          id: `cal-${Date.now()}`,
          entity_type: 'campaign_bonus',
          entity_id: campaignId,
          action: 'update',
          summary: `Updated campaign ${target.campaign_code} (${input.name.trim()})`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  deactivateCampaign: (campaignId, reason) => {
    const { campaigns, auditLogs } = get();
    const target = campaigns.find((c) => c.id === campaignId);
    if (!target) return { ok: false, error: 'Campaign not found.' };
    const timestamp = nowIso();
    set({
      campaigns: campaigns.map((c) =>
        c.id === campaignId
          ? { ...c, is_active: false, deactivation_reason: reason.trim() || 'Deactivated', updated_at: timestamp }
          : c,
      ),
      auditLogs: [
        {
          id: `cal-${Date.now()}`,
          entity_type: 'campaign_bonus',
          entity_id: campaignId,
          action: 'deactivate',
          summary: `Deactivated campaign ${target.campaign_code}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  updateProjectBuilderCommission: (projectId, percent) => {
    if (percent !== null && (percent < 0.1 || percent > 10)) {
      return { ok: false, error: 'Commission percent must be between 0.1% and 10%.' };
    }
    const { projectOverrides, auditLogs } = get();
    const target = projectOverrides.find((p) => p.project_id === projectId);
    if (!target) return { ok: false, error: 'Project not found.' };
    const timestamp = nowIso();
    set({
      projectOverrides: projectOverrides.map((p) =>
        p.project_id === projectId ? { ...p, builder_commission_percent: percent } : p,
      ),
      auditLogs: [
        {
          id: `cal-${Date.now()}`,
          entity_type: 'project',
          entity_id: projectId,
          action: 'update',
          summary: `Updated builder commission override for ${target.project_name} to ${percent === null ? 'builder default' : `${percent}%`}`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  updateBuilderDefaultCommission: (builderId, percent) => {
    if (percent < 0.1 || percent > 10) {
      return { ok: false, error: 'Default commission percent must be between 0.1% and 10%.' };
    }
    const { builderCommissions, auditLogs } = get();
    const target = builderCommissions.find((b) => b.builder_id === builderId);
    if (!target) return { ok: false, error: 'Builder not found.' };
    const timestamp = nowIso();
    set({
      builderCommissions: builderCommissions.map((b) =>
        b.builder_id === builderId ? { ...b, default_commission_percent: percent } : b,
      ),
      auditLogs: [
        {
          id: `cal-${Date.now()}`,
          entity_type: 'builder',
          entity_id: builderId,
          action: 'update',
          summary: `Updated default commission for ${target.builder_name} to ${percent}%`,
          actor: 'Super Admin',
          timestamp,
        },
        ...auditLogs,
      ],
    });
    return { ok: true };
  },

  updateSettings: (next) => {
    if (next.clawback_window_days < 0 || next.clawback_window_days > 365) {
      return { ok: false, error: 'Clawback window must be between 0 and 365 days.' };
    }
    const timestamp = nowIso();
    set((state) => ({
      settings: next,
      auditLogs: [
        {
          id: `cal-${Date.now()}`,
          entity_type: 'setting',
          entity_id: 'commission',
          action: 'update',
          summary: `Updated commission defaults (${next.default_evaluation_period}, ${next.default_slab_calc_type}, clawback ${next.clawback_window_days}d)`,
          actor: 'Super Admin',
          timestamp,
        },
        ...state.auditLogs,
      ],
    }));
    return { ok: true };
  },

  resetDemoData: () => {
    set({
      rules: INITIAL_COMMISSION_RULES,
      campaigns: INITIAL_CAMPAIGN_BONUSES,
      builderCommissions: INITIAL_BUILDER_COMMISSIONS,
      projectOverrides: INITIAL_PROJECT_COMMISSION_OVERRIDES,
      settings: INITIAL_COMMISSION_SETTINGS,
      auditLogs: INITIAL_COMMISSION_AUDIT_LOGS,
    });
  },
}));
