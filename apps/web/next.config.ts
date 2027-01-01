import fs from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';

function loadRootEnv(): Record<string, string> {
  const envPath = path.resolve(process.cwd(), '../../.env');
  const loaded: Record<string, string> = {};

  if (!fs.existsSync(envPath)) {
    return loaded;
  }

  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }

    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    loaded[key] = value;
  }

  return loaded;
}

const rootEnv = loadRootEnv();

const isDev = process.env.NODE_ENV !== 'production';

const devApiOrigins = isDev ? ' http://localhost:4000' : '';
const devWsOrigins = isDev ? ' ws://localhost:3000' : '';

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://maps.googleapis.com https://maps.gstatic.com`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  `img-src 'self' data: blob: https:${devApiOrigins}`,
  `media-src 'self' data: blob: https:${devApiOrigins}`,
  `frame-src 'self' blob: data: https:${devApiOrigins}`,
  `connect-src 'self'${devApiOrigins}${devWsOrigins} https://api.ednorealty.com https://maps.googleapis.com https://ipwho.is https://tile.openstreetmap.org`,
  "object-src 'none'",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=31536000; includeSubDomains',
  },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Cross-Origin-Opener-Policy',
    value: 'same-origin-allow-popups',
  },
  {
    key: 'Cross-Origin-Resource-Policy',
    value: 'cross-origin',
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(self)',
  },
];

const noIndexHeaders = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];

const privateRoutePatterns = [
  '/super-admin/:path*',
  '/city-admin/:path*',
  '/builder/:path*',
  '/partner/:path*',
  '/accountant/:path*',
  '/crm/:path*',
  '/account/:path*',
  '/admin/:path*',
  '/staff/:path*',
  '/invite/:path*',
  '/builder-invite/:path*',
  '/partner-setup/:path*',
  '/partner-register/:path*',
  '/partner-status/:path*',
  '/dashboard/:path*',
  '/reports/:path*',
  '/alerts/:path*',
  '/review',
  '/login',
  '/forgot-password',
  '/reset-password',
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@real-estate/shared', '@real-estate/validation'],
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      'date-fns',
      '@radix-ui/react-alert-dialog',
      '@radix-ui/react-checkbox',
      '@radix-ui/react-dialog',
      '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-popover',
      '@radix-ui/react-radio-group',
      '@radix-ui/react-select',
      '@radix-ui/react-switch',
      '@radix-ui/react-tooltip',
    ],
  },
  env: {
    NEXT_PUBLIC_API_URL:
      process.env.NEXT_PUBLIC_API_URL ?? rootEnv.NEXT_PUBLIC_API_URL ?? '',
    NEXT_PUBLIC_APP_URL:
      process.env.NEXT_PUBLIC_APP_URL ?? rootEnv.NEXT_PUBLIC_APP_URL ?? '',
    NEXT_PUBLIC_APP_NAME:
      process.env.NEXT_PUBLIC_APP_NAME ?? rootEnv.NEXT_PUBLIC_APP_NAME ?? '',
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
      ...privateRoutePatterns.map((source) => ({
        source,
        headers: noIndexHeaders,
      })),
    ];
  },
};

export default nextConfig;
