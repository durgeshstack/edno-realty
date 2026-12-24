import type { Metadata } from 'next';
import { PartnerLeadsPage } from '@/features/partner-leads/components/partner-leads-page';

export const metadata: Metadata = {
  title: 'My Leads | Partner Portal | Edno Realty',
  description: 'Submit new buyer leads and track your submitted leads.',
};

export default function PartnerLeadsRoute() {
  return <PartnerLeadsPage />;
}
