import { PublicInviteFlow } from '@/features/city-admins/components/public-invite-flow';

interface PageProps {
  params: Promise<{ token: string }>;
}

export default async function PartnerSetupPage({ params }: PageProps): Promise<React.JSX.Element> {
  const { token } = await params;
  return <PublicInviteFlow token={token} role="marketing" accountType="partner" />;
}
