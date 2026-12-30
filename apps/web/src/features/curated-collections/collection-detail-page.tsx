'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Building2, Layers, MapPin } from 'lucide-react';
import { EdnoLogo } from '@/components/common/edno-logo';
import { Pagination } from '@/components/common/pagination';
import { EmptyState, ErrorState } from '@/components/common/states';
import { ThemeSwitcher } from '@/components/common/theme-switcher';
import { Button } from '@/components/ui/button';
import {
  formatAvailabilityLabel,
  formatPossessionStatus,
  formatPriceRangeInr,
} from '@/features/discovery/utils/format';
import { buildProjectDetailHref } from '@/features/property-detail/utils/slug';
import { resolveMediaUrl } from '@/lib/api-client';
import { formatProjectName } from '@/lib/utils';
import { fetchCuratedCollectionBySlug } from './curated-collections.api';

export function CollectionDetailPage({ slug }: { slug: string }): React.JSX.Element {
  const searchParams = useSearchParams();
  const cityIdParam = searchParams.get('city_id');
  const cityId = cityIdParam && Number(cityIdParam) > 0 ? Number(cityIdParam) : null;
  const [page, setPage] = React.useState(1);

  const query = useQuery({
    queryKey: ['public-curated-collection-detail', slug, cityId ?? 'all', page],
    queryFn: () => fetchCuratedCollectionBySlug(slug, { cityId, page, limit: 12 }),
  });

  const collection = query.data?.collection;
  const projects = query.data?.projects ?? [];
  const pagination = query.data?.pagination;

  return (
    <div className="flex min-h-screen flex-col bg-portal-surface text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-4 md:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" aria-label="EDNO Realty Home" className="flex items-center">
              <EdnoLogo className="h-7" />
            </Link>
            <span className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
            <Button asChild variant="ghost" size="sm" className="hidden gap-1.5 text-xs sm:inline-flex">
              <Link href="/">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Home
              </Link>
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            <Button asChild size="sm" variant="outline" className="h-8 text-xs">
              <Link href="/login">Sign In</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-8 md:px-6 md:py-12 lg:px-8">
        <div className="mb-8 space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
            <Layers className="h-3.5 w-3.5" />
            Edno Signature Collection
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
            {collection?.name ?? slug.replace(/-/g, ' ')}
          </h1>
          {collection?.description ? (
            <p className="max-w-2xl text-sm text-muted-foreground">{collection.description}</p>
          ) : null}
          {pagination ? (
            <p className="text-xs font-medium text-muted-foreground tabular-nums">
              {pagination.total} verified {pagination.total === 1 ? 'project' : 'projects'}
            </p>
          ) : null}
        </div>

        {query.isError ? (
          <ErrorState
            title="Collection unavailable"
            description="We could not load this curated collection. Please try again."
            onRetry={() => void query.refetch()}
          />
        ) : query.isLoading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div key={i} className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="aspect-[4/3] animate-pulse bg-muted" />
                <div className="space-y-2 p-4">
                  <div className="h-3 w-20 animate-pulse rounded bg-muted" />
                  <div className="h-5 w-3/4 animate-pulse rounded bg-muted" />
                  <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : projects.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-6 w-6 text-gold" />}
            title="No projects in this collection yet"
            description="Check back soon as new verified developments are curated."
            action={
              <Button asChild size="sm">
                <Link href="/">Browse All Projects</Link>
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {projects.map((p) => {
                const imageSrc = resolveMediaUrl(p.cover_image_url);
                const possessionLabel = formatPossessionStatus(p.possession_date);
                const href = buildProjectDetailHref(p.project_id, p.name);
                return (
                  <Link
                    key={p.mapping_id}
                    href={href}
                    className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card transition-all duration-300 ease-out will-change-transform hover:z-20 hover:-translate-y-1.5 hover:scale-[1.03] hover:border-gold hover:shadow-2xl"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-low">
                      {imageSrc ? (
                        <img
                          src={imageSrc}
                          alt={formatProjectName(p.name)}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-surface-low to-muted text-muted-foreground">
                          <Building2 className="h-8 w-8 text-gold/75" />
                          <span className="text-[10px] font-semibold uppercase tracking-wider">
                            {p.project_type}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col gap-1.5 p-4">
                      <p className="truncate text-[10px] font-bold uppercase tracking-wider text-gold-bronze">
                        {p.builder_name}
                      </p>
                      <h2 className="line-clamp-1 text-base font-bold text-foreground group-hover:text-gold-bronze">
                        {formatProjectName(p.name)}
                      </h2>
                      <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                        <MapPin className="h-3 w-3 shrink-0 text-gold" />
                        <span className="truncate">{p.location || p.city_name}</span>
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                        <span className="rounded bg-surface-low px-1.5 py-0.5 text-foreground">
                          {formatAvailabilityLabel(p.available_units)}
                        </span>
                        {possessionLabel ? (
                          <span className="rounded bg-emerald-tint px-1.5 py-0.5 text-emerald-tint-foreground">
                            {possessionLabel}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-auto flex items-center justify-between border-t border-border pt-3">
                        <span className="truncate text-sm font-bold tabular-nums text-foreground">
                          {formatPriceRangeInr(p.min_price, p.max_price)}
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-gold-bronze" />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>

            {pagination && pagination.total_pages > 1 ? (
              <div className="mt-8 border-t border-border pt-4">
                <Pagination
                  page={pagination.current_page}
                  totalPages={pagination.total_pages}
                  total={pagination.total}
                  onPageChange={(nextPage) => {
                    setPage(nextPage);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              </div>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
