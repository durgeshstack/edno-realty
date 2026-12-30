'use client';

import { ProjectFaqsManagePage } from '@/features/project-faqs/project-faqs-manage-page';

export default function BuilderFaqsPage() {
  return (
    <ProjectFaqsManagePage
      scope="builder"
      title="Project FAQs"
      description="Reply to buyer questions on your projects. Answers go live immediately and notify the buyer by email."
    />
  );
}
