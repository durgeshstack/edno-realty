import { ShieldAlert } from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Card, CardContent } from '@/components/ui/card';

export default function CityAdminCallCenterTeamPage() {
  return (
    <PageContainer className="w-full min-w-0 max-w-full space-y-5">
      <PageHeader
        title="Call Center Team"
        description="Call Center roles are now system-wide roles managed by Super Admin."
      />
      <Card className="border-border bg-card shadow-card">
        <CardContent className="flex items-start gap-3 p-6">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-foreground">
              Managed by Super Admin
            </h3>
            <p className="text-xs text-muted-foreground">
              Call Center Manager and Call Center Executive are system roles that can be assigned
              across multiple cities. City Admins can manage Sales Manager and Sales Executive
              teams only. Please contact a Super Admin to create or update Call Center staff.
            </p>
          </div>
        </CardContent>
      </Card>
    </PageContainer>
  );
}
