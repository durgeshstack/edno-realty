import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { AppProviders } from '@/providers/app-providers';
import './globals.css';

const liberationSans = localFont({
  src: [
    {
      path: '../../public/fonts/LiberationSans-Regular.ttf',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../../public/fonts/LiberationSans-Italic.ttf',
      weight: '400',
      style: 'italic',
    },
    {
      path: '../../public/fonts/LiberationSans-Bold.ttf',
      weight: '700',
      style: 'normal',
    },
  ],
  variable: '--font-sans',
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
      <body className={`${liberationSans.variable} font-sans`}>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
