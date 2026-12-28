'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, Loader2, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  filterNavigation,
  getLoginPathForPathname,
  getRoleLoginPath,
  NAVIGATION_ITEMS,
} from '@/config/navigation';
import { apiClient } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import { useSidebarStore } from '@/stores/sidebar-store';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ThemeSwitcher } from '@/components/common/theme-switcher';
import { EdnoLogo } from '@/components/common/edno-logo';
import { BuilderNotificationBell } from '@/features/builder-notifications/components/builder-notification-bell';
import { PartnerNotificationBell } from '@/features/partner-notifications/components/partner-notification-bell';
import { Breadcrumb } from './breadcrumb';

export function Sidebar() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const { isCollapsed, isMobileOpen, toggleCollapsed, setMobileOpen } = useSidebarStore();
  const items = filterNavigation(NAVIGATION_ITEMS, user);

  const navContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between border-b px-4">
        <Link href="/" className="flex items-center" aria-label="EDNO Realty home">
          <EdnoLogo variant={isCollapsed ? 'symbol' : 'horizontal'} />
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="hidden h-8 w-8 lg:inline-flex"
          aria-label="Toggle sidebar"
          onClick={toggleCollapsed}
        >
          {isCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <nav className="flex-1 space-y-1 p-2">
        {items.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.id}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'relative flex items-center gap-3 rounded px-3 py-2 text-sm font-medium transition-colors duration-150 ease-out',
                active
                  ? 'bg-active-tint text-active-tint-foreground before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-r-full before:bg-brand'
                  : 'text-muted-foreground hover:bg-surface-low hover:text-foreground',
                isCollapsed && 'justify-center px-2',
              )}
            >
              {Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
              {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
            </Link>
          );
        })}
      </nav>

      {!isCollapsed ? (
        <div className="border-t p-3 text-xs text-muted-foreground">Foundation v0.1.0</div>
      ) : null}
    </div>
  );

  return (
    <>
      <aside
        className={cn(
          'hidden shrink-0 border-r bg-card transition-all duration-200 lg:block',
          isCollapsed ? 'w-16' : 'w-64',
        )}
      >
        {navContent}
      </aside>

      {isMobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-full w-64 border-r bg-card shadow-lg">
            {navContent}
          </aside>
        </div>
      ) : null}
    </>
  );
}

export function Header() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const clearSession = useAuthStore((s) => s.clearSession);
  const setMobileOpen = useSidebarStore((s) => s.setMobileOpen);

  const handleLogout = async () => {
    const loginPath = getRoleLoginPath(user?.role);
    try {
      await apiClient.post('/auth/logout', undefined, { skipAuth: true });
    } catch {
      // Clear local auth regardless
    }
    clearSession();
    setMobileOpen(false);
    router.push(loginPath);
  };

  return (
    <header className="flex h-14 items-center justify-between border-b bg-card px-4">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label="Open navigation"
          onClick={() => setMobileOpen(true)}
        >
          <Menu className="h-5 w-5" />
        </Button>
        <Breadcrumb />
      </div>
      <div className="flex items-center gap-1.5">
        {user?.role === 'partner' ? (
          <PartnerNotificationBell />
        ) : user?.role === 'builder' ? (
          <BuilderNotificationBell />
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon" aria-label="Notifications">
                <Bell className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuLabel className="text-xs font-semibold">Notifications</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <div className="px-2 py-4 text-center text-xs text-muted-foreground">
                You&apos;re all caught up — no unread notifications.
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/admin/settings/notifications" className="cursor-pointer text-xs">
                  Notification settings
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <ThemeSwitcher />

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void handleLogout()}
          aria-label="Logout"
          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">Logout</span>
        </Button>
      </div>
    </header>
  );
}

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const authChecked = useAuthStore((s) => s.authChecked);

  React.useEffect(() => {
    if (authChecked && (!isAuthenticated || !user)) {
      router.replace(getLoginPathForPathname(pathname));
    }
  }, [authChecked, isAuthenticated, pathname, router, user]);

  if (!authChecked || !isAuthenticated || !user) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-screen items-center justify-center bg-background"
      >
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">Checking session...</span>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background p-4 md:p-6">
      <div className="absolute right-4 top-4">
        <ThemeSwitcher />
      </div>
      {children}
    </div>
  );
}
