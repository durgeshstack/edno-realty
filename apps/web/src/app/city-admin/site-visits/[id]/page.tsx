import { notFound } from 'next/navigation';
import { SiteVisitDetailPage } from '@/features/site-visits/components/site-visit-detail-page';
import { decodeRouteId } from '@/lib/url-id';

export default async function CityAdminSiteVisitDetailRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const decoded = decodeRouteId(id);
  const numericId = decoded ?? (/^\d+$/.test(id) ? Number(id) : null);

  if (!numericId || numericId <= 0) {
    notFound();
  }

  return <SiteVisitDetailPage siteVisitId={numericId} />;
}
