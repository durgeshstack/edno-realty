'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Eye, Lock, Pencil, Search } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { encodeRouteId } from '@/lib/url-id';
import { useAuthStore } from '@/stores/auth-store';
import { citySettingsApi } from '../api/settings-api';
import { useSettingsStore } from '../stores/settings-store';
import type { NotificationTemplateItem } from '../types';

const CHANNEL_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Channels' },
  { value: 'email', label: 'Email' },
  { value: 'sms', label: 'SMS' },
];

export function NotificationTemplatesPage(): React.JSX.Element {
  const authUser = useAuthStore((s) => s.user);
  const isCityAdmin = authUser?.role === 'city_admin';
  const templates = useSettingsStore((s) => s.templates);
  const isLoading = useSettingsStore((s) => s.isLoading);
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const [cityTemplates, setCityTemplates] = React.useState<NotificationTemplateItem[]>([]);
  const [cityLoading, setCityLoading] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [channel, setChannel] = React.useState('all');

  React.useEffect(() => {
    if (!isCityAdmin) {
      void loadSettings(true);
      return;
    }
    let active = true;
    setCityLoading(true);
    void citySettingsApi
      .listTemplates()
      .then((res) => {
        if (!active) return;
        setCityTemplates(
          res.data.map((t) => ({
            id: t.id,
            code: t.code,
            name: t.code.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
            category: 'notification',
            channel: (t.channel === 'sms' ? 'sms' : 'email') as 'email' | 'sms',
            subject: t.subject,
            body: '',
            variables: [],
            is_active: t.is_active,
            is_system: t.is_system,
            updated_at: t.updated_at,
          })),
        );
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setCityLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isCityAdmin, loadSettings]);

  const effectiveTemplates = isCityAdmin ? cityTemplates : templates;

  const filtered = React.useMemo(
    () =>
      effectiveTemplates.filter((t) => {
        if (channel !== 'all' && t.channel !== channel) return false;
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          return (
            t.name.toLowerCase().includes(q) ||
            t.code.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q)
          );
        }
        return true;
      }),
    [effectiveTemplates, channel, search],
  );

  const columns: DataTableColumn<NotificationTemplateItem>[] = [
    {
      key: 'name',
      header: 'Template',
      cell: (row) => (
        <div>
          <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            <span>{row.name}</span>
            {row.is_system ? (
              <Lock className="h-3.5 w-3.5 text-muted-foreground" aria-label="System locked" />
            ) : null}
          </p>
          <p className="font-mono text-[11px] text-muted-foreground">{row.code}</p>
        </div>
      ),
    },
    {
      key: 'channel',
      header: 'Channel',
      cell: (row) => <span className="uppercase text-xs text-muted-foreground">{row.channel}</span>,
    },
    {
      key: 'category',
      header: 'Category',
      cell: (row) => <span className="text-xs text-muted-foreground">{row.category}</span>,
    },
    {
      key: 'active',
      header: 'Status',
      cell: (row) => (
        <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
          {row.is_active ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      className: 'text-right',
      cell: (row) => (
        <Button size="sm" variant="outline" asChild>
          <Link href={`/admin/settings/notifications/${encodeRouteId(row.id)}`}>
            {row.is_system || isCityAdmin ? (
              <>
                <Eye className="mr-1 h-3.5 w-3.5" /> View
              </>
            ) : (
              <>
                <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
              </>
            )}
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/admin/settings">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Settings
        </Link>
      </Button>

      <PageHeader
        title="Notification Templates"
        description={
          isCityAdmin
            ? 'Read-only view of platform notification templates. Managed by Super Admin.'
            : 'Edit email templates with dynamic variables and preview. System OTP templates are locked read-only.'
        }
      />

      <Card className="flex flex-wrap gap-3 p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates..."
            className="pl-9"
          />
        </div>
        <div className="w-44">
          <StaticDropdown<string>
            options={CHANNEL_OPTIONS}
            value={channel}
            onChange={(v) => setChannel(typeof v === 'string' ? v : 'all')}
          />
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={filtered}
        rowKey={(r) => String(r.id)}
        isLoading={isCityAdmin ? cityLoading : isLoading && templates.length === 0}
        emptyTitle="No templates available"
      />
    </PageContainer>
  );
}
