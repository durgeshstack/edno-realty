import { PartnerReviewPage } from '@/features/partners/components/partner-review-page';
import { decodeRouteId } from '@/lib/url-id';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function SuperAdminPartnerReviewRoute({ params }: PageProps): Promise<React.JSX.Element> {
  const { id } = await params;
  const decodedId = decodeRouteId(id);
  return <PartnerReviewPage requestId={decodedId} />;
}
