'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  History,
  Lock,
  RefreshCw,
  Save,
  Search,
} from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { feedbackModal } from '@/components/common/feedback-modal';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { VariantCommissionOverridesCard } from '@/features/builder-commission-rules/variant-commission-overrides-card';

interface PaginationMeta {
  current_page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

interface ProjectPartnerRuleSummary {
  project_id: number;
  project_code: string;
  project_name: string;
  builder_id: number;
  builder_name: string;
  builder_code: string;
  city_name: string | null;
  partner_commission_percent: number | null;
  total_units: number;
  override_units: number;
  status: string;
  updated_at: string | null;
}

interface UnitPartnerRuleRow {
  id: number;
  unit_code: string;
  unit_number: string;
  floor: string;
  unit_type: string;
  area_sqft: number;
  price: number;
  status: string;
  partner_commission_percent: number | null;
  partner_commission_flat_amount: number | null;
  effective_source: 'unit_flat_override' | 'unit_percent_override' | 'project_default';
  effective_percent: number | null;
  effective_flat_amount: number | null;
}

interface RuleAuditRow {
  id: number;
  action: string;
  entity_label: string | null;
  new_value: Record<string, unknown> | null;
  created_at: string | null;
}

function fmtDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

function Pager({
  pagination,
  onPageChange,
}: {
  pagination?: PaginationMeta;
  onPageChange: (page: number) => void;
}) {
  if (!pagination || pagination.total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2.5 text-[11px] text-muted-foreground">
      <span>
        Page <strong className="text-foreground">{pagination.current_page}</strong> of{' '}
        <strong className="text-foreground">{pagination.total_pages}</strong> ({pagination.total})
      </span>
      <div className="flex gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-[11px]"
          disabled={pagination.current_page <= 1}
          onClick={() => onPageChange(Math.max(1, pagination.current_page - 1))}
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Prev
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-[11px]"
          disabled={pagination.current_page >= pagination.total_pages}
          onClick={() => onPageChange(Math.min(pagination.total_pages, pagination.current_page + 1))}
        >
          Next <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export function PartnerCommissionRulesPage({ readOnly }: { readOnly: boolean }) {
  const qc = useQueryClient();

  const [projectSearchInput, setProjectSearchInput] = React.useState('');
  const [projectSearch, setProjectSearch] = React.useState('');
  const [projectPage, setProjectPage] = React.useState(1);
  const [selectedProjectId, setSelectedProjectId] = React.useState<number | null>(null);

  const [unitSearchInput, setUnitSearchInput] = React.useState('');
  const [unitSearch, setUnitSearch] = React.useState('');
  const [unitFilter, setUnitFilter] = React.useState<'all' | 'custom' | 'default'>('all');
  const [unitPage, setUnitPage] = React.useState(1);
  const [auditPage, setAuditPage] = React.useState(1);

  const [defaultInput, setDefaultInput] = React.useState('');
  const [defaultReason, setDefaultReason] = React.useState('');
  const [unitDrafts, setUnitDrafts] = React.useState<Record<number, { pct: string; flat: string }>>({});
  const [savingDefault, setSavingDefault] = React.useState(false);
  const [savingUnitId, setSavingUnitId] = React.useState<number | null>(null);
  const [recalculating, setRecalculating] = React.useState(false);

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setProjectSearch(projectSearchInput.trim());
      setProjectPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [projectSearchInput]);

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setUnitSearch(unitSearchInput.trim());
      setUnitPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [unitSearchInput]);

  const handleSelectProject = (projectId: number) => {
    setSelectedProjectId(projectId);
    setUnitSearchInput('');
    setUnitSearch('');
    setUnitFilter('all');
    setUnitPage(1);
    setAuditPage(1);
  };

  const projectsQuery = useQuery({
    queryKey: ['pcr', 'projects', projectSearch, projectPage],
    queryFn: async () =>
      (
        await apiClient.get<
          ApiSuccessResponse<{ data: ProjectPartnerRuleSummary[]; pagination: PaginationMeta }>
        >('/partner-commission-rules', {
          params: { search: projectSearch || undefined, page: projectPage, limit: 15 },
        })
      ).data,
  });

  const projects = projectsQuery.data?.data ?? [];
  const projectsPg = projectsQuery.data?.pagination;

  React.useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0]!.project_id);
    }
  }, [projects, selectedProjectId]);

  const detailQuery = useQuery({
    queryKey: ['pcr', 'detail', selectedProjectId],
    enabled: selectedProjectId !== null,
    queryFn: async () =>
      (
        await apiClient.get<
          ApiSuccessResponse<{
            project: Omit<ProjectPartnerRuleSummary, 'total_units' | 'override_units' | 'status' | 'updated_at'>;
          }>
        >(`/partner-commission-rules/${selectedProjectId}`)
      ).data,
  });

  const unitsQuery = useQuery({
    queryKey: ['pcr', 'units', selectedProjectId, unitSearch, unitFilter, unitPage],
    enabled: selectedProjectId !== null,
    queryFn: async () =>
      (
        await apiClient.get<
          ApiSuccessResponse<{ data: UnitPartnerRuleRow[]; pagination: PaginationMeta }>
        >(`/partner-commission-rules/${selectedProjectId}/units`, {
          params: { search: unitSearch || undefined, filter: unitFilter, page: unitPage, limit: 20 },
        })
      ).data,
  });

  const auditQuery = useQuery({
    queryKey: ['pcr', 'audit', selectedProjectId, auditPage],
    enabled: selectedProjectId !== null,
    queryFn: async () =>
      (
        await apiClient.get<
          ApiSuccessResponse<{ data: RuleAuditRow[]; pagination: PaginationMeta }>
        >(`/partner-commission-rules/${selectedProjectId}/audit-logs`, {
          params: { page: auditPage, limit: 10 },
        })
      ).data,
  });

  React.useEffect(() => {
    if (!detailQuery.data) return;
    const pct = detailQuery.data.project.partner_commission_percent;
    setDefaultInput(pct !== null ? String(pct) : '');
    setDefaultReason('');
  }, [detailQuery.data]);

  React.useEffect(() => {
    if (!unitsQuery.data) return;
    const nextDrafts: Record<number, { pct: string; flat: string }> = {};
    for (const u of unitsQuery.data.data) {
      nextDrafts[u.id] = {
        pct: u.partner_commission_percent !== null ? String(u.partner_commission_percent) : '',
        flat: u.partner_commission_flat_amount !== null ? String(u.partner_commission_flat_amount) : '',
      };
    }
    setUnitDrafts(nextDrafts);
  }, [unitsQuery.data]);

  const handleRecalculatePending = async () => {
    if (readOnly) return;
    setRecalculating(true);
    try {
      const res = await apiClient.post<
        ApiSuccessResponse<{ checked: number; recalculated: number; skipped: number }>
      >('/partner-commission-rules/recalculate-pending', {
        project_id: selectedProjectId ?? undefined,
      });
      await qc.invalidateQueries({ queryKey: ['pcr'] });
      feedbackModal.success({
        title: 'Recalculation Complete',
        description: `Checked ${res.data.checked} pending-rate row(s): ${res.data.recalculated} updated, ${res.data.skipped} skipped.`,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Recalculation Failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to recalculate pending rates.',
      });
    } finally {
      setRecalculating(false);
    }
  };

  const handleSaveDefault = async () => {
    if (!selectedProjectId || readOnly) return;
    const trimmed = defaultInput.trim();
    const val = trimmed === '' ? null : Number(trimmed);
    if (val !== null && (!Number.isFinite(val) || val < 0 || val > 100)) {
      feedbackModal.error({ title: 'Invalid Percentage', description: 'Enter 0–100 or leave blank.' });
      return;
    }

    setSavingDefault(true);
    try {
      await apiClient.put(`/partner-commission-rules/${selectedProjectId}/default`, {
        partner_commission_percent: val,
        reason: defaultReason.trim() || undefined,
      });
      setDefaultReason('');
      await qc.invalidateQueries({ queryKey: ['pcr'] });
      feedbackModal.success({
        title: 'Partner Default Updated',
        description: 'Applies only to future partner-referred bookings. Historical payouts remain unchanged.',
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Save Failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to save default partner rate.',
      });
    } finally {
      setSavingDefault(false);
    }
  };

  const handleSaveUnit = async (unit: UnitPartnerRuleRow) => {
    if (!selectedProjectId || readOnly) return;
    const draft = unitDrafts[unit.id] ?? { pct: '', flat: '' };
    const pctVal = draft.pct.trim() === '' ? null : Number(draft.pct);
    const flatVal = draft.flat.trim() === '' ? null : Number(draft.flat);

    if (pctVal !== null && (!Number.isFinite(pctVal) || pctVal < 0 || pctVal > 100)) {
      feedbackModal.error({ title: 'Invalid Unit %', description: 'Must be between 0 and 100.' });
      return;
    }
    if (flatVal !== null && (!Number.isFinite(flatVal) || flatVal < 0)) {
      feedbackModal.error({ title: 'Invalid Flat Amount', description: 'Must be 0 or greater.' });
      return;
    }

    setSavingUnitId(unit.id);
    try {
      await apiClient.put(`/partner-commission-rules/${selectedProjectId}/units/${unit.id}`, {
        partner_commission_percent: pctVal,
        partner_commission_flat_amount: flatVal,
      });
      await qc.invalidateQueries({ queryKey: ['pcr'] });
      feedbackModal.success({
        title: `Unit ${unit.unit_number} Updated`,
        description: 'Partner override saved for future bookings.',
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Save Failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to save unit override.',
      });
    } finally {
      setSavingUnitId(null);
    }
  };

  return (
    <PageContainer className="w-full min-w-0 max-w-full space-y-5">
      <PageHeader
        title={readOnly ? 'Commission Rule' : 'Partner Commission Rule'}
        description={
          readOnly
            ? 'Read-only view of partner commission payouts offered by Edno Realty per project and unit.'
            : 'Configure project default and optional unit-wise partner commission payouts. Direct leads pay ₹0 partner commission.'
        }
        actions={
          <div className="flex items-center gap-2">
            {readOnly ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-3 py-1 text-[11px] font-medium text-muted-foreground">
                <Lock className="h-3 w-3" /> Read-Only
              </span>
            ) : null}
            {!readOnly ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={recalculating}
                className="h-9 gap-1.5 text-xs"
                onClick={() => void handleRecalculatePending()}
              >
                <RefreshCw className={cn('h-3.5 w-3.5', recalculating && 'animate-spin')} />
                Recalculate Pending
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 gap-1.5 text-xs"
              onClick={() => void qc.invalidateQueries({ queryKey: ['pcr'] })}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', projectsQuery.isFetching && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="flex flex-col overflow-hidden border-border bg-card shadow-card lg:col-span-4">
          <CardHeader className="space-y-2.5 pb-3">
            <CardTitle className="text-sm font-semibold">Projects ({projectsPg?.total ?? 0})</CardTitle>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={projectSearchInput}
                onChange={(e) => setProjectSearchInput(e.target.value)}
                placeholder="Search project, builder, city..."
                className="h-8 pl-8 text-xs"
              />
            </div>
          </CardHeader>
          <CardContent className="flex-1 space-y-2 p-3 pt-0">
            {projectsQuery.isLoading ? (
              <LoadingState label="Loading projects..." />
            ) : projectsQuery.isError ? (
              <ErrorState onRetry={() => void projectsQuery.refetch()} />
            ) : projects.length === 0 ? (
              <EmptyState title="No projects found" description="Try a different search term." />
            ) : (
              projects.map((p) => {
                const active = p.project_id === selectedProjectId;
                return (
                  <button
                    key={p.project_id}
                    type="button"
                    onClick={() => handleSelectProject(p.project_id)}
                    className={cn(
                      'w-full rounded-lg border p-3 text-left transition-colors',
                      active
                        ? 'border-primary bg-primary/5'
                        : 'border-border bg-background hover:bg-muted/40',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-foreground">{p.project_name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {p.builder_name}
                          {p.city_name ? ` · ${p.city_name}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold">
                        {p.partner_commission_percent !== null
                          ? `${p.partner_commission_percent}%`
                          : 'Unset'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[10px] text-muted-foreground">
                      {p.total_units} units · {p.override_units} custom override(s)
                    </p>
                  </button>
                );
              })
            )}
          </CardContent>
          <Pager pagination={projectsPg} onPageChange={setProjectPage} />
        </Card>

        <div className="space-y-5 lg:col-span-8">
          {!selectedProjectId ? (
            <Card className="border-border bg-card shadow-card">
              <CardContent className="p-8 text-center text-xs text-muted-foreground">
                Select a project on the left to view or edit partner commission rules.
              </CardContent>
            </Card>
          ) : detailQuery.isLoading ? (
            <LoadingState label="Loading project rule..." />
          ) : detailQuery.isError || !detailQuery.data ? (
            <ErrorState onRetry={() => void detailQuery.refetch()} />
          ) : (
            <>
              <Card className="border-border bg-card shadow-card">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-semibold">
                    {detailQuery.data.project.project_name} — Default Partner Commission
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="w-36">
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={defaultInput}
                        disabled={readOnly}
                        onChange={(e) => setDefaultInput(e.target.value)}
                        placeholder="e.g. 2.00"
                        className="h-9 text-xs"
                      />
                    </div>
                    <span className="text-xs text-muted-foreground">% of agreement value (fallback: total value)</span>
                    {!readOnly ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={savingDefault}
                        onClick={() => void handleSaveDefault()}
                        className="ml-auto h-9 gap-1.5 text-xs"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Save Default
                      </Button>
                    ) : null}
                  </div>
                  {!readOnly ? (
                    <Input
                      value={defaultReason}
                      onChange={(e) => setDefaultReason(e.target.value)}
                      placeholder="Optional reason/note for audit log..."
                      className="h-8 text-xs"
                    />
                  ) : null}
                </CardContent>
              </Card>

              <VariantCommissionOverridesCard
                projectId={selectedProjectId}
                mode="partner"
                readOnly={readOnly}
              />

              <Card className="overflow-hidden border-border bg-card shadow-card">
                <CardHeader className="space-y-3 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-sm font-semibold">
                      Unit-Wise Partner Overrides ({unitsQuery.data?.pagination.total ?? 0})
                    </CardTitle>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['all', 'custom', 'default'] as const).map((f) => (
                        <Button
                          key={f}
                          type="button"
                          size="sm"
                          variant={unitFilter === f ? 'default' : 'outline'}
                          className="h-7 px-2.5 text-[11px] capitalize"
                          onClick={() => {
                            setUnitFilter(f);
                            setUnitPage(1);
                          }}
                        >
                          {f === 'custom' ? 'Custom Override' : f}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="relative max-w-xs">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={unitSearchInput}
                      onChange={(e) => setUnitSearchInput(e.target.value)}
                      placeholder="Search unit number, type, floor..."
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {unitsQuery.isLoading ? (
                    <div className="p-6"><LoadingState label="Loading units..." /></div>
                  ) : unitsQuery.isError ? (
                    <div className="p-6"><ErrorState onRetry={() => void unitsQuery.refetch()} /></div>
                  ) : (unitsQuery.data?.data ?? []).length === 0 ? (
                    <div className="p-6 text-center text-xs text-muted-foreground">No units found.</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-border bg-muted/40 text-[11px] font-bold uppercase text-muted-foreground">
                          <tr>
                            <th className="px-4 py-2.5">Unit</th>
                            <th className="px-4 py-2.5">Type / Floor</th>
                            <th className="px-4 py-2.5">Effective Payout</th>
                            <th className="px-4 py-2.5">Override %</th>
                            <th className="px-4 py-2.5">Flat ₹</th>
                            {!readOnly ? <th className="px-4 py-2.5 text-right">Action</th> : null}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {(unitsQuery.data?.data ?? []).map((u) => {
                            const draft = unitDrafts[u.id] ?? { pct: '', flat: '' };
                            return (
                              <tr key={u.id} className="hover:bg-muted/20">
                                <td className="px-4 py-2.5 font-mono font-semibold">{u.unit_number}</td>
                                <td className="px-4 py-2.5 text-muted-foreground">
                                  {u.unit_type || '—'} · Floor {u.floor || '—'}
                                </td>
                                <td className="px-4 py-2.5">
                                  {u.effective_source === 'unit_flat_override' && u.effective_flat_amount !== null ? (
                                    <span className="rounded-full bg-purple-500/15 px-2 py-0.5 text-[10px] font-semibold text-purple-600 dark:text-purple-400">
                                      {formatInr(u.effective_flat_amount)} (Unit Flat)
                                    </span>
                                  ) : u.effective_source === 'unit_percent_override' && u.effective_percent !== null ? (
                                    <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                                      {u.effective_percent}% (Unit Custom)
                                    </span>
                                  ) : (
                                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                                      {u.effective_percent !== null ? `${u.effective_percent}%` : 'Unset'} (Default)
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
                                      setUnitDrafts((prev) => ({ ...prev, [u.id]: { ...draft, pct: e.target.value } }))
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
                                      setUnitDrafts((prev) => ({ ...prev, [u.id]: { ...draft, flat: e.target.value } }))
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
                                      disabled={savingUnitId === u.id}
                                      onClick={() => void handleSaveUnit(u)}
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
                  )}
                </CardContent>
                <Pager pagination={unitsQuery.data?.pagination} onPageChange={setUnitPage} />
              </Card>

              {!readOnly ? (
                <Card className="overflow-hidden border-border bg-card shadow-card">
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                      <History className="h-4 w-4 text-muted-foreground" />
                      Change / Audit Log ({auditQuery.data?.pagination.total ?? 0})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 pb-3">
                    {(auditQuery.data?.data ?? []).length === 0 ? (
                      <p className="text-xs text-muted-foreground">No changes recorded yet for this project.</p>
                    ) : (
                      (auditQuery.data?.data ?? []).map((log) => (
                        <div key={log.id} className="rounded-md border border-border bg-muted/20 p-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-foreground">{log.entity_label ?? log.action}</span>
                            <span className="text-[11px] text-muted-foreground">{fmtDateTime(log.created_at)}</span>
                          </div>
                          <p className="mt-1 text-muted-foreground">{String(log.new_value?.summary ?? log.action)}</p>
                        </div>
                      ))
                    )}
                  </CardContent>
                  <Pager pagination={auditQuery.data?.pagination} onPageChange={setAuditPage} />
                </Card>
              ) : null}
            </>
          )}
        </div>
      </div>
    </PageContainer>
  );
}
