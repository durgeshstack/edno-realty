'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Clock,
  Eye,
  Loader2,
  Plus,
  Search,
} from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { DateRangePicker } from '@/components/common/date-range-picker';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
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
import { encodeRouteId } from '@/lib/url-id';
import { cn } from '@/lib/utils';
import {
  partnerLeadsApi,
  type PartnerLeadFiltersResponse,
  type PartnerLeadListItem,
  type PartnerLeadStatsResponse,
} from '../api/partner-leads-api';

const PROPERTY_TYPE_OPTIONS: DropdownOption<string>[] = [
  { value: 'Any', label: 'Any' },
  { value: '2 BHK', label: '2 BHK' },
  { value: '3 BHK', label: '3 BHK' },
  { value: 'Villa', label: 'Villa' },
  { value: 'Plot', label: 'Plot' },
  { value: 'Commercial', label: 'Commercial' },
];

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'new':
    case 'partner_paid':
      return 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';
    case 'booking_completed':
    case 'booking_verified':
    case 'commission_received':
      return 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400';
    case 'not_interested':
    case 'lost':
    case 'cancelled':
    case 'duplicate':
    case 'invalid':
      return 'border-destructive/20 bg-destructive/10 text-destructive';
    default:
      return 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400';
  }
}

function formatRelative(iso: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function PartnerLeadsPage(): React.JSX.Element {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get('status') ?? 'all';
  const prefillProjectId = searchParams.get('project_id') ?? '';
  const openSubmitOnLoad = searchParams.get('openSubmitModal') === 'true';

  const [leads, setLeads] = React.useState<PartnerLeadListItem[]>([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [stats, setStats] = React.useState<PartnerLeadStatsResponse | null>(null);
  const [filtersData, setFiltersData] = React.useState<PartnerLeadFiltersResponse | null>(null);

  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState(initialStatus);
  const [projectId, setProjectId] = React.useState<string>('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [toast, setToast] = React.useState<{ ok: boolean; text: string } | null>(null);

  // Submit Lead Modal state
  const [submitOpen, setSubmitOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [customerName, setCustomerName] = React.useState('');
  const [customerMobile, setCustomerMobile] = React.useState('');
  const [customerEmail, setCustomerEmail] = React.useState('');
  const [cityId, setCityId] = React.useState<string>('');
  const [selectedProjectId, setSelectedProjectId] = React.useState<string>('');
  const [propertyType, setPropertyType] = React.useState<string>('Any');
  const [budgetMin, setBudgetMin] = React.useState('');
  const [budgetMax, setBudgetMax] = React.useState('');
  const [preferredLocation, setPreferredLocation] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [consentGiven, setConsentGiven] = React.useState(false);

  const loadList = React.useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, statsRes] = await Promise.all([
        partnerLeadsApi.list({
          search: search.trim() || undefined,
          status: status !== 'all' ? status : undefined,
          project_id: projectId !== 'all' ? Number(projectId) : undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          page,
          limit: 20,
        }),
        partnerLeadsApi.getStats(),
      ]);
      setLeads(listRes.data);
      setTotal(listRes.pagination.total);
      setTotalPages(listRes.pagination.total_pages);
      setStats(statsRes);
    } catch {
      // keep state
    } finally {
      setLoading(false);
    }
  }, [search, status, projectId, dateFrom, dateTo, page]);

  React.useEffect(() => {
    void loadList();
  }, [loadList]);

  const [filtersLoading, setFiltersLoading] = React.useState(true);

  const loadFilters = React.useCallback(() => {
    setFiltersLoading(true);
    return partnerLeadsApi
      .getFilters()
      .then((res) => {
        setFiltersData(res);
        if (prefillProjectId) {
          const matched = res.projects_in_mapped_cities.find(
            (p) => String(p.id) === prefillProjectId,
          );
          if (matched) {
            setCityId(String(matched.city_id));
            setSelectedProjectId(String(matched.id));
            if (openSubmitOnLoad) setSubmitOpen(true);
            return;
          }
        }
        if (res.mapped_cities[0]) {
          setCityId((prev) => prev || String(res.mapped_cities[0]!.id));
        }
      })
      .catch(() => undefined)
      .finally(() => setFiltersLoading(false));
  }, [prefillProjectId, openSubmitOnLoad]);

  React.useEffect(() => {
    void loadFilters();
  }, [loadFilters]);

  React.useEffect(() => {
    if (submitOpen && !filtersData) {
      void loadFilters();
    }
  }, [submitOpen, filtersData, loadFilters]);

  const cityOptions = React.useMemo<DropdownOption<string>[]>(
    () =>
      (filtersData?.mapped_cities ?? []).map((c) => ({
        value: String(c.id),
        label: c.state_code ? `${c.name} (${c.state_code})` : c.name,
      })),
    [filtersData],
  );

  const modalProjectOptions = React.useMemo<DropdownOption<string>[]>(() => {
    const cid = Number(cityId);
    return (filtersData?.projects_in_mapped_cities ?? [])
      .filter((p) => !cid || p.city_id === cid)
      .map((p) => ({ value: String(p.id), label: p.name }));
  }, [filtersData, cityId]);

  const filterProjectOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: 'all', label: 'All Projects' },
      ...(filtersData?.projects_in_mapped_cities ?? []).map((p) => ({
        value: String(p.id),
        label: p.name,
      })),
    ],
    [filtersData],
  );

  const statusOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: 'all', label: 'All Statuses' },
      { value: 'approved', label: 'Approved' },
      ...(filtersData?.statuses ?? []),
    ],
    [filtersData],
  );

  function resetModalForm() {
    setCustomerName('');
    setCustomerMobile('');
    setCustomerEmail('');
    setSelectedProjectId('');
    setPropertyType('Any');
    setBudgetMin('');
    setBudgetMax('');
    setPreferredLocation('');
    setNotes('');
    setConsentGiven(false);
    setFormError(null);
  }

  async function handleSubmitLead(e: React.FormEvent) {
    e.preventDefault();
    if (!consentGiven) {
      setFormError('Customer contact consent is mandatory.');
      return;
    }
    if (!cityId || !selectedProjectId) {
      setFormError('Please select a mapped city and project.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await partnerLeadsApi.submit({
        customer_name: customerName.trim(),
        customer_mobile: customerMobile.trim(),
        customer_email: customerEmail.trim() || null,
        city_id: Number(cityId),
        project_id: Number(selectedProjectId),
        property_type: propertyType !== 'Any' ? propertyType : null,
        budget_min: budgetMin ? Number(budgetMin) : null,
        budget_max: budgetMax ? Number(budgetMax) : null,
        preferred_location: preferredLocation.trim() || null,
        notes: notes.trim() || null,
        consent_given: consentGiven,
      });
      setSubmitOpen(false);
      resetModalForm();
      setToast({ ok: true, text: res.message });
      showFeedbackFromNotice(res.message);
      if (page !== 1) {
        setPage(1);
      } else {
        await loadList();
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to submit lead.');
    } finally {
      setSubmitting(false);
    }
  }

  const columns: DataTableColumn<PartnerLeadListItem>[] = [
    {
      key: 'lead_code',
      header: 'Lead Code',
      cell: (row) => (
        <Link
          href={`/partner/leads/${encodeRouteId(row.id)}`}
          className="font-mono text-xs font-semibold text-primary hover:underline"
        >
          {row.lead_code}
        </Link>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      cell: (row) => (
        <div>
          <p className="text-sm font-medium text-foreground">{row.customer.name}</p>
          <p className="font-mono text-xs text-muted-foreground">{row.customer.mobile}</p>
        </div>
      ),
    },
    {
      key: 'project',
      header: 'Project',
      cell: (row) => <span className="text-sm text-foreground">{row.project?.name ?? '—'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium',
              getStatusBadgeClass(row.status),
            )}
          >
            {row.status_display}
          </span>
          {row.duplicate_status === 'pending_review' ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
              <Clock className="h-3 w-3" /> Duplicate review
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'submitted_at',
      header: 'Submitted',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">{formatRelative(row.submitted_at)}</span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cell: (row) => (
        <Button size="sm" variant="ghost" asChild>
          <Link href={`/partner/leads/${encodeRouteId(row.id)}`}>
            <Eye className="mr-1 h-3.5 w-3.5" /> View
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="My Leads"
        description="Submit buyer leads in your mapped cities and track real-time status & attribution."
        actions={
          <Button
            size="sm"
            onClick={() => {
              resetModalForm();
              setSubmitOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" /> Submit Lead
          </Button>
        }
      />

      {toast ? (
        <div
          role="status"
          className={
            toast.ok
              ? 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400'
              : 'rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'
          }
        >
          {toast.text}
        </div>
      ) : null}

      {/* 4 Mini KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Total Leads</p>
          <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
            {stats?.total_leads ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Approved</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {stats?.approved_leads ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Duplicate Pending</p>
          <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {stats?.duplicate_pending ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Confirmed Bookings</p>
          <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
            {stats?.bookings_confirmed ?? 0}
          </p>
        </Card>
      </div>

      {/* Filters */}
      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="space-y-1">
          <Label className="text-xs">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Code, name, mobile..."
              className="pl-8"
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Status</Label>
          <StaticDropdown<string>
            options={statusOptions}
            value={status}
            onChange={(v) => {
              setStatus(typeof v === 'string' ? v : 'all');
              setPage(1);
            }}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Project</Label>
          <StaticDropdown<string>
            options={filterProjectOptions}
            value={projectId}
            onChange={(v) => {
              setProjectId(typeof v === 'string' ? v : 'all');
              setPage(1);
            }}
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-xs">Date Range</Label>
          <DateRangePicker
            id="pl-date-range"
            from={dateFrom}
            to={dateTo}
            onChange={(range) => {
              setDateFrom(range.from);
              setDateTo(range.to);
              setPage(1);
            }}
          />
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={leads}
        rowKey={(r) => String(r.id)}
        isLoading={loading && leads.length === 0}
        pagination={{ page, totalPages, total, onPageChange: setPage }}
        emptyTitle="No leads yet"
        emptyDescription="Start submitting leads in your mapped cities to earn commission."
      />

      {/* Submit New Lead Modal */}
      <Dialog open={submitOpen} onOpenChange={setSubmitOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Submit New Lead</DialogTitle>
            <DialogDescription>
              Leads are attributed with a 90-day lock and verified against duplicates.
            </DialogDescription>
          </DialogHeader>

          {filtersLoading && !filtersData ? (
            <div className="rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
              Loading mapped cities...
            </div>
          ) : cityOptions.length === 0 ? (
            <div className="rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
              No cities mapped yet. Contact Super Admin to map cities to your partner account.
            </div>
          ) : (
            <form onSubmit={handleSubmitLead} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="lead-cust-name" className="text-xs">Customer Name *</Label>
                  <Input
                    id="lead-cust-name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Rahul Sharma"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="lead-cust-mobile" className="text-xs">Customer Mobile *</Label>
                  <Input
                    id="lead-cust-mobile"
                    value={customerMobile}
                    onChange={(e) => setCustomerMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="9876543210"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="lead-cust-email" className="text-xs">Customer Email</Label>
                  <Input
                    id="lead-cust-email"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="rahul@example.com"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">City *</Label>
                  <StaticDropdown<string>
                    options={cityOptions}
                    value={cityId}
                    onChange={(v) => {
                      setCityId(typeof v === 'string' ? v : '');
                      setSelectedProjectId('');
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Project *</Label>
                  <StaticDropdown<string>
                    options={
                      modalProjectOptions.length > 0
                        ? modalProjectOptions
                        : [{ value: '', label: 'No active projects in this city' }]
                    }
                    value={selectedProjectId}
                    onChange={(v) => setSelectedProjectId(typeof v === 'string' ? v : '')}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Property Type</Label>
                  <StaticDropdown<string>
                    options={PROPERTY_TYPE_OPTIONS}
                    value={propertyType}
                    onChange={(v) => setPropertyType(typeof v === 'string' ? v : 'Any')}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="lead-pref-loc" className="text-xs">Preferred Location</Label>
                  <Input
                    id="lead-pref-loc"
                    value={preferredLocation}
                    onChange={(e) => setPreferredLocation(e.target.value)}
                    placeholder="Ajmer Road"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="lead-bmin" className="text-xs">Budget Min (₹)</Label>
                  <Input
                    id="lead-bmin"
                    type="number"
                    value={budgetMin}
                    onChange={(e) => setBudgetMin(e.target.value)}
                    placeholder="4000000"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="lead-bmax" className="text-xs">Budget Max (₹)</Label>
                  <Input
                    id="lead-bmax"
                    type="number"
                    value={budgetMax}
                    onChange={(e) => setBudgetMax(e.target.value)}
                    placeholder="5000000"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="lead-notes" className="text-xs">Notes</Label>
                  <textarea
                    id="lead-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Customer requirement notes..."
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={consentGiven}
                  onChange={(e) => setConsentGiven(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I confirm that this customer has given consent to be contacted by the company and its team regarding this property enquiry. *
                </span>
              </label>

              {formError ? (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {formError}
                </p>
              ) : null}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setSubmitOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting || !consentGiven}>
                  {submitting ? (
                    <>
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    'Submit Lead'
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
