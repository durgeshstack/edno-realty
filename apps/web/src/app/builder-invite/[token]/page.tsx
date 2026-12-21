import type { Metadata } from 'next';
import { PublicInviteFlow } from '@/features/city-admins/components/public-invite-flow';

export const metadata: Metadata = {
  title: 'Builder Portal Setup | Edno Realty',
  description: 'Set your Builder Portal password, enable mandatory 2FA, and save backup codes.',
};

export default async function BuilderInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  // Builders always require mandatory 2FA (same flow as City Admin / Accountant).
  return <PublicInviteFlow token={token} role="accountant" accountType="builder" />;
}
