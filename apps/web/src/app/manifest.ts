import type { MetadataRoute } from 'next';
import { DEFAULT_SEO_DESCRIPTION, SITE_NAME } from '@/lib/seo';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} — Verified Real Estate Platform`,
    short_name: SITE_NAME,
    description: DEFAULT_SEO_DESCRIPTION,
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#0f172a',
    icons: [
      {
        src: '/images/Icons/edno-icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/images/Icons/edno-icon-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
