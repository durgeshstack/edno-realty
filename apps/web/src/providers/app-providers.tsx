'use client';

import * as React from 'react';
import { ThemeProvider } from 'next-themes';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import { GlobalFeedbackModal } from '@/components/common/feedback-modal';
import type { AuthUser } from '@real-estate/shared';
import { ApiClientError, configureApiClient, getApiBaseUrl } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

let sessionHydrationStarted = false;

function ensureApiClientConfigured() {
  if (typeof window === 'undefined') return;
  configureApiClient({
    getAccessToken: () => useAuthStore.getState().accessToken,
    onRefreshToken: async () => {
      try {
        const res = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });
        if (!res.ok) {
          useAuthStore.getState().clearSession();
          return null;
        }
        const json = (await res.json()) as { data?: { accessToken?: string } };
        const token = json.data?.accessToken ?? null;
        useAuthStore.getState().setAccessToken(token);
        return token;
      } catch {
        useAuthStore.getState().clearSession();
        return null;
      }
    },
  });
}

ensureApiClientConfigured();

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            retry: (failureCount, error) => {
              if (error instanceof ApiClientError && error.status === 429) {
                return false;
              }
              return failureCount < 1;
            },
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  ensureApiClientConfigured();

  // Restore active staff/builder/partner session from the HttpOnly refresh cookie
  // on full page reloads or direct visits to public pages like `/`.
  React.useEffect(() => {
    if (sessionHydrationStarted || useAuthStore.getState().isAuthenticated) {
      useAuthStore.getState().setAuthChecked(true);
      return;
    }
    sessionHydrationStarted = true;

    void (async () => {
      try {
        const refreshRes = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });
        if (!refreshRes.ok) return;

        const refreshJson = (await refreshRes.json()) as { data?: { accessToken?: string } };
        const token = refreshJson.data?.accessToken;
        if (!token) return;

        const meRes = await fetch(`${getApiBaseUrl()}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
          credentials: 'include',
        });
        if (!meRes.ok) return;

        const meJson = (await meRes.json()) as { data?: { user?: AuthUser } };
        if (meJson.data?.user) {
          useAuthStore.getState().setSession(meJson.data.user, token);
        }
      } catch {
        // Guest user or network error; leave session unauthenticated
      } finally {
        useAuthStore.getState().setAuthChecked(true);
      }
    })();
  }, []);

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={200}>
          {children}
          <GlobalFeedbackModal />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
