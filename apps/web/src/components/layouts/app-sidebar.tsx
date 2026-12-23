'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, ChevronDown, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { NavItem, SidebarConfig } from '@/config/navigation';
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
import { Breadcrumb } from './breadcrumb';

function SidebarNavGroup({
  item,
  pathname,
  isCollapsed,
  onNavigate,
}: {
  item: NavItem;
  pathname: string;
  isCollapsed: boolean;
  onNavigate: () => void;
}) {
  const hasChildren = Boolean(item.children && item.children.length > 0);
  const childActive = hasChildren && item.children!.some((c) => pathname === c.href);
  const selfActive = pathname === item.href;
  const isActive = selfActive || childActive;
  const [open, setOpen] = React.useState(true);
  const Icon = item.icon;

  if (!hasChildren) {
    return (
      <Link
        href={item.href}
        onClick={onNavigate}
        title={isCollapsed ? item.label : undefined}
        className={cn(
          'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
          selfActive
            ? 'bg-primary text-primary-foreground shadow-sm'
            : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
          isCollapsed && 'justify-center px-2',
        )}
      >
        {Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
        {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
      </Link>
    );
  }

  return (
    <div className="space-y-0.5">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title={isCollapsed ? item.label : undefined}
        className={cn(
          'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
          isActive
            ? 'bg-accent text-accent-foreground'
            : 'text-muted-foreground hover:bg-accent/70 hover:text-accent-foreground',
          isCollapsed && 'justify-center px-2',
        )}
      >
        {Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
        {!isCollapsed ? (
          <>
            <span className="flex-1 truncate text-left">{item.label}</span>
            <ChevronDown
              className={cn('h-3.5 w-3.5 shrink-0 transition-transform', open && 'rotate-180')}
            />
          </>
        ) : null}
      </button>

      {!isCollapsed && open ? (
        <div className="ml-5 space-y-0.5 border-l border-border pl-3 pt-0.5">
          {item.children!.map((child) => {
            const active = pathname === child.href;
            return (
              <Link
                key={child.id}
                href={child.href}
                onClick={onNavigate}
                className={cn(
                  'block truncate rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                )}
              >
                {child.label}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export interface AppSidebarProps {
  config: SidebarConfig;
}

/**
 * Reusable, config-driven sidebar usable across City Admin, Super Admin,
 * and future Builder / Partner / Sales portals.
 */
export function AppSidebar({ config }: AppSidebarProps) {
  const pathname = usePathname();
  const { isCollapsed, isMobileOpen, toggleCollapsed, setMobileOpen } = useSidebarStore();
  const footerNavItems = config.footerItems.filter((item) => item.action !== 'logout');

  const sidebarBody = (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-3.5">
        <div className={cn('flex min-w-0 items-center gap-2.5', isCollapsed && 'justify-center')}>
          <Link
            href="/"
            aria-label="EDNO Realty home"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-card shadow-card-inner transition-colors hover:border-[#B8925A]/60"
          >
            <EdnoLogo variant="symbol" className="h-6 w-6" />
          </Link>
          {!isCollapsed ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight tracking-tight">
                {config.header.title}
              </p>
              {config.header.subtitle ? (
                <p className="truncate text-xs text-muted-foreground">{config.header.subtitle}</p>
              ) : null}
            </div>
          ) : null}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="hidden h-8 w-8 shrink-0 lg:inline-flex"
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
          className="h-8 w-8 shrink-0 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Scrollable Sections */}
      <nav className="flex-1 space-y-4 overflow-y-auto p-3">
        {config.sections.map((section) => (
          <div key={section.id} className="space-y-1">
            {section.label && !isCollapsed ? (
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {section.label}
              </p>
            ) : section.label && isCollapsed ? (
              <div className="mx-2 my-1 h-px bg-border" />
            ) : null}
            {section.items.map((item) => (
              <SidebarNavGroup
                key={item.id}
                item={item}
                pathname={pathname}
                isCollapsed={isCollapsed}
                onNavigate={() => setMobileOpen(false)}
              />
            ))}
          </div>
        ))}
      </nav>

      {/* Pinned Footer Actions */}
      {footerNavItems.length > 0 ? (
        <div className="space-y-1 border-t border-border p-3">
          {footerNavItems.map((item) => {
            const Icon = item.icon;
            const active = item.href ? pathname === item.href : false;
            return (
              <Link
                key={item.id}
                href={item.href ?? '#'}
                onClick={() => setMobileOpen(false)}
                title={isCollapsed ? item.label : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  isCollapsed && 'justify-center px-2',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 border-r border-border bg-card transition-all duration-200 lg:block',
          isCollapsed ? 'w-16' : 'w-64',
        )}
      >
        {sidebarBody}
      </aside>

      {isMobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-full w-72 border-r border-border bg-card shadow-lg">
            {sidebarBody}
          </aside>
        </div>
      ) : null}
    </>
  );
}

export function RoleDashboardShell({
  config,
  children,
}: {
  config: SidebarConfig;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const clearSession = useAuthStore((s) => s.clearSession);
  const setMobileOpen = useSidebarStore((s) => s.setMobileOpen);

  const handleLogout = () => {
    clearSession();
    setMobileOpen(false);
    router.push('/login');
  };

  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar config={config} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card/90 px-4 backdrop-blur-md">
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
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon" aria-label="Notifications">
                  <Bell className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72">
                <DropdownMenuLabel className="text-xs font-semibold">
                  Notifications
                </DropdownMenuLabel>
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

            <ThemeSwitcher />

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              aria-label="Logout"
              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </Button>
          </div>
        </header>
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
