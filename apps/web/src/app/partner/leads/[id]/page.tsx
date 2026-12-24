import type { Metadata } from 'next';
import { PartnerLeadDetailPage } from '@/features/partner-leads/components/partner-lead-detail-page';

export const metadata: Metadata = {
  title: 'Lead Detail | Partner Portal | Edno Realty',
  description: 'Read-only status timeline, booking, and commission details for your submitted lead.',
};

export default async function PartnerLeadDetailRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PartnerLeadDetailPage encodedId={id} />;
}
