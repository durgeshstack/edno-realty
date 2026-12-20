import * as React from 'react';
import { ProjectsListPage } from '@/features/projects/components/projects-list-page';

export default function CityAdminProjectsPage(): React.JSX.Element {
  return <ProjectsListPage roleScope="city_admin" scopedCityId={1} />;
}
