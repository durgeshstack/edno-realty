'use client';

import * as React from 'react';
import { Percent, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCommissionRulesStore } from '../stores/commission-rules-store';

interface ProjectBuilderCommissionCardProps {
  projectId: number;
  builderId: number;
}

export function ProjectBuilderCommissionCard({
  projectId,
  builderId,
}: ProjectBuilderCommissionCardProps): React.JSX.Element {
  const builderCommissions = useCommissionRulesStore((s) => s.builderCommissions);
  const projectOverrides = useCommissionRulesStore((s) => s.projectOverrides);
  const loadCommissionRules = useCommissionRulesStore((s) => s.loadCommissionRules);
  const updateProjectBuilderCommissionAsync = useCommissionRulesStore(
    (s) => s.updateProjectBuilderCommissionAsync,
  );

  React.useEffect(() => {
    void loadCommissionRules(true);
  }, [loadCommissionRules]);

  const builderCfg = builderCommissions.find((b) => b.builder_id === builderId);
  const override = projectOverrides.find((p) => p.project_id === projectId);

  const [draft, setDraft] = React.useState(
    override?.builder_commission_percent !== null && override?.builder_commission_percent !== undefined
      ? String(override.builder_commission_percent)
      : '',
  );
  const [message, setMessage] = React.useState<{ ok: boolean; text: string } | null>(null);

  if (!override) return <></>;

  const defaultPct = builderCfg?.default_commission_percent ?? 0;
  const effectivePct = override.builder_commission_percent ?? defaultPct;

  async function handleSave(): Promise<void> {
    const raw = draft.trim();
    const val = raw === '' ? null : Number(raw);
    const res = await updateProjectBuilderCommissionAsync(projectId, val);
    setMessage(
      res.ok
        ? {
            ok: true,
            text:
              val === null
                ? `Reset to builder default (${defaultPct.toFixed(2)}%).`
                : `Project override saved (${val.toFixed(2)}%).`,
          }
        : { ok: false, text: res.error ?? 'Invalid percentage.' },
    );
  }

  return (
    <Card className="p-5">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Percent className="h-4 w-4 text-muted-foreground" />
        Builder Commission %
      </h3>
      <div className="grid gap-3 text-sm sm:grid-cols-3">
        <div>
          <p className="text-xs text-muted-foreground">Builder Default</p>
          <p className="font-semibold tabular-nums text-foreground">{defaultPct.toFixed(2)}%</p>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`proj-comm-${projectId}`} className="text-xs text-muted-foreground">
            Project Override (%)
          </Label>
          <Input
            id={`proj-comm-${projectId}`}
            type="number"
            step="0.1"
            min={0.1}
            max={10}
            placeholder={String(defaultPct)}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="h-8 w-28 text-xs"
          />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Effective Rate</p>
          <p className="font-bold tabular-nums text-primary">{effectivePct.toFixed(2)}%</p>
        </div>
      </div>
      {message ? (
        <p className={message.ok ? 'mt-2 text-xs text-emerald-600' : 'mt-2 text-xs text-destructive'}>
          {message.text}
        </p>
      ) : null}
      <div className="mt-3 flex justify-end">
        <Button type="button" size="sm" variant="outline" onClick={handleSave}>
          <Save className="mr-1.5 h-3.5 w-3.5" /> Save Commission %
        </Button>
      </div>
    </Card>
  );
}
