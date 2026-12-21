'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { LoadingState } from '@/components/common/states';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { encodeRouteId } from '@/lib/url-id';
import { cn } from '@/lib/utils';
import { useProjectsStore } from '@/features/projects/stores/projects-store';
import {
  COMMISSION_BASE_TYPE_OPTIONS,
  validateSlabs,
} from '../data/mock-commission-rules-data';
import { useCommissionRulesStore } from '../stores/commission-rules-store';
import type {
  CommissionBaseType,
  CommissionSlab,
  EvaluationPeriod,
  PartnerCategoryScope,
  SlabCalculationType,
} from '../types';
import { CommissionSimulatorModal } from './commission-simulator-panel';

interface DraftSlab {
  id?: number;
  min_units: number;
  max_units: number | null;
  rate_percent: number;
  flat_bonus_amount: number;
  extra_rate_percent: number;
}

const BASE_TYPE_OPTIONS: DropdownOption<CommissionBaseType>[] = COMMISSION_BASE_TYPE_OPTIONS.map(
  (o) => ({ value: o.value, label: `${o.label} — ${o.description}` }),
);

export interface CommissionRuleEditorPageProps {
  ruleId?: number | null;
}

export function CommissionRuleEditorPage({
  ruleId = null,
}: CommissionRuleEditorPageProps): React.JSX.Element {
  const router = useRouter();
  const rules = useCommissionRulesStore((s) => s.rules);
  const settings = useCommissionRulesStore((s) => s.settings);
  const isLoading = useCommissionRulesStore((s) => s.isLoading);
  const loadCommissionRules = useCommissionRulesStore((s) => s.loadCommissionRules);
  const createRuleAsync = useCommissionRulesStore((s) => s.createRuleAsync);
  const updateRuleAsync = useCommissionRulesStore((s) => s.updateRuleAsync);
  const projects = useProjectsStore((s) => s.projects);
  const loadProjects = useProjectsStore((s) => s.loadProjects);

  React.useEffect(() => {
    void loadCommissionRules(true);
    void loadProjects(true);
  }, [loadCommissionRules, loadProjects]);

  const projectOptions = React.useMemo<DropdownOption<number>[]>(() => {
    const map = new Map<number, string>();
    for (const p of projects) {
      if (p.status === 'published' || (ruleId !== null && p.id)) {
        map.set(p.id, `${p.name} (${p.city.name})`);
      }
    }
    for (const r of rules) {
      if (!map.has(r.project.id)) {
        map.set(r.project.id, `${r.project.name} (${r.project.city_name})`);
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ value: id, label }));
  }, [projects, rules, ruleId]);

  const isEdit = ruleId !== null;
  const existing = React.useMemo(
    () => (ruleId !== null ? rules.find((r) => r.id === ruleId) ?? null : null),
    [rules, ruleId],
  );

  const today = new Date().toISOString().slice(0, 10);
  const slabsLocked = Boolean(
    existing && existing.calculated_commissions > 0 && existing.effective_from <= today,
  );

  const [ruleName, setRuleName] = React.useState(existing?.rule_name ?? '');
  const [projectId, setProjectId] = React.useState<number | undefined>(
    existing?.project.id,
  );

  React.useEffect(() => {
    if (projectId === undefined && projectOptions.length > 0 && !isEdit) {
      setProjectId(projectOptions[0]!.value);
    }
  }, [projectId, projectOptions, isEdit]);
  const [partnerCategory, setPartnerCategory] = React.useState<PartnerCategoryScope>(
    existing?.partner_category ?? 'professional',
  );
  const [baseType, setBaseType] = React.useState<CommissionBaseType>(
    existing?.commission_base_type ?? settings.default_base_type,
  );
  const [customBase, setCustomBase] = React.useState<string>(
    existing?.custom_commission_base ? String(existing.custom_commission_base) : '',
  );
  const [evalPeriod, setEvalPeriod] = React.useState<EvaluationPeriod>(
    existing?.evaluation_period ?? settings.default_evaluation_period,
  );
  const [calcType, setCalcType] = React.useState<SlabCalculationType>(
    existing?.slab_calculation_type ?? settings.default_slab_calc_type,
  );
  const [effectiveFrom, setEffectiveFrom] = React.useState(
    existing?.effective_from ?? '2027-01-01',
  );
  const [effectiveTo, setEffectiveTo] = React.useState(existing?.effective_to ?? '');
  const [notes, setNotes] = React.useState(existing?.notes ?? '');
  const [slabs, setSlabs] = React.useState<DraftSlab[]>(
    existing
      ? existing.slabs.map((s) => ({ ...s }))
      : [
          { min_units: 1, max_units: 5, rate_percent: 1.0, flat_bonus_amount: 0, extra_rate_percent: 0 },
          { min_units: 6, max_units: null, rate_percent: 1.5, flat_bonus_amount: 10000, extra_rate_percent: 0 },
        ],
  );
  const [error, setError] = React.useState<string | null>(null);
  const [simOpen, setSimOpen] = React.useState(false);

  const slabValidation = React.useMemo(
    () => validateSlabs(slabs.map((s, i) => ({ ...s, id: s.id ?? i }))),
    [slabs],
  );

  if (isEdit && !existing && isLoading) {
    return (
      <PageContainer>
        <LoadingState label="Loading commission rule..." />
      </PageContainer>
    );
  }

  if (isEdit && !existing) {
    return (
      <PageContainer>
        <Card className="p-8 text-center">
          <h2 className="text-lg font-semibold text-foreground">Commission Rule Not Found</h2>
          <Button className="mt-4" variant="outline" asChild>
            <Link href="/super-admin/commission-rules">Back to Rules</Link>
          </Button>
        </Card>
      </PageContainer>
    );
  }

  function addSlab(): void {
    const last = slabs[slabs.length - 1];
    const nextMin = last && last.max_units !== null ? last.max_units + 1 : (last?.min_units ?? 0) + 1;
    setSlabs((prev) => [
      ...prev,
      {
        min_units: nextMin,
        max_units: null,
        rate_percent: last ? Math.min(10, Number((last.rate_percent + 0.25).toFixed(2))) : 1.0,
        flat_bonus_amount: 0,
        extra_rate_percent: 0,
      },
    ]);
  }

  function updateSlab(index: number, patch: Partial<DraftSlab>): void {
    setSlabs((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }

  function removeSlab(index: number): void {
    setSlabs((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSave(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);

    if (isEdit && existing) {
      const res = await updateRuleAsync(existing.id, {
        rule_name: ruleName,
        effective_to: effectiveTo || null,
        notes,
      });
      if (!res.ok) {
        setError(res.error ?? 'Failed to update rule.');
        return;
      }
      router.push(`/super-admin/commission-rules/${encodeRouteId(existing.id)}`);
      return;
    }

    if (!projectId) {
      setError('Please select a project.');
      return;
    }
    const res = await createRuleAsync({
      rule_name: ruleName,
      project_id: projectId,
      partner_category: partnerCategory,
      commission_base_type: baseType,
      custom_commission_base:
        baseType === 'custom_flat_amount' ? Number(customBase) || null : null,
      evaluation_period: evalPeriod,
      slab_calculation_type: calcType,
      effective_from: effectiveFrom,
      effective_to: effectiveTo || null,
      notes,
      slabs: slabs.map(({ id: _id, ...rest }) => rest),
    });
    if (!res.ok) {
      setError(res.error ?? 'Failed to create rule.');
      return;
    }
    if (res.createdId) {
      router.push(`/super-admin/commission-rules/${encodeRouteId(res.createdId)}`);
    }
  }

  return (
    <PageContainer className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/super-admin/commission-rules">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Commission Rules
          </Link>
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setSimOpen(true)}>
          <Calculator className="mr-1.5 h-4 w-4" /> Test Calculation
        </Button>
      </div>

      <PageHeader
        title={isEdit ? `Edit ${existing?.rule_code}` : 'Create Commission Rule'}
        description={
          isEdit
            ? 'Structural fields are locked after creation. Clone the rule to change base, period, or applied slabs.'
            : 'Configure project commission base, evaluation period, calculation mode, and slab bonuses.'
        }
      />

      <form onSubmit={handleSave} className="space-y-6">
        {error ? (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <Card className="space-y-4 p-5">
          <h3 className="text-sm font-semibold text-foreground">Basic Info</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="rule-name">Rule Name *</Label>
              <Input
                id="rule-name"
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                placeholder="Green Valley — Professional (Q1 2027)"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label className="flex items-center gap-1">
                Project * {isEdit ? <Lock className="h-3 w-3 text-muted-foreground" /> : null}
              </Label>
              <StaticDropdown<number>
                options={projectOptions}
                value={projectId}
                disabled={isEdit}
                onChange={(v) => setProjectId(typeof v === 'number' ? v : undefined)}
                placeholder="Select project..."
              />
            </div>

            <div className="space-y-1.5">
              <Label className="flex items-center gap-1">
                Partner Category * {isEdit ? <Lock className="h-3 w-3 text-muted-foreground" /> : null}
              </Label>
              <div className="grid grid-cols-3 gap-2">
                {(['professional', 'individual', 'any'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    disabled={isEdit}
                    onClick={() => setPartnerCategory(cat)}
                    className={cn(
                      'rounded-lg border px-2 py-2 text-xs font-medium capitalize transition-colors disabled:opacity-60',
                      partnerCategory === cat
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted',
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Card>

        <Card className="space-y-4 p-5">
          <h3 className="text-sm font-semibold text-foreground">Commission Base &amp; Calculation Mode</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="flex items-center gap-1">
                Base Type * {isEdit ? <Lock className="h-3 w-3 text-muted-foreground" /> : null}
              </Label>
              <StaticDropdown<CommissionBaseType>
                options={BASE_TYPE_OPTIONS}
                value={baseType}
                disabled={isEdit}
                onChange={(v) => setBaseType((v as CommissionBaseType) ?? 'agreement_value')}
              />
            </div>

            {baseType === 'custom_flat_amount' ? (
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="custom-base-amount">Custom Base Amount (₹) *</Label>
                <Input
                  id="custom-base-amount"
                  type="number"
                  min={1}
                  disabled={isEdit}
                  value={customBase}
                  onChange={(e) => setCustomBase(e.target.value)}
                  placeholder="e.g., 5000000"
                  required
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label className="flex items-center gap-1">
                Evaluation Period * {isEdit ? <Lock className="h-3 w-3 text-muted-foreground" /> : null}
              </Label>
              <div className="grid grid-cols-2 gap-2">
                {(['monthly', 'quarterly'] as const).map((period) => (
                  <button
                    key={period}
                    type="button"
                    disabled={isEdit}
                    onClick={() => setEvalPeriod(period)}
                    className={cn(
                      'rounded-lg border px-3 py-2 text-xs font-medium capitalize transition-colors disabled:opacity-60',
                      evalPeriod === period
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted',
                    )}
                  >
                    {period}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="flex items-center gap-1">
                Slab Calculation * {isEdit ? <Lock className="h-3 w-3 text-muted-foreground" /> : null}
              </Label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'all_units', label: 'All Units' },
                    { id: 'incremental', label: 'Incremental' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    disabled={isEdit}
                    onClick={() => setCalcType(mode.id)}
                    className={cn(
                      'rounded-lg border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-60',
                      calcType === mode.id
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted',
                    )}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eff-from" className="flex items-center gap-1">
                Effective From * {isEdit ? <Lock className="h-3 w-3 text-muted-foreground" /> : null}
              </Label>
              <Input
                id="eff-from"
                type="date"
                disabled={isEdit}
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eff-to">Effective To (Optional)</Label>
              <Input
                id="eff-to"
                type="date"
                value={effectiveTo}
                onChange={(e) => setEffectiveTo(e.target.value)}
              />
            </div>
          </div>
        </Card>

        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Commission Slabs &amp; Bonuses</h3>
              <p className="text-xs text-muted-foreground">
                Rates must be 0.1–10%. Flat bonus &amp; extra rate bonus are paid per slab unlocked.
              </p>
            </div>
            {!slabsLocked ? (
              <Button type="button" variant="outline" size="sm" onClick={addSlab}>
                <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Slab
              </Button>
            ) : null}
          </div>

          {slabsLocked ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Slabs are locked because {existing?.calculated_commissions} booking(s) have already been calculated using this rule. Clone the rule to modify rates.
              </span>
            </div>
          ) : null}

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 pr-2 font-medium">Min Units</th>
                  <th className="py-2 pr-2 font-medium">Max Units (blank = ∞)</th>
                  <th className="py-2 pr-2 font-medium">Rate (%)</th>
                  <th className="py-2 pr-2 font-medium">Flat Bonus (₹)</th>
                  <th className="py-2 pr-2 font-medium">Extra Rate (%)</th>
                  <th className="py-2 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {slabs.map((slab, idx) => (
                  <tr key={idx}>
                    <td className="py-2 pr-2">
                      <Input
                        type="number"
                        min={1}
                        disabled={slabsLocked}
                        value={slab.min_units}
                        onChange={(e) => updateSlab(idx, { min_units: Number(e.target.value) })}
                        className="h-8 w-20 text-xs"
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <Input
                        type="number"
                        min={1}
                        disabled={slabsLocked}
                        placeholder="∞"
                        value={slab.max_units ?? ''}
                        onChange={(e) =>
                          updateSlab(idx, {
                            max_units: e.target.value === '' ? null : Number(e.target.value),
                          })
                        }
                        className="h-8 w-24 text-xs"
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <Input
                        type="number"
                        step="0.05"
                        min={0.1}
                        max={10}
                        disabled={slabsLocked}
                        value={slab.rate_percent}
                        onChange={(e) => updateSlab(idx, { rate_percent: Number(e.target.value) })}
                        className="h-8 w-24 text-xs"
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <Input
                        type="number"
                        min={0}
                        disabled={slabsLocked}
                        value={slab.flat_bonus_amount}
                        onChange={(e) =>
                          updateSlab(idx, { flat_bonus_amount: Number(e.target.value) })
                        }
                        className="h-8 w-28 text-xs"
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <Input
                        type="number"
                        step="0.05"
                        min={0}
                        disabled={slabsLocked}
                        value={slab.extra_rate_percent}
                        onChange={(e) =>
                          updateSlab(idx, { extra_rate_percent: Number(e.target.value) })
                        }
                        className="h-8 w-24 text-xs"
                      />
                    </td>
                    <td className="py-2 text-right">
                      {!slabsLocked && slabs.length > 1 ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive"
                          onClick={() => removeSlab(idx)}
                          aria-label={`Remove slab ${idx + 1}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {slabValidation.errors.length > 0 ? (
            <div className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              {slabValidation.errors.map((err) => (
                <p key={err}>• {err}</p>
              ))}
            </div>
          ) : null}

          {slabValidation.warnings.length > 0 ? (
            <div className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
              {slabValidation.warnings.map((w) => (
                <p key={w}>⚠ {w}</p>
              ))}
            </div>
          ) : null}
        </Card>

        <Card className="space-y-2 p-5">
          <Label htmlFor="rule-notes">Notes</Label>
          <textarea
            id="rule-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional context for Accountant / audit..."
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </Card>

        <div className="flex items-center justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => setSimOpen(true)}>
            <Calculator className="mr-1.5 h-4 w-4" /> Test Calculation
          </Button>
          <Button type="button" variant="outline" asChild>
            <Link href="/super-admin/commission-rules">Cancel</Link>
          </Button>
          <Button type="submit" disabled={!slabsLocked && slabValidation.errors.length > 0}>
            {isEdit ? 'Save Changes' : 'Save Rule'}
          </Button>
        </div>
      </form>

      <CommissionSimulatorModal
        rule={{
          rule_name: ruleName || 'Draft Rule',
          commission_base_type: baseType,
          custom_commission_base: Number(customBase) || null,
          evaluation_period: evalPeriod,
          slab_calculation_type: calcType,
          slabs: slabs.map((s, i) => ({ ...s, id: s.id ?? i })) as CommissionSlab[],
        }}
        open={simOpen}
        onOpenChange={setSimOpen}
      />
    </PageContainer>
  );
}
