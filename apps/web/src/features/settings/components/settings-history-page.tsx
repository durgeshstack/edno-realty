'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Search } from 'lucide-react';
import { SETTINGS_CATEGORIES, type DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatSettingsIST } from '../data/mock-settings-data';
import { useSettingsStore } from '../stores/settings-store';
import type { SettingsHistoryItem } from '../types';

const CATEGORY_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Categories' },
  ...SETTINGS_CATEGORIES.filter((c) => c.key !== 'notifications').map((c) => ({
    value: c.key,
    label: c.label,
  })),
];

export function SettingsHistoryPage(): React.JSX.Element {
  const history = useSettingsStore((s) => s.history);
  const isLoading = useSettingsStore((s) => s.isLoading);
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const [search, setSearch] = React.useState('');
  const [category, setCategory] = React.useState('all');

  React.useEffect(() => {
    void loadSettings(true);
  }, [loadSettings]);

  const filtered = React.useMemo(
    () =>
      history.filter((h) => {
        if (category !== 'all' && h.category !== category) return false;
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          return (
            h.setting_key.toLowerCase().includes(q) ||
            h.changed_by.toLowerCase().includes(q)
          );
        }
        return true;
      }),
    [history, category, search],
  );

  const columns: DataTableColumn<SettingsHistoryItem>[] = [
    {
      key: 'date',
      header: 'Date / Time (IST)',
      cell: (r) => <span className="text-xs text-muted-foreground">{formatSettingsIST(r.created_at)}</span>,
    },
    {
      key: 'key',
      header: 'Setting Key',
      cell: (r) => <span className="font-mono text-xs font-medium text-foreground">{r.setting_key}</span>,
    },
    {
      key: 'by',
      header: 'Changed By',
      cell: (r) => <span className="text-sm text-foreground">{r.changed_by}</span>,
    },
    {
      key: 'old',
      header: 'Old Value',
      cell: (r) => (
        <span className="font-mono text-xs text-muted-foreground">
          {JSON.stringify(r.old_value)}
        </span>
      ),
    },
    {
      key: 'new',
      header: 'New Value',
      cell: (r) => (
        <span className="font-mono text-xs font-medium text-foreground">
          {JSON.stringify(r.new_value)}
        </span>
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
        title="Settings Change History"
        description="Immutable record of setting updates and resets (encrypted secrets redacted)."
      />

      <Card className="flex flex-wrap gap-3 p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search setting key or user..."
            className="pl-9"
          />
        </div>
        <div className="w-48">
          <StaticDropdown<string>
            options={CATEGORY_OPTIONS}
            value={category}
            onChange={(v) => setCategory(typeof v === 'string' ? v : 'all')}
          />
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={filtered}
        rowKey={(r) => String(r.id)}
        isLoading={isLoading && history.length === 0}
        emptyTitle="No changes recorded yet"
      />
    </PageContainer>
  );
}
