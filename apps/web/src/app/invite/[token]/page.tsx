import type { Metadata } from 'next';
import { PublicInviteFlow } from '@/features/city-admins/components/public-invite-flow';

export const metadata: Metadata = {
  title: 'Set Up Account | Edno Realty',
  description: 'Set your password, configure 2FA, and activate your account.',
};

export default async function PublicInvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ role?: string }>;
}) {
  const { token } = await params;
  const { role } = await searchParams;
  const normalizedRole =
    role === 'accountant' || role === 'marketing' ? role : 'city_admin';
  return <PublicInviteFlow token={token} role={normalizedRole} accountType="user" />;
}
