'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Eye, Search } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { DateRangePicker } from '@/components/common/date-range-picker';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { encodeRouteId } from '@/lib/url-id';
import { cn } from '@/lib/utils';
import {
  partnerCommissionApi,
  type PartnerCampaignBonusItem,
  type PartnerCommissionByBookingItem,
  type PartnerCommissionFiltersResponse,
  type PartnerCommissionLedgerItem,
  type PartnerCommissionSummaryResponse,
  type PartnerQuarterlyTrueUpItem,
} from '../api/partner-commission-api';

type CommissionTab = 'by_booking' | 'ledger' | 'true_ups' | 'campaigns';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function getCommissionBadgeClass(status: string): string {
  switch (status) {
    case 'paid':
    case 'applied':
      return 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';
    case 'payable':
      return 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400';
    case 'reversed':
      return 'border-destructive/20 bg-destructive/10 text-destructive';
    case 'clawback_pending':
      return 'border-orange-500/20 bg-orange-500/10 text-orange-700 dark:text-orange-400';
    default:
      return 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400';
  }
}

export function PartnerCommissionPage(): React.JSX.Element {
  const [activeTab, setActiveTab] = React.useState<CommissionTab>('by_booking');
  const [summary, setSummary] = React.useState<PartnerCommissionSummaryResponse | null>(null);
  const [filtersData, setFiltersData] = React.useState<PartnerCommissionFiltersResponse | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Tab 1: By Booking
  const [byBookingRows, setByBookingRows] = React.useState<PartnerCommissionByBookingItem[]>([]);
  const [byBookingTotal, setByBookingTotal] = React.useState(0);
  const [byBookingPages, setByBookingPages] = React.useState(1);
  const [byBookingPage, setByBookingPage] = React.useState(1);
  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [projectId, setProjectId] = React.useState('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');

  // Tab 2: Ledger
  const [ledgerRows, setLedgerRows] = React.useState<PartnerCommissionLedgerItem[]>([]);
  const [ledgerTotal, setLedgerTotal] = React.useState(0);
  const [ledgerPages, setLedgerPages] = React.useState(1);
  const [ledgerPage, setLedgerPage] = React.useState(1);
  const [entryType, setEntryType] = React.useState('all');
  const [ledgerBookingId, setLedgerBookingId] = React.useState('all');
  const [ledgerYear, setLedgerYear] = React.useState('all');
  const [ledgerQuarter, setLedgerQuarter] = React.useState('all');

  // Tab 3: True-Ups
  const [trueUpRows, setTrueUpRows] = React.useState<PartnerQuarterlyTrueUpItem[]>([]);
  const [trueUpTotal, setTrueUpTotal] = React.useState(0);
  const [trueUpPages, setTrueUpPages] = React.useState(1);
  const [trueUpPage, setTrueUpPage] = React.useState(1);
  const [trueUpYear, setTrueUpYear] = React.useState('all');
  const [trueUpQuarter, setTrueUpQuarter] = React.useState('all');
  const [trueUpStatus, setTrueUpStatus] = React.useState('all');
  const [selectedTrueUp, setSelectedTrueUp] = React.useState<PartnerQuarterlyTrueUpItem | null>(null);

  // Tab 4: Campaigns
  const [campaignRows, setCampaignRows] = React.useState<PartnerCampaignBonusItem[]>([]);
  const [campaignFilterId, setCampaignFilterId] = React.useState('all');
  const [campaignStatus, setCampaignStatus] = React.useState('all');

  const [loading, setLoading] = React.useState(true);

  const loadMeta = React.useCallback(async () => {
    try {
      const [sumRes, fltRes] = await Promise.all([
        partnerCommissionApi.getSummary(),
        partnerCommissionApi.getFilters(),
      ]);
      setSummary(sumRes);
      setFiltersData(fltRes);
    } catch {
      setErrorMsg('Failed to load commission summary.');
    }
  }, []);

  const loadActiveTab = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (activeTab === 'by_booking') {
        const res = await partnerCommissionApi.listByBooking({
          search: search.trim() || undefined,
          status: status !== 'all' ? status : undefined,
          project_id: projectId !== 'all' ? Number(projectId) : undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          page: byBookingPage,
          limit: 20,
        });
        setByBookingRows(res.data);
        setByBookingTotal(res.pagination.total);
        setByBookingPages(res.pagination.total_pages);
      } else if (activeTab === 'ledger') {
        const res = await partnerCommissionApi.listLedger({
          entry_type: entryType !== 'all' ? entryType : undefined,
          booking_id: ledgerBookingId !== 'all' ? Number(ledgerBookingId) : undefined,
          period_year: ledgerYear !== 'all' ? Number(ledgerYear) : undefined,
          period_quarter: ledgerQuarter !== 'all' ? Number(ledgerQuarter) : undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          page: ledgerPage,
          limit: 20,
        });
        setLedgerRows(res.data);
        setLedgerTotal(res.pagination.total);
        setLedgerPages(res.pagination.total_pages);
      } else if (activeTab === 'true_ups') {
        const res = await partnerCommissionApi.listTrueUps({
          period_year: trueUpYear !== 'all' ? Number(trueUpYear) : undefined,
          period_quarter: trueUpQuarter !== 'all' ? Number(trueUpQuarter) : undefined,
          status: trueUpStatus !== 'all' ? trueUpStatus : undefined,
          page: trueUpPage,
          limit: 20,
        });
        setTrueUpRows(res.data);
        setTrueUpTotal(res.pagination.total);
        setTrueUpPages(res.pagination.total_pages);
      } else {
        const res = await partnerCommissionApi.listCampaigns({
          campaign_id: campaignFilterId !== 'all' ? Number(campaignFilterId) : undefined,
          status: campaignStatus !== 'all' ? campaignStatus : undefined,
        });
        setCampaignRows(res.data);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load commission records. Please retry.',
      );
    } finally {
      setLoading(false);
    }
  }, [
    activeTab,
    search,
    status,
    projectId,
    dateFrom,
    dateTo,
    byBookingPage,
    entryType,
    ledgerBookingId,
    ledgerYear,
    ledgerQuarter,
    ledgerPage,
    trueUpYear,
    trueUpQuarter,
    trueUpStatus,
    trueUpPage,
    campaignFilterId,
    campaignStatus,
  ]);

  React.useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  React.useEffect(() => {
    void loadActiveTab();
  }, [loadActiveTab]);

  const projectOptions = React.useMemo<DropdownOption[]>(() => [
    { value: 'all', label: 'All Projects' },
    ...(filtersData?.projects?.map((p) => ({ value: String(p.id), label: p.name })) ?? []),
  ], [filtersData]);

  const statusOptions = React.useMemo<DropdownOption[]>(() => [
    { value: 'all', label: 'All Statuses' },
    ...(filtersData?.statuses?.map((s) => ({ value: s.value, label: s.label })) ?? []),
  ], [filtersData]);

  const entryTypeOptions = React.useMemo<DropdownOption[]>(() => [
    { value: 'all', label: 'All Entry Types' },
    ...(filtersData?.entry_types?.map((e) => ({ value: e.value, label: e.label })) ?? []),
  ], [filtersData]);

  const yearOptions = React.useMemo<DropdownOption[]>(() => [
    { value: 'all', label: 'All Years' },
    ...(filtersData?.period_years?.map((y) => ({ value: String(y), label: String(y) })) ?? []),
  ], [filtersData]);

  const quarterOptions: DropdownOption[] = [
    { value: 'all', label: 'All Quarters' },
    { value: '1', label: 'Q1' },
    { value: '2', label: 'Q2' },
    { value: '3', label: 'Q3' },
    { value: '4', label: 'Q4' },
  ];

  const bookingOptions = React.useMemo<DropdownOption[]>(() => [
    { value: 'all', label: 'All Bookings' },
    ...(filtersData?.bookings?.map((b) => ({ value: String(b.id), label: b.booking_code })) ?? []),
  ], [filtersData]);

  const campaignOptions = React.useMemo<DropdownOption[]>(() => [
    { value: 'all', label: 'All Campaigns' },
    ...(filtersData?.campaigns?.map((c) => ({ value: String(c.id), label: c.name })) ?? []),
  ], [filtersData]);

  const byBookingColumns: DataTableColumn<PartnerCommissionByBookingItem>[] = [
    {
      key: 'booking',
      header: 'Booking',
      cell: (row) => (
        <Link
          href={`/partner/commissions/${encodeRouteId(row.id)}`}
          className="font-mono text-xs font-semibold text-primary hover:underline"
        >
          {row.booking.booking_code}
        </Link>
      ),
    },
    {
      key: 'project',
      header: 'Project',
      cell: (row) => <span className="text-sm text-foreground">{row.project.name}</span>,
    },
    {
      key: 'agreement_value',
      header: 'Agreement Value',
      cell: (row) => <span className="text-sm tabular-nums">{formatInr(row.agreement_value)}</span>,
    },
    {
      key: 'rate',
      header: 'Rate',
      cell: (row) => <span className="text-sm tabular-nums">{row.applicable_rate.toFixed(2)}%</span>,
    },
    {
      key: 'bonus',
      header: 'Bonus',
      cell: (row) => {
        const totalBonus = row.flat_bonus_amount + row.extra_rate_bonus_amount + row.campaign_bonus_amount;
        return <span className="text-sm tabular-nums">{formatInr(totalBonus)}</span>;
      },
    },
    {
      key: 'total',
      header: 'Total Commission',
      cell: (row) => (
        <span className="font-semibold text-foreground tabular-nums">
          {formatInr(row.total_amount)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <span
          className={cn(
            'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium',
            getCommissionBadgeClass(row.status),
          )}
        >
          {row.status_display}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cell: (row) => (
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/partner/commissions/${encodeRouteId(row.id)}`}>
            <Eye className="mr-1 h-3.5 w-3.5" /> View
          </Link>
        </Button>
      ),
    },
  ];

  const ledgerColumns: DataTableColumn<PartnerCommissionLedgerItem>[] = [
    {
      key: 'date',
      header: 'Date',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {new Date(row.entry_date).toLocaleDateString('en-IN')}
        </span>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      cell: (row) => (
        <span className="inline-flex items-center rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs font-medium text-foreground">
          {row.entry_type_display}
        </span>
      ),
    },
    {
      key: 'booking',
      header: 'Booking',
      cell: (row) =>
        row.booking ? (
          <Link
            href={`/partner/bookings/${encodeRouteId(row.booking.id)}`}
            className="font-mono text-xs font-medium text-primary hover:underline"
          >
            {row.booking.booking_code}
          </Link>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      key: 'period',
      header: 'Period',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.period_quarter && row.period_year
            ? `Q${row.period_quarter} ${row.period_year}`
            : row.period_month && row.period_year
              ? `${row.period_month}/${row.period_year}`
              : '—'}
        </span>
      ),
    },
    {
      key: 'rate',
      header: 'Rate',
      cell: (row) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {row.rate_applied !== null && row.rate_applied !== undefined ? `${row.rate_applied}%` : '—'}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      cell: (row) => (
        <span
          className={cn(
            'font-semibold tabular-nums',
            row.amount < 0 ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-400',
          )}
        >
          {row.amount >= 0 ? `+${formatInr(row.amount)}` : formatInr(row.amount)}
        </span>
      ),
    },
    {
      key: 'running_balance',
      header: 'Running Balance',
      className: 'text-right',
      cell: (row) => (
        <span className="font-medium text-foreground tabular-nums">
          {row.running_balance !== undefined ? formatInr(row.running_balance) : '—'}
        </span>
      ),
    },
  ];

  const trueUpColumns: DataTableColumn<PartnerQuarterlyTrueUpItem>[] = [
    {
      key: 'period',
      header: 'Period',
      cell: (row) => (
        <span className="font-medium text-foreground">
          Q{row.period.quarter} {row.period.year}
        </span>
      ),
    },
    {
      key: 'rule',
      header: 'Project / Rule',
      cell: (row) => (
        <div>
          <p className="text-sm font-medium text-foreground">{row.commission_rule.rule_name}</p>
          <p className="font-mono text-xs text-muted-foreground">{row.commission_rule.rule_code}</p>
        </div>
      ),
    },
    {
      key: 'units',
      header: 'Units',
      cell: (row) => <span className="text-sm tabular-nums">{row.total_units}</span>,
    },
    {
      key: 'total_due',
      header: 'Total Due',
      cell: (row) => <span className="text-sm tabular-nums">{formatInr(row.components.total_commission_due)}</span>,
    },
    {
      key: 'delta',
      header: 'True-Up Delta',
      cell: (row) => (
        <span className="font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
          +{formatInr(row.delta_amount)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <span
          className={cn(
            'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium',
            getCommissionBadgeClass(row.status),
          )}
        >
          {row.status_display}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Details',
      className: 'text-right',
      cell: (row) => (
        <Button variant="ghost" size="sm" onClick={() => setSelectedTrueUp(row)}>
          <Eye className="mr-1 h-3.5 w-3.5" /> View
        </Button>
      ),
    },
  ];

  const campaignColumns: DataTableColumn<PartnerCampaignBonusItem>[] = [
    {
      key: 'name',
      header: 'Campaign',
      cell: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.name}</p>
          {row.description ? (
            <p className="text-xs text-muted-foreground">{row.description}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      cell: (row) => (
        <span className="text-xs uppercase text-muted-foreground">
          {row.bonus_type === 'flat' ? 'Flat' : 'Extra %'}
        </span>
      ),
    },
    {
      key: 'value',
      header: 'Value',
      cell: (row) => (
        <span className="text-sm tabular-nums">
          {row.bonus_type === 'flat' ? formatInr(row.bonus_value) : `${row.bonus_value}%`}
        </span>
      ),
    },
    {
      key: 'period',
      header: 'Period',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.start_date} – {row.end_date}
        </span>
      ),
    },
    {
      key: 'earned',
      header: 'Earned Amount',
      cell: (row) => (
        <span className="font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
          {formatInr(row.earned_amount)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <span
          className={cn(
            'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium',
            getCommissionBadgeClass(row.status),
          )}
        >
          {row.status === 'applied' ? 'Applied' : 'Pending'}
        </span>
      ),
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="My Commission"
        description="Read-only commission ledger, booking breakdowns, quarterly true-ups, and campaign bonuses."
      />

      {/* 4 KPI Cards (All-time) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Total Earned (All-time)</p>
          <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
            {summary ? formatInr(summary.total_earned) : '—'}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Payable</p>
          <p className="mt-1 text-2xl font-bold text-blue-600 tabular-nums dark:text-blue-400">
            {summary ? formatInr(summary.payable) : '—'}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Paid</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
            {summary ? formatInr(summary.paid) : '—'}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Clawback Pending</p>
          <p className="mt-1 text-2xl font-bold text-destructive tabular-nums">
            {summary ? formatInr(summary.clawback_pending) : '—'}
          </p>
        </Card>
      </div>

      {/* Available for Payout Banner */}
      <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Available for Payout</p>
          <p className="text-xl font-bold text-foreground tabular-nums">
            {summary ? formatInr(summary.available_for_payout) : '₹0'}
          </p>
        </div>
        {summary && summary.available_for_payout > 0 ? (
          <Button asChild size="sm">
            <Link href="/partner/payouts">
              Request Payout <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Link>
          </Button>
        ) : null}
      </Card>

      {/* 4 Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {(
          [
            { id: 'by_booking', label: 'By Booking' },
            { id: 'ledger', label: 'Ledger Entries' },
            { id: 'true_ups', label: 'True-Ups' },
            { id: 'campaigns', label: 'Campaigns' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
              activeTab === tab.id
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMsg ? (
        <Card className="flex items-center justify-between border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <span>{errorMsg}</span>
          <Button variant="outline" size="sm" onClick={() => void loadActiveTab()}>
            Retry
          </Button>
        </Card>
      ) : null}

      {/* Tab 1: By Booking */}
      {activeTab === 'by_booking' ? (
        <>
          <Card className="p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
              <div className="space-y-1.5 md:col-span-2">
                <Label>Search</Label>
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setByBookingPage(1);
                    }}
                    placeholder="Booking code or project name..."
                    className="pl-9"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <StaticDropdown
                  options={statusOptions}
                  value={status}
                  onChange={(val) => {
                    setStatus(String(val || 'all'));
                    setByBookingPage(1);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Project</Label>
                <StaticDropdown
                  options={projectOptions}
                  value={projectId}
                  onChange={(val) => {
                    setProjectId(String(val || 'all'));
                    setByBookingPage(1);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Date Range</Label>
                <DateRangePicker
                  from={dateFrom}
                  to={dateTo}
                  onChange={(range) => {
                    setDateFrom(range.from);
                    setDateTo(range.to);
                    setByBookingPage(1);
                  }}
                />
              </div>
            </div>
          </Card>

          <DataTable
            columns={byBookingColumns}
            data={byBookingRows}
            isLoading={loading}
            rowKey={(row) => row.id}
            emptyTitle="No commission earned yet"
            emptyDescription="Submit leads to start earning!"
          />

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Page {byBookingPage} of {byBookingPages} ({byBookingTotal} records)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={byBookingPage <= 1}
                onClick={() => setByBookingPage((p) => p - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={byBookingPage >= byBookingPages}
                onClick={() => setByBookingPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      ) : null}

      {/* Tab 2: Ledger Entries */}
      {activeTab === 'ledger' ? (
        <>
          <Card className="p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div className="space-y-1.5">
                <Label>Entry Type</Label>
                <StaticDropdown
                  options={entryTypeOptions}
                  value={entryType}
                  onChange={(val) => {
                    setEntryType(String(val || 'all'));
                    setLedgerPage(1);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Booking</Label>
                <StaticDropdown
                  options={bookingOptions}
                  value={ledgerBookingId}
                  onChange={(val) => {
                    setLedgerBookingId(String(val || 'all'));
                    setLedgerPage(1);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Year</Label>
                <StaticDropdown
                  options={yearOptions}
                  value={ledgerYear}
                  onChange={(val) => {
                    setLedgerYear(String(val || 'all'));
                    setLedgerPage(1);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Quarter</Label>
                <StaticDropdown
                  options={quarterOptions}
                  value={ledgerQuarter}
                  onChange={(val) => {
                    setLedgerQuarter(String(val || 'all'));
                    setLedgerPage(1);
                  }}
                />
              </div>
            </div>
          </Card>

          <DataTable
            columns={ledgerColumns}
            data={ledgerRows}
            isLoading={loading}
            rowKey={(row) => row.id}
            emptyTitle="No ledger entries yet"
          />

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Page {ledgerPage} of {ledgerPages} ({ledgerTotal} entries)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={ledgerPage <= 1}
                onClick={() => setLedgerPage((p) => p - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={ledgerPage >= ledgerPages}
                onClick={() => setLedgerPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      ) : null}

      {/* Tab 3: Quarterly True-Ups */}
      {activeTab === 'true_ups' ? (
        <>
          <Card className="p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Period Year</Label>
                <StaticDropdown
                  options={yearOptions}
                  value={trueUpYear}
                  onChange={(val) => {
                    setTrueUpYear(String(val || 'all'));
                    setTrueUpPage(1);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Quarter</Label>
                <StaticDropdown
                  options={quarterOptions}
                  value={trueUpQuarter}
                  onChange={(val) => {
                    setTrueUpQuarter(String(val || 'all'));
                    setTrueUpPage(1);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <StaticDropdown
                  options={[
                    { value: 'all', label: 'All Statuses' },
                    { value: 'calculated', label: 'Pending' },
                    { value: 'paid', label: 'Paid' },
                    { value: 'reversed', label: 'Reversed' },
                  ]}
                  value={trueUpStatus}
                  onChange={(val) => {
                    setTrueUpStatus(String(val || 'all'));
                    setTrueUpPage(1);
                  }}
                />
              </div>
            </div>
          </Card>

          <DataTable
            columns={trueUpColumns}
            data={trueUpRows}
            isLoading={loading}
            rowKey={(row) => row.id}
            emptyTitle="No quarterly true-ups yet"
          />

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Page {trueUpPage} of {trueUpPages} ({trueUpTotal} records)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={trueUpPage <= 1}
                onClick={() => setTrueUpPage((p) => p - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={trueUpPage >= trueUpPages}
                onClick={() => setTrueUpPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>

          {selectedTrueUp ? (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <Card className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto p-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-foreground">
                    True-Up Breakdown · Q{selectedTrueUp.period.quarter} {selectedTrueUp.period.year}
                  </h3>
                  <Button variant="ghost" size="sm" onClick={() => setSelectedTrueUp(null)}>
                    Close
                  </Button>
                </div>
                <div className="space-y-2 text-xs">
                  <p>
                    <span className="text-muted-foreground">Rule:</span>{' '}
                    <strong>{selectedTrueUp.commission_rule.rule_name}</strong>
                  </p>
                  <p>
                    <span className="text-muted-foreground">Total Units:</span>{' '}
                    <strong>{selectedTrueUp.total_units}</strong>
                  </p>
                  <div className="border-t border-border pt-2 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Base Commission Due</span>
                      <span className="tabular-nums">{formatInr(selectedTrueUp.components.base_commission_due)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Flat Bonus Due</span>
                      <span className="tabular-nums">{formatInr(selectedTrueUp.components.flat_bonus_due)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Extra Rate Bonus Due</span>
                      <span className="tabular-nums">{formatInr(selectedTrueUp.components.extra_rate_bonus_due)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Campaign Bonuses Due</span>
                      <span className="tabular-nums">{formatInr(selectedTrueUp.components.campaign_bonuses_due)}</span>
                    </div>
                    <div className="flex justify-between border-t border-border pt-1 font-semibold">
                      <span>Total Commission Due</span>
                      <span className="tabular-nums">{formatInr(selectedTrueUp.components.total_commission_due)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Advances Paid</span>
                      <span className="tabular-nums">-{formatInr(selectedTrueUp.advances_paid)}</span>
                    </div>
                    <div className="flex justify-between border-t border-border pt-1 font-bold text-emerald-600 dark:text-emerald-400">
                      <span>True-Up Delta</span>
                      <span className="tabular-nums">+{formatInr(selectedTrueUp.delta_amount)}</span>
                    </div>
                  </div>
                </div>
              </Card>
            </div>
          ) : null}
        </>
      ) : null}

      {/* Tab 4: Campaign Bonuses */}
      {activeTab === 'campaigns' ? (
        <>
          <Card className="p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Campaign</Label>
                <StaticDropdown
                  options={campaignOptions}
                  value={campaignFilterId}
                  onChange={(val) => setCampaignFilterId(String(val || 'all'))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <StaticDropdown
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'applied', label: 'Applied' },
                    { value: 'pending', label: 'Pending' },
                  ]}
                  value={campaignStatus}
                  onChange={(val) => setCampaignStatus(String(val || 'all'))}
                />
              </div>
            </div>
          </Card>

          <DataTable
            columns={campaignColumns}
            data={campaignRows}
            isLoading={loading}
            rowKey={(row) => row.id}
            emptyTitle="No campaign bonuses earned yet"
          />
        </>
      ) : null}
    </PageContainer>
  );
}
