'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Calculator,
  Copy,
  Edit,
  Gift,
  Power,
  ScrollText,
} from 'lucide-react';
import { LoadingState } from '@/components/common/states';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { encodeRouteId } from '@/lib/url-id';
import {
  dateRangesOverlap,
  formatINR,
  formatISTDate,
  formatISTDateTime,
  getBaseTypeLabel,
  getRuleDisplayStatus,
} from '../data/mock-commission-rules-data';
import { useCommissionRulesStore } from '../stores/commission-rules-store';
import {
  CampaignTypeBadge,
  EvaluationPeriodBadge,
  PartnerCategoryScopeBadge,
  RuleStatusBadge,
  SlabCalcTypeBadge,
} from './commission-rule-badges';
import { CloneRuleModal, DeactivateRuleModal } from './commission-rule-modals';
import { CommissionSimulatorModal } from './commission-simulator-panel';

export interface CommissionRuleDetailPageProps {
  ruleId: number | null;
  viewOnly?: boolean;
}

export function CommissionRuleDetailPage({
  ruleId,
  viewOnly = false,
}: CommissionRuleDetailPageProps): React.JSX.Element {
  const rules = useCommissionRulesStore((s) => s.rules);
  const campaigns = useCommissionRulesStore((s) => s.campaigns);
  const builderCommissions = useCommissionRulesStore((s) => s.builderCommissions);
  const projectOverrides = useCommissionRulesStore((s) => s.projectOverrides);
  const auditLogs = useCommissionRulesStore((s) => s.auditLogs);
  const isLoading = useCommissionRulesStore((s) => s.isLoading);
  const loadCommissionRules = useCommissionRulesStore((s) => s.loadCommissionRules);
  const cloneRuleAsync = useCommissionRulesStore((s) => s.cloneRuleAsync);
  const deactivateRuleAsync = useCommissionRulesStore((s) => s.deactivateRuleAsync);
  const toggleRuleStatusAsync = useCommissionRulesStore((s) => s.toggleRuleStatusAsync);

  React.useEffect(() => {
    void loadCommissionRules(true);
  }, [loadCommissionRules]);

  const rule = React.useMemo(
    () => (ruleId !== null ? rules.find((r) => r.id === ruleId) ?? null : null),
    [rules, ruleId],
  );

  const [simOpen, setSimOpen] = React.useState(false);
  const [cloneOpen, setCloneOpen] = React.useState(false);
  const [deactivateOpen, setDeactivateOpen] = React.useState(false);
  const [notice, setNotice] = React.useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  if (!rule && isLoading) {
    return (
      <PageContainer>
        <LoadingState label="Loading commission rule..." />
      </PageContainer>
    );
  }

  if (!rule) {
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

  const applicableCampaigns = campaigns.filter((c) => {
    if (!c.is_active) return false;
    if (c.project_id !== null && c.project_id !== rule.project.id) return false;
    if (
      c.partner_category !== null &&
      rule.partner_category !== 'any' &&
      c.partner_category !== rule.partner_category
    ) {
      return false;
    }
    return dateRangesOverlap(c.start_date, c.end_date, rule.effective_from, rule.effective_to);
  });

  const builderConfig = builderCommissions.find((b) => b.builder_id === rule.project.builder_id);
  const projectOverride = projectOverrides.find((p) => p.project_id === rule.project.id);
  const effectiveBuilderPct =
    projectOverride?.builder_commission_percent ?? builderConfig?.default_commission_percent ?? 0;

  const logs = auditLogs.filter((l) => l.entity_type === 'commission_rule' && l.entity_id === rule.id);

  return (
    <PageContainer className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/super-admin/commission-rules">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Rules
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          <PartnerCategoryScopeBadge category={rule.partner_category} />
          <RuleStatusBadge status={getRuleDisplayStatus(rule)} />
        </div>
      </div>

      <PageHeader
        title={`${rule.rule_code} · ${rule.rule_name}`}
        description={`${rule.project.name} (${rule.project.city_name}) · ${rule.project.builder_name}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setSimOpen(true)}>
              <Calculator className="mr-1.5 h-4 w-4" /> Simulate
            </Button>
            {!viewOnly ? (
              <>
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/super-admin/commission-rules/${encodeRouteId(rule.id)}/edit`}>
                    <Edit className="mr-1.5 h-4 w-4" /> Edit
                  </Link>
                </Button>
                <Button variant="outline" size="sm" onClick={() => setCloneOpen(true)}>
                  <Copy className="mr-1.5 h-4 w-4" /> Clone
                </Button>
                {rule.is_active ? (
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setDeactivateOpen(true)}
                  >
                    <Power className="mr-1.5 h-4 w-4" /> Deactivate
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => {
                      void toggleRuleStatusAsync(rule.id).then((res) => {
                        setNotice(
                          res.ok
                            ? { type: 'ok', text: 'Rule reactivated.' }
                            : { type: 'error', text: res.error ?? 'Could not reactivate.' },
                        );
                      });
                    }}
                  >
                    <Power className="mr-1.5 h-4 w-4" /> Reactivate
                  </Button>
                )}
              </>
            ) : null}
          </div>
        }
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

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Active / Calculated Bookings</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
            {rule.calculated_commissions}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Total Partner Commission</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
            {formatINR(rule.total_commission_amount)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Effective Builder Commission %</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-primary">
            {effectiveBuilderPct.toFixed(2)}%
          </p>
          <p className="text-[11px] text-muted-foreground">
            {projectOverride?.builder_commission_percent !== null &&
            projectOverride?.builder_commission_percent !== undefined
              ? 'Project override active'
              : 'Inherited from builder default'}
          </p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5">
            <h3 className="mb-4 text-sm font-semibold text-foreground">Rule Configuration</h3>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Base Type</dt>
                <dd className="font-medium text-foreground">
                  {getBaseTypeLabel(rule.commission_base_type)}
                  {rule.commission_base_type === 'custom_flat_amount' && rule.custom_commission_base
                    ? ` (${formatINR(rule.custom_commission_base)})`
                    : ''}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Effective Window</dt>
                <dd className="font-medium text-foreground">
                  {formatISTDate(rule.effective_from)} → {formatISTDate(rule.effective_to)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Evaluation Period</dt>
                <dd className="mt-0.5">
                  <EvaluationPeriodBadge period={rule.evaluation_period} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Slab Calculation Type</dt>
                <dd className="mt-0.5">
                  <SlabCalcTypeBadge type={rule.slab_calculation_type} />
                </dd>
              </div>
              {rule.notes ? (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Notes</dt>
                  <dd className="text-foreground">{rule.notes}</dd>
                </div>
              ) : null}
            </dl>
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-foreground">
              Slabs &amp; Bonuses ({rule.slabs.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-2 font-medium">Units Range</th>
                    <th className="py-2 font-medium">Base Rate</th>
                    <th className="py-2 font-medium">Flat Bonus</th>
                    <th className="py-2 font-medium">Extra Rate %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {rule.slabs.map((slab) => (
                    <tr key={slab.id}>
                      <td className="py-2.5 font-medium text-foreground">
                        {slab.max_units === null
                          ? `${slab.min_units}+`
                          : `${slab.min_units}–${slab.max_units}`}
                      </td>
                      <td className="py-2.5 tabular-nums">{slab.rate_percent.toFixed(2)}%</td>
                      <td className="py-2.5 tabular-nums">{formatINR(slab.flat_bonus_amount)}</td>
                      <td className="py-2.5 tabular-nums">{slab.extra_rate_percent.toFixed(2)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Gift className="h-4 w-4 text-muted-foreground" />
                Applicable Campaigns ({applicableCampaigns.length})
              </h3>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/super-admin/campaign-bonuses">Manage Campaigns</Link>
              </Button>
            </div>
            {applicableCampaigns.length === 0 ? (
              <p className="text-xs text-muted-foreground">No campaigns apply to this rule.</p>
            ) : (
              <div className="space-y-2">
                {applicableCampaigns.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        {c.name} <span className="font-mono font-normal text-muted-foreground">({c.campaign_code})</span>
                      </p>
                      <p className="text-muted-foreground">
                        {c.bonus_type === 'flat' ? formatINR(c.bonus_value) : `${c.bonus_value}% extra`} ·{' '}
                        {c.applicability === 'once_per_partner'
                          ? `once/partner (min ${c.min_units} units)`
                          : 'per booking'}{' '}
                        · {formatISTDate(c.start_date)} → {formatISTDate(c.end_date)}
                      </p>
                    </div>
                    <CampaignTypeBadge type={c.bonus_type} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
              <ScrollText className="h-4 w-4 text-muted-foreground" />
              Audit Log
            </h3>
            {logs.length === 0 ? (
              <p className="text-xs text-muted-foreground">No audit entries recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {logs.map((l) => (
                  <div key={l.id} className="border-l-2 border-border pl-3 text-xs">
                    <p className="font-medium text-foreground">{l.summary}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {l.actor} · {formatISTDateTime(l.timestamp)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <CommissionSimulatorModal rule={rule} open={simOpen} onOpenChange={setSimOpen} />

      <CloneRuleModal
        rule={rule}
        open={cloneOpen}
        onOpenChange={setCloneOpen}
        onConfirm={async (input) => {
          const res = await cloneRuleAsync(rule.id, input);
          if (res.ok) setNotice({ type: 'ok', text: 'Rule cloned successfully.' });
          return res;
        }}
      />

      <DeactivateRuleModal
        rule={rule}
        open={deactivateOpen}
        onOpenChange={setDeactivateOpen}
        onConfirm={(reason) => {
          void deactivateRuleAsync(rule.id, reason).then((res) => {
            if (res.ok) setNotice({ type: 'ok', text: 'Rule deactivated.' });
            else setNotice({ type: 'error', text: res.error ?? 'Failed to deactivate rule.' });
          });
        }}
      />
    </PageContainer>
  );
}
