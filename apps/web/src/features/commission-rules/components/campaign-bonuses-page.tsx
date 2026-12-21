'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Edit,
  FileSpreadsheet,
  Plus,
  Power,
} from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { SearchInput } from '@/components/common/search-input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
import { cn } from '@/lib/utils';
import { useProjectsStore } from '@/features/projects/stores/projects-store';
import {
  PROPERTY_TYPE_OPTIONS,
  formatINR,
  formatISTDate,
} from '../data/mock-commission-rules-data';
import { useCommissionRulesStore } from '../stores/commission-rules-store';
import type {
  CampaignApplicability,
  CampaignBonus,
  CampaignBonusType,
  PartnerCategoryScope,
} from '../types';
import { CampaignTypeBadge, RuleStatusBadge } from './commission-rule-badges';

const TYPE_FILTER_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Types' },
  { value: 'flat', label: 'Flat ₹' },
  { value: 'extra_percent', label: 'Extra %' },
];

const STATUS_FILTER_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

export interface CampaignBonusesPageProps {
  viewOnly?: boolean;
}

export function CampaignBonusesPage({
  viewOnly = false,
}: CampaignBonusesPageProps): React.JSX.Element {
  const campaigns = useCommissionRulesStore((s) => s.campaigns);
  const rules = useCommissionRulesStore((s) => s.rules);
  const isLoading = useCommissionRulesStore((s) => s.isLoading);
  const loadCommissionRules = useCommissionRulesStore((s) => s.loadCommissionRules);
  const createCampaignAsync = useCommissionRulesStore((s) => s.createCampaignAsync);
  const updateCampaignAsync = useCommissionRulesStore((s) => s.updateCampaignAsync);
  const deactivateCampaignAsync = useCommissionRulesStore((s) => s.deactivateCampaignAsync);
  const projects = useProjectsStore((s) => s.projects);
  const loadProjects = useProjectsStore((s) => s.loadProjects);

  React.useEffect(() => {
    void loadCommissionRules(true);
    void loadProjects(true);
  }, [loadCommissionRules, loadProjects]);

  const projectFilterOptions = React.useMemo<DropdownOption<string>[]>(() => {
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
  const [typeFilter, setTypeFilter] = React.useState('all');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [notice, setNotice] = React.useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CampaignBonus | null>(null);

  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [startDate, setStartDate] = React.useState('2026-12-01');
  const [endDate, setEndDate] = React.useState('2026-12-31');
  const [projectId, setProjectId] = React.useState('all');
  const [partnerCategory, setPartnerCategory] = React.useState('all');
  const [propertyType, setPropertyType] = React.useState('all');
  const [bonusType, setBonusType] = React.useState<CampaignBonusType>('flat');
  const [bonusValue, setBonusValue] = React.useState('50000');
  const [applicability, setApplicability] = React.useState<CampaignApplicability>('once_per_partner');
  const [minUnits, setMinUnits] = React.useState('5');
  const [formError, setFormError] = React.useState<string | null>(null);

  function openCreate(): void {
    setEditing(null);
    setName('');
    setDescription('');
    setStartDate('2027-01-01');
    setEndDate('2027-01-31');
    setProjectId('all');
    setPartnerCategory('all');
    setPropertyType('all');
    setBonusType('flat');
    setBonusValue('25000');
    setApplicability('per_booking');
    setMinUnits('0');
    setFormError(null);
    setEditorOpen(true);
  }

  function openEdit(c: CampaignBonus): void {
    setEditing(c);
    setName(c.name);
    setDescription(c.description);
    setStartDate(c.start_date);
    setEndDate(c.end_date);
    setProjectId(c.project_id ? String(c.project_id) : 'all');
    setPartnerCategory(c.partner_category ?? 'all');
    setPropertyType(c.property_type ?? 'all');
    setBonusType(c.bonus_type);
    setBonusValue(String(c.bonus_value));
    setApplicability(c.applicability);
    setMinUnits(String(c.min_units));
    setFormError(null);
    setEditorOpen(true);
  }

  function handleSave(e: React.FormEvent): void {
    e.preventDefault();
    setFormError(null);
    const payload = {
      name,
      description,
      start_date: startDate,
      end_date: endDate,
      project_id: projectId === 'all' ? null : Number(projectId),
      partner_category:
        partnerCategory === 'all' ? null : (partnerCategory as PartnerCategoryScope),
      property_type: propertyType === 'all' ? null : propertyType,
      bonus_type: bonusType,
      bonus_value: Number(bonusValue),
      applicability,
      min_units: Number(minUnits) || 0,
    };

    void (editing
      ? updateCampaignAsync(editing.id, payload)
      : createCampaignAsync(payload)
    ).then((res) => {
      if (!res.ok) {
        setFormError(res.error ?? 'Failed to save campaign.');
        return;
      }
      setEditorOpen(false);
      setNotice({
        type: 'ok',
        text: editing ? 'Campaign updated.' : 'Campaign created.',
      });
    });
  }

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (projectFilter !== 'all' && String(c.project_id) !== projectFilter) return false;
      if (typeFilter !== 'all' && c.bonus_type !== typeFilter) return false;
      if (statusFilter === 'active' && !c.is_active) return false;
      if (statusFilter === 'inactive' && c.is_active) return false;
      if (q) {
        const hay = `${c.campaign_code} ${c.name} ${c.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [campaigns, search, projectFilter, typeFilter, statusFilter]);

  const columns: DataTableColumn<CampaignBonus>[] = [
    {
      key: 'name',
      header: 'Campaign',
      cell: (row) => (
        <div className="min-w-[200px]">
          <p className="font-medium text-foreground">{row.name}</p>
          <p className="font-mono text-[11px] text-muted-foreground">{row.campaign_code}</p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      cell: (row) => <CampaignTypeBadge type={row.bonus_type} />,
    },
    {
      key: 'value',
      header: 'Bonus Value',
      cell: (row) => (
        <span className="font-semibold tabular-nums text-foreground">
          {row.bonus_type === 'flat' ? formatINR(row.bonus_value) : `${row.bonus_value}%`}
        </span>
      ),
    },
    {
      key: 'applicability',
      header: 'Applicability',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.applicability === 'once_per_partner'
            ? `Once/partner (min ${row.min_units})`
            : 'Per booking'}
        </span>
      ),
    },
    {
      key: 'dates',
      header: 'Window',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {formatISTDate(row.start_date)} → {formatISTDate(row.end_date)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <RuleStatusBadge status={row.is_active ? 'active' : 'inactive'} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cell: (row) =>
        viewOnly ? (
          <span className="text-xs text-muted-foreground">View only</span>
        ) : (
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => openEdit(row)}
              aria-label={`Edit ${row.campaign_code}`}
            >
              <Edit className="h-4 w-4" />
            </Button>
            {row.is_active ? (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive"
                onClick={() => {
                  void deactivateCampaignAsync(row.id, 'Deactivated by Super Admin').then((res) => {
                    setNotice(
                      res.ok
                        ? { type: 'ok', text: `${row.campaign_code} deactivated.` }
                        : { type: 'error', text: res.error ?? 'Failed to deactivate campaign.' },
                    );
                  });
                }}
                aria-label={`Deactivate ${row.campaign_code}`}
              >
                <Power className="h-4 w-4" />
              </Button>
            ) : null}
          </div>
        ),
    },
  ];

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
        title="Campaign Bonuses"
        description="Time-bound, project-specific incentives. All applicable campaigns stack automatically with no conflict."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setNotice({ type: 'ok', text: 'CampaignBonuses_2026-12-20.xlsx export queued.' })
              }
            >
              <FileSpreadsheet className="mr-1.5 h-4 w-4" /> Export Excel
            </Button>
            {!viewOnly ? (
              <Button size="sm" onClick={openCreate}>
                <Plus className="mr-1.5 h-4 w-4" /> Add Campaign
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
          <div className="w-full sm:w-60">
            <SearchInput value={search} onChange={setSearch} placeholder="Search campaigns..." />
          </div>
          <div className="w-44">
            <StaticDropdown<string>
              options={projectFilterOptions}
              value={projectFilter}
              onChange={(v) => setProjectFilter((v as string) ?? 'all')}
            />
          </div>
          <div className="w-36">
            <StaticDropdown<string>
              options={TYPE_FILTER_OPTIONS}
              value={typeFilter}
              onChange={(v) => setTypeFilter((v as string) ?? 'all')}
            />
          </div>
          <div className="w-36">
            <StaticDropdown<string>
              options={STATUS_FILTER_OPTIONS}
              value={statusFilter}
              onChange={(v) => setStatusFilter((v as string) ?? 'all')}
            />
          </div>
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={filtered}
        rowKey={(row) => String(row.id)}
        isLoading={isLoading && campaigns.length === 0}
        emptyTitle="No active campaigns"
        emptyDescription="Create a time-bound campaign bonus to incentivize partners."
      />

      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.campaign_code}` : 'Add Campaign'}</DialogTitle>
            <DialogDescription>
              All matching campaigns stack automatically during commission calculation.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            {formError ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {formError}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="cmp-name">Campaign Name *</Label>
              <Input
                id="cmp-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="December Festive Push"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cmp-desc">Description</Label>
              <Input
                id="cmp-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Flat ₹50,000 bonus if partner sells 5+ units..."
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cmp-start">Start Date *</Label>
                <Input
                  id="cmp-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cmp-end">End Date *</Label>
                <Input
                  id="cmp-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid gap-3 rounded-lg border border-border/60 bg-muted/20 p-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">Project</Label>
                <StaticDropdown<string>
                  options={projectFilterOptions}
                  value={projectId}
                  onChange={(v) => setProjectId((v as string) ?? 'all')}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Partner Category</Label>
                <StaticDropdown<string>
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'professional', label: 'Professional' },
                    { value: 'individual', label: 'Individual' },
                  ]}
                  value={partnerCategory}
                  onChange={(v) => setPartnerCategory((v as string) ?? 'all')}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Property Type</Label>
                <StaticDropdown<string>
                  options={PROPERTY_TYPE_OPTIONS}
                  value={propertyType}
                  onChange={(v) => setPropertyType((v as string) ?? 'all')}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Bonus Type *</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'flat', label: 'Flat ₹' },
                      { id: 'extra_percent', label: 'Extra %' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setBonusType(item.id)}
                      className={cn(
                        'rounded-lg border px-2 py-2 text-xs font-medium',
                        bonusType === item.id
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border bg-background text-muted-foreground',
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cmp-value">
                  Bonus Value ({bonusType === 'flat' ? '₹' : '%'}) *
                </Label>
                <Input
                  id="cmp-value"
                  type="number"
                  step={bonusType === 'flat' ? '100' : '0.05'}
                  min={0.01}
                  value={bonusValue}
                  onChange={(e) => setBonusValue(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Applicability *</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'per_booking', label: 'Per Booking' },
                      { id: 'once_per_partner', label: 'Once / Partner' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setApplicability(item.id)}
                      className={cn(
                        'rounded-lg border px-2 py-2 text-xs font-medium',
                        applicability === item.id
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border bg-background text-muted-foreground',
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cmp-min-units">Min Units Threshold</Label>
                <Input
                  id="cmp-min-units"
                  type="number"
                  min={0}
                  value={minUnits}
                  onChange={(e) => setMinUnits(e.target.value)}
                />
              </div>
            </div>

            {applicability === 'once_per_partner' && (Number(minUnits) || 0) === 0 ? (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>Min units is 0 — this bonus will apply to every partner automatically.</span>
              </div>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditorOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">{editing ? 'Save Campaign' : 'Create Campaign'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
