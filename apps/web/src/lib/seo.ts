export const SITE_NAME = 'EDNO Realty';
export const DEFAULT_SITE_URL = 'https://ednorealty.com';

export const DEFAULT_SEO_DESCRIPTION =
  'Discover RERA-verified flats, villas, residential plots, and Grade-A commercial spaces in Jaipur and across India on EDNO Realty.';

export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const base = configured && configured.length > 0 ? configured : DEFAULT_SITE_URL;
  return base.replace(/\/+$/, '');
}

export function buildAbsoluteUrl(pathname: string): string {
  const siteUrl = getSiteUrl();
  const normalizedPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${siteUrl}${normalizedPath}`;
}

export function buildOrganizationJsonLd(): Record<string, unknown> {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: siteUrl,
    logo: `${siteUrl}/images/Icons/edno-icon-512.png`,
    description: DEFAULT_SEO_DESCRIPTION,
  };
}

export function buildWebsiteJsonLd(): Record<string, unknown> {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: siteUrl,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${siteUrl}/?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}
