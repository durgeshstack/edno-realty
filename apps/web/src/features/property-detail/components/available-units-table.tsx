'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/common/pagination';
import { EmptyState, ErrorState } from '@/components/common/states';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { formatRelativeTime } from '@/features/discovery/utils/format';
import { fetchProjectUnits } from '../api/property-detail.api';

interface AvailableUnitsTableProps {
  projectId: number;
  unitTypesAvailable: string[];
  onEnquire: () => void;
}

const BHK_OPTIONS = [
  { value: 'all', label: 'All BHK' },
  { value: '1', label: '1 BHK' },
  { value: '2', label: '2 BHK' },
  { value: '3', label: '3 BHK' },
  { value: '4+', label: '4+ BHK' },
];

const SORT_OPTIONS = [
  { value: 'unit_number:asc', label: 'Unit Number (A–Z)' },
  { value: 'area_sqft:asc', label: 'Area (Low–High)' },
  { value: 'price:asc', label: 'Price (Low–High)' },
  { value: 'price:desc', label: 'Price (High–Low)' },
];

function formatInrFull(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount) || amount <= 0) {
    return 'On request';
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function AvailableUnitsTable({
  projectId,
  unitTypesAvailable,
  onEnquire,
}: AvailableUnitsTableProps) {
  const [unitType, setUnitType] = React.useState('all');
  const [bhk, setBhk] = React.useState('all');
  const [sortValue, setSortValue] = React.useState('unit_number:asc');
  const [page, setPage] = React.useState(1);

  const [sortBy, sortOrder] = sortValue.split(':') as [
    'unit_number' | 'area_sqft' | 'price',
    'asc' | 'desc',
  ];

  const unitTypeOptions = React.useMemo(
    () => [
      { value: 'all', label: 'All Unit Types' },
      ...unitTypesAvailable.map((t) => ({ value: t, label: t })),
    ],
    [unitTypesAvailable],
  );

  const unitsQuery = useQuery({
    queryKey: ['customer-project-units', projectId, unitType, bhk, sortBy, sortOrder, page],
    queryFn: () =>
      fetchProjectUnits(projectId, {
        unit_type: unitType !== 'all' ? unitType : undefined,
        bhk: bhk !== 'all' ? bhk : undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        limit: 20,
      }),
    staleTime: 60 * 1000,
  });

  const rows = unitsQuery.data?.data ?? [];
  const pagination = unitsQuery.data?.pagination;
  const totalAvailable = unitsQuery.data?.summary.available_count ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-40">
            <StaticDropdown
              options={unitTypeOptions}
              value={unitType}
              onChange={(val) => {
                setUnitType(!val || Array.isArray(val) ? 'all' : String(val));
                setPage(1);
              }}
              searchable={false}
              clearable={false}
              className="h-9 rounded-lg bg-card text-xs font-medium"
            />
          </div>
          <div className="w-28">
            <StaticDropdown
              options={BHK_OPTIONS}
              value={bhk}
              onChange={(val) => {
                setBhk(!val || Array.isArray(val) ? 'all' : String(val));
                setPage(1);
              }}
              searchable={false}
              clearable={false}
              className="h-9 rounded-lg bg-card text-xs font-medium"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Sort:</span>
          <div className="w-44">
            <StaticDropdown
              options={SORT_OPTIONS}
              value={sortValue}
              onChange={(val) => {
                if (!val || Array.isArray(val)) return;
                setSortValue(String(val));
                setPage(1);
              }}
              searchable={false}
              clearable={false}
              className="h-9 rounded-lg bg-card text-xs font-medium"
            />
          </div>
        </div>
      </div>

      {unitsQuery.isError ? (
        <ErrorState
          title="Unable to load available units"
          onRetry={() => void unitsQuery.refetch()}
        />
      ) : unitsQuery.isLoading ? (
        <div className="space-y-2 rounded-xl border border-border p-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-10 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-6 w-6 text-muted-foreground" />}
          title={
            totalAvailable === 0
              ? 'No units available at this time'
              : 'No available units match selected filters'
          }
          description={
            totalAvailable === 0
              ? 'Contact our advisory team for latest inventory availability.'
              : 'Try resetting your unit type or BHK filter.'
          }
          action={
            totalAvailable === 0 ? (
              <Button type="button" size="sm" onClick={onEnquire}>
                Enquire Now
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setUnitType('all');
                  setBhk('all');
                  setPage(1);
                }}
              >
                Clear Unit Filters
              </Button>
            )
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card-inner">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-sm">
              <thead className="border-b border-border bg-portal-surface-low">
                <tr>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Unit
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Type
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Area
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Price
                  </th>
                  <th className="px-4 py-3 text-right text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Last Verified
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((u) => (
                  <tr key={u.id} className="transition-colors hover:bg-portal-surface-low/60">
                    <td className="px-4 py-3 font-semibold text-foreground">
                      {u.unit_number}
                      {u.floor ? (
                        <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                          (Fl. {u.floor})
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-foreground">{u.unit_type || '—'}</td>
                    <td className="px-4 py-3 tabular-nums text-muted-foreground">
                      {u.area_sqft ? `${u.area_sqft.toLocaleString('en-IN')} sq. ft.` : '—'}
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums text-foreground">
                      {formatInrFull(u.price)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs tabular-nums text-muted-foreground">
                      {formatRelativeTime(u.last_verified_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {pagination && pagination.total_pages > 1 ? (
        <Pagination
          page={pagination.current_page}
          totalPages={pagination.total_pages}
          total={pagination.total}
          onPageChange={setPage}
        />
      ) : null}
    </div>
  );
}
