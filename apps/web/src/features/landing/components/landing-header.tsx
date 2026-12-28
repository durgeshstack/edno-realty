'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeSwitcher } from '@/components/common/theme-switcher';
import { EdnoLogo } from '@/components/common/edno-logo';
import { getRoleDashboardPath } from '@/config/navigation';
import { useAuthStore } from '@/stores/auth-store';

const NAV_LINKS = [
  { label: 'About Us', href: '#about' },
  { label: 'For Partners', href: '/partners', isRoute: true },
  { label: 'For Customers', href: '#stakeholders' },
  { label: 'For Builders', href: '/builders', isRoute: true },
  { label: 'Contact Us', href: '#contact' },
];

export function LandingHeader({
  onOpenRegister,
}: {
  onOpenRegister?: () => void;
} = {}) {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const dashboardHref = getRoleDashboardPath(user?.role);

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 md:px-6">
        <Link href="/" className="flex items-center" aria-label="EDNO Realty home">
          <EdnoLogo variant="horizontal" />
        </Link>

        <div className="hidden items-center gap-6 md:flex">
          <nav className="flex items-center gap-6">
            {NAV_LINKS.map((link) =>
              link.isRoute ? (
                <Link
                  key={link.label}
                  href={link.href}
                  className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  {link.label}
                </Link>
              ) : (
                <a
                  key={link.label}
                  href={link.href}
                  className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  {link.label}
                </a>
              ),
            )}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            <Button asChild variant="glass" size="pill">
              {isAuthenticated ? (
                <Link href={dashboardHref}>Dashboard</Link>
              ) : (
                <Link href="/login">Sign in</Link>
              )}
            </Button>
            {onOpenRegister ? (
              <Button type="button" size="pill" onClick={onOpenRegister}>
                Register your interest
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button asChild size="pill">
                <a href="#contact">
                  Register your interest
                  <ArrowRight className="h-4 w-4" />
                </a>
              </Button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 md:hidden">
          <ThemeSwitcher />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Toggle menu"
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="border-t border-border bg-background px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-3">
            {NAV_LINKS.map((link) =>
              link.isRoute ? (
                <Link
                  key={link.label}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="text-sm font-medium text-muted-foreground hover:text-foreground"
                >
                  {link.label}
                </Link>
              ) : (
                <a
                  key={link.label}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="text-sm font-medium text-muted-foreground hover:text-foreground"
                >
                  {link.label}
                </a>
              ),
            )}
            <div className="mt-2 flex gap-2 border-t border-border pt-3">
              <Button asChild variant="glass" size="sm" className="flex-1">
                {isAuthenticated ? (
                  <Link href={dashboardHref} onClick={() => setMobileOpen(false)}>
                    Dashboard
                  </Link>
                ) : (
                  <Link href="/login" onClick={() => setMobileOpen(false)}>
                    Sign in
                  </Link>
                )}
              </Button>
              <Button asChild size="sm" className="flex-1">
                <a href="#contact" onClick={() => setMobileOpen(false)}>
                  Register your interest
                </a>
              </Button>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
