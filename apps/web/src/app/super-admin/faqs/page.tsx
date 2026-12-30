'use client';

import { ProjectFaqsManagePage } from '@/features/project-faqs/project-faqs-manage-page';

export default function SuperAdminFaqsPage() {
  return (
    <ProjectFaqsManagePage
      scope="admin"
      title="Project FAQs"
      description="Monitor, answer, and moderate buyer questions across all cities and projects."
    />
  );
}
