import * as React from 'react';
import { ProjectsPendingQueuePage } from '@/features/projects/components/projects-pending-queue-page';

export default function SuperAdminProjectsPendingPage(): React.JSX.Element {
  return <ProjectsPendingQueuePage roleScope="super_admin" />;
}
