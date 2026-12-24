import type { Metadata } from 'next';
import { PartnerProjectsPage } from '@/features/partner-projects/components/partner-projects-page';

export const metadata: Metadata = {
  title: 'Available Projects | Partner Portal | Edno Realty',
  description: 'Explore published projects and available units in your mapped cities.',
};

export default function PartnerProjectsRoute() {
  return <PartnerProjectsPage />;
}
