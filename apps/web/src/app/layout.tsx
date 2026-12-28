import type { Metadata } from 'next';
import { Inter, Spline_Sans_Mono } from 'next/font/google';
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
  title: 'EDNO Realty — Real Estate Management Platform',
  description: 'Next-generation real estate ecosystem launching in Jaipur.',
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
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${splineSansMono.variable} font-sans`}>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
