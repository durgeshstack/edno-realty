import { CollectionDetailPage } from '@/features/curated-collections/collection-detail-page';

export default async function CollectionSlugRoutePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <CollectionDetailPage slug={slug} />;
}
