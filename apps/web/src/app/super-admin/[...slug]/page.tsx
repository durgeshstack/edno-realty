import { ComingSoonPage } from '@/components/common/coming-soon';

function formatSlugTitle(segments: string[]): string {
  const last = segments[segments.length - 1] ?? 'Module';
  return last.replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

export default async function SuperAdminCatchAllPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const title = formatSlugTitle(slug);
  return <ComingSoonPage title={title} description={`Super Admin module: ${slug.join(' / ')}`} />;
}
