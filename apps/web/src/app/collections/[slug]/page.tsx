import type { Metadata } from 'next';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { CollectionDetailPage } from '@/features/curated-collections/collection-detail-page';
import type { PaginatedCollectionDetailResponse } from '@/features/curated-collections/curated-collections.api';
import { getApiBaseUrl } from '@/lib/api-client';

interface CollectionRouteProps {
  params: Promise<{ slug: string }>;
}

function formatSlugLabel(slug: string): string {
  return slug
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

async function fetchCollectionForMetadata(
  slug: string,
): Promise<PaginatedCollectionDetailResponse['collection'] | null> {
  try {
    const base = getApiBaseUrl();
    const res = await fetch(
      `${base}/public/curated-collections/${encodeURIComponent(slug)}?page=1&limit=1`,
      { next: { revalidate: 300 } },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as ApiSuccessResponse<PaginatedCollectionDetailResponse>;
    return json.success ? json.data.collection : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: CollectionRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const collection = await fetchCollectionForMetadata(slug);
  const name = collection?.name ?? formatSlugLabel(slug);
  const description =
    collection?.description ||
    `Explore curated, RERA-verified real estate projects in ${name} on EDNO Realty.`;
  const canonicalPath = `/collections/${encodeURIComponent(slug)}`;

  return {
    title: `${name} — Curated Projects | EDNO Realty`,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title: `${name} | EDNO Realty`,
      description,
      url: canonicalPath,
      type: 'website',
    },
  };
}

export default async function CollectionSlugRoutePage({ params }: CollectionRouteProps) {
  const { slug } = await params;
  return <CollectionDetailPage slug={slug} />;
}
