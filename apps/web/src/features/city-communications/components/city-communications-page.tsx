'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Info,
  Mail,
  MessageSquare,
  Music,
  Phone,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  COMMUNICATION_CHANNELS,
  COMMUNICATION_DIRECTIONS,
  COMMUNICATION_ENTITY_TYPES,
  type CityCommunicationDetailRecord,
  type CityCommunicationListResponse,
  type CityCommunicationsStatsResponse,
  type DropdownOption,
} from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { formatDateTime } from '@/features/leads/components/lead-badges';
import { cityCommunicationsApi } from '../api/city-communications-api';

const CHANNEL_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Channels' },
  ...COMMUNICATION_CHANNELS.map((c) => ({
    value: c,
    label: c === 'sms' ? 'SMS' : c === 'whatsapp' ? 'WhatsApp' : c.replace(/\b\w/g, (x) => x.toUpperCase()),
  })),
];

const DIRECTION_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Directions' },
  ...COMMUNICATION_DIRECTIONS.map((d) => ({
    value: d,
    label: d.replace(/\b\w/g, (x) => x.toUpperCase()),
  })),
];

const ENTITY_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Entities' },
  ...COMMUNICATION_ENTITY_TYPES.map((e) => ({
    value: e,
    label: e.replace(/\b\w/g, (x) => x.toUpperCase()),
  })),
];

function ChannelIcon({ channel }: { channel: string }) {
  if (channel === 'call') return <Phone className="h-3.5 w-3.5 text-blue-500" />;
  if (channel === 'whatsapp') return <MessageSquare className="h-3.5 w-3.5 text-emerald-500" />;
  if (channel === 'email') return <Mail className="h-3.5 w-3.5 text-purple-500" />;
  return <MessageSquare className="h-3.5 w-3.5 text-amber-500" />;
}

export function CityCommunicationsPage() {
  const [search, setSearch] = React.useState('');
  const [channel, setChannel] = React.useState('all');
  const [direction, setDirection] = React.useState('all');
  const [entityType, setEntityType] = React.useState('all');
  const [userId, setUserId] = React.useState('');
  const [hasRecording, setHasRecording] = React.useState(false);
  const [page, setPage] = React.useState(1);

  const [data, setData] = React.useState<CityCommunicationListResponse | null>(null);
  const [stats, setStats] = React.useState<CityCommunicationsStatsResponse | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [detail, setDetail] = React.useState<CityCommunicationDetailRecord | null>(null);
  const [detailOpen, setDetailOpen] = React.useState(false);

  const buildParams = React.useCallback(
    () => ({
      search: search.trim() || undefined,
      channel,
      direction,
      entity_type: entityType,
      user_id: userId ? Number(userId) : undefined,
      has_recording: hasRecording ? 'true' : 'all',
      page,
      limit: 20,
    }),
    [search, channel, direction, entityType, userId, hasRecording, page],
  );

  const load = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [listRes, statsRes] = await Promise.all([
        cityCommunicationsApi.list(buildParams()),
        cityCommunicationsApi.stats(),
      ]);
      setData(listRes);
      setStats(statsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load communications');
    } finally {
      setIsLoading(false);
    }
  }, [buildParams]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const employeeOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'All Employees' },
      ...(data?.options.employees.map((e) => ({ value: String(e.id), label: e.name })) ?? []),
    ],
    [data],
  );

  const openDetail = async (id: number) => {
    setDetailOpen(true);
    setDetail(null);
    try {
      setDetail(await cityCommunicationsApi.getById(id));
    } catch {
      setDetailOpen(false);
    }
  };

  const handleDownloadRecording = async (id: number) => {
    const res = await cityCommunicationsApi.getRecording(id);
    window.open(res.recording_signed_url, '_blank', 'noopener,noreferrer');
  };

  return (
    <PageContainer>
      <PageHeader
        title={`Communications${data?.city ? ` · ${data.city.name}` : ''}`}
        description="Read-only compliance log of calls, WhatsApp, SMS, and emails in your city."
        actions={
          <Button variant="outline" onClick={() => void cityCommunicationsApi.exportExcel(buildParams())}>
            <Download className="mr-1.5 h-4 w-4" />
            Export Excel
          </Button>
        }
      />

      <div className="mb-4 flex items-center gap-2 rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-2.5 text-xs text-blue-700 dark:text-blue-300">
        <Info className="h-4 w-4 shrink-0" />
        <span>
          Communications are created by system integrations (call platform, WhatsApp API, SMS,
          Email). Channel configuration is managed by Super Admin.
        </span>
      </div>

      {stats && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Today</div>
              <div className="mt-1 text-2xl font-semibold text-foreground">{stats.today.total}</div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">This Month</div>
              <div className="mt-1 text-2xl font-semibold text-foreground">
                {stats.this_month.total}
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Calls (Month)</div>
              <div className="mt-1 text-2xl font-semibold text-blue-600 dark:text-blue-400">
                {stats.this_month.calls}
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Recordings Available</div>
              <div className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
                {stats.recordings_available}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card className="mb-5 rounded-2xl border-border shadow-card">
        <CardContent className="space-y-3 p-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search customer, content, provider ref..."
                className="pl-9"
              />
            </div>
            <StaticDropdown
              options={CHANNEL_OPTIONS}
              value={channel}
              onChange={(v) => {
                setChannel(typeof v === 'string' ? v : 'all');
                setPage(1);
              }}
              placeholder="Channel"
            />
            <StaticDropdown
              options={DIRECTION_OPTIONS}
              value={direction}
              onChange={(v) => {
                setDirection(typeof v === 'string' ? v : 'all');
                setPage(1);
              }}
              placeholder="Direction"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-40">
                <StaticDropdown
                  options={ENTITY_OPTIONS}
                  value={entityType}
                  onChange={(v) => {
                    setEntityType(typeof v === 'string' ? v : 'all');
                    setPage(1);
                  }}
                  placeholder="Entity"
                />
              </div>
              <div className="w-48">
                <StaticDropdown
                  options={employeeOptions}
                  value={userId}
                  onChange={(v) => {
                    setUserId(typeof v === 'string' ? v : '');
                    setPage(1);
                  }}
                  placeholder="Employee"
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={hasRecording}
                  onChange={(e) => {
                    setHasRecording(e.target.checked);
                    setPage(1);
                  }}
                  className="accent-primary"
                />
                <span>Has Recording</span>
              </label>
            </div>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        </CardContent>
      </Card>

      {error ? (
        <Card className="rounded-2xl border-destructive/30">
          <CardContent className="py-10 text-center text-sm text-destructive">{error}</CardContent>
        </Card>
      ) : isLoading ? (
        <Card className="rounded-2xl border-border">
          <CardContent className="space-y-3 p-6">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-muted/60" />
            ))}
          </CardContent>
        </Card>
      ) : !data || data.data.length === 0 ? (
        <Card className="rounded-2xl border-border">
          <CardContent className="flex flex-col items-center gap-2 py-14 text-center">
            <Phone className="h-8 w-8 text-muted-foreground" />
            <div className="text-sm font-medium text-foreground">
              No communications in your city yet
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden rounded-2xl border-border shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Date/Time</th>
                  <th className="px-4 py-3 font-medium">Channel</th>
                  <th className="px-4 py-3 font-medium">Entity</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Employee</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.data.map((row) => (
                  <tr
                    key={row.id}
                    className="cursor-pointer hover:bg-muted/30"
                    onClick={() => void openDetail(row.id)}
                  >
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {formatDateTime(row.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-medium capitalize">
                        <ChannelIcon channel={row.channel} />
                        <span>{row.channel}</span>
                        {row.direction === 'outbound' ? (
                          <ArrowUpRight className="h-3 w-3 text-muted-foreground" />
                        ) : (
                          <ArrowDownLeft className="h-3 w-3 text-emerald-500" />
                        )}
                        {row.has_recording && <Music className="h-3.5 w-3.5 text-primary" />}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-primary">{row.entity.label}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{row.customer?.name ?? '—'}</div>
                      <div className="font-mono text-xs text-muted-foreground">
                        {row.customer?.mobile ?? ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-foreground">{row.user?.name ?? 'System'}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium capitalize">
                        {row.status ?? '—'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
            <span>
              Page {data.pagination.current_page} of {data.pagination.total_pages} (
              {data.pagination.total} total)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.pagination.total_pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {detail ? `Communication · #${detail.id}` : 'Loading communication...'}
            </DialogTitle>
            <DialogDescription>
              {detail
                ? `${detail.channel.toUpperCase()} · ${detail.direction} · ${formatDateTime(detail.created_at)}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/40 p-3 text-xs">
                <div>
                  <span className="text-muted-foreground">Entity: </span>
                  <Link href={detail.entity.view_link} className="font-medium text-primary hover:underline">
                    {detail.entity.label}
                  </Link>
                </div>
                <div>
                  <span className="text-muted-foreground">Employee: </span>
                  {detail.user ? (
                    <Link href={detail.user.view_link} className="font-medium text-primary hover:underline">
                      {detail.user.name}
                    </Link>
                  ) : (
                    'System'
                  )}
                </div>
                {detail.customer && (
                  <div className="col-span-2">
                    <span className="text-muted-foreground">Customer: </span>
                    <Link href={detail.customer.view_link} className="font-medium text-primary hover:underline">
                      {detail.customer.name}
                    </Link>{' '}
                    · {detail.customer.mobile}
                  </div>
                )}
              </div>

              {detail.content && (
                <div className="rounded-xl border border-border p-3 text-xs text-foreground">
                  {detail.content}
                </div>
              )}

              {detail.has_recording && detail.recording_signed_url && (
                <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3">
                  <audio controls src={detail.recording_signed_url} className="w-full" />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleDownloadRecording(detail.id)}
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    Download Recording
                  </Button>
                </div>
              )}

              {detail.provider_ref && (
                <div className="text-xs text-muted-foreground">
                  Provider Ref: <span className="font-mono text-foreground">{detail.provider_ref}</span>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
