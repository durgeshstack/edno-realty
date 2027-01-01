import * as React from 'react';
import type { Metadata } from 'next';
import { LoadingState } from '@/components/common/states';
import { DiscoveryHomePage } from '@/features/discovery/components/discovery-home-page';

export const metadata: Metadata = {
  title: 'Property Discovery | EDNO Realty',
  description:
    'Search published, RERA-aligned properties by location, distance radius, city, budget, BHK, and project type.',
  alternates: {
    canonical: '/',
  },
  robots: {
    index: false,
    follow: true,
  },
};

export default function DiscoveryPage() {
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
