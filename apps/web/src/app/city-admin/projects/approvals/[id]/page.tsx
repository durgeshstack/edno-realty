import * as React from 'react';
import { ProjectDetailPage } from '@/features/projects/components/project-detail-page';
import { decodeRouteId } from '@/lib/url-id';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function CityAdminProjectReviewRoute({ params }: PageProps): Promise<React.JSX.Element> {
  const { id } = await params;
  const decodedId = decodeRouteId(id);
  return (
    <React.Suspense fallback={null}>
      <ProjectDetailPage projectId={decodedId} roleScope="city_admin" scopedCityId={1} fromQueue />
    </React.Suspense>
  );
}
