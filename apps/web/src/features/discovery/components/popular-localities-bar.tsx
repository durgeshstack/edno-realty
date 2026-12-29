'use client';

import * as React from 'react';
import { ChevronRight, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';

const CITY_LOCALITY_DEFAULTS: Record<string, string[]> = {
  jaipur: [
    'Jagatpura',
    'Mansarovar',
    'Mansarovar Extension',
    'Vaishali Nagar',
    'Malviya Nagar',
    'Ajmer Road',
    'Tonk Road',
    'C-Scheme',
  ],
  kanpur: [
    'Swaroop Nagar',
    'Civil Lines',
    'Kakadeo',
    'Kalyanpur',
    'Govind Nagar',
    'Kidwai Nagar',
  ],
  delhi: ['Dwarka', 'Rohini', 'Saket', 'Vasant Kunj', 'Janakpuri', 'Lajpat Nagar'],
  mumbai: ['Bandra', 'Andheri', 'Powai', 'Thane', 'Lower Parel', 'Malad'],
  bengaluru: ['Whitefield', 'Indiranagar', 'Koramangala', 'HSR Layout', 'Electronic City'],
  pune: ['Baner', 'Hinjewadi', 'Wakad', 'Kharadi', 'Viman Nagar'],
  hyderabad: ['Gachibowli', 'HITEC City', 'Madhapur', 'Kondapur', 'Jubilee Hills'],
};

interface PopularLocalitiesBarProps {
  cityName?: string | null;
  projectLocations?: Array<string | null | undefined>;
  activeQuery?: string;
  onSelectLocality: (locality: string) => void;
}

export function PopularLocalitiesBar({
  cityName,
  projectLocations = [],
  activeQuery = '',
  onSelectLocality,
}: PopularLocalitiesBarProps): React.JSX.Element {
  const scrollRef = React.useRef<HTMLDivElement | null>(null);

  const localities = React.useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];

    const pushUnique = (raw: string) => {
      const cleaned = raw.trim();
      if (!cleaned || cleaned.length < 3 || cleaned.length > 36) return;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push(cleaned);
    };

    // Derive real localities from active project addresses first
    for (const loc of projectLocations) {
      if (!loc) continue;
      const firstPart = loc.split(',')[0]?.trim() ?? '';
      if (firstPart && !/^\d/.test(firstPart)) {
        pushUnique(firstPart);
      }
    }

    // Fill with popular curated localities for the selected city (default Jaipur)
    const cityKey = cityName?.trim().toLowerCase() ?? 'jaipur';
    const defaults = CITY_LOCALITY_DEFAULTS[cityKey] ?? CITY_LOCALITY_DEFAULTS.jaipur ?? [];
    for (const d of defaults) {
      pushUnique(d);
    }

    return list.slice(0, 10);
  }, [cityName, projectLocations]);

  const handleScrollRight = () => {
    scrollRef.current?.scrollBy({ left: 260, behavior: 'smooth' });
  };

  if (localities.length === 0) return <></>;

  const normalizedQuery = activeQuery.trim().toLowerCase();

  return (
    <div className="mt-5 flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3">
      <div className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-foreground sm:text-sm">
        <TrendingUp className="h-4 w-4 text-gold-bronze" aria-hidden="true" />
        <span className="whitespace-nowrap">Popular Localities</span>
      </div>

      <div className="relative flex min-w-0 flex-1 items-center">
        <div
          ref={scrollRef}
          className="flex flex-1 items-center gap-2 overflow-x-auto pr-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {localities.map((locality) => {
            const isActive = normalizedQuery === locality.toLowerCase();
            return (
              <button
                key={locality}
                type="button"
                onClick={() => onSelectLocality(locality)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
                  isActive
                    ? 'border-gold bg-primary text-primary-foreground'
                    : 'border-border bg-surface-low text-foreground hover:border-gold hover:bg-muted',
                )}
              >
                <span>{locality}</span>
                <ChevronRight className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          aria-label="Scroll localities right"
          onClick={handleScrollRight}
          className="absolute right-0 flex h-7 w-7 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:border-gold hover:bg-muted"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
