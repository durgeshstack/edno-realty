'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LogOut, Menu, X, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoadingState } from '@/components/common/states';
import { ThemeSwitcher } from '@/components/common/theme-switcher';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { fetchCrmMe, type CrmProfileData } from '../api/crm-workspace.api';
import { getCrmInitials } from '../utils/crm-constants';
import { CcExecutiveBellButton, CcManagerBellButton, SalesExecutiveBellButton, SalesManagerBellButton } from './cc-manager-bell-button';
import { groupCrmNavItems } from './crm-nav-groups';
import { useCrmLayoutContext } from './crm-persistent-layout';

export interface CrmNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  href?: string;
}

interface CrmShellProps {
  workspaceTag: string;
  roleLabel: string;
  allowedRoles: readonly string[];
  navItems: CrmNavItem[];
  activeNavId: string;
  onSelectNav?: (id: string) => void;
  headerBadge?: React.ReactNode;
  headerTitle: string;
  headerActions?: React.ReactNode;
  children: (profile: CrmProfileData) => React.ReactNode;
}

export function CrmShell({
  workspaceTag,
  roleLabel,
  allowedRoles,
  navItems,
  activeNavId,
  onSelectNav,
  headerBadge,
  headerTitle,
  headerActions,
  children,
}: CrmShellProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const clearSession = useAuthStore((s) => s.clearSession);
  const authUserKey = useAuthStore((s) => `${s.user?.id ?? 'anon'}:${s.user?.role ?? 'none'}`);
  const layoutCtx = useCrmLayoutContext();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  React.useEffect(() => {
    if (!layoutCtx) return;
    layoutCtx.setSlotState({
      workspaceTag,
      roleLabel,
      navItems,
      activeNavId,
      onSelectNav,
      headerTitle,
      headerBadge,
      headerActions,
    });
  });

  const meQuery = useQuery({
    queryKey: ['crm-workspace', 'me', authUserKey],
    queryFn: fetchCrmMe,
    retry: false,
    staleTime: 5 * 60 * 1000,
    refetchOnMount: false,
    enabled: !layoutCtx,
  });

  React.useEffect(() => {
    if (layoutCtx) return;
    if (meQuery.isError && !meQuery.isFetching) {
      const err = meQuery.error;
      if (err instanceof ApiClientError && err.status === 401) {
        clearSession();
        queryClient.clear();
        router.replace('/staff/login');
      }
    }
  }, [clearSession, layoutCtx, meQuery.error, meQuery.isError, meQuery.isFetching, queryClient, router]);

  const handleLogout = async () => {
    try {
      await apiClient.post('/auth/logout', undefined, { skipAuth: true });
    } catch {
      // Clear local auth regardless
    }
    clearSession();
    queryClient.clear();
    router.replace('/staff/login');
  };

  if (layoutCtx) {
    const profile = layoutCtx.profile;
    if (!allowedRoles.includes(profile.role)) {
      return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
          <h1 className="text-xl font-bold text-foreground">Access Restricted</h1>
          <p className="max-w-md text-sm text-muted-foreground">
            Signed in as <span className="font-semibold text-foreground">{profile.role}</span>, which
            is not permitted to open this workspace.
          </p>
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/login">Switch Account</Link>
            </Button>
            <Button type="button" size="sm" onClick={() => void handleLogout()}>
              Sign Out
            </Button>
          </div>
        </div>
      );
    }
    return <>{children(profile)}</>;
  }

  if (meQuery.isLoading || (meQuery.isFetching && !meQuery.data)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-portal-surface">
        <LoadingState label="Loading CRM workspace..." />
      </div>
    );
  }

  if (meQuery.isError || !meQuery.data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-portal-surface px-4 text-center">
        <p className="text-sm text-muted-foreground">
          {meQuery.error instanceof ApiClientError && meQuery.error.status === 403
            ? 'Your account does not have access to this CRM workspace.'
            : 'Please sign in with an authorized CRM account.'}
        </p>
        <Button asChild size="sm">
          <Link href="/login">Go to Sign In</Link>
        </Button>
      </div>
    );
  }

  const profile = meQuery.data;
  const hasAccess = allowedRoles.includes(profile.role);

  if (!hasAccess) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-portal-surface px-4 text-center">
        <h1 className="text-xl font-bold text-foreground">Access Restricted</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          Signed in as <span className="font-semibold text-foreground">{profile.role}</span>, which
          is not permitted to open this workspace.
        </p>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/login">Switch Account</Link>
          </Button>
          <Button type="button" size="sm" onClick={() => void handleLogout()}>
            Sign Out
          </Button>
        </div>
      </div>
    );
  }

  const renderNavItems = (closeMobile?: () => void) => {
    const groups = groupCrmNavItems(navItems, profile.role);
    return (
      <nav className="flex flex-col gap-3 p-2" aria-label={`${roleLabel} navigation`}>
        {groups.map((group) => (
          <div key={group.label || 'default'} className="space-y-1">
            {group.label ? (
              <p className="px-3 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </p>
            ) : null}
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = item.id === activeNavId;
              const classes = cn(
                'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors',
                active
                  ? 'border border-gold/40 bg-gold-tint text-gold-tint-foreground'
                  : 'border border-transparent text-muted-foreground hover:bg-accent hover:text-accent-foreground',
              );

              if (item.href && !onSelectNav) {
                return (
                  <Link key={item.id} href={item.href} onClick={closeMobile} className={classes}>
                    <Icon className={cn('h-4 w-4 shrink-0', active && 'text-gold')} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              }

              if (item.href && item.href.startsWith('#')) {
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={() => {
                      onSelectNav?.(item.id);
                      closeMobile?.();
                    }}
                    className={classes}
                  >
                    <Icon className={cn('h-4 w-4 shrink-0', active && 'text-gold')} />
                    <span className="truncate">{item.label}</span>
                  </a>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectNav?.(item.id);
                    closeMobile?.();
                  }}
                  className={classes}
                >
                  <Icon className={cn('h-4 w-4 shrink-0', active && 'text-gold')} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>
    );
  };

  return (
    <div className="flex min-h-screen bg-portal-surface text-foreground">
      {/* Desktop Theme-Aware Sidebar matching AppSidebar */}
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col justify-between border-r border-border bg-card text-foreground lg:flex">
        <div>
          <div className="flex h-16 items-center gap-2 border-b border-border px-4">
            <Link href="/" className="flex items-center gap-2 overflow-hidden">
              <svg
                className="h-6 w-6 shrink-0 text-foreground"
                viewBox="0 0 320 320"
                fill="none"
                aria-hidden="true"
              >
                <path
                  fill="currentColor"
                  d="M12 0H308L224 84H96Z M12 320H308L224 236H96Z M0 12V308L84 224V96Z M320 12V308L236 224V96Z"
                />
                <rect x="108" y="108" width="104" height="104" fill="#B8925A" />
              </svg>
              <span className="text-base font-black uppercase tracking-widest text-foreground">
                EDNO
              </span>
              <span className="truncate text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                {workspaceTag}
              </span>
            </Link>
          </div>
          {renderNavItems()}
        </div>

        <div className="space-y-3 border-t border-border p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold text-xs font-bold text-slate-950">
              {getCrmInitials(profile.full_name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-foreground">{profile.full_name}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {roleLabel}
                {profile.city?.name ? ` · ${profile.city.name}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-background py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:border-gold hover:text-foreground"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-64 flex-col justify-between border-r border-border bg-card text-foreground shadow-xl">
            <div>
              <div className="flex h-16 items-center justify-between border-b border-border px-4">
                <div className="flex items-center gap-2">
                  <svg
                    className="h-6 w-6 shrink-0 text-foreground"
                    viewBox="0 0 320 320"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      fill="currentColor"
                      d="M12 0H308L224 84H96Z M12 320H308L224 236H96Z M0 12V308L84 224V96Z M320 12V308L236 224V96Z"
                    />
                    <rect x="108" y="108" width="104" height="104" fill="#B8925A" />
                  </svg>
                  <span className="text-sm font-black uppercase tracking-widest text-foreground">
                    EDNO
                  </span>
                  <span className="text-[11px] font-bold uppercase text-gold-bronze">
                    {workspaceTag}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation"
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {renderNavItems(() => setMobileMenuOpen(false))}
            </div>
            <div className="border-t border-border p-4">
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-background py-2 text-xs font-semibold text-muted-foreground hover:border-gold hover:text-foreground"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-portal-surface/95 px-4 py-3.5 backdrop-blur-md lg:px-6">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="space-y-0.5">
              {headerBadge ? (
                <div className="flex flex-wrap items-center gap-2">{headerBadge}</div>
              ) : null}
              <h1 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
                {headerTitle}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {headerActions}
            {profile.role === 'call_center_manager' ? <CcManagerBellButton /> : null}
            {profile.role === 'call_center_executive' ? <CcExecutiveBellButton /> : null}
            {profile.role === 'sales_executive' ? <SalesExecutiveBellButton /> : null}
            {profile.role === 'sales_manager' ? <SalesManagerBellButton /> : null}
            <ThemeSwitcher />
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">{children(profile)}</main>
      </div>
    </div>
  );
}
