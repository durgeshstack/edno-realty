'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  ClipboardCheck,
  Edit,
  Eye,
  FileSpreadsheet,
  LogOut,
  Mail,
  MapPin,
  MoreVertical,
  Plus,
  Power,
  RotateCcw,
  Trash2,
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
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { encodeRouteId } from '@/lib/url-id';
import { cn } from '@/lib/utils';
import { useCitiesStore } from '@/features/cities/stores/cities-store';
import { formatINR } from '../data/mock-partners-data';
import { usePartnersStore } from '../stores/partners-store';
import type {
  PartnerCategory,
  PartnerDeleteBlockDetails,
  PartnerRecord,
  PartnerStatus,
} from '../types';
import {
  AddPartnerCitiesModal,
  DeletePartnerBlockedModal,
  DirectCreatePartnerModal,
  EditPartnerModal,
  mergePartnerCities,
} from './partner-modals';

const CATEGORY_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Categories' },
  { value: 'professional', label: 'Professional' },
  { value: 'individual', label: 'Individual' },
];

const STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'pending_password_setup', label: 'Pending Setup' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'deactivated', label: 'Deactivated' },
];

export function PartnerStatusBadge({ status }: { status: PartnerStatus }): React.JSX.Element {
  const styles: Record<PartnerStatus, string> = {
    active: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
    pending_password_setup: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
    suspended: 'bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/20',
    deactivated: 'bg-slate-500/10 text-slate-700 dark:text-slate-400 border-slate-500/20',
    deleted: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
  };
  const labels: Record<PartnerStatus, string> = {
    active: 'Active',
    pending_password_setup: 'Pending Setup',
    suspended: 'Suspended',
    deactivated: 'Deactivated',
    deleted: 'Deleted',
  };
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium', styles[status])}>
      {labels[status]}
    </span>
  );
}

export function PartnerCategoryBadge({ category }: { category: PartnerCategory }): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize',
        category === 'professional'
          ? 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400'
          : 'border-violet-500/20 bg-violet-500/10 text-violet-700 dark:text-violet-400',
      )}
    >
      {category}
    </span>
  );
}

export function PartnersListPage(): React.JSX.Element {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const partners = usePartnersStore((s) => s.partners);
  const pendingRequests = usePartnersStore((s) => s.pendingRequests);
  const isLoading = usePartnersStore((s) => s.isLoading);
  const loadError = usePartnersStore((s) => s.error);
  const isUnauthorized = usePartnersStore((s) => s.isUnauthorized);
  const loadPartners = usePartnersStore((s) => s.loadPartners);
  const directCreatePartnerAsync = usePartnersStore((s) => s.directCreatePartnerAsync);
  const updatePartnerAsync = usePartnersStore((s) => s.updatePartnerAsync);
  const changeStatusAsync = usePartnersStore((s) => s.changeStatusAsync);
  const softDeleteAsync = usePartnersStore((s) => s.softDeleteAsync);
  const restoreAsync = usePartnersStore((s) => s.restoreAsync);
  const addCitiesAsync = usePartnersStore((s) => s.addCitiesAsync);
  const resendInviteAsync = usePartnersStore((s) => s.resendInviteAsync);
  const forceLogoutAsync = usePartnersStore((s) => s.forceLogoutAsync);
  const storeCities = useCitiesStore((s) => s.cities);
  const loadCities = useCitiesStore((s) => s.loadCities);

  React.useEffect(() => {
    void loadCities(true);
    void loadPartners(true);
  }, [loadCities, loadPartners]);

  const CITY_FILTER_OPTIONS = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: 'all', label: 'All Cities' },
      ...mergePartnerCities(storeCities).map((c) => ({ value: String(c.id), label: c.name })),
    ],
    [storeCities],
  );

  const pendingCount = React.useMemo(
    () => pendingRequests.filter((r) => r.status === 'pending').length,
    [pendingRequests],
  );

  const [search, setSearch] = React.useState(searchParams.get('search') ?? '');
  const [categoryFilter, setCategoryFilter] = React.useState(searchParams.get('category') ?? 'all');
  const [statusFilter, setStatusFilter] = React.useState(searchParams.get('status') ?? 'all');
  const [cityFilter, setCityFilter] = React.useState(searchParams.get('city_id') ?? 'all');
  const [showDeleted, setShowDeleted] = React.useState(searchParams.get('show_deleted') === 'true');
  const [sortBy, setSortBy] = React.useState<string>('name');
  const [sortOrder, setSortOrder] = React.useState<SortDirection>('asc');

  const [createOpen, setCreateOpen] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState<PartnerRecord | null>(null);
  const [citiesTarget, setCitiesTarget] = React.useState<PartnerRecord | null>(null);
  const [deleteBlocked, setDeleteBlocked] = React.useState<{
    name: string;
    details: PartnerDeleteBlockDetails;
  } | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const showNotice = React.useCallback((msg: string) => {
    setNotice(msg);
    showFeedbackFromNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  }, []);

  React.useEffect(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (categoryFilter !== 'all') params.set('category', categoryFilter);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (cityFilter !== 'all') params.set('city_id', cityFilter);
    if (showDeleted) params.set('show_deleted', 'true');
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [search, categoryFilter, statusFilter, cityFilter, showDeleted, pathname, router]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return partners
      .filter((p) => {
        if (!showDeleted && p.status === 'deleted') return false;
        if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (cityFilter !== 'all' && !p.cities.some((c) => String(c.id) === cityFilter)) return false;
        if (q) {
          const hay = `${p.name} ${p.business_name} ${p.email} ${p.mobile} ${p.partner_code} ${p.referral_code}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortOrder === 'asc' ? 1 : -1;
        if (sortBy === 'leads') return (a.total_leads - b.total_leads) * dir;
        if (sortBy === 'bookings') return (a.bookings_count - b.bookings_count) * dir;
        if (sortBy === 'commission') return (a.commission_total - b.commission_total) * dir;
        return a.name.localeCompare(b.name) * dir;
      });
  }, [partners, showDeleted, categoryFilter, statusFilter, cityFilter, search, sortBy, sortOrder]);

  function handleSort(column: string): void {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortOrder('asc');
    }
  }

  function handleDelete(row: PartnerRecord): void {
    void softDeleteAsync(row.id).then((res) => {
      if (!res.ok && res.deleteBlocked) {
        setDeleteBlocked({ name: row.name, details: res.deleteBlocked });
        return;
      }
      if (res.ok) showNotice(`${row.name} moved to deleted.`);
      else showNotice(res.error ?? 'Could not delete partner.');
    });
  }

  const columns: DataTableColumn<PartnerRecord>[] = [
    {
      key: 'name',
      header: 'Partner',
      sortable: true,
      cell: (row) => (
        <div className="min-w-[180px]">
          <Link
            href={`/super-admin/partners/${encodeRouteId(row.id)}`}
            className="font-medium text-foreground hover:text-primary hover:underline"
          >
            {row.business_name || row.name}
          </Link>
          <p className="text-[11px] text-muted-foreground">
            {row.partner_code} · {row.name}
          </p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      cell: (row) => <PartnerCategoryBadge category={row.category} />,
    },
    {
      key: 'cities',
      header: 'Cities',
      cell: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.cities.length === 0 ? (
            <span className="text-xs text-muted-foreground">—</span>
          ) : (
            row.cities.slice(0, 2).map((c) => (
              <span
                key={c.id}
                className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-foreground"
              >
                {c.name}
              </span>
            ))
          )}
          {row.cities.length > 2 ? (
            <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
              +{row.cities.length - 2}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'leads',
      header: 'Leads',
      sortable: true,
      cell: (row) => <span className="tabular-nums text-sm">{row.total_leads}</span>,
    },
    {
      key: 'bookings',
      header: 'Bookings',
      sortable: true,
      cell: (row) => <span className="tabular-nums text-sm font-medium">{row.bookings_count}</span>,
    },
    {
      key: 'commission',
      header: 'Commission',
      sortable: true,
      cell: (row) => <span className="tabular-nums text-sm">{formatINR(row.commission_total)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <PartnerStatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
            <Link href={`/super-admin/partners/${encodeRouteId(row.id)}`} aria-label={`View ${row.name}`}>
              <Eye className="h-4 w-4" />
            </Link>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${row.name}`}>
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem asChild>
                <Link href={`/super-admin/partners/${encodeRouteId(row.id)}`}>
                  <Eye className="mr-2 h-4 w-4" /> View Details
                </Link>
              </DropdownMenuItem>
              {row.status !== 'deleted' ? (
                <>
                  <DropdownMenuItem onClick={() => setEditTarget(row)}>
                    <Edit className="mr-2 h-4 w-4" /> Edit Partner
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setCitiesTarget(row)}>
                    <MapPin className="mr-2 h-4 w-4" /> Add Cities
                  </DropdownMenuItem>
                  {row.status === 'pending_password_setup' ? (
                    <DropdownMenuItem
                      onClick={() => {
                        void resendInviteAsync(row.id).then((res) => {
                          if (res.ok) showNotice(`Setup email resent to ${row.email}.`);
                          else showNotice(res.error ?? 'Could not resend link.');
                        });
                      }}
                    >
                      <Mail className="mr-2 h-4 w-4" /> Resend Setup Link
                    </DropdownMenuItem>
                  ) : null}
                  {row.active_sessions.length > 0 ? (
                    <DropdownMenuItem
                      onClick={() => {
                        void forceLogoutAsync(row.id).then((res) => {
                          if (res.ok) showNotice(`Revoked ${res.sessionsRevoked ?? 0} session(s) for ${row.name}.`);
                          else showNotice(res.error ?? 'Could not revoke sessions.');
                        });
                      }}
                    >
                      <LogOut className="mr-2 h-4 w-4" /> Force Logout
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuSeparator />
                  {row.status === 'active' ? (
                    <DropdownMenuItem
                      onClick={() => {
                        void changeStatusAsync(row.id, 'suspended').then((res) => {
                          if (res.ok) showNotice(`${row.name} suspended.`);
                          else showNotice(res.error ?? 'Failed to suspend.');
                        });
                      }}
                    >
                      <Power className="mr-2 h-4 w-4" /> Suspend
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem
                      onClick={() => {
                        void changeStatusAsync(row.id, 'active').then((res) => {
                          if (res.ok) showNotice(`${row.name} activated.`);
                          else showNotice(res.error ?? 'Failed to activate.');
                        });
                      }}
                    >
                      <CheckCircle2 className="mr-2 h-4 w-4" /> Activate
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={() => handleDelete(row)}
                  >
                    <Trash2 className="mr-2 h-4 w-4" /> Delete Partner
                  </DropdownMenuItem>
                </>
              ) : (
                <DropdownMenuItem
                  onClick={() => {
                    void restoreAsync(row.id).then((res) => {
                      if (res.ok) showNotice(`${row.name} restored.`);
                      else showNotice(res.error ?? 'Failed to restore.');
                    });
                  }}
                >
                  <RotateCcw className="mr-2 h-4 w-4" /> Restore
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Partners"
        description="Manage approved channel partners, city mappings, performance, and direct onboarding."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/super-admin/partners/pending">
                <ClipboardCheck className="mr-1.5 h-4 w-4" />
                Pending Approvals
                {pendingCount > 0 ? (
                  <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-white">
                    {pendingCount}
                  </span>
                ) : null}
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => showNotice('Partner list Excel export queued (preview mode).')}
            >
              <FileSpreadsheet className="mr-1.5 h-4 w-4" />
              Export Excel
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Add Partner
            </Button>
          </div>
        }
      />

      {loadError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
        >
          <span>{loadError}</span>
          {isUnauthorized ? (
            <Link href="/login" className="underline">
              Sign in
            </Link>
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={() => void loadPartners(true)}>
              Retry
            </Button>
          )}
        </div>
      ) : null}

      {notice ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">
          {notice}
        </div>
      ) : null}

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-64">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search name, code, email..."
            />
          </div>
          <div className="w-40">
            <StaticDropdown<string>
              options={CATEGORY_OPTIONS}
              value={categoryFilter}
              onChange={(val) => setCategoryFilter((val as string) ?? 'all')}
              placeholder="Category"
            />
          </div>
          <div className="w-40">
            <StaticDropdown<string>
              options={CITY_FILTER_OPTIONS}
              value={cityFilter}
              onChange={(val) => setCityFilter((val as string) ?? 'all')}
              placeholder="City"
            />
          </div>
          <div className="w-44">
            <StaticDropdown<string>
              options={STATUS_OPTIONS}
              value={statusFilter}
              onChange={(val) => setStatusFilter((val as string) ?? 'all')}
              placeholder="Status"
            />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Switch
              id="show-deleted-partners"
              checked={showDeleted}
              onCheckedChange={setShowDeleted}
            />
            <Label htmlFor="show-deleted-partners" className="text-xs text-muted-foreground">
              Show Deleted
            </Label>
          </div>
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={filtered}
        rowKey={(row) => String(row.id)}
        isLoading={isLoading && partners.length === 0}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortChange={handleSort}
        emptyTitle="No partners found"
        emptyDescription="No partners match the selected filters."
      />

      <DirectCreatePartnerModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSubmit={async (input) => {
          const res = await directCreatePartnerAsync(input);
          if (res.ok) showNotice('Partner created and password setup email sent.');
          return res;
        }}
      />

      <EditPartnerModal
        partner={editTarget}
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
        onSubmit={async (id, input) => {
          const res = await updatePartnerAsync(id, input);
          if (res.ok) showNotice('Partner updated successfully.');
          return res;
        }}
      />

      <AddPartnerCitiesModal
        partner={citiesTarget}
        open={Boolean(citiesTarget)}
        onOpenChange={(open) => {
          if (!open) setCitiesTarget(null);
        }}
        onSubmit={async (id, cityIds) => {
          const res = await addCitiesAsync(id, cityIds);
          if (res.ok) showNotice('Cities added to partner.');
          return res;
        }}
      />

      <DeletePartnerBlockedModal
        open={Boolean(deleteBlocked)}
        onOpenChange={(open) => {
          if (!open) setDeleteBlocked(null);
        }}
        partnerName={deleteBlocked?.name ?? ''}
        details={deleteBlocked?.details ?? null}
      />
    </PageContainer>
  );
}
