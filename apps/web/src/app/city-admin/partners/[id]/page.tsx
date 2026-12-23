import { notFound } from 'next/navigation';
import { CityPartnerDetailPage } from '@/features/city-external/components/city-partner-detail-page';
import { decodeRouteId } from '@/lib/url-id';

export default async function CityAdminPartnerDetailRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const decoded = decodeRouteId(id);
  const numericId = decoded ?? (/^\d+$/.test(id) ? Number(id) : null);
  if (!numericId || numericId <= 0) notFound();
  return <CityPartnerDetailPage partnerId={numericId} />;
}
