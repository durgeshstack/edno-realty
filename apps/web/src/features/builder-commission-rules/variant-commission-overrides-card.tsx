'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { feedbackModal } from '@/components/common/feedback-modal';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiClient, ApiClientError } from '@/lib/api-client';

interface VariantCommissionRow {
  id: number;
  variant_name: string;
  unit_type: string | null;
  total_units: number;
  available_units: number;
  builder_commission_percent: number | null;
  builder_commission_flat_amount: number | null;
  builder_effective_source: string;
  builder_effective_percent: number | null;
  partner_commission_percent: number | null;
  partner_commission_flat_amount: number | null;
  partner_effective_source: string;
  partner_effective_percent: number | null;
}

export function VariantCommissionOverridesCard({
  projectId,
  mode,
  readOnly,
}: {
  projectId: number;
  mode: 'builder' | 'partner';
  readOnly: boolean;
}) {
  const qc = useQueryClient();
  const [drafts, setDrafts] = React.useState<Record<number, { pct: string; flat: string }>>({});
  const [savingId, setSavingId] = React.useState<number | null>(null);

  const query = useQuery({
    queryKey: ['project-configurations', projectId],
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccessResponse<VariantCommissionRow[]>>(
          `/project-configurations/projects/${projectId}`,
        )
      ).data,
  });

  React.useEffect(() => {
    if (!query.data) return;
    const next: Record<number, { pct: string; flat: string }> = {};
    for (const v of query.data) {
      const pct = mode === 'builder' ? v.builder_commission_percent : v.partner_commission_percent;
      const flat =
        mode === 'builder' ? v.builder_commission_flat_amount : v.partner_commission_flat_amount;
      next[v.id] = {
        pct: pct !== null ? String(pct) : '',
        flat: flat !== null ? String(flat) : '',
      };
    }
    setDrafts(next);
  }, [query.data, mode]);

  const handleSave = async (v: VariantCommissionRow) => {
    const d = drafts[v.id] ?? { pct: '', flat: '' };
    const percent = d.pct.trim() === '' ? null : Number(d.pct);
    const flat_amount = d.flat.trim() === '' ? null : Number(d.flat);

    if (percent !== null && (!Number.isFinite(percent) || percent < 0 || percent > 100)) {
      feedbackModal.error({ title: 'Invalid %', description: 'Enter a value between 0 and 100.' });
      return;
    }
    if (flat_amount !== null && (!Number.isFinite(flat_amount) || flat_amount < 0)) {
      feedbackModal.error({ title: 'Invalid Flat ₹', description: 'Enter 0 or greater.' });
      return;
    }

    setSavingId(v.id);
    try {
      const endpoint =
        mode === 'builder'
          ? `/project-configurations/projects/${projectId}/${v.id}/builder-commission`
          : `/project-configurations/projects/${projectId}/${v.id}/partner-commission`;
      await apiClient.put(endpoint, { percent, flat_amount });
      await qc.invalidateQueries({ queryKey: ['project-configurations', projectId] });
      await qc.invalidateQueries({ queryKey: [mode === 'builder' ? 'bcr' : 'pcr'] });
      feedbackModal.success({
        title: `Variant "${v.variant_name}" Updated`,
        description: 'Commission override saved for future bookings.',
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Save Failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to save override.',
      });
    } finally {
      setSavingId(null);
    }
  };

  const rows = query.data ?? [];
  if (rows.length === 0) return null;

  return (
    <Card className="overflow-hidden border-border bg-card shadow-card">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold">
          Variant-Wise Overrides ({rows.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-[11px] font-bold uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Variant</th>
                <th className="px-4 py-2.5">Units</th>
                <th className="px-4 py-2.5">Effective Rate</th>
                <th className="px-4 py-2.5">Override %</th>
                <th className="px-4 py-2.5">Flat ₹</th>
                {!readOnly ? <th className="px-4 py-2.5 text-right">Action</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((v) => {
                const draft = drafts[v.id] ?? { pct: '', flat: '' };
                const effSource =
                  mode === 'builder' ? v.builder_effective_source : v.partner_effective_source;
                const effPct =
                  mode === 'builder' ? v.builder_effective_percent : v.partner_effective_percent;
                const effFlat =
                  mode === 'builder'
                    ? v.builder_commission_flat_amount
                    : v.partner_commission_flat_amount;
                return (
                  <tr key={v.id} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-foreground">{v.variant_name}</p>
                      {v.unit_type ? (
                        <p className="text-[10px] text-muted-foreground">{v.unit_type}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      {v.available_units}/{v.total_units}
                    </td>
                    <td className="px-4 py-2.5">
                      {effSource === 'variant_flat_override' && effFlat !== null ? (
                        <span className="rounded-full bg-purple-500/15 px-2 py-0.5 text-[10px] font-semibold text-purple-600 dark:text-purple-400">
                          ₹{effFlat.toLocaleString('en-IN')} (Flat)
                        </span>
                      ) : effSource === 'variant_percent_override' && effPct !== null ? (
                        <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                          {effPct}% (Custom)
                        </span>
                      ) : (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {effPct !== null ? `${effPct}%` : 'Unset'} (Default)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        disabled={readOnly}
                        placeholder="Default"
                        value={draft.pct}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [v.id]: { ...draft, pct: e.target.value },
                          }))
                        }
                        className="h-8 w-24 text-xs"
                      />
                    </td>
                    <td className="px-4 py-2.5">
                      <Input
                        type="number"
                        step="1"
                        min="0"
                        disabled={readOnly}
                        placeholder="None"
                        value={draft.flat}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [v.id]: { ...draft, flat: e.target.value },
                          }))
                        }
                        className="h-8 w-28 text-xs"
                      />
                    </td>
                    {!readOnly ? (
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 px-2.5 text-[11px]"
                          disabled={savingId === v.id}
                          onClick={() => void handleSave(v)}
                        >
                          Save
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
