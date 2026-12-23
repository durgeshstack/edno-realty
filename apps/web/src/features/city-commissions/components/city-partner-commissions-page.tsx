'use client';

import * as React from 'react';
import { Banknote, Download, Info, RefreshCw, Search } from 'lucide-react';
import type {
  CityCampaignBonusItem,
  CityCommissionRuleListItem,
  CityPartnerCommissionListItem,
  CityPartnerCommissionsStats,
  CityQuarterlyTrueUpItem,
  DropdownOption,
} from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatCurrencyInr } from '@/features/leads/components/lead-badges';
import {
  cityCommissionsApi,
  type CityPaginatedList,
} from '../api/city-commissions-api';

type PartnerCommTab = 'commissions' | 'rules' | 'true_ups' | 'campaigns';

const STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'calculated', label: 'Calculated' },
  { value: 'payable', label: 'Payable' },
  { value: 'paid', label: 'Paid' },
  { value: 'reversed', label: 'Reversed' },
  { value: 'clawback_pending', label: 'Clawback Pending' },
];

export function CityPartnerCommissionsPage() {
  const [tab, setTab] = React.useState<PartnerCommTab>('commissions');
  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [page, setPage] = React.useState(1);

  const [commissions, setCommissions] =
    React.useState<CityPaginatedList<CityPartnerCommissionListItem> | null>(null);
  const [stats, setStats] = React.useState<CityPartnerCommissionsStats | null>(null);
  const [rules, setRules] = React.useState<CityPaginatedList<CityCommissionRuleListItem> | null>(
    null,
  );
  const [trueUps, setTrueUps] = React.useState<CityPaginatedList<CityQuarterlyTrueUpItem> | null>(
    null,
  );
  const [campaigns, setCampaigns] =
    React.useState<CityPaginatedList<CityCampaignBonusItem> | null>(null);

  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [commRes, statsRes, rulesRes, tuRes, campRes] = await Promise.all([
        cityCommissionsApi.listPartnerCommissions({
          search: search.trim() || undefined,
          status,
          page,
          limit: 20,
        }),
        cityCommissionsApi.partnerCommissionsStats(),
        cityCommissionsApi.listRules({ page: 1, limit: 20 }),
        cityCommissionsApi.listTrueUps({ page: 1, limit: 20 }),
        cityCommissionsApi.listCampaigns({ page: 1, limit: 20 }),
      ]);
      setCommissions(commRes);
      setStats(statsRes);
      setRules(rulesRes);
      setTrueUps(tuRes);
      setCampaigns(campRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load partner commissions');
    } finally {
      setIsLoading(false);
    }
  }, [search, status, page]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const cityName = commissions?.city?.name ?? 'your city';

  return (
    <PageContainer>
      <PageHeader
        title={`Partner Commissions${commissions?.city ? ` · ${commissions.city.name}` : ''}`}
        description="Read-only view of partner commissions, rules, quarterly true-ups, and campaigns."
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() =>
                void (tab === 'rules'
                  ? cityCommissionsApi.exportRules()
                  : cityCommissionsApi.exportPartnerCommissions())
              }
            >
              <Download className="mr-1.5 h-4 w-4" />
              Export Excel
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex items-center gap-2 rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-2.5 text-xs text-blue-700 dark:text-blue-300">
        <Info className="h-4 w-4 shrink-0" />
        <span>
          Commission rules are configured by Super Admin and payouts are processed by Accountant.
          Viewing data for {cityName}.
        </span>
      </div>

      {stats && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Total Calculated</div>
              <div className="mt-1 text-xl font-semibold text-foreground">
                {formatCurrencyInr(stats.total_calculated)}
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Payable</div>
              <div className="mt-1 text-xl font-semibold text-amber-600 dark:text-amber-400">
                {formatCurrencyInr(stats.total_payable)}
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Paid</div>
              <div className="mt-1 text-xl font-semibold text-emerald-600 dark:text-emerald-400">
                {formatCurrencyInr(stats.total_paid)}
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Clawback Pending</div>
              <div className="mt-1 text-xl font-semibold text-destructive">
                {formatCurrencyInr(stats.total_clawback_pending)}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-2 border-b border-border pb-2">
        {(
          [
            { id: 'commissions', label: 'Partner Commissions' },
            { id: 'rules', label: 'Commission Rules' },
            { id: 'true_ups', label: 'Quarterly True-Ups' },
            { id: 'campaigns', label: 'Campaign Bonuses' },
          ] as const
        ).map((t) => (
          <Button
            key={t.id}
            variant={tab === t.id ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {tab === 'commissions' && (
        <>
          <Card className="mb-5 rounded-2xl border-border shadow-card">
            <CardContent className="flex flex-wrap items-center gap-3 p-4">
              <div className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search booking, partner, project..."
                  className="pl-9"
                />
              </div>
              <div className="w-48">
                <StaticDropdown
                  options={STATUS_OPTIONS}
                  value={status}
                  onChange={(v) => {
                    setStatus(typeof v === 'string' ? v : 'all');
                    setPage(1);
                  }}
                  placeholder="Status"
                />
              </div>
              <Button variant="outline" size="sm" onClick={() => void load()}>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Refresh
              </Button>
            </CardContent>
          </Card>

          {error ? (
            <Card className="rounded-2xl border-destructive/30">
              <CardContent className="py-10 text-center text-sm text-destructive">{error}</CardContent>
            </Card>
          ) : isLoading ? (
            <Card className="rounded-2xl border-border">
              <CardContent className="space-y-3 p-6">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-12 animate-pulse rounded-xl bg-muted/60" />
                ))}
              </CardContent>
            </Card>
          ) : !commissions || commissions.data.length === 0 ? (
            <Card className="rounded-2xl border-border">
              <CardContent className="flex flex-col items-center gap-2 py-14 text-center">
                <Banknote className="h-8 w-8 text-muted-foreground" />
                <div className="text-sm font-medium text-foreground">No partner commissions yet</div>
              </CardContent>
            </Card>
          ) : (
            <Card className="overflow-hidden rounded-2xl border-border shadow-card">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">Booking</th>
                      <th className="px-4 py-3 font-medium">Partner</th>
                      <th className="px-4 py-3 font-medium">Project</th>
                      <th className="px-4 py-3 font-medium">Rate</th>
                      <th className="px-4 py-3 font-medium">Amount</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {commissions.data.map((c) => (
                      <tr key={c.id} className="hover:bg-muted/30">
                        <td className="px-4 py-3 font-medium text-foreground">
                          {c.booking.booking_code}
                        </td>
                        <td className="px-4 py-3 text-foreground">{c.partner.name}</td>
                        <td className="px-4 py-3 text-muted-foreground">{c.project.name}</td>
                        <td className="px-4 py-3 text-foreground">{c.applicable_rate}%</td>
                        <td className="px-4 py-3 font-medium text-foreground">
                          {formatCurrencyInr(c.total_amount)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium capitalize">
                            {c.status.replaceAll('_', ' ')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {tab === 'rules' && (
        <Card className="overflow-hidden rounded-2xl border-border shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Rule Name</th>
                  <th className="px-4 py-3 font-medium">Project</th>
                  <th className="px-4 py-3 font-medium">Period</th>
                  <th className="px-4 py-3 font-medium">Slabs</th>
                  <th className="px-4 py-3 font-medium">Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {!rules || rules.data.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-muted-foreground">
                      No commission rules configured for {cityName} projects yet
                    </td>
                  </tr>
                ) : (
                  rules.data.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-medium">{r.rule_code}</td>
                      <td className="px-4 py-3">{r.rule_name}</td>
                      <td className="px-4 py-3 text-muted-foreground">{r.project.name}</td>
                      <td className="px-4 py-3 capitalize">{r.evaluation_period}</td>
                      <td className="px-4 py-3">{r.slabs_count}</td>
                      <td className="px-4 py-3">{r.is_active ? 'Active' : 'Inactive'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'true_ups' && (
        <Card className="overflow-hidden rounded-2xl border-border shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Partner</th>
                  <th className="px-4 py-3 font-medium">Rule</th>
                  <th className="px-4 py-3 font-medium">Period</th>
                  <th className="px-4 py-3 font-medium">Units</th>
                  <th className="px-4 py-3 font-medium">Delta</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {!trueUps || trueUps.data.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-muted-foreground">
                      No quarterly true-ups yet
                    </td>
                  </tr>
                ) : (
                  trueUps.data.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-3 font-medium">{t.partner.name}</td>
                      <td className="px-4 py-3">{t.commission_rule.rule_code}</td>
                      <td className="px-4 py-3">
                        Q{t.period.quarter} {t.period.year}
                      </td>
                      <td className="px-4 py-3">{t.total_units}</td>
                      <td className="px-4 py-3 font-medium">{formatCurrencyInr(t.delta_amount)}</td>
                      <td className="px-4 py-3 capitalize">{t.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'campaigns' && (
        <Card className="overflow-hidden rounded-2xl border-border shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Value</th>
                  <th className="px-4 py-3 font-medium">Dates</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {!campaigns || campaigns.data.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-muted-foreground">
                      No active campaign bonuses
                    </td>
                  </tr>
                ) : (
                  campaigns.data.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-medium">{c.campaign_code}</td>
                      <td className="px-4 py-3">{c.name}</td>
                      <td className="px-4 py-3 capitalize">{c.bonus_type.replaceAll('_', ' ')}</td>
                      <td className="px-4 py-3">
                        {c.bonus_type === 'flat'
                          ? formatCurrencyInr(c.bonus_value)
                          : `${c.bonus_value}%`}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {c.start_date} → {c.end_date}
                      </td>
                      <td className="px-4 py-3">{c.is_active ? 'Active' : 'Inactive'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </PageContainer>
  );
}
