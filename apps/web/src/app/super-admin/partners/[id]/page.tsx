import { PartnerDetailPage } from '@/features/partners/components/partner-detail-page';
import { decodeRouteId } from '@/lib/url-id';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function SuperAdminPartnerDetailRoute({ params }: PageProps): Promise<React.JSX.Element> {
  const { id } = await params;
  const decodedId = decodeRouteId(id);
  return <PartnerDetailPage partnerId={decodedId} />;
}
