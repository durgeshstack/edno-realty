import { EntityTrailPage } from '@/features/audit/components/entity-trail-page';

export default async function EntityTrailRoute({
  params,
}: {
  params: Promise<{ entityType: string; entityId: string }>;
}) {
  const { entityType, entityId } = await params;
  return <EntityTrailPage entityType={entityType} encodedEntityId={entityId} />;
}
