'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import type { LeadDuplicateQueueItem, LeadDuplicateQueueResponse } from '@real-estate/shared';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { encodeRouteId } from '@/lib/url-id';
import { leadsApi } from '../api/leads-api';
import { formatDateOnly } from './lead-badges';
import { ResolveDuplicateModal } from './lead-modals';

export function DuplicateQueuePage() {
  const [data, setData] = React.useState<LeadDuplicateQueueResponse | null>(null);
  const [page, setPage] = React.useState(1);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const [resolveTarget, setResolveTarget] = React.useState<LeadDuplicateQueueItem | null>(null);

  const showToast = React.useCallback((message: string) => {
    setToast(message);
    showFeedbackFromNotice(message);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadQueue = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await leadsApi.duplicateQueue({ page, limit: 20 });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load duplicate queue');
    } finally {
      setIsLoading(false);
    }
  }, [page]);

  React.useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  return (
    <PageContainer>
      <div className="mb-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/city-admin/leads">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Leads
          </Link>
        </Button>
      </div>

      <PageHeader
        title={`Duplicate Leads Queue${data ? ` (${data.pagination.total} pending)` : ''}`}
        description="Review potential duplicate leads in your city and resolve partner attribution."
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadQueue()}>
            <RefreshCw className="mr-1.5 h-4 w-4" />
            Refresh
          </Button>
        }
      />

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error ? (
        <Card className="rounded-2xl border-destructive/30">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <AlertTriangle className="h-8 w-8 text-destructive" />
            <div className="text-sm font-medium text-foreground">{error}</div>
            <Button variant="outline" size="sm" onClick={() => void loadQueue()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-muted/60" />
          ))}
        </div>
      ) : !data || data.data.length === 0 ? (
        <Card className="rounded-2xl border-border">
          <CardContent className="flex flex-col items-center justify-center gap-2 py-14 text-center">
            <CheckCircle2 className="h-9 w-9 text-emerald-500" />
            <div className="text-base font-medium text-foreground">
              All caught up! No duplicate leads. 🎉
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {data.data.map((item) => (
            <Card key={item.id} className="rounded-2xl border-border shadow-card">
              <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div className="space-y-1.5 text-sm">
                  <div className="font-semibold text-foreground">
                    {item.lead_code} · {item.customer.name} · {item.customer.mobile}
                    {item.project ? ` · ${item.project.name}` : ''}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Submitted by:{' '}
                    <span className="font-medium text-foreground">
                      {item.source_partner?.name ?? 'Direct / Portal'}
                    </span>{' '}
                    · Flagged {formatDateOnly(item.flagged_at)}
                  </div>
                  {item.duplicate_of && (
                    <div className="text-xs text-muted-foreground">
                      Duplicate of{' '}
                      <span className="font-medium text-foreground">
                        {item.duplicate_of.lead_code}
                      </span>{' '}
                      ({item.duplicate_of.source_partner?.name ?? 'Direct'}) · Original:{' '}
                      {formatDateOnly(item.duplicate_of.created_at)}
                      {item.existing_booking && (
                        <>
                          {' '}
                          · Booking:{' '}
                          <span className="font-medium text-foreground">
                            {item.existing_booking.booking_code} ({item.existing_booking.status})
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {item.duplicate_of && (
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/city-admin/leads/${encodeRouteId(item.duplicate_of.id)}`}>
                        View Original
                        <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  )}
                  <Button size="sm" onClick={() => setResolveTarget(item)}>
                    Resolve
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}

          {data.pagination.total_pages > 1 && (
            <div className="flex items-center justify-end gap-2 pt-2 text-xs text-muted-foreground">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span>
                Page {data.pagination.current_page} of {data.pagination.total_pages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.pagination.total_pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}

      <ResolveDuplicateModal
        open={Boolean(resolveTarget)}
        onOpenChange={(o) => !o && setResolveTarget(null)}
        item={
          resolveTarget
            ? {
                id: resolveTarget.id,
                lead_code: resolveTarget.lead_code,
                original_lead_code: resolveTarget.duplicate_of?.lead_code ?? null,
                customer_name: resolveTarget.customer.name,
                customer_mobile: resolveTarget.customer.mobile,
                project_name: resolveTarget.project?.name ?? null,
              }
            : null
        }
        onSuccess={(msg) => {
          showToast(msg);
          void loadQueue();
        }}
      />
    </PageContainer>
  );
}
