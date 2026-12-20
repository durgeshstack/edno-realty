import * as React from 'react';
import { InventoryPendingQueuePage } from '@/features/inventory/components/inventory-pending-queue-page';

export default function CityAdminInventoryVerificationPage(): React.JSX.Element {
  return <InventoryPendingQueuePage roleScope="city_admin" scopedCityId={1} />;
}
