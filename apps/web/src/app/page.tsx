import * as React from 'react';
import type { Metadata } from 'next';
import { LoadingState } from '@/components/common/states';
import { DiscoveryHomePage } from '@/features/discovery/components/discovery-home-page';

export const metadata: Metadata = {
  title: 'EDNO Realty — Verified Homes & Commercial Spaces Across India',
  description:
    'Discover dual-verified, RERA-aligned residential estates, villas, plots, and Grade-A commercial spaces across India. Search by city, location, and radius with zero login required.',
  openGraph: {
    title: 'EDNO Realty — Pan-India Property Discovery Portal',
    description:
      'Browse RERA-verified projects by city, location, distance radius, budget, and BHK.',
    type: 'website',
  },
};

export default function HomePage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-portal-surface">
          <LoadingState label="Loading discovery portal..." />
        </div>
      }
    >
      <DiscoveryHomePage />
    </React.Suspense>
  );
}
