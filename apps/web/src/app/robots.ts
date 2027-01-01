import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/projects/', '/collections/', '/builders', '/partners', '/news'],
        disallow: [
          '/super-admin/',
          '/city-admin/',
          '/builder/',
          '/partner/',
          '/accountant/',
          '/crm/',
          '/account/',
          '/admin/',
          '/staff/',
          '/invite/',
          '/builder-invite/',
          '/partner-setup/',
          '/partner-register/',
          '/partner-status/',
          '/dashboard/',
          '/reports/',
          '/alerts/',
          '/review',
          '/login',
          '/forgot-password',
          '/reset-password',
          '/discovery',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
