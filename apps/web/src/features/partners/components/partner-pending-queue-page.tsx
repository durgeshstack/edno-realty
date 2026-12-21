'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Clock, Eye, MailCheck, MapPin } from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { encodeRouteId } from '@/lib/url-id';
import { useCitiesStore } from '@/features/cities/stores/cities-store';
import { formatISTDateTime, formatRelativeTime } from '../data/mock-partners-data';
import { usePartnersStore } from '../stores/partners-store';
import { mergePartnerCities } from './partner-modals';
import { PartnerCategoryBadge } from './partners-list-page';

export function PartnerPendingQueuePage(): React.JSX.Element {
  const pendingRequests = usePartnersStore((s) => s.pendingRequests);
  const loadPartners = usePartnersStore((s) => s.loadPartners);
  const storeCities = useCitiesStore((s) => s.cities);
  const loadCities = useCitiesStore((s) => s.loadCities);

  React.useEffect(() => {
    void loadCities(true);
    void loadPartners(true);
  }, [loadCities, loadPartners]);

  const availableCities = React.useMemo(() => mergePartnerCities(storeCities), [storeCities]);

  // Oldest first so SLA queue is processed fairly
  const queue = React.useMemo(
    () =>
      pendingRequests
        .filter((r) => r.status === 'pending')
        .sort((a, b) => new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime()),
    [pendingRequests],
  );

  const cityName = (id: number): string =>
    availableCities.find((c) => c.id === id)?.name ?? `City #${id}`;

  return (
    <PageContainer className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/super-admin/partners">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Partners
          </Link>
        </Button>
      </div>

      <PageHeader
        title={`Pending Partner Approvals (${queue.length})`}
        description="Review self-registered partner applications, verify KYC documents, and map active cities. Oldest requests appear first."
      />

      {queue.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-3 p-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h3 className="text-lg font-semibold text-foreground">All caught up! 🎉</h3>
          <p className="max-w-sm text-sm text-muted-foreground">
            There are no pending partner registration requests waiting for approval.
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link href="/super-admin/partners">View Approved Partners</Link>
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4">
          {queue.map((req) => (
            <Card key={req.id} className="p-5">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">{req.reference_code}</span>
                    <PartnerCategoryBadge category={req.category} />
                    {req.email_verified ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <MailCheck className="h-3 w-3" /> Email Verified
                      </span>
                    ) : null}
                  </div>

                  <div>
                    <h3 className="text-base font-semibold text-foreground">
                      {req.business_name ? `${req.business_name} — ${req.name}` : req.name}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {req.email} · {req.mobile} · PAN: <span className="font-mono">{req.pan}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      Requested: {req.city_preferences.map(cityName).join(', ') || 'None'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      Submitted {formatRelativeTime(req.submitted_at)} ({formatISTDateTime(req.submitted_at)})
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Button size="sm" asChild>
                    <Link href={`/super-admin/partners/pending/${encodeRouteId(req.id)}`}>
                      <Eye className="mr-1.5 h-4 w-4" />
                      Review Application
                    </Link>
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
