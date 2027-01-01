import * as React from 'react';
import type { Metadata } from 'next';
import { LoadingState } from '@/components/common/states';
import { fetchPropertyDetailServer } from '@/features/property-detail/api/property-detail.api';
import { PropertyDetailPage } from '@/features/property-detail/components/property-detail-page';
import {
  buildProjectJsonLd,
  buildProjectMetadata,
} from '@/features/property-detail/utils/seo';

interface PageProps {
  params: Promise<{ id: string; slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const project = await fetchPropertyDetailServer(id);
  return buildProjectMetadata(project);
}

export default async function ProjectDetailWithSlugRoute({ params }: PageProps) {
  const { id } = await params;
  const project = await fetchPropertyDetailServer(id);
  const jsonLd = project ? buildProjectJsonLd(project) : null;

  return (
    <>
      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
        />
      ) : null}
      <React.Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-portal-surface">
            <LoadingState label="Loading project details..." />
          </div>
        }
      >
        <PropertyDetailPage idOrSlug={id} initialData={project} />
      </React.Suspense>
    </>
  );
}
