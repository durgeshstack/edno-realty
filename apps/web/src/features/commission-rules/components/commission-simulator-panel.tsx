'use client';

import * as React from 'react';
import { Calculator } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  formatINR,
  getBaseTypeLabel,
  simulateCommissionRule,
} from '../data/mock-commission-rules-data';
import type { CommissionRule } from '../types';

type SimulatableRule = Pick<
  CommissionRule,
  | 'rule_name'
  | 'commission_base_type'
  | 'custom_commission_base'
  | 'evaluation_period'
  | 'slab_calculation_type'
  | 'slabs'
>;

interface CommissionSimulatorModalProps {
  rule: SimulatableRule | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommissionSimulatorModal({
  rule,
  open,
  onOpenChange,
}: CommissionSimulatorModalProps): React.JSX.Element {
  const [unitsCount, setUnitsCount] = React.useState('5');
  const [basePerUnit, setBasePerUnit] = React.useState('1000000');

  React.useEffect(() => {
    if (open && rule) {
      setUnitsCount('5');
      setBasePerUnit(
        rule.commission_base_type === 'custom_flat_amount' && rule.custom_commission_base
          ? String(rule.custom_commission_base)
          : '1000000',
      );
    }
  }, [open, rule]);

  const result = React.useMemo(() => {
    if (!rule) return null;
    return simulateCommissionRule(rule, Number(unitsCount) || 0, Number(basePerUnit) || 0);
  }, [rule, unitsCount, basePerUnit]);

  if (!rule || !result) return <></>;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-primary" />
            Test Calculation Simulator
          </DialogTitle>
          <DialogDescription>
            {rule.rule_name || 'Draft Rule'} · {getBaseTypeLabel(rule.commission_base_type)} ·{' '}
            {rule.evaluation_period} · {rule.slab_calculation_type === 'all_units' ? 'All Units' : 'Incremental'} (no side effects)
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sim-units">Number of Units</Label>
              <Input
                id="sim-units"
                type="number"
                min={0}
                max={500}
                value={unitsCount}
                onChange={(e) => setUnitsCount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sim-base">Base Amount per Unit (₹)</Label>
              <Input
                id="sim-base"
                type="number"
                min={0}
                disabled={rule.commission_base_type === 'custom_flat_amount'}
                value={basePerUnit}
                onChange={(e) => setBasePerUnit(e.target.value)}
              />
            </div>
          </div>

          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Total Base Value</span>
              <span className="font-semibold tabular-nums text-foreground">
                {formatINR(result.input.total_base_amount)}
              </span>
            </div>
            {result.calculation.slab_unlocked ? (
              <div className="mt-1 flex items-center justify-between">
                <span className="text-muted-foreground">Slab Unlocked</span>
                <span className="font-medium text-foreground">
                  {result.calculation.slab_unlocked.min_units}–
                  {result.calculation.slab_unlocked.max_units ?? '∞'} units @{' '}
                  {result.calculation.slab_unlocked.rate_percent}%
                </span>
              </div>
            ) : null}
          </div>

          {result.incremental_breakdown.length > 0 ? (
            <div className="space-y-1.5 rounded-lg border border-border p-3 text-xs">
              <p className="font-semibold text-foreground">Incremental Slab Breakdown</p>
              {result.incremental_breakdown.map((row) => (
                <div key={row.slab_label} className="flex items-center justify-between text-muted-foreground">
                  <span>
                    Slab {row.slab_label} ({row.units_in_slab} unit{row.units_in_slab > 1 ? 's' : ''} @ {row.rate_percent}%)
                  </span>
                  <span className="tabular-nums font-medium text-foreground">
                    {formatINR(row.commission + row.flat_bonus + row.extra_rate_bonus)}
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Base Commission</span>
              <span className="tabular-nums font-medium text-foreground">
                {formatINR(result.calculation.base_commission)}
              </span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Slab Flat Bonus</span>
              <span className="tabular-nums font-medium text-foreground">
                {formatINR(result.calculation.flat_bonus)}
              </span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Extra Rate Bonus</span>
              <span className="tabular-nums font-medium text-foreground">
                {formatINR(result.calculation.extra_rate_bonus)}
              </span>
            </div>
            {result.calculation.campaign_bonus_total > 0 ? (
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Campaign Bonuses</span>
                <span className="tabular-nums font-medium text-foreground">
                  {formatINR(result.calculation.campaign_bonus_total)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-border pt-2 font-bold text-foreground">
              <span>Total Commission Due</span>
              <span className="tabular-nums text-primary">
                {formatINR(result.calculation.total_commission)}
              </span>
            </div>
          </div>

          <div className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-3 text-xs">
            <p className="font-semibold text-foreground">Monthly Advance &amp; True-Up Simulation</p>
            <div className="flex justify-between text-muted-foreground">
              <span>Advance @ {result.monthly_advance_simulation.lowest_rate}% (lowest slab)</span>
              <span className="tabular-nums font-medium text-foreground">
                {formatINR(result.monthly_advance_simulation.total_advance)}
              </span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Base True-Up Delta</span>
              <span className="tabular-nums font-medium text-foreground">
                {result.true_up_simulation.base_delta >= 0 ? '+' : ''}
                {formatINR(result.true_up_simulation.base_delta)}
              </span>
            </div>
            <div className="flex justify-between border-t border-border/60 pt-1.5 text-muted-foreground">
              <span>
                Quarter-End True-Up ({result.true_up_simulation.action.replace('_', ' ')})
              </span>
              <span
                className={
                  result.true_up_simulation.delta < 0
                    ? 'tabular-nums font-semibold text-rose-600 dark:text-rose-400'
                    : result.true_up_simulation.delta > 0
                      ? 'tabular-nums font-semibold text-emerald-600 dark:text-emerald-400'
                      : 'tabular-nums font-semibold text-muted-foreground'
                }
              >
                {result.true_up_simulation.delta > 0 ? '+' : ''}
                {formatINR(result.true_up_simulation.delta)}
              </span>
            </div>
            {result.true_up_simulation.ledger_entries.length > 0 ? (
              <div className="mt-2 space-y-1 border-t border-border/60 pt-2">
                <p className="font-medium text-foreground">Separate Ledger Entries</p>
                {result.true_up_simulation.ledger_entries.map((entry) => (
                  <div
                    key={entry.idempotency_key}
                    className="flex justify-between text-[11px] text-muted-foreground"
                  >
                    <span className="font-mono">{entry.entry_type}</span>
                    <span className="tabular-nums font-medium text-foreground">
                      {entry.amount > 0 ? '+' : ''}
                      {formatINR(entry.amount)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-[11px] text-muted-foreground">
                Zero delta — no ledger entry created.
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
