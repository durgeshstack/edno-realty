'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Eye } from 'lucide-react';
import { ENTITY_TRAIL_MAX_ENTRIES, buildAuditSummary } from '@real-estate/shared';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { decodeRouteId } from '@/lib/url-id';
import { formatAuditIST } from '../lib/audit-export';
import { useAuditStore } from '../stores/audit-store';
import type { AuditLogItem } from '../types';
import { AuditDetailModal } from './audit-detail-modal';

export function EntityTrailPage({
  entityType,
  encodedEntityId,
}: {
  entityType: string;
  encodedEntityId: string;
}): React.JSX.Element {
  const auditLogs = useAuditStore((s) => s.auditLogs);
  const loadAudit = useAuditStore((s) => s.loadAudit);
  const [selected, setSelected] = React.useState<AuditLogItem | null>(null);

  React.useEffect(() => {
    void loadAudit(true);
  }, [loadAudit]);

  const entityId = decodeRouteId(encodedEntityId);

  // BR-18 chronological oldest -> newest; BR-19 max 100 entries
  const entries = React.useMemo(() => {
    if (!entityId) return [];
    return auditLogs
      .filter((r) => r.entity_type === entityType && r.entity_id === entityId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .slice(0, ENTITY_TRAIL_MAX_ENTRIES);
  }, [auditLogs, entityType, entityId]);

  const entityLabel = entries[0]?.entity_label ?? `${entityType} #${entityId ?? '?'}`;

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/admin/audit-logs">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Audit Logs
        </Link>
      </Button>

      <PageHeader
        title={`Entity Trail · ${entityLabel}`}
        description={`Chronological history (oldest first, max ${ENTITY_TRAIL_MAX_ENTRIES} actions) · ${entries.length} action${entries.length === 1 ? '' : 's'}`}
      />

      {entries.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          No actions found for this entity.
        </Card>
      ) : (
        <Card className="divide-y divide-border p-2">
          {entries.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setSelected(entry)}
              className="flex w-full flex-col gap-1 rounded-md px-3 py-3 text-left transition-colors hover:bg-muted/40"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{formatAuditIST(entry.created_at)}</span>
                <span>·</span>
                <span className="font-medium text-foreground">{entry.user_name}</span>
                {entry.impersonator_id ? (
                  <Eye className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                ) : null}
                <span>·</span>
                <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[11px]">
                  {entry.action}
                </span>
              </div>
              <p className="text-sm text-foreground">
                {buildAuditSummary({
                  action: entry.action,
                  entity_type: entry.entity_type,
                  old_value: entry.old_value,
                  new_value: entry.new_value,
                  impersonator_id: entry.impersonator_id,
                })}
              </p>
            </button>
          ))}
        </Card>
      )}

      <AuditDetailModal item={selected} onClose={() => setSelected(null)} />
    </PageContainer>
  );
}
