import type { Metadata } from 'next';
import { Inter, Spline_Sans_Mono } from 'next/font/google';
import {
  buildOrganizationJsonLd,
  buildWebsiteJsonLd,
  DEFAULT_SEO_DESCRIPTION,
  getSiteUrl,
  SITE_NAME,
} from '@/lib/seo';
import { AppProviders } from '@/providers/app-providers';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const splineSansMono = Spline_Sans_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: `${SITE_NAME} — RERA-Verified Homes, Villas, Plots & Commercial Spaces`,
  description: DEFAULT_SEO_DESCRIPTION,
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    siteName: SITE_NAME,
    title: `${SITE_NAME} — Dual-Verified Real Estate Platform`,
    description: DEFAULT_SEO_DESCRIPTION,
    images: [{ url: '/images/Icons/edno-icon-512.png', width: 512, height: 512, alt: SITE_NAME }],
  },
  twitter: {
    card: 'summary',
    title: `${SITE_NAME} — Dual-Verified Real Estate Platform`,
    description: DEFAULT_SEO_DESCRIPTION,
    images: ['/images/Icons/edno-icon-512.png'],
  },
  icons: {
    icon: [
      { url: '/images/Icons/favicon.ico' },
      { url: '/images/Icons/edno-icon-16.png', sizes: '16x16', type: 'image/png' },
      { url: '/images/Icons/edno-icon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/images/Icons/edno-icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/images/Icons/edno-icon-180.png', sizes: '180x180', type: 'image/png' }],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const organizationJsonLd = buildOrganizationJsonLd();
  const websiteJsonLd = buildWebsiteJsonLd();

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${splineSansMono.variable} font-sans`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationJsonLd).replace(/</g, '\\u003c'),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(websiteJsonLd).replace(/</g, '\\u003c'),
          }}
        />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
