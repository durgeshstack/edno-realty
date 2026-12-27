'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  LogOut,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { EdnoLogo } from '@/components/common/edno-logo';
import { LoadingState } from '@/components/common/states';
import { ThemeSwitcher } from '@/components/common/theme-switcher';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  clearCustomerSessionToken,
  customerLogout,
  fetchCustomerEnquiries,
  fetchCustomerMe,
  fetchCustomerSiteVisits,
  type CustomerMeData,
} from '../api/customer-account.api';
import {
  formatPortalDate,
  formatPortalTime,
  getInitials,
  getShortDisplayName,
} from '../utils/portal-helpers';
import { BookSiteVisitDrawer } from './book-site-visit-drawer';
import { ProfileQuickDrawer } from './profile-quick-drawer';

interface CustomerPortalContextValue {
  customer: CustomerMeData['customer'];
  openBookVisit: (projectId?: number | null) => void;
  openProfileDrawer: () => void;
}

const CustomerPortalContext = React.createContext<CustomerPortalContextValue | null>(null);

export function useCustomerPortalActions(): CustomerPortalContextValue {
  const ctx = React.useContext(CustomerPortalContext);
  if (!ctx) {
    throw new Error('useCustomerPortalActions must be used within AccountShell');
  }
  return ctx;
}

const HEADER_NAV_ITEMS = [
  { href: '/', label: 'Explore Projects', exact: true },
  { href: '/account', label: 'Overview', exact: true },
  { href: '/account/site-visits', label: 'My Site Visits', exact: false },
  { href: '/account/enquiries', label: 'My Enquiries', exact: false },
];

export function AccountShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [visitDrawerOpen, setVisitDrawerOpen] = React.useState(false);
  const [visitDefaultProjectId, setVisitDefaultProjectId] = React.useState<number | null>(null);
  const [profileDrawerOpen, setProfileDrawerOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);

  const meQuery = useQuery({
    queryKey: ['customer-account', 'me'],
    queryFn: fetchCustomerMe,
    retry: false,
    staleTime: 5 * 60 * 1000,
    refetchOnMount: false,
  });

  const authenticated = Boolean(meQuery.data?.customer);

  const recentEnquiriesQuery = useQuery({
    queryKey: ['customer-account', 'enquiries', 'dashboard'],
    queryFn: () => fetchCustomerEnquiries({ page: 1, limit: 20 }),
    enabled: authenticated,
    staleTime: 60 * 1000,
  });

  const recentVisitsQuery = useQuery({
    queryKey: ['customer-account', 'site-visits', 'dashboard'],
    queryFn: () => fetchCustomerSiteVisits({ page: 1, limit: 20 }),
    enabled: authenticated,
    staleTime: 60 * 1000,
  });

  React.useEffect(() => {
    if (meQuery.isError && !meQuery.isFetching) {
      const err = meQuery.error;
      if (err instanceof ApiClientError && err.status === 401) {
        clearCustomerSessionToken();
        router.replace('/login');
      }
    }
  }, [meQuery.error, meQuery.isError, meQuery.isFetching, router]);

  const openBookVisit = React.useCallback((projectId?: number | null) => {
    setVisitDefaultProjectId(projectId ?? null);
    setVisitDrawerOpen(true);
  }, []);

  const openProfileDrawer = React.useCallback(() => {
    setProfileDrawerOpen(true);
  }, []);

  const handleLogout = async () => {
    try {
      await customerLogout();
    } catch {
      // Clear local cache even if session already expired
    }
    queryClient.removeQueries({ queryKey: ['customer-account'] });
    router.replace('/');
  };

  if (meQuery.isLoading || (meQuery.isFetching && !meQuery.data)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-portal-surface">
        <LoadingState label="Loading your account..." />
      </div>
    );
  }

  if (meQuery.isError || !meQuery.data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-portal-surface px-4 text-center">
        <p className="text-sm text-muted-foreground">Redirecting to customer sign in...</p>
        <Button asChild size="sm">
          <Link href="/login">Go to Sign In</Link>
        </Button>
      </div>
    );
  }

  const customer = meQuery.data.customer;
  const latestVisits = (recentVisitsQuery.data?.data ?? []).slice(0, 2);
  const latestEnquiries = (recentEnquiriesQuery.data?.data ?? []).slice(0, 2);
  const notificationCount = latestVisits.length + latestEnquiries.length;

  return (
    <CustomerPortalContext.Provider value={{ customer, openBookVisit, openProfileDrawer }}>
      <div className="flex min-h-screen flex-col bg-portal-surface text-foreground">
        {/* Sticky Architectural Header */}
        <header className="sticky top-0 z-40 border-b border-border bg-portal-surface/95 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 lg:px-8">
            {/* Left: Brand Wordmark */}
            <Link
              href="/"
              className="flex shrink-0 items-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
              aria-label="EDNO Realty Home"
            >
              <EdnoLogo variant="horizontal" className="h-7" />
            </Link>

            {/* Center: Clean Customer Portal Navigation */}
            <nav
              className="hidden items-center gap-6 lg:flex"
              aria-label="Customer portal navigation"
            >
              {HEADER_NAV_ITEMS.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'text-sm font-semibold transition-colors',
                      active
                        ? 'text-foreground underline decoration-gold decoration-2 underline-offset-8'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Right: Theme, Notifications, Avatar Menu, Primary CTA */}
            <div className="flex items-center gap-2 sm:gap-2.5">
              <ThemeSwitcher />

              {/* Real Activity Notifications Bell */}
              <Popover open={notifOpen} onOpenChange={setNotifOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label="Notifications and visit updates"
                    className="relative flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:border-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                  >
                    <Bell className="h-4 w-4" />
                    {notificationCount > 0 ? (
                      <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-gold" />
                    ) : null}
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  className="w-80 rounded-xl border border-border bg-card p-4 shadow-lg"
                >
                  <div className="flex items-center justify-between border-b border-border pb-2.5">
                    <span className="text-xs font-bold text-foreground">
                      Visit &amp; Enquiry Updates
                    </span>
                    <span className="font-mono text-[11px] font-medium tabular-nums text-emerald-verified">
                      {notificationCount} RECENT
                    </span>
                  </div>
                  <div className="mt-3 space-y-2">
                    {notificationCount === 0 ? (
                      <p className="py-4 text-center text-xs text-muted-foreground">
                        No updates yet. Book a visit or send an enquiry to track updates here.
                      </p>
                    ) : (
                      <>
                        {latestVisits.map((sv) => (
                          <Link
                            key={`sv-${sv.id}`}
                            href={`/account/site-visits/${sv.id}`}
                            onClick={() => setNotifOpen(false)}
                            className="flex items-start gap-2.5 rounded-lg border border-border bg-portal-surface-low p-2.5 transition-colors hover:border-gold"
                          >
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-verified" />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-foreground">
                                {sv.project.name} — {sv.status_display}
                              </p>
                              <p className="truncate text-[11px] tabular-nums text-muted-foreground">
                                {sv.site_visit_code} · {formatPortalDate(sv.scheduled_date)}
                                {sv.scheduled_time ? ` · ${formatPortalTime(sv.scheduled_time)}` : ''}
                              </p>
                            </div>
                          </Link>
                        ))}
                        {latestEnquiries.map((enq) => (
                          <Link
                            key={`enq-${enq.id}`}
                            href={`/account/enquiries/${enq.id}`}
                            onClick={() => setNotifOpen(false)}
                            className="flex items-start gap-2.5 rounded-lg border border-border bg-portal-surface-low p-2.5 transition-colors hover:border-gold"
                          >
                            <ClipboardList className="mt-0.5 h-4 w-4 shrink-0 text-gold-bronze" />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-foreground">
                                {enq.project.name} — {enq.status_display}
                              </p>
                              <p className="truncate text-[11px] tabular-nums text-muted-foreground">
                                {enq.lead_code} · {formatPortalDate(enq.updated_at)}
                              </p>
                            </div>
                          </Link>
                        ))}
                      </>
                    )}
                  </div>
                </PopoverContent>
              </Popover>

              {/* User Avatar Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-1.5 pr-2.5 transition-colors hover:border-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                      {getInitials(customer.name)}
                    </span>
                    <span className="hidden text-xs font-semibold text-foreground sm:inline">
                      {getShortDisplayName(customer.name)}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 rounded-xl p-1.5">
                  <div className="border-b border-border px-3 py-2">
                    <p className="truncate text-sm font-bold text-foreground">{customer.name}</p>
                    <p className="truncate font-mono text-[11px] tabular-nums text-muted-foreground">
                      {customer.mobile || customer.email}
                    </p>
                  </div>
                  <DropdownMenuItem
                    className="mt-1 cursor-pointer"
                    onClick={() => setProfileDrawerOpen(true)}
                  >
                    <User className="mr-2 h-4 w-4 text-muted-foreground" />
                    Profile &amp; Sessions
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/account/profile">
                      <SlidersHorizontal className="mr-2 h-4 w-4 text-muted-foreground" />
                      Edit Account Details
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/account/enquiries">
                      <ClipboardList className="mr-2 h-4 w-4 text-muted-foreground" />
                      My Enquiries
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/account/site-visits">
                      <Calendar className="mr-2 h-4 w-4 text-muted-foreground" />
                      My Site Visits
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="cursor-pointer text-gold-bronze focus:text-gold-bronze"
                    onClick={() => void handleLogout()}
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Primary CTA */}
              <Button
                type="button"
                size="sm"
                onClick={() => openBookVisit(null)}
                className="hidden h-9 gap-1.5 rounded-lg px-3.5 text-xs font-semibold sm:inline-flex"
              >
                <Calendar className="h-3.5 w-3.5" />
                Book Site Visit
              </Button>
            </div>
          </div>

          {/* Mobile Sub-Navigation */}
          <nav
            className="flex gap-1.5 overflow-x-auto border-t border-border px-4 py-2 lg:hidden"
            aria-label="Mobile customer navigation"
          >
            {HEADER_NAV_ITEMS.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border bg-card text-muted-foreground',
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => openBookVisit(null)}
              className="shrink-0 rounded-full border border-gold bg-gold-tint px-3 py-1 text-xs font-semibold text-gold-tint-foreground sm:hidden"
            >
              + Book Visit
            </button>
          </nav>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 lg:px-8">{children}</main>

        {/* Footer matching Stitch */}
        <footer className="border-t border-border/30 bg-primary text-primary-foreground">
          <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-2 px-4 py-6 sm:flex-row lg:px-8">
            <div className="flex items-center gap-2">
              <span className="text-sm font-black uppercase tracking-widest">EDNO</span>
              <span className="text-[11px] uppercase tracking-wider text-primary-foreground/70">
                Realty · Customer Portal
              </span>
            </div>
            <p className="text-center font-mono text-[11px] tracking-wide text-gold">
              OFFLINE BUILDER-OFFICE FINALIZATION · ZERO PORTAL PAYMENTS
            </p>
          </div>
        </footer>

        {/* Shared Slide-Over Drawers */}
        <BookSiteVisitDrawer
          open={visitDrawerOpen}
          onOpenChange={setVisitDrawerOpen}
          defaultProjectId={visitDefaultProjectId}
          customer={customer}
        />
        <ProfileQuickDrawer open={profileDrawerOpen} onOpenChange={setProfileDrawerOpen} />
      </div>
    </CustomerPortalContext.Provider>
  );
}
