import type * as React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Channel Partners — 90-Day Attribution & Commissions | EDNO Realty',
  description:
    'Join the EDNO Realty partner network with 90-day attribution lock, transparent commission slabs, and verified project inventory across India.',
  alternates: {
    canonical: '/partners',
  },
  openGraph: {
    title: 'Channel Partners | EDNO Realty',
    description:
      'Refer buyers to RERA-verified projects with 90-day attribution lock and transparent commission tracking.',
    url: '/partners',
    type: 'website',
  },
};

export default function PartnersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
