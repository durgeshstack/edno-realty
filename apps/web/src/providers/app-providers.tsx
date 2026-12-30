'use client';

import * as React from 'react';
import { ThemeProvider } from 'next-themes';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import { GlobalFeedbackModal } from '@/components/common/feedback-modal';
import type { AuthUser } from '@real-estate/shared';
import { ApiClientError, configureApiClient, getApiBaseUrl } from '@/lib/api-client';
import {
  clearCustomerSessionToken,
  getCustomerSessionToken,
  mapCustomerToAuthUser,
} from '@/features/customer-account/api/customer-account.api';
import { useAuthStore } from '@/stores/auth-store';

let sessionHydrationStarted = false;

function ensureApiClientConfigured() {
  if (typeof window === 'undefined') return;
  configureApiClient({
    getAccessToken: () => useAuthStore.getState().accessToken,
    onRefreshToken: async () => {
      // Customer sessions use HttpOnly cookie + customer token, not staff /auth/refresh.
      // Never wipe a customer session when a non-customer endpoint returns 401.
      if (useAuthStore.getState().user?.role === 'customer') {
        return null;
      }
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
      const tryHydrateCustomerSession = async (): Promise<boolean> => {
        try {
          const customerToken = getCustomerSessionToken();
          const customerRes = await fetch(`${getApiBaseUrl()}/customer/auth/me`, {
            credentials: 'include',
            headers: customerToken ? { Authorization: `Bearer ${customerToken}` } : undefined,
          });
          if (!customerRes.ok) {
            if (customerRes.status === 401 && customerToken) {
              clearCustomerSessionToken();
            }
            return false;
          }
          const customerJson = (await customerRes.json()) as {
            data?: {
              customer?: {
                id: number;
                name: string;
                email: string;
                email_verified?: boolean;
                created_at?: string;
              };
            };
          };
          if (customerJson.data?.customer) {
            useAuthStore
              .getState()
              .setSession(mapCustomerToAuthUser(customerJson.data.customer), '');
            return true;
          }
          return false;
        } catch {
          return false;
        }
      };

      try {
        // If a customer token is stored locally, restore customer session first
        // to avoid an unnecessary staff /auth/refresh 401.
        if (getCustomerSessionToken()) {
          const hydratedCustomer = await tryHydrateCustomerSession();
          if (hydratedCustomer) return;
        }

        const refreshRes = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });
        if (refreshRes.ok) {
          const refreshJson = (await refreshRes.json()) as { data?: { accessToken?: string } };
          const token = refreshJson.data?.accessToken;
          if (token) {
            const meRes = await fetch(`${getApiBaseUrl()}/auth/me`, {
              headers: { Authorization: `Bearer ${token}` },
              credentials: 'include',
            });
            if (meRes.ok) {
              const meJson = (await meRes.json()) as { data?: { user?: AuthUser } };
              if (meJson.data?.user) {
                useAuthStore.getState().setSession(meJson.data.user, token);
                return;
              }
            }
          }
        }

        // Fallback: check HttpOnly customer session cookie (even if localStorage was cleared)
        await tryHydrateCustomerSession();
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
