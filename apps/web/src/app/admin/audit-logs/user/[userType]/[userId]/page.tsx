import { UserTrailPage } from '@/features/audit/components/user-trail-page';

export default async function UserTrailRoute({
  params,
}: {
  params: Promise<{ userType: string; userId: string }>;
}) {
  const { userType, userId } = await params;
  return <UserTrailPage userType={userType} encodedUserId={userId} />;
}
