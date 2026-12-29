'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowUpRight,
  Clock,
  MapPin,
  Newspaper,
  RefreshCw,
  Search,
  User,
} from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { EdnoLogo } from '@/components/common/edno-logo';
import { EmptyState, ErrorState } from '@/components/common/states';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { ThemeSwitcher } from '@/components/common/theme-switcher';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fetchDiscoveryCities } from '@/features/discovery/api/discovery.api';
import {
  detectActiveUserCity,
  SELECTED_CITY_STORAGE_KEY,
} from '@/features/discovery/utils/detect-user-city';
import { cn } from '@/lib/utils';
import { fetchLatestNews, type NewsArticle } from './news.api';

function formatPublished(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins >= 0 && mins < 60) return `${Math.max(1, mins)}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours >= 0 && hours < 24) return `${hours}h ago`;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function NewsCard({
  article,
  cityLabel,
}: {
  article: NewsArticle;
  cityLabel: string | null;
}) {
  const [imgError, setImgError] = React.useState(false);
  const showImage = Boolean(article.image) && !imgError;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card transition-all hover:border-gold">
      <a
        href={article.url}
        target="_blank"
        rel="noopener noreferrer"
        className="relative block aspect-[16/10] w-full overflow-hidden bg-surface-low"
      >
        {showImage ? (
          <img
            src={article.image!}
            alt={article.title}
            loading="lazy"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-surface-low to-muted text-muted-foreground">
            <Newspaper className="h-9 w-9 text-gold/70" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Real Estate News
            </span>
          </div>
        )}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          {article.is_local && cityLabel ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground shadow-sm backdrop-blur-sm">
              <MapPin className="h-2.5 w-2.5 text-gold" />
              {cityLabel}
            </span>
          ) : (
            <span className="rounded-full bg-card/95 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-foreground shadow-sm backdrop-blur-sm">
              Real Estate
            </span>
          )}
        </div>
      </a>

      <div className="flex flex-1 flex-col gap-2.5 p-4 md:p-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          {article.published ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {formatPublished(article.published)}
            </span>
          ) : null}
          {article.author ? (
            <span className="inline-flex items-center gap-1 truncate">
              <User className="h-3 w-3 shrink-0" />
              <span className="truncate">{article.author}</span>
            </span>
          ) : null}
        </div>

        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
        >
          <h2 className="line-clamp-2 text-base font-bold leading-snug text-foreground transition-colors group-hover:text-gold-bronze">
            {article.title}
          </h2>
        </a>

        {article.description ? (
          <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
            {article.description}
          </p>
        ) : null}

        <div className="mt-auto border-t border-border pt-3">
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-bold text-gold-bronze hover:underline"
          >
            Read Full Story
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </article>
  );
}

function NewsSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="aspect-[16/10] animate-pulse bg-muted" />
      <div className="space-y-2.5 p-5">
        <div className="h-3 w-28 animate-pulse rounded bg-muted" />
        <div className="h-5 w-11/12 animate-pulse rounded bg-muted" />
        <div className="h-4 w-full animate-pulse rounded bg-muted" />
        <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}

export function NewsPage(): React.JSX.Element {
  const [selectedCity, setSelectedCity] = React.useState<string>('all');
  const [cityInitialized, setCityInitialized] = React.useState(false);
  const [searchInput, setSearchInput] = React.useState('');
  const [search, setSearch] = React.useState('');

  const citiesQuery = useQuery({
    queryKey: ['discovery', 'cities'],
    queryFn: fetchDiscoveryCities,
    staleTime: 5 * 60 * 1000,
  });

  const cities = React.useMemo(() => citiesQuery.data ?? [], [citiesQuery.data]);

  // Match the visitor's saved or auto-detected city on initial load
  React.useEffect(() => {
    if (cityInitialized || cities.length === 0) return;

    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(SELECTED_CITY_STORAGE_KEY);
    } catch {
      saved = null;
    }

    if (saved && saved !== 'all') {
      const matched = cities.find((c) => String(c.id) === saved);
      if (matched) {
        setSelectedCity(matched.name);
        setCityInitialized(true);
        return;
      }
    }

    if (saved === 'all') {
      setSelectedCity('all');
      setCityInitialized(true);
      return;
    }

    let cancelled = false;
    void detectActiveUserCity(cities).then((matched) => {
      if (cancelled) return;
      if (matched) setSelectedCity(matched.name);
      setCityInitialized(true);
    });

    return () => {
      cancelled = true;
    };
  }, [cities, cityInitialized]);

  React.useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const cityOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: 'all', label: 'All India' },
      ...cities.map((c) => ({ value: c.name, label: c.name })),
    ],
    [cities],
  );

  const newsQuery = useQuery({
    queryKey: ['public-news', selectedCity, search],
    queryFn: () =>
      fetchLatestNews({
        language: 'en',
        city: selectedCity !== 'all' ? selectedCity : null,
        q: search || undefined,
      }),
    staleTime: 5 * 60 * 1000,
  });

  const articles = newsQuery.data?.articles ?? [];
  const activeCityLabel = selectedCity !== 'all' ? selectedCity : null;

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
                Back to Projects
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
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
              <MapPin className="h-3.5 w-3.5" />
              {activeCityLabel ? `${activeCityLabel} Real Estate` : 'India Real Estate'}
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
              {activeCityLabel
                ? `${activeCityLabel} Real Estate News`
                : 'Real Estate News & Insights'}
            </h1>
            <p className="max-w-xl text-sm text-muted-foreground">
              {activeCityLabel
                ? `Curated property, housing, RERA, and market updates for ${activeCityLabel} and India.`
                : 'Curated property, housing, RERA, and market updates across India.'}
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={newsQuery.isFetching}
            onClick={() => void newsQuery.refetch()}
            className="w-fit gap-1.5"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', newsQuery.isFetching && 'animate-spin')} />
            Refresh
          </Button>
        </div>

        {/* City Selector & Search */}
        <div className="mb-8 flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Location:</span>
            <div className="w-52">
              <StaticDropdown<string>
                options={cityOptions}
                value={selectedCity}
                onChange={(val) => {
                  const next = typeof val === 'string' && val ? val : 'all';
                  setSelectedCity(next);
                  setCityInitialized(true);
                }}
                clearable={false}
                searchable={cities.length > 5}
                placeholder="All India"
                className="h-9 bg-surface-low text-xs font-medium"
              />
            </div>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search real estate headlines..."
              aria-label="Search real estate headlines"
              className="h-9 bg-surface-low pl-9 text-sm"
            />
          </div>
        </div>

        {newsQuery.data?.fallback_used && activeCityLabel ? (
          <div className="mb-5 rounded-lg border border-border bg-surface-low px-4 py-2.5 text-xs text-muted-foreground">
            Showing latest <strong>{activeCityLabel}</strong> real estate stories along with top{' '}
            <strong>India</strong> property updates.
          </div>
        ) : null}

        {newsQuery.isError ? (
          <ErrorState
            title="Unable to load real estate news"
            description={
              newsQuery.error instanceof Error
                ? newsQuery.error.message
                : 'Could not reach the news service. Please try again.'
            }
            onRetry={() => void newsQuery.refetch()}
          />
        ) : newsQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <NewsSkeleton key={i} />
            ))}
          </div>
        ) : articles.length === 0 ? (
          <EmptyState
            icon={<Newspaper className="h-6 w-6 text-gold" />}
            title="No real estate news found"
            description="Try switching to All India or clearing your search term."
            action={
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setSelectedCity('all');
                  setSearchInput('');
                  setSearch('');
                }}
              >
                Show All India News
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {articles.map((article) => (
              <NewsCard
                key={article.id}
                article={article}
                cityLabel={activeCityLabel}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
