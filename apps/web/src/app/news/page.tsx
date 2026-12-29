import type { Metadata } from 'next';
import { NewsPage } from '@/features/news/news-page';

export const metadata: Metadata = {
  title: 'News & Market Insights | EDNO Realty',
  description: 'Latest business, finance, technology, and regional news curated on EDNO Realty.',
};

export default function NewsRoutePage() {
  return <NewsPage />;
}

