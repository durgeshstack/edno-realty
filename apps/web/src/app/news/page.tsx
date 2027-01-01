import type { Metadata } from 'next';
import { NewsPage } from '@/features/news/news-page';

export const metadata: Metadata = {
  title: 'News & Market Insights | EDNO Realty',
  description:
    'Latest real estate, business, finance, technology, and regional market news curated on EDNO Realty.',
  alternates: {
    canonical: '/news',
  },
  openGraph: {
    title: 'News & Market Insights | EDNO Realty',
    description:
      'Latest real estate, business, finance, technology, and regional market news curated on EDNO Realty.',
    url: '/news',
    type: 'website',
  },
};

export default function NewsRoutePage() {
  return <NewsPage />;
}

