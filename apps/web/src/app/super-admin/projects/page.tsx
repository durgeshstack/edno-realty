import * as React from 'react';
import { ProjectsListPage } from '@/features/projects/components/projects-list-page';

export default function SuperAdminProjectsPage(): React.JSX.Element {
  return <ProjectsListPage roleScope="super_admin" />;
}
