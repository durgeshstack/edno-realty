import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { AccountSecuritySettings } from '@/features/auth/components/account-security-settings';

export default function SuperAdminProfilePage() {
  return (
    <PageContainer className="max-w-4xl">
      <PageHeader
        title="Profile & Security"
        description="Manage your email address (verified via code) and account password."
      />
      <AccountSecuritySettings />
    </PageContainer>
  );
}
