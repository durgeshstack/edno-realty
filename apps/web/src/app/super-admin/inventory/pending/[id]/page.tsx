import * as React from 'react';
import { InventoryDetailPage } from '@/features/inventory/components/inventory-detail-page';
import { decodeRouteId } from '@/lib/url-id';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function SuperAdminInventoryDetailRoute({ params }: PageProps): Promise<React.JSX.Element> {
  const { id } = await params;
  const decodedId = decodeRouteId(id);
  return <InventoryDetailPage requestId={decodedId} roleScope="super_admin" />;
}
