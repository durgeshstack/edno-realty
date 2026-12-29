'use client';

import * as React from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { ThemeSwitcher } from '@/components/common/theme-switcher';
import { FestiveBanner } from '@/features/festive-themes/festive-banner';
import { FestiveLogo } from '@/features/festive-themes/festive-logo';
import { FestiveNavbarOverlay } from '@/features/festive-themes/festive-navbar-overlay';
import { useActiveFestiveCampaign } from '@/features/festive-themes/use-active-festive-campaign';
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
  const festiveCampaign = useActiveFestiveCampaign();

  const cityOptions = React.useMemo(
    () => [
      { value: 'all', label: 'All Cities (Pan-India)' },
      ...cities.map((c) => ({
        value: String(c.id),
        label: c.name,
      })),
    ],
    [cities],
  );

  return (
    <>
      <FestiveBanner campaign={festiveCampaign} placement="top_ribbon" />
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
        <FestiveNavbarOverlay campaign={festiveCampaign} />
        <div className="relative z-10 mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-4 md:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3 md:gap-4">
            <Link href="/" className="flex shrink-0 items-center" aria-label="EDNO Realty Home">
              <FestiveLogo
                variant={festiveCampaign?.logo_variant}
                customLogoUrl={festiveCampaign?.custom_logo_url}
                className="h-7"
              />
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
            className="hidden h-16 items-center gap-6 lg:flex"
          >
            <a
              href="#projects"
              className="relative inline-flex h-16 items-center text-[13px] font-medium text-foreground transition-colors"
            >
              Projects
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 right-0 h-[3px] rounded-full bg-brand"
              />
            </a>
            <Link
              href="/news"
              className="inline-flex h-16 items-center whitespace-nowrap text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              News
            </Link>
            <Link
              href="/builders"
              className="inline-flex h-16 items-center whitespace-nowrap text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              For Builders
            </Link>
            <Link
              href="/partners"
              className="inline-flex h-16 items-center whitespace-nowrap text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              For Partners
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeSwitcher />

            <Button
              asChild
              variant="ghost"
              size="sm"
              className="hidden h-8 px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground md:inline-flex"
            >
              <Link href="/partner-register">Partner Register</Link>
            </Button>

            <span className="hidden h-4 w-px bg-border md:inline-block" aria-hidden="true" />

            <Button
              asChild
              variant="outline"
              size="sm"
              className="hidden h-8 rounded border-border bg-card px-3.5 text-xs font-medium hover:border-ring/60 sm:inline-flex"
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
              className="hidden h-8 rounded px-3.5 text-xs font-semibold sm:inline-flex"
            >
              Request Callback
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 lg:hidden"
              aria-label="Toggle menu"
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
          </div>
        </div>

        {mobileOpen ? (
          <div className="border-t border-border bg-card px-4 py-4 lg:hidden">
            <div className="mb-3 sm:hidden">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Select City
              </p>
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
                className="h-9 rounded-full border-border bg-background text-xs font-medium shadow-none"
              />
            </div>

            <nav className="flex flex-col gap-3 text-sm font-medium">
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
                href="/news"
                onClick={() => setMobileOpen(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                News
              </Link>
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
    </header >
    </>
  );
}
