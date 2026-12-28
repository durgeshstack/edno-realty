'use client';

import * as React from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EdnoLogo } from '@/components/common/edno-logo';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { ThemeSwitcher } from '@/components/common/theme-switcher';
import { getRoleDashboardPath } from '@/config/navigation';
import { useAuthStore } from '@/stores/auth-store';
import type { DiscoveryCity } from '../types/discovery.types';

interface DiscoveryHeaderProps {
  cities: DiscoveryCity[];
  selectedCityId: number | null;
  onCityChange: (cityId: number | null) => void;
  onQuickTypeSelect: (projectType?: string, propertyType?: string) => void;
  onOpenCallback: () => void;
}

export function DiscoveryHeader({
  cities,
  selectedCityId,
  onCityChange,
  onQuickTypeSelect,
  onOpenCallback,
}: DiscoveryHeaderProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const dashboardHref = getRoleDashboardPath(user?.role);

  const cityOptions = React.useMemo(
    () => [
      { value: 'all', label: 'All Cities (Pan-India)' },
      ...cities.map((c) => ({
        value: String(c.id),
        label: `${c.name} (${c.projects_count})`,
      })),
    ],
    [cities],
  );

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-portal-surface/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 md:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3 md:gap-4">
          <Link href="/" className="flex shrink-0 items-center" aria-label="EDNO Realty Home">
            <EdnoLogo variant="horizontal" className="h-7" />
          </Link>

          <div className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />

          <div className="hidden w-48 sm:block lg:w-52">
            <StaticDropdown
              options={cityOptions}
              value={selectedCityId ? String(selectedCityId) : 'all'}
              onChange={(val) => {
                if (!val || Array.isArray(val) || val === 'all') {
                  onCityChange(null);
                  return;
                }
                const parsed = Number(val);
                onCityChange(Number.isFinite(parsed) && parsed > 0 ? parsed : null);
              }}
              clearable={false}
              searchable={cities.length > 5}
              placeholder="All Cities"
              className="h-8 rounded-full border-border bg-card text-xs font-medium shadow-none"
            />
          </div>
        </div>

        <nav
          aria-label="Primary Navigation"
          className="hidden items-center gap-5 xl:flex"
        >
          <a
            href="#projects"
            className="text-sm font-semibold text-foreground transition-colors hover:text-gold"
          >
            Projects
          </a>
          <button
            type="button"
            onClick={() => onQuickTypeSelect('residential', undefined)}
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Residential
          </button>
          <button
            type="button"
            onClick={() => onQuickTypeSelect('commercial', undefined)}
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Commercial
          </button>
          <Link
            href="/builders"
            className="whitespace-nowrap text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            For Builders
          </Link>
          <Link
            href="/partners"
            className="whitespace-nowrap text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            For Partners
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <ThemeSwitcher />

          <Button
            asChild
            variant="outline"
            size="pill"
            className="hidden h-8 border-border bg-card px-3.5 text-xs font-medium hover:border-ring/60 md:inline-flex"
          >
            <Link href="/partner-register">Partner Register</Link>
          </Button>

          <Button
            asChild
            variant="outline"
            size="pill"
            className="hidden h-8 border-border bg-card px-3.5 text-xs font-medium hover:border-ring/60 sm:inline-flex"
          >
            {isAuthenticated ? (
              <Link href={dashboardHref}>Dashboard</Link>
            ) : (
              <Link href="/login">Sign In</Link>
            )}
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={onOpenCallback}
            className="hidden h-8 rounded-lg px-3.5 text-xs font-semibold sm:inline-flex"
          >
            Request Callback
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Toggle menu"
            className="h-9 w-9 md:hidden"
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="border-t border-border bg-card px-4 py-4 md:hidden">
          <div className="mb-3">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Select City
            </p>
            <StaticDropdown
              options={cityOptions}
              value={selectedCityId ? String(selectedCityId) : 'all'}
              onChange={(val) => {
                if (!val || Array.isArray(val) || val === 'all') {
                  onCityChange(null);
                } else {
                  const parsed = Number(val);
                  onCityChange(Number.isFinite(parsed) && parsed > 0 ? parsed : null);
                }
                setMobileOpen(false);
              }}
              clearable={false}
              searchable={cities.length > 5}
              placeholder="All Cities"
            />
          </div>

          <nav className="flex flex-col gap-2.5 border-t border-border pt-3 text-sm">
            <a
              href="#projects"
              onClick={() => setMobileOpen(false)}
              className="font-medium text-foreground"
            >
              Projects
            </a>
            <button
              type="button"
              onClick={() => {
                onQuickTypeSelect('residential', undefined);
                setMobileOpen(false);
              }}
              className="text-left text-muted-foreground hover:text-foreground"
            >
              Residential
            </button>
            <button
              type="button"
              onClick={() => {
                onQuickTypeSelect('commercial', undefined);
                setMobileOpen(false);
              }}
              className="text-left text-muted-foreground hover:text-foreground"
            >
              Commercial
            </button>
            <Link
              href="/builders"
              onClick={() => setMobileOpen(false)}
              className="text-muted-foreground hover:text-foreground"
            >
              For Builders
            </Link>
            <Link
              href="/partners"
              onClick={() => setMobileOpen(false)}
              className="text-muted-foreground hover:text-foreground"
            >
              For Partners
            </Link>
          </nav>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3">
            <Button asChild variant="outline" size="sm">
              {isAuthenticated ? (
                <Link href={dashboardHref} onClick={() => setMobileOpen(false)}>
                  Dashboard
                </Link>
              ) : (
                <Link href="/login" onClick={() => setMobileOpen(false)}>
                  Sign In
                </Link>
              )}
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/partner-register" onClick={() => setMobileOpen(false)}>
                Partner KYC
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              className="col-span-2"
              onClick={() => {
                setMobileOpen(false);
                onOpenCallback();
              }}
            >
              Request Callback
            </Button>
          </div>
        </div>
      ) : null}
    </header>
  );
}
