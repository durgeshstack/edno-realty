import type { Metadata } from 'next';
import { PublicInviteFlow } from '@/features/city-admins/components/public-invite-flow';

export const metadata: Metadata = {
  title: 'Builder Portal Setup | Edno Realty',
  description: 'Set your Builder Portal password and activate your account.',
};

export default async function BuilderInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PublicInviteFlow token={token} accountType="builder" />;
}
