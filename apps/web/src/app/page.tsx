import * as React from 'react';
import type { Metadata } from 'next';
import { LoadingState } from '@/components/common/states';
import { DiscoveryHomePage } from '@/features/discovery/components/discovery-home-page';

export const metadata: Metadata = {
  title: 'EDNO Realty — RERA-Verified Homes, Villas, Plots & Commercial Spaces',
  description:
    'Discover dual-verified, RERA-aligned residential flats, villas, plots, and Grade-A commercial spaces in Jaipur and across India. Search by city, location, budget, and BHK.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'EDNO Realty — Pan-India Verified Property Discovery Portal',
    description:
      'Browse RERA-verified projects by city, location, distance radius, budget, and BHK.',
    url: '/',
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
