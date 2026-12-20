import * as React from 'react';
import { InventoryPendingQueuePage } from '@/features/inventory/components/inventory-pending-queue-page';

export default function SuperAdminInventoryPendingPage(): React.JSX.Element {
  return <InventoryPendingQueuePage roleScope="super_admin" />;
}
