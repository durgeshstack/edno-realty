import type * as React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'For Builders — List RERA-Verified Projects | EDNO Realty',
  description:
    'Partner with EDNO Realty to showcase RERA-verified residential, commercial, and industrial projects, manage live inventory, and track office-finalized bookings.',
  alternates: {
    canonical: '/builders',
  },
  openGraph: {
    title: 'For Builders — List RERA-Verified Projects | EDNO Realty',
    description:
      'Publish dual-verified projects, manage live inventory, and connect with qualified property buyers.',
    url: '/builders',
    type: 'website',
  },
};

export default function BuildersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
