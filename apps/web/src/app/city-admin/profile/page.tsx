import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { AccountSecuritySettings } from '@/features/auth/components/account-security-settings';
import { CityAdminProfilePanel } from '@/features/settings/components/city-admin-profile-panel';

export default function CityAdminProfilePage() {
  return (
    <PageContainer className="max-w-4xl space-y-6">
      <PageHeader
        title="Profile & Security"
        description="Manage your City Admin profile, 2FA, active sessions, email address, and account password."
      />
      <CityAdminProfilePanel />
      <AccountSecuritySettings />
    </PageContainer>
  );
}
