import * as React from 'react';
import type { Metadata } from 'next';
import { PartnerLeadsPage } from '@/features/partner-leads/components/partner-leads-page';

export const metadata: Metadata = {
  title: 'My Leads | Partner Portal | Edno Realty',
  description: 'Submit new buyer leads and track your submitted leads.',
};

export default function PartnerLeadsRoute() {
  return (
    <React.Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading leads...</div>}>
      <PartnerLeadsPage />
    </React.Suspense>
  );
}
