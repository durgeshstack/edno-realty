'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { getRoleDashboardPath } from '@/config/navigation';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Redirects an already signed-in user away from login/portal entry pages
 * directly to their role-specific dashboard. Covers the screen with a clean
 * background veil until session hydration finishes so the login form never
 * flashes for authenticated users.
 */
export function RedirectIfAuthenticated() {
  const router = useRouter();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const authChecked = useAuthStore((s) => s.authChecked);
  const user = useAuthStore((s) => s.user);

  React.useEffect(() => {
    if (isAuthenticated && user) {
      router.replace(getRoleDashboardPath(user.role));
    }
  }, [isAuthenticated, router, user]);

  if (!authChecked || isAuthenticated) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed inset-0 z-[100] flex items-center justify-center bg-background"
      >
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">Checking session...</span>
      </div>
    );
  }

  return null;
}
