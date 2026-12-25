'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Calculator,
  Copy,
  Edit,
  Eye,
  FileSpreadsheet,
  Gift,
  MoreVertical,
  Plus,
  Power,
  Settings,
} from 'lucide-react';
import type { DropdownOption, SortDirection } from '@real-estate/shared';
import { SearchInput } from '@/components/common/search-input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { encodeRouteId } from '@/lib/url-id';
import { useProjectsStore } from '@/features/projects/stores/projects-store';
import {
  formatISTDate,
  getBaseTypeLabel,
  getRuleDisplayStatus,
} from '../data/mock-commission-rules-data';
import { useCommissionRulesStore } from '../stores/commission-rules-store';
import type { CommissionRule } from '../types';
import {
  EvaluationPeriodBadge,
  PartnerCategoryScopeBadge,
  RuleStatusBadge,
  SlabCalcTypeBadge,
} from './commission-rule-badges';
import { CloneRuleModal, DeactivateRuleModal } from './commission-rule-modals';
import { CommissionSimulatorModal } from './commission-simulator-panel';

const CATEGORY_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Categories' },
  { value: 'professional', label: 'Professional' },
  { value: 'individual', label: 'Individual' },
  { value: 'any', label: 'Any' },
];

const PERIOD_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Periods' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
];

const STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'expired', label: 'Expired' },
];

export interface CommissionRulesListPageProps {
  viewOnly?: boolean;
}

export function CommissionRulesListPage({
  viewOnly = false,
}: CommissionRulesListPageProps): React.JSX.Element {
  const rules = useCommissionRulesStore((s) => s.rules);
  const isLoading = useCommissionRulesStore((s) => s.isLoading);
  const loadCommissionRules = useCommissionRulesStore((s) => s.loadCommissionRules);
  const toggleRuleStatusAsync = useCommissionRulesStore((s) => s.toggleRuleStatusAsync);
  const deactivateRuleAsync = useCommissionRulesStore((s) => s.deactivateRuleAsync);
  const cloneRuleAsync = useCommissionRulesStore((s) => s.cloneRuleAsync);
  const projects = useProjectsStore((s) => s.projects);
  const loadProjects = useProjectsStore((s) => s.loadProjects);

  React.useEffect(() => {
    void loadCommissionRules(true);
    void loadProjects(true);
  }, [loadCommissionRules, loadProjects]);

  const projectOptions = React.useMemo<DropdownOption<string>[]>(() => {
    const map = new Map<number, string>();
    for (const p of projects) map.set(p.id, p.name);
    for (const r of rules) map.set(r.project.id, r.project.name);
    return [
      { value: 'all', label: 'All Projects' },
      ...Array.from(map.entries()).map(([id, name]) => ({ value: String(id), label: name })),
    ];
  }, [projects, rules]);

  const [search, setSearch] = React.useState('');
  const [projectFilter, setProjectFilter] = React.useState('all');
  const [categoryFilter, setCategoryFilter] = React.useState('all');
  const [periodFilter, setPeriodFilter] = React.useState('all');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [effectiveDate, setEffectiveDate] = React.useState('');
  const [sortBy, setSortBy] = React.useState('created_at');
  const [sortOrder, setSortOrder] = React.useState<SortDirection>('desc');

  const [simTarget, setSimTarget] = React.useState<CommissionRule | null>(null);
  const [cloneTarget, setCloneTarget] = React.useState<CommissionRule | null>(null);
  const [deactivateTarget, setDeactivateTarget] = React.useState<CommissionRule | null>(null);
  const [notice, setNotice] = React.useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const showNotice = React.useCallback((type: 'ok' | 'error', text: string) => {
    setNotice({ type, text });
    showFeedbackFromNotice(text, type);
    setTimeout(() => setNotice(null), 4000);
  }, []);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return rules
      .filter((r) => {
        const status = getRuleDisplayStatus(r);
        if (projectFilter !== 'all' && String(r.project.id) !== projectFilter) return false;
        if (categoryFilter !== 'all' && r.partner_category !== categoryFilter) return false;
        if (periodFilter !== 'all' && r.evaluation_period !== periodFilter) return false;
        if (statusFilter !== 'all' && status !== statusFilter) return false;
        if (effectiveDate) {
          const end = r.effective_to ?? '9999-12-31';
          if (effectiveDate < r.effective_from || effectiveDate > end) return false;
        }
        if (q) {
          const hay = `${r.rule_code} ${r.rule_name} ${r.project.name}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortOrder === 'asc' ? 1 : -1;
        if (sortBy === 'rule_name') return a.rule_name.localeCompare(b.rule_name) * dir;
        if (sortBy === 'project') return a.project.name.localeCompare(b.project.name) * dir;
        return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * dir;
      });
  }, [rules, search, projectFilter, categoryFilter, periodFilter, statusFilter, effectiveDate, sortBy, sortOrder]);

  function handleSort(col: string): void {
    if (sortBy === col) {
      setSortOrder((p) => (p === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortOrder('asc');
    }
  }

  const columns: DataTableColumn<CommissionRule>[] = [
    {
      key: 'rule_name',
      header: 'Rule',
      sortable: true,
      cell: (row) => (
        <div className="min-w-[200px]">
          <Link
            href={`/super-admin/commission-rules/${encodeRouteId(row.id)}`}
            className="font-medium text-foreground hover:text-primary hover:underline"
          >
            {row.rule_name}
          </Link>
          <p className="font-mono text-[11px] text-muted-foreground">
            {row.rule_code} · {getBaseTypeLabel(row.commission_base_type)}
          </p>
        </div>
      ),
    },
    {
      key: 'project',
      header: 'Project',
      sortable: true,
      cell: (row) => (
        <div>
          <p className="text-sm font-medium text-foreground">{row.project.name}</p>
          <p className="text-[11px] text-muted-foreground">{row.project.city_name}</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      cell: (row) => <PartnerCategoryScopeBadge category={row.partner_category} />,
    },
    {
      key: 'mode',
      header: 'Period / Calc',
      cell: (row) => (
        <div className="flex flex-wrap gap-1">
          <EvaluationPeriodBadge period={row.evaluation_period} />
          <SlabCalcTypeBadge type={row.slab_calculation_type} />
        </div>
      ),
    },
    {
      key: 'slabs',
      header: 'Slabs',
      cell: (row) => <span className="tabular-nums text-xs">{row.slabs.length} slab(s)</span>,
    },
    {
      key: 'effective',
      header: 'Effective Window',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {formatISTDate(row.effective_from)} → {formatISTDate(row.effective_to)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <RuleStatusBadge status={getRuleDisplayStatus(row)} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
            <Link
              href={`/super-admin/commission-rules/${encodeRouteId(row.id)}`}
              aria-label={`View ${row.rule_code}`}
            >
              <Eye className="h-4 w-4" />
            </Link>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${row.rule_code}`}>
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem asChild>
                <Link href={`/super-admin/commission-rules/${encodeRouteId(row.id)}`}>
                  <Eye className="mr-2 h-4 w-4" /> View Detail
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setSimTarget(row)}>
                <Calculator className="mr-2 h-4 w-4" /> Simulate Calc
              </DropdownMenuItem>
              {!viewOnly ? (
                <>
                  <DropdownMenuItem asChild>
                    <Link href={`/super-admin/commission-rules/${encodeRouteId(row.id)}/edit`}>
                      <Edit className="mr-2 h-4 w-4" /> Edit Rule
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setCloneTarget(row)}>
                    <Copy className="mr-2 h-4 w-4" /> Clone Rule
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  {row.is_active ? (
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => setDeactivateTarget(row)}
                    >
                      <Power className="mr-2 h-4 w-4" /> Deactivate
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem
                      onClick={() => {
                        void toggleRuleStatusAsync(row.id).then((res) => {
                          if (res.ok) {
                            showNotice('ok', `${row.rule_code} reactivated.`);
                          } else {
                            showNotice('error', res.error ?? 'Could not reactivate.');
                          }
                        });
                      }}
                    >
                      <Power className="mr-2 h-4 w-4" /> Reactivate
                    </DropdownMenuItem>
                  )}
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Commission Rules"
        description="Configure project-wise commission bases, slabs, bonuses, monthly advance, and quarterly true-up rules."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/super-admin/campaign-bonuses">
                <Gift className="mr-1.5 h-4 w-4" /> Campaigns
              </Link>
            </Button>
            {!viewOnly ? (
              <Button variant="outline" size="sm" asChild>
                <Link href="/super-admin/commission-rules/settings">
                  <Settings className="mr-1.5 h-4 w-4" /> Settings
                </Link>
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                showNotice('ok', 'CommissionRules_2026-12-20.xlsx export queued (preview mode).')
              }
            >
              <FileSpreadsheet className="mr-1.5 h-4 w-4" /> Export Excel
            </Button>
            {!viewOnly ? (
              <Button size="sm" asChild>
                <Link href="/super-admin/commission-rules/new">
                  <Plus className="mr-1.5 h-4 w-4" /> Add Rule
                </Link>
              </Button>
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

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-56">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search rule name or code..."
            />
          </div>
          <div className="w-44">
            <StaticDropdown<string>
              options={projectOptions}
              value={projectFilter}
              onChange={(v) => setProjectFilter((v as string) ?? 'all')}
            />
          </div>
          <div className="w-36">
            <StaticDropdown<string>
              options={CATEGORY_OPTIONS}
              value={categoryFilter}
              onChange={(v) => setCategoryFilter((v as string) ?? 'all')}
            />
          </div>
          <div className="w-36">
            <StaticDropdown<string>
              options={PERIOD_OPTIONS}
              value={periodFilter}
              onChange={(v) => setPeriodFilter((v as string) ?? 'all')}
            />
          </div>
          <div className="w-36">
            <StaticDropdown<string>
              options={STATUS_OPTIONS}
              value={statusFilter}
              onChange={(v) => setStatusFilter((v as string) ?? 'all')}
            />
          </div>
          <Input
            type="date"
            aria-label="Effective on date"
            value={effectiveDate}
            onChange={(e) => setEffectiveDate(e.target.value)}
            className="h-9 w-40 text-xs"
          />
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={filtered}
        rowKey={(row) => String(row.id)}
        isLoading={isLoading && rules.length === 0}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortChange={handleSort}
        emptyTitle="No rules found matching filters"
        emptyDescription="Try clearing filters or create a new commission rule."
      />

      <CommissionSimulatorModal
        rule={simTarget}
        open={Boolean(simTarget)}
        onOpenChange={(o) => !o && setSimTarget(null)}
      />

      <CloneRuleModal
        rule={cloneTarget}
        open={Boolean(cloneTarget)}
        onOpenChange={(o) => !o && setCloneTarget(null)}
        onConfirm={async (input) => {
          if (!cloneTarget) return { ok: false };
          const res = await cloneRuleAsync(cloneTarget.id, input);
          if (res.ok) showNotice('ok', 'Rule cloned with new effective dates.');
          return res;
        }}
      />

      <DeactivateRuleModal
        rule={deactivateTarget}
        open={Boolean(deactivateTarget)}
        onOpenChange={(o) => !o && setDeactivateTarget(null)}
        onConfirm={(reason) => {
          if (!deactivateTarget) return;
          void deactivateRuleAsync(deactivateTarget.id, reason).then((res) => {
            if (res.ok) showNotice('ok', `${deactivateTarget.rule_code} deactivated.`);
            else showNotice('error', res.error ?? 'Failed to deactivate rule.');
          });
        }}
      />
    </PageContainer>
  );
}
