'use client';

import * as React from 'react';
import { ThemeProvider } from 'next-themes';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import { GlobalFeedbackModal } from '@/components/common/feedback-modal';
import { ApiClientError, configureApiClient, getApiBaseUrl } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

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
