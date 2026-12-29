import { CollectionDetailPage } from '@/features/curated-collections/collection-detail-page';

export default function CollectionSlugRoutePage({
  params,
}: {
  params: { slug: string };
}) {
  return <CollectionDetailPage slug={params.slug} />;
}
