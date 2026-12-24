import type { Metadata } from 'next';
import { PartnerProjectDetailPage } from '@/features/partner-projects/components/partner-project-detail-page';

export const metadata: Metadata = {
  title: 'Project Details | Partner Portal | Edno Realty',
  description: 'View project media, available units, pricing, and documentation.',
};

export default async function PartnerProjectDetailRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PartnerProjectDetailPage encodedId={id} />;
}
