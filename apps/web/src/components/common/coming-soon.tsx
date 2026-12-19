import { Clock } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';

export function ComingSoonPage({
  title,
  description = 'This module is scheduled for upcoming development.',
  badge = 'Coming Soon',
}: {
  title: string;
  description?: string;
  badge?: string;
}) {
  return (
    <PageContainer>
      <PageHeader title={title} description={description} />
      <Card className="mx-auto max-w-2xl rounded-3xl">
        <CardHeader className="items-center text-center">
          <span className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-muted shadow-card-inner">
            <Clock className="h-6 w-6 text-foreground" />
          </span>
          <span className="rounded-full border border-border bg-secondary px-3 py-0.5 text-xs font-medium text-secondary-foreground">
            {badge}
          </span>
          <CardTitle className="pt-2 text-xl">{title}</CardTitle>
          <CardDescription className="max-w-md">
            We are actively building this module. Navigation and layout structure are ready.
          </CardDescription>
        </CardHeader>
        <CardContent />
      </Card>
    </PageContainer>
  );
}
