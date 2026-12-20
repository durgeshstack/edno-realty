'use client';

import * as React from 'react';
import Link from 'next/link';
import { MapPin } from 'lucide-react';
import type { SortDirection } from '@real-estate/shared';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { encodeRouteId } from '@/lib/url-id';
import { formatCompactINR, formatINR, formatNumber } from '../data/mock-dashboard-data';
import type { CityPerformanceRow } from '../types';
import { ExportMenu, type ExportFormat, type ExportScope } from './export-menu';

type ChartMetric = 'leads' | 'bookings' | 'commission_received';

interface CityPerformanceCardProps {
  rows: CityPerformanceRow[];
  onExport: (scope: ExportScope, format: ExportFormat) => void;
}

export function CityPerformanceCard({ rows, onExport }: CityPerformanceCardProps) {
  const [sortBy, setSortBy] = React.useState<string>('leads');
  const [sortOrder, setSortOrder] = React.useState<SortDirection>('desc');
  const [chartMetric, setChartMetric] = React.useState<ChartMetric>('leads');
  const [showAll, setShowAll] = React.useState(false);

  const handleSortChange = (columnKey: string) => {
    if (sortBy === columnKey) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(columnKey);
      setSortOrder('desc');
    }
  };

  const sortedRows = React.useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const key = sortBy as keyof CityPerformanceRow;
      const aVal = a[key];
      const bVal = b[key];
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return sortOrder === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      const numA = Number(aVal);
      const numB = Number(bVal);
      return sortOrder === 'asc' ? numA - numB : numB - numA;
    });
    return copy;
  }, [rows, sortBy, sortOrder]);

  const visibleRows = showAll ? sortedRows : sortedRows.slice(0, 5);

  const maxChartValue = React.useMemo(() => {
    if (rows.length === 0) return 1;
    return Math.max(...rows.map((r) => r[chartMetric]), 1);
  }, [rows, chartMetric]);

  const columns: DataTableColumn<CityPerformanceRow>[] = React.useMemo(
    () => [
      {
        key: 'city',
        header: 'City',
        sortable: true,
        cell: (row) => (
          <Link
            href={`/super-admin/reports/city?city_id=${encodeRouteId(Number(row.id))}`}
            className="inline-flex items-center gap-2 font-medium text-foreground hover:text-primary hover:underline"
          >
            <span className="h-2 w-2 rounded-full bg-primary" />
            <span>{row.city}</span>
          </Link>
        ),
      },
      {
        key: 'leads',
        header: 'Leads',
        sortable: true,
        className: 'text-right tabular-nums',
        cell: (row) => formatNumber(row.leads),
      },
      {
        key: 'site_visits',
        header: 'Site Visits',
        sortable: true,
        className: 'text-right tabular-nums',
        cell: (row) => formatNumber(row.site_visits),
      },
      {
        key: 'bookings',
        header: 'Bookings',
        sortable: true,
        className: 'text-right tabular-nums font-medium',
        cell: (row) => formatNumber(row.bookings),
      },
      {
        key: 'conversion',
        header: 'Conversion %',
        sortable: true,
        className: 'text-right tabular-nums font-semibold',
        cell: (row) => `${row.conversion.toFixed(2)}%`,
      },
      {
        key: 'commission_received',
        header: 'Commission Received',
        sortable: true,
        className: 'text-right tabular-nums font-medium text-success',
        cell: (row) => formatINR(row.commission_received),
      },
      {
        key: 'partner_payable',
        header: 'Partner Payable',
        sortable: true,
        className: 'text-right tabular-nums text-warning',
        cell: (row) => formatINR(row.partner_payable),
      },
    ],
    [],
  );

  const metricLabel: Record<ChartMetric, string> = {
    leads: 'Leads',
    bookings: 'Bookings',
    commission_received: 'Commission',
  };

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
            <MapPin className="h-5 w-5" />
          </span>
          <div>
            <CardTitle>City-Wise Performance</CardTitle>
            <CardDescription>
              Leads, site visits, bookings, conversion, commission received, and partner payable
            </CardDescription>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex w-fit items-center gap-1 rounded-full border border-border bg-muted/40 p-1">
            {(['leads', 'bookings', 'commission_received'] as ChartMetric[]).map((metric) => (
              <Button
                key={metric}
                type="button"
                size="sm"
                variant={chartMetric === metric ? 'default' : 'ghost'}
                onClick={() => setChartMetric(metric)}
                className="h-7 rounded-full px-3 text-xs"
              >
                {metricLabel[metric]}
              </Button>
            ))}
          </div>
          <ExportMenu compact scope="city-performance" onExport={onExport} />
        </div>
      </CardHeader>

      <CardContent className="space-y-6 pt-5 md:pt-6">
        {rows.length > 0 ? (
          <div className="rounded-xl border border-border bg-muted/20 p-4 md:p-5">
            <div className="mb-4 flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{metricLabel[chartMetric]} by City</span>
              <span>Click any city row below to drill down</span>
            </div>

            <div
              className="grid h-48 items-end gap-3 sm:gap-6"
              style={{ gridTemplateColumns: `repeat(${Math.max(rows.length, 1)}, minmax(0, 1fr))` }}
            >
              {rows.map((row) => {
                const rawVal = row[chartMetric];
                const pct = Math.max(8, Math.round((rawVal / maxChartValue) * 100));
                const displayVal =
                  chartMetric === 'commission_received'
                    ? formatCompactINR(rawVal)
                    : formatNumber(rawVal);
                return (
                  <div
                    key={row.id}
                    className="group flex h-full flex-col items-center justify-end gap-2"
                    title={`${row.city}: ${displayVal}`}
                  >
                    <span className="text-xs font-semibold tabular-nums text-foreground">
                      {displayVal}
                    </span>
                    <div className="flex h-full w-full max-w-[72px] items-end rounded-t-lg bg-muted/60">
                      <div
                        className={cn(
                          'w-full rounded-t-lg transition-all duration-500 group-hover:opacity-90',
                          chartMetric === 'bookings'
                            ? 'bg-success'
                            : chartMetric === 'commission_received'
                              ? 'bg-warning'
                              : 'bg-primary',
                        )}
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                    <span className="truncate text-xs font-medium text-muted-foreground">
                      {row.city}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        <DataTable
          columns={columns}
          data={visibleRows}
          rowKey={(row) => row.id}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={handleSortChange}
          emptyTitle="No cities configured"
          emptyDescription="Add cities or adjust filters to view city-wise performance metrics."
        />

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Showing top {visibleRows.length} of {sortedRows.length} cities (default: Leads DESC)
          </span>
          {sortedRows.length > 5 ? (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto p-0 text-xs"
              onClick={() => setShowAll((prev) => !prev)}
            >
              {showAll ? 'Show top 5' : 'Show all'}
            </Button>
          ) : (
            <Link href="/super-admin/reports/city" className="font-medium text-primary hover:underline">
              Show all
            </Link>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
