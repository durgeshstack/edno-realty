'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { CityPartnerDetailRecord } from '@real-estate/shared';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  formatCurrencyInr,
  formatDateOnly,
  LeadStatusBadge,
} from '@/features/leads/components/lead-badges';
import { encodeRouteId } from '@/lib/url-id';
import { cityExternalApi } from '../api/city-external-api';

export function CityPartnerDetailPage({ partnerId }: { partnerId: number }) {
  const [partner, setPartner] = React.useState<CityPartnerDetailRecord | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    void (async () => {
      setIsLoading(true);
      try {
        setPartner(await cityExternalApi.getPartner(partnerId));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load partner');
      } finally {
        setIsLoading(false);
      }
    })();
  }, [partnerId]);

  if (isLoading) {
    return (
      <PageContainer>
        <div className="h-48 animate-pulse rounded-2xl bg-muted/60" />
      </PageContainer>
    );
  }

  if (error || !partner) {
    return (
      <PageContainer>
        <Card className="rounded-2xl border-destructive/30">
          <CardContent className="py-10 text-center text-sm text-destructive">
            {error ?? 'Partner not found'}
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <div className="mb-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/city-admin/partners">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Partners
          </Link>
        </Button>
      </div>

      <PageHeader
        title={`${partner.name} · ${partner.partner_code}`}
        description={`Mapped to ${partner.city_mapping.city_name} since ${formatDateOnly(partner.city_mapping.mapped_since)} (Read-only)`}
      />

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Profile (Read-Only)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Referral Code</span>
              <span className="font-mono">{partner.referral_code ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Category</span>
              <span className="capitalize">{partner.category}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Mobile</span>
              <span>{partner.mobile}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Email</span>
              <span>{partner.email ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">PAN</span>
              <span>{partner.pan ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Bank Account</span>
              <span className="font-mono">{partner.bank_details.bank_account_number ?? '—'}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">
              Performance ({partner.city_mapping.city_name} Only)
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-muted/40 p-3">
              <div className="text-xs text-muted-foreground">Leads</div>
              <div className="text-xl font-semibold">{partner.summary_own_city.total_leads}</div>
            </div>
            <div className="rounded-xl bg-muted/40 p-3">
              <div className="text-xs text-muted-foreground">Bookings</div>
              <div className="text-xl font-semibold">{partner.summary_own_city.total_bookings}</div>
            </div>
            <div className="rounded-xl bg-muted/40 p-3">
              <div className="text-xs text-muted-foreground">Commission Earned</div>
              <div className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">
                {formatCurrencyInr(partner.summary_own_city.commission_earned)}
              </div>
            </div>
            <div className="rounded-xl bg-muted/40 p-3">
              <div className="text-xs text-muted-foreground">Commission Payable</div>
              <div className="text-lg font-semibold">
                {formatCurrencyInr(partner.summary_own_city.commission_payable)}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Recent Leads</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {partner.recent_leads_own_city.length === 0 ? (
              <div className="py-6 text-center text-sm text-muted-foreground">
                No leads from this partner yet
              </div>
            ) : (
              partner.recent_leads_own_city.map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between rounded-xl border border-border px-3 py-2 text-sm"
                >
                  <div>
                    <Link
                      href={`/city-admin/leads/${encodeRouteId(l.id)}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {l.lead_code}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {l.customer_name} · {l.project_name ?? '—'}
                    </div>
                  </div>
                  <LeadStatusBadge status={l.status} />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Recent Bookings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {partner.recent_bookings_own_city.length === 0 ? (
              <div className="py-6 text-center text-sm text-muted-foreground">
                No bookings from this partner yet
              </div>
            ) : (
              partner.recent_bookings_own_city.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-xl border border-border px-3 py-2 text-sm"
                >
                  <div>
                    <Link
                      href={`/city-admin/bookings/${encodeRouteId(b.id)}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {b.booking_code}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {b.customer_name} · {b.unit_number ?? '—'} · {formatCurrencyInr(b.total_value)}
                    </div>
                  </div>
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium capitalize">
                    {b.status}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
