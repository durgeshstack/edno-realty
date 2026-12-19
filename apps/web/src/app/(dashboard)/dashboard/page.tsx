import { ContentSection, PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

const FOUNDATION_MODULES = [
  {
    title: 'Frontend Architecture',
    status: 'Ready',
    description:
      'Next.js App Router, Tailwind CSS, shadcn/ui primitives, Zustand stores, TanStack Query, React Hook Form + Zod, and URL state hooks.',
  },
  {
    title: 'Backend Architecture',
    status: 'Ready',
    description:
      'Fastify modular monolith with PostgreSQL + Knex, Redis caching helpers, Zod validation, structured Pino logging, and centralized error handling.',
  },
  {
    title: 'Async Infrastructure',
    status: 'Ready',
    description:
      'PostgreSQL-backed job queue using FOR UPDATE SKIP LOCKED, exponential backoff retries, cron scheduler, local storage adapter, and Resend email service.',
  },
  {
    title: 'AI Engineering Governance',
    status: 'Ready',
    description:
      'AGENTS.md, .antigravity/ engineering guidelines, architecture documentation, and reusable task skills.',
  },
];

export default function DashboardOverviewPage() {
  return (
    <PageContainer>
      <PageHeader
        title="Platform Foundation Overview"
        description="Clean monorepo foundation ready for real estate business modules."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/login">Auth Layout Preview</Link>
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        {FOUNDATION_MODULES.map((item) => (
          <ContentSection
            key={item.title}
            title={item.title}
            actions={
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                {item.status}
              </span>
            }
          >
            <p className="text-sm text-muted-foreground">{item.description}</p>
          </ContentSection>
        ))}
      </div>
    </PageContainer>
  );
}
