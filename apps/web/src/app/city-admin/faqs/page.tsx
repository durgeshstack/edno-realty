'use client';

import { ProjectFaqsManagePage } from '@/features/project-faqs/project-faqs-manage-page';

export default function CityAdminFaqsPage() {
  return (
    <ProjectFaqsManagePage
      scope="admin"
      title="Project FAQs"
      description="Answer buyer questions for projects in your city. Answers publish immediately and notify the buyer by email."
    />
  );
}
