'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Save } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { COMMISSION_BASE_TYPE_OPTIONS } from '../data/mock-commission-rules-data';
import { useCommissionRulesStore } from '../stores/commission-rules-store';
import type {
  CommissionBaseType,
  EvaluationPeriod,
  SlabCalculationType,
} from '../types';

const BASE_TYPE_OPTIONS: DropdownOption<CommissionBaseType>[] = COMMISSION_BASE_TYPE_OPTIONS.map(
  (o) => ({ value: o.value, label: o.label }),
);

const PERIOD_OPTIONS: DropdownOption<EvaluationPeriod>[] = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly (Advance + True-Up)' },
];

const CALC_OPTIONS: DropdownOption<SlabCalculationType>[] = [
  { value: 'all_units', label: 'All Units (Highest Slab Applies)' },
  { value: 'incremental', label: 'Incremental (Per Slab)' },
];

export function CommissionSettingsPage(): React.JSX.Element {
  const settings = useCommissionRulesStore((s) => s.settings);
  const builderCommissions = useCommissionRulesStore((s) => s.builderCommissions);
  const projectOverrides = useCommissionRulesStore((s) => s.projectOverrides);
  const loadCommissionRules = useCommissionRulesStore((s) => s.loadCommissionRules);
  const updateSettingsAsync = useCommissionRulesStore((s) => s.updateSettingsAsync);
  const updateBuilderDefaultCommissionAsync = useCommissionRulesStore(
    (s) => s.updateBuilderDefaultCommissionAsync,
  );
  const updateProjectBuilderCommissionAsync = useCommissionRulesStore(
    (s) => s.updateProjectBuilderCommissionAsync,
  );

  React.useEffect(() => {
    void loadCommissionRules(true);
  }, [loadCommissionRules]);

  const [evalPeriod, setEvalPeriod] = React.useState(settings.default_evaluation_period);
  const [baseType, setBaseType] = React.useState(settings.default_base_type);
  const [calcType, setCalcType] = React.useState(settings.default_slab_calc_type);
  const [autoCalc, setAutoCalc] = React.useState(settings.auto_calculate_on_confirm);
  const [clawbackDays, setClawbackDays] = React.useState(String(settings.clawback_window_days));

  const [builderDrafts, setBuilderDrafts] = React.useState<Record<number, string>>(() =>
    Object.fromEntries(
      builderCommissions.map((b) => [b.builder_id, String(b.default_commission_percent)]),
    ),
  );
  const [projectDrafts, setProjectDrafts] = React.useState<Record<number, string>>(() =>
    Object.fromEntries(
      projectOverrides.map((p) => [
        p.project_id,
        p.builder_commission_percent !== null ? String(p.builder_commission_percent) : '',
      ]),
    ),
  );
  const [notice, setNotice] = React.useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  async function handleSaveDefaults(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const res = await updateSettingsAsync({
      default_evaluation_period: evalPeriod,
      default_base_type: baseType,
      default_slab_calc_type: calcType,
      auto_calculate_on_confirm: autoCalc,
      clawback_window_days: Number(clawbackDays),
    });
    setNotice(
      res.ok
        ? { type: 'ok', text: 'Commission defaults saved.' }
        : { type: 'error', text: res.error ?? 'Failed to save defaults.' },
    );
  }

  return (
    <PageContainer className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/super-admin/commission-rules">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Commission Rules
          </Link>
        </Button>
      </div>

      <PageHeader
        title="Commission Settings & Builder Rates"
        description="Manage global default commission settings, builder default percentages, and project-level overrides (0.1–10%)."
      />

      {notice ? (
        <div
          className={
            notice.type === 'ok'
              ? 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400'
              : 'rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'
          }
        >
          {notice.text}
        </div>
      ) : null}

      <Card className="p-5">
        <h3 className="mb-4 text-sm font-semibold text-foreground">Global Defaults</h3>
        <form onSubmit={handleSaveDefaults} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Default Evaluation Period</Label>
              <StaticDropdown<EvaluationPeriod>
                options={PERIOD_OPTIONS}
                value={evalPeriod}
                onChange={(v) => setEvalPeriod((v as EvaluationPeriod) ?? 'monthly')}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Default Base Type</Label>
              <StaticDropdown<CommissionBaseType>
                options={BASE_TYPE_OPTIONS}
                value={baseType}
                onChange={(v) => setBaseType((v as CommissionBaseType) ?? 'agreement_value')}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Default Slab Calculation Type</Label>
              <StaticDropdown<SlabCalculationType>
                options={CALC_OPTIONS}
                value={calcType}
                onChange={(v) => setCalcType((v as SlabCalculationType) ?? 'all_units')}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="clawback-days">Clawback Window (Days)</Label>
              <Input
                id="clawback-days"
                type="number"
                min={0}
                max={365}
                value={clawbackDays}
                onChange={(e) => setClawbackDays(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border bg-muted/20 p-3">
            <div>
              <p className="text-sm font-medium text-foreground">Auto-calculate on Booking Confirm</p>
              <p className="text-xs text-muted-foreground">
                Automatically calculate commission snapshot when CRM verifies a booking (#11).
              </p>
            </div>
            <Switch checked={autoCalc} onCheckedChange={setAutoCalc} />
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="sm">
              <Save className="mr-1.5 h-4 w-4" /> Save Defaults
            </Button>
          </div>
        </form>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-3 text-sm font-semibold text-foreground">Builder Default Commission %</h3>
          <div className="divide-y divide-border">
            {builderCommissions.map((b) => (
              <div key={b.builder_id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-medium text-foreground">{b.builder_name}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">{b.builder_code}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    step="0.1"
                    min={0.1}
                    max={10}
                    aria-label={`${b.builder_name} default commission`}
                    value={builderDrafts[b.builder_id] ?? String(b.default_commission_percent)}
                    onChange={(e) =>
                      setBuilderDrafts((p) => ({ ...p, [b.builder_id]: e.target.value }))
                    }
                    className="h-8 w-20 text-xs"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const val = Number(builderDrafts[b.builder_id]);
                      void updateBuilderDefaultCommissionAsync(b.builder_id, val).then((res) => {
                        setNotice(
                          res.ok
                            ? { type: 'ok', text: `Saved ${b.builder_name} default: ${val}%.` }
                            : { type: 'error', text: res.error ?? 'Invalid value.' },
                        );
                      });
                    }}
                  >
                    Save
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="mb-3 text-sm font-semibold text-foreground">Project-Level Override %</h3>
          <div className="divide-y divide-border">
            {projectOverrides.map((p) => {
              const builderDef =
                builderCommissions.find((b) => b.builder_id === p.builder_id)
                  ?.default_commission_percent ?? 0;
              const effective = p.builder_commission_percent ?? builderDef;
              return (
                <div key={p.project_id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-medium text-foreground">{p.project_name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      Effective: <strong>{effective.toFixed(2)}%</strong> (default {builderDef.toFixed(2)}%)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      step="0.1"
                      min={0.1}
                      max={10}
                      placeholder={String(builderDef)}
                      aria-label={`${p.project_name} override commission`}
                      value={projectDrafts[p.project_id] ?? ''}
                      onChange={(e) =>
                        setProjectDrafts((prev) => ({ ...prev, [p.project_id]: e.target.value }))
                      }
                      className="h-8 w-20 text-xs"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const raw = (projectDrafts[p.project_id] ?? '').trim();
                        const val = raw === '' ? null : Number(raw);
                        void updateProjectBuilderCommissionAsync(p.project_id, val).then((res) => {
                          setNotice(
                            res.ok
                              ? {
                                  type: 'ok',
                                  text:
                                    val === null
                                      ? `${p.project_name} reset to builder default.`
                                      : `Saved ${p.project_name} override: ${val}%.`,
                                }
                              : { type: 'error', text: res.error ?? 'Invalid value.' },
                          );
                        });
                      }}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </PageContainer>
  );
}
