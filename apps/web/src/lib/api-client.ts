import type { ApiErrorDetail, ApiErrorResponse } from '@real-estate/shared';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly errors: ApiErrorDetail[];
  public readonly requestId?: string;

  constructor(
    message: string,
    status: number,
    code = 'UNKNOWN_ERROR',
    errors: ApiErrorDetail[] = [],
    requestId?: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.errors = errors;
    this.requestId = requestId;
  }
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
  timeoutMs?: number;
  skipAuth?: boolean;
}

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, '');
  }

  if (typeof window !== 'undefined') {
    const { hostname, protocol } = window.location;
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
      if (hostname.endsWith('ednorealty.com')) {
        return 'https://api.ednorealty.com/api/v1';
      }
      return `${protocol}//api.${hostname.replace(/^www\./, '')}/api/v1`;
    }
  }

  return 'http://localhost:4000/api/v1';
}

export function resolveMediaUrl(url: string | null | undefined): string {
  if (!url) return '';
  if (url.startsWith('/api/v1')) {
    const apiOrigin = getApiBaseUrl().replace(/\/api\/v1$/, '');
    return `${apiOrigin}${url}`;
  }
  return url;
}

let accessTokenGetter: () => string | null = () => null;
let tokenRefresher: (() => Promise<string | null>) | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function getAccessToken(): string | null {
  return accessTokenGetter();
}

function refreshAccessTokenOnce(): Promise<string | null> {
  if (!tokenRefresher) return Promise.resolve(null);
  if (!refreshInFlight) {
    refreshInFlight = tokenRefresher().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

export function configureApiClient(config: {
  getAccessToken: () => string | null;
  onRefreshToken?: () => Promise<string | null>;
}): void {
  accessTokenGetter = config.getAccessToken;
  tokenRefresher = config.onRefreshToken ?? null;
}

function buildUrl(path: string, params?: RequestOptions['params']): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${getApiBaseUrl()}${normalizedPath}`);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null || value === '') continue;
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

export async function apiRequest<TResponse>(
  path: string,
  options: RequestOptions = {},
  isRetry = false,
): Promise<TResponse> {
  const { body, params, timeoutMs = 15000, skipAuth = false, headers, signal, ...rest } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  if (signal) {
    signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  const finalHeaders = new Headers(headers);
  if (!(body instanceof FormData) && body !== undefined && !finalHeaders.has('Content-Type')) {
    finalHeaders.set('Content-Type', 'application/json');
  }
  if (!skipAuth) {
    const token = accessTokenGetter();
    if (token) {
      finalHeaders.set('Authorization', `Bearer ${token}`);
    }
  }

  try {
    const response = await fetch(buildUrl(path, params), {
      cache: 'no-store',
      ...rest,
      headers: finalHeaders,
      credentials: 'include',
      signal: controller.signal,
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    });

    if (response.status === 401 && !isRetry && !skipAuth && tokenRefresher) {
      const nextToken = await refreshAccessTokenOnce();
      if (nextToken) {
        return apiRequest<TResponse>(path, options, true);
      }
    }

    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');
    const data = isJson ? await response.json() : await response.text();

    if (!response.ok) {
      const errPayload = (isJson ? data : {}) as Partial<ApiErrorResponse>;
      throw new ApiClientError(
        errPayload.message ?? `Request failed with status ${response.status}`,
        response.status,
        errPayload.code ?? 'HTTP_ERROR',
        errPayload.errors ?? [],
        errPayload.requestId,
      );
    }

    return data as TResponse;
  } finally {
    clearTimeout(timeoutId);
  }
}

export const apiClient = {
  get: <T>(path: string, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T>(path: string, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'DELETE' }),
};
