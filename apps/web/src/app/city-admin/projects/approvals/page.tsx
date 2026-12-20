import * as React from 'react';
import { ProjectsPendingQueuePage } from '@/features/projects/components/projects-pending-queue-page';

export default function CityAdminProjectsApprovalsPage(): React.JSX.Element {
  return <ProjectsPendingQueuePage roleScope="city_admin" scopedCityId={1} />;
}
