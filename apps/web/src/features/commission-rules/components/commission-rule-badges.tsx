'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import type {
  CampaignBonusType,
  CommissionRuleStatus,
  EvaluationPeriod,
  PartnerCategoryScope,
  SlabCalculationType,
} from '../types';

export function RuleStatusBadge({ status }: { status: CommissionRuleStatus }): React.JSX.Element {
  const styles: Record<CommissionRuleStatus, string> = {
    active: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    inactive: 'border-slate-500/20 bg-slate-500/10 text-slate-700 dark:text-slate-400',
    expired: 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  };
  const labels: Record<CommissionRuleStatus, string> = {
    active: 'Active',
    inactive: 'Inactive',
    expired: 'Expired',
  };
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium', styles[status])}>
      {labels[status]}
    </span>
  );
}

export function PartnerCategoryScopeBadge({
  category,
}: {
  category: PartnerCategoryScope;
}): React.JSX.Element {
  const styles: Record<PartnerCategoryScope, string> = {
    professional: 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400',
    individual: 'border-violet-500/20 bg-violet-500/10 text-violet-700 dark:text-violet-400',
    any: 'border-slate-500/20 bg-slate-500/10 text-slate-700 dark:text-slate-300',
  };
  return (
    <span className={cn('inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize', styles[category])}>
      {category}
    </span>
  );
}

export function EvaluationPeriodBadge({
  period,
}: {
  period: EvaluationPeriod;
}): React.JSX.Element {
  return (
    <span className="inline-flex items-center rounded-md border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-medium capitalize text-foreground">
      {period}
    </span>
  );
}

export function SlabCalcTypeBadge({ type }: { type: SlabCalculationType }): React.JSX.Element {
  return (
    <span className="inline-flex items-center rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
      {type === 'all_units' ? 'All Units' : 'Incremental'}
    </span>
  );
}

export function CampaignTypeBadge({ type }: { type: CampaignBonusType }): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium',
        type === 'flat'
          ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
          : 'border-indigo-500/20 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',
      )}
    >
      {type === 'flat' ? 'Flat ₹' : 'Extra %'}
    </span>
  );
}
