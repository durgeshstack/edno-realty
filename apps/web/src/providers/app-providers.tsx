'use client';

import * as React from 'react';
import { ThemeProvider } from 'next-themes';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import { configureApiClient } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  React.useEffect(() => {
    configureApiClient({
      getAccessToken: () => useAuthStore.getState().accessToken,
      onRefreshToken: async () => {
        try {
          const res = await fetch(
            `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1'}/auth/refresh`,
            {
              method: 'POST',
              credentials: 'include',
            },
          );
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
  }, []);

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
