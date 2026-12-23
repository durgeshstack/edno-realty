'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, ExternalLink, FileText } from 'lucide-react';
import type { CityBuilderDetailRecord } from '@real-estate/shared';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrencyInr, formatDateOnly } from '@/features/leads/components/lead-badges';
import { encodeRouteId } from '@/lib/url-id';
import { cityExternalApi } from '../api/city-external-api';

export function CityBuilderDetailPage({ builderId }: { builderId: number }) {
  const [builder, setBuilder] = React.useState<CityBuilderDetailRecord | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    void (async () => {
      setIsLoading(true);
      try {
        setBuilder(await cityExternalApi.getBuilder(builderId));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load builder');
      } finally {
        setIsLoading(false);
      }
    })();
  }, [builderId]);

  if (isLoading) {
    return (
      <PageContainer>
        <div className="h-48 animate-pulse rounded-2xl bg-muted/60" />
      </PageContainer>
    );
  }

  if (error || !builder) {
    return (
      <PageContainer>
        <Card className="rounded-2xl border-destructive/30">
          <CardContent className="py-10 text-center text-sm text-destructive">
            {error ?? 'Builder not found'}
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <div className="mb-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/city-admin/builders">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Builders
          </Link>
        </Button>
      </div>

      <PageHeader
        title={`${builder.name} · ${builder.builder_code}`}
        description={`Mapped to ${builder.city_mapping.city_name} since ${formatDateOnly(builder.city_mapping.mapped_since)} (Read-only)`}
      />

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Basic Info (Read-Only)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Type</span>
              <span className="capitalize font-medium">{builder.type}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">GSTIN</span>
              <span>{builder.gstin ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">PAN</span>
              <span>{builder.pan ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">RERA</span>
              <span>{builder.rera_number ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Contact</span>
              <span>{builder.authorized_contact ?? '—'} · {builder.contact_mobile ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Email</span>
              <span>{builder.contact_email ?? builder.login_email}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">
              Performance ({builder.city_mapping.city_name} Only)
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-muted/40 p-3">
              <div className="text-xs text-muted-foreground">Projects</div>
              <div className="text-xl font-semibold">{builder.summary_own_city.total_projects}</div>
            </div>
            <div className="rounded-xl bg-muted/40 p-3">
              <div className="text-xs text-muted-foreground">Units</div>
              <div className="text-xl font-semibold">{builder.summary_own_city.total_units}</div>
            </div>
            <div className="rounded-xl bg-muted/40 p-3">
              <div className="text-xs text-muted-foreground">Bookings</div>
              <div className="text-xl font-semibold">{builder.summary_own_city.total_bookings}</div>
            </div>
            <div className="rounded-xl bg-muted/40 p-3">
              <div className="text-xs text-muted-foreground">Business Value</div>
              <div className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">
                {formatCurrencyInr(builder.summary_own_city.total_business_value)}
              </div>
            </div>
            {builder.agreement.uploaded && builder.agreement.document_url && (
              <div className="col-span-2 flex items-center justify-between rounded-xl border border-border px-3 py-2">
                <span className="inline-flex items-center gap-2 text-xs">
                  <FileText className="h-4 w-4 text-primary" />
                  Agreement signed {formatDateOnly(builder.agreement.signed_at)}
                </span>
                <a
                  href={builder.agreement.document_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  View <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl border-border shadow-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">
            Projects in {builder.city_mapping.city_name} ({builder.projects_in_own_city.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {builder.projects_in_own_city.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">
              No projects in your city yet
            </div>
          ) : (
            <div className="space-y-2">
              {builder.projects_in_own_city.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-border px-4 py-3 text-sm"
                >
                  <div>
                    <Link
                      href={`/city-admin/projects/${encodeRouteId(p.id)}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {p.project_code} · {p.name}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {p.project_type} · {p.units_count} units ({p.units_available} available)
                    </div>
                  </div>
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium capitalize">
                    {p.status.replaceAll('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}
